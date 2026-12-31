-- 20261231000000_fix_invalidate_ai_search_cache_where.sql
-- Fix pg_safeupdate error ("DELETE requires a WHERE clause") when clearing
-- all rows from public.ai_search_cache via invalidate_ai_search_cache(p_clear_all => true).
-- Preserves exact signature, SECURITY DEFINER, SET search_path = '', and
-- service_role-only execution grants.

CREATE OR REPLACE FUNCTION public.invalidate_ai_search_cache(
  p_channel_id text DEFAULT NULL,
  p_study_ids uuid[] DEFAULT NULL,
  p_creator_tokens text[] DEFAULT NULL,
  p_clear_all boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_channel_id text := NULLIF(btrim(COALESCE(p_channel_id, '')), '');
  v_channel_like text;
  v_has_study_ids boolean := COALESCE(cardinality(p_study_ids), 0) > 0;
  v_has_creator_tokens boolean := COALESCE(cardinality(p_creator_tokens), 0) > 0;
  v_deleted integer := 0;
BEGIN
  IF COALESCE(p_clear_all, false) THEN
    -- Explicit primary-key predicate satisfies pg_safeupdate while clearing all rows.
    DELETE FROM public.ai_search_cache
    WHERE cache_key IS NOT NULL;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
  END IF;

  IF v_channel_id IS NULL AND NOT v_has_study_ids AND NOT v_has_creator_tokens THEN
    RETURN 0;
  END IF;

  IF v_channel_id IS NOT NULL THEN
    -- Escape LIKE wildcards because YouTube channel IDs can contain underscores.
    v_channel_like := '%channel='
      || replace(replace(replace(v_channel_id, '\', '\\'), '%', '\%'), '_', '\_')
      || '%';
  END IF;

  DELETE FROM public.ai_search_cache c
  WHERE
    (
      v_channel_id IS NOT NULL
      AND c.filter_signature LIKE v_channel_like ESCAPE '\'
    )
    OR (
      v_has_study_ids
      AND jsonb_typeof(c.citations) = 'array'
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(c.citations) AS elem
        WHERE COALESCE(elem->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND (elem->>'id')::uuid = ANY(p_study_ids)
      )
    )
    OR (
      v_has_creator_tokens
      AND EXISTS (
        SELECT 1
        FROM unnest(p_creator_tokens) AS tok
        WHERE NULLIF(btrim(tok), '') IS NOT NULL
          AND c.normalized_query ~* (
            '(^|[^a-z0-9])'
            || regexp_replace(lower(btrim(tok)), '([.^$*+?()\[\]{}\\|])', '\\\1', 'g')
            || '($|[^a-z0-9])'
          )
      )
    );

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.invalidate_ai_search_cache(text, uuid[], text[], boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_ai_search_cache(text, uuid[], text[], boolean) TO service_role;
