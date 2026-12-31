-- 20261231010000_user_routines_and_audits.sql
-- Milestone M3 (029-routine-checkup-analytics-and-persistence):
-- 1. Create owner-scoped public.user_routines (allows source_mode = 'quick-form'
--    with parsed_draft IS NULL and raw_text = '') with advisory-locked max-10
--    splits/user BEFORE INSERT trigger and updated_at trigger.
-- 2. Create owner-scoped public.routine_audits with INSERT RLS verifying both
--    auth.uid() = user_id AND routine_id belongs to auth.uid().
-- 3. Enforce strict RLS (REVOKE ALL FROM PUBLIC, anon, authenticated;
--    authenticated scoped strictly via (select auth.uid()) = user_id;
--    service_role granted ALL).

-- ============================================================================
-- 1. Saved User Routines (public.user_routines)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  source_mode text NOT NULL CHECK (source_mode IN ('paste', 'quick-form')),
  raw_text text NOT NULL DEFAULT '' CHECK (char_length(raw_text) <= 8000),
  parsed_draft jsonb NULL,
  v2_draft jsonb NULL,
  weekly_frequency int NULL CHECK (
    weekly_frequency IS NULL OR weekly_frequency BETWEEN 1 AND 7
  ),
  experience_level text NOT NULL DEFAULT 'intermediate' CHECK (
    experience_level IN ('beginner', 'intermediate')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_routines_user_updated
  ON public.user_routines (user_id, updated_at DESC, id DESC);

-- Updated-at maintenance trigger
CREATE OR REPLACE FUNCTION public.touch_user_routines_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_routines_updated_at ON public.user_routines;
CREATE TRIGGER trg_user_routines_updated_at
  BEFORE UPDATE ON public.user_routines
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_user_routines_updated_at();

-- Transactional 10-split per-user cap serialized via advisory transaction lock
CREATE OR REPLACE FUNCTION public.enforce_user_routines_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_count int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('user_routines_' || NEW.user_id::text));

  SELECT count(*)::int
  INTO v_existing_count
  FROM public.user_routines r
  WHERE r.user_id = NEW.user_id;

  IF v_existing_count >= 10 THEN
    RAISE EXCEPTION 'Saved routines limit reached (maximum 10 splits per user).'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_user_routines_limit ON public.user_routines;
CREATE TRIGGER trg_enforce_user_routines_limit
  BEFORE INSERT ON public.user_routines
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_routines_limit();

ALTER TABLE public.user_routines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_routines_select_own" ON public.user_routines;
CREATE POLICY "user_routines_select_own"
  ON public.user_routines
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_routines_insert_own" ON public.user_routines;
CREATE POLICY "user_routines_insert_own"
  ON public.user_routines
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_routines_update_own" ON public.user_routines;
CREATE POLICY "user_routines_update_own"
  ON public.user_routines
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_routines_delete_own" ON public.user_routines;
CREATE POLICY "user_routines_delete_own"
  ON public.user_routines
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.user_routines FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_routines TO authenticated;
GRANT ALL ON TABLE public.user_routines TO service_role;

-- ============================================================================
-- 2. Saved Routine Audits (public.routine_audits)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.routine_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routine_id uuid NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  audit_kind text NOT NULL CHECK (
    audit_kind IN ('deterministic', 'ai', 'hybrid_v2')
  ),
  readiness_score int NULL CHECK (
    readiness_score IS NULL OR readiness_score BETWEEN 0 AND 100
  ),
  volume_analytics jsonb NULL,
  audit_output jsonb NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (
    jsonb_typeof(citations) = 'array'
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routine_audits_routine_created
  ON public.routine_audits (routine_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_routine_audits_user_created
  ON public.routine_audits (user_id, created_at DESC, id DESC);

ALTER TABLE public.routine_audits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "routine_audits_select_own" ON public.routine_audits;
CREATE POLICY "routine_audits_select_own"
  ON public.routine_audits
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "routine_audits_insert_own" ON public.routine_audits;
CREATE POLICY "routine_audits_insert_own"
  ON public.routine_audits
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.user_routines r
      WHERE r.id = routine_id
        AND r.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "routine_audits_delete_own" ON public.routine_audits;
CREATE POLICY "routine_audits_delete_own"
  ON public.routine_audits
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.routine_audits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.routine_audits TO authenticated;
GRANT ALL ON TABLE public.routine_audits TO service_role;
