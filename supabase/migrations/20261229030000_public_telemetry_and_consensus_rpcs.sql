-- 20261229030000_public_telemetry_and_consensus_rpcs.sql
-- Bundle 4 (023-consensus-meter-and-public-telemetry):
-- Least-privilege, strictly field-allowlisted read-only RPCs for:
-- 1. Public `/status` operational telemetry (sanitized aggregates only; zero
--    error payloads, zero PII/emails, zero raw transcripts, zero query strings).
-- 2. Public Creator Consensus Meter (strictly published studies + approved
--    consensus drift alerts; never pending or rejected rows).

-- ============================================================================
-- 1. Public Read-Only System Telemetry RPC (`public.get_public_system_status`)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_system_status()
RETURNS TABLE (
  last_sync_started_at timestamptz,
  last_sync_finished_at timestamptz,
  last_sync_run_mode text,
  last_sync_status text,
  last_sync_processed_ok int,
  last_sync_failed int,
  published_video_count int,
  indexed_hours numeric,
  embedding_count int,
  active_creator_count int,
  active_guideline_count int,
  active_ai_cache_entries int,
  ai_requests_7d int,
  ai_cache_hit_rate_7d numeric,
  ai_avg_latency_ms_7d int,
  snapshot_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH latest_run AS (
    SELECT
      r.started_at,
      r.finished_at,
      r.run_mode,
      (r.seemuapps_ok + r.supreme_coder_ok + r.supadata_ok + r.reanalyzed_count)::int AS ok_count,
      r.transcript_failed::int AS failed_count
    FROM public.pipeline_runs r
    ORDER BY r.started_at DESC
    LIMIT 1
  ),
  study_stats AS (
    SELECT
      count(*) FILTER (WHERE s.publication_status = 'published')::int AS published_count,
      round(
        coalesce(sum(s.duration_seconds) FILTER (WHERE s.publication_status = 'published'), 0)::numeric / 3600.0,
        1
      ) AS total_hours,
      count(*) FILTER (WHERE s.embedding IS NOT NULL)::int AS emb_count
    FROM public.studies s
  ),
  ai_stats AS (
    SELECT
      count(*)::int AS total_7d,
      CASE
        WHEN count(*) > 0 THEN
          round((count(*) FILTER (WHERE t.cache_hit)::numeric / count(*)::numeric) * 100.0, 1)
        ELSE NULL
      END AS hit_rate_pct,
      CASE
        WHEN count(*) > 0 THEN round(avg(t.latency_ms))::int
        ELSE NULL
      END AS avg_ms
    FROM public.ai_request_telemetry t
    WHERE t.created_at >= now() - interval '7 days'
  )
  SELECT
    lr.started_at AS last_sync_started_at,
    lr.finished_at AS last_sync_finished_at,
    lr.run_mode AS last_sync_run_mode,
    CASE
      WHEN lr.started_at IS NULL THEN 'unknown'
      WHEN lr.failed_count > 0 AND lr.ok_count = 0 THEN 'degraded'
      WHEN lr.failed_count > lr.ok_count THEN 'degraded'
      ELSE 'healthy'
    END AS last_sync_status,
    coalesce(lr.ok_count, 0)::int AS last_sync_processed_ok,
    coalesce(lr.failed_count, 0)::int AS last_sync_failed,
    ss.published_count AS published_video_count,
    ss.total_hours AS indexed_hours,
    ss.emb_count AS embedding_count,
    (SELECT count(*)::int FROM public.curated_channels cc WHERE cc.is_active = true) AS active_creator_count,
    (SELECT count(*)::int FROM public.guidelines g) AS active_guideline_count,
    (SELECT count(*)::int FROM public.ai_search_cache c WHERE c.expires_at > now()) AS active_ai_cache_entries,
    ais.total_7d AS ai_requests_7d,
    ais.hit_rate_pct AS ai_cache_hit_rate_7d,
    ais.avg_ms AS ai_avg_latency_ms_7d,
    now() AS snapshot_at
  FROM study_stats ss
  CROSS JOIN ai_stats ais
  LEFT JOIN latest_run lr ON true;
$$;

REVOKE ALL ON FUNCTION public.get_public_system_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_system_status() TO anon, authenticated, service_role;

-- ============================================================================
-- 2. Public Creator Consensus RPC (`public.get_guideline_creator_consensus`)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_guideline_creator_consensus(
  p_guideline_slug text DEFAULT NULL
)
RETURNS TABLE (
  guideline_slug text,
  creator_name text,
  study_id uuid,
  study_title text,
  primary_url text,
  published_at date,
  duration_seconds int,
  quote_text text,
  start_seconds int,
  stance text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH published_claims AS (
    SELECT
      g.slug AS guideline_slug,
      s.creator_name,
      s.id AS study_id,
      s.title AS study_title,
      s.primary_url,
      s.published_at,
      s.duration_seconds,
      coalesce(nullif(btrim(claim_elem->>'claim'), ''), s.summary_takeaway) AS quote_text,
      CASE
        WHEN (claim_elem->>'start_seconds') ~ '^\d+$' THEN
          LEAST(
            (claim_elem->>'start_seconds')::int,
            COALESCE(s.duration_seconds, 43200)
          )
        ELSE NULL
      END AS start_seconds,
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM public.consensus_drift_alerts a
          WHERE a.guideline_id = g.id
            AND a.trigger_study_id = s.id
            AND a.status = 'approved'
            AND a.drift_type = 'conflict_detected'
        ) THEN 'dissents'
        WHEN (claim_elem->>'stance') IN ('agrees', 'dissents', 'nuanced') THEN
          (claim_elem->>'stance')
        ELSE 'agrees'
      END AS stance,
      row_number() OVER (
        PARTITION BY g.slug, lower(btrim(s.creator_name))
        ORDER BY s.published_at DESC, s.upvote_count DESC, s.id DESC
      ) AS creator_rank
    FROM public.guidelines g
    JOIN public.studies s
      ON s.publication_status = 'published'
     AND g.slug = ANY(s.matched_guideline_slugs)
    LEFT JOIN LATERAL (
      SELECT elem
      FROM jsonb_array_elements(s.extracted_claims) AS elem
      WHERE elem->>'variable_slug' = g.slug
      LIMIT 1
    ) matched_claim(claim_elem) ON true
    WHERE p_guideline_slug IS NULL OR g.slug = btrim(p_guideline_slug)
  )
  SELECT
    pc.guideline_slug,
    pc.creator_name,
    pc.study_id,
    pc.study_title,
    pc.primary_url,
    pc.published_at,
    pc.duration_seconds,
    left(pc.quote_text, 260) AS quote_text,
    pc.start_seconds,
    pc.stance
  FROM published_claims pc
  WHERE pc.creator_rank = 1
  ORDER BY pc.guideline_slug ASC, pc.published_at DESC, pc.creator_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_guideline_creator_consensus(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guideline_creator_consensus(text) TO anon, authenticated, service_role;
