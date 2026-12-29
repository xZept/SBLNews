-- 20261229010000_bookmarks_and_display_mode.sql
-- Bundle 1 (020-ux-modes-terminology-and-bookmarks):
-- 1. Create owner-scoped public.user_bookmarks table with strict auth.uid() RLS
--    and published-study enforcement.
-- 2. Add private display_mode ('gym-floor' | 'nerd') column to public.profiles
--    (omitted from public GRANT SELECT; included in authenticated UPDATE and
--    get_my_account_profile() RPC).

-- ============================================================================
-- 1. Personal Video Bookmarks (public.user_bookmarks)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_bookmarks (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  study_id uuid NOT NULL REFERENCES public.studies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, study_id)
);

CREATE INDEX IF NOT EXISTS idx_user_bookmarks_user_created
  ON public.user_bookmarks (user_id, created_at DESC, study_id DESC);

CREATE INDEX IF NOT EXISTS idx_user_bookmarks_study_id
  ON public.user_bookmarks (study_id);

ALTER TABLE public.user_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_bookmarks_select_own" ON public.user_bookmarks;
CREATE POLICY "user_bookmarks_select_own"
  ON public.user_bookmarks
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_bookmarks_insert_own" ON public.user_bookmarks;
CREATE POLICY "user_bookmarks_insert_own"
  ON public.user_bookmarks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.studies s
      WHERE s.id = study_id
        AND s.publication_status = 'published'
    )
  );

DROP POLICY IF EXISTS "user_bookmarks_delete_own" ON public.user_bookmarks;
CREATE POLICY "user_bookmarks_delete_own"
  ON public.user_bookmarks
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.user_bookmarks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.user_bookmarks TO authenticated;
GRANT ALL ON TABLE public.user_bookmarks TO service_role;

-- ============================================================================
-- 2. Private Display Mode Preference on public.profiles
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_mode text NOT NULL DEFAULT 'gym-floor';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_display_mode_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_display_mode_check
      CHECK (display_mode IN ('gym-floor', 'nerd'));
  END IF;
END $$;

-- Re-assert column-level privacy grants: display_mode is strictly private
-- (NEVER included in public GRANT SELECT; client-updatable only by owner via RLS).
REVOKE SELECT, UPDATE ON TABLE public.profiles FROM anon, authenticated;
GRANT SELECT (id, display_name, avatar_url, affiliation_role, bio, aura_score)
  ON TABLE public.profiles TO anon, authenticated;
GRANT UPDATE (
  display_name,
  avatar_url,
  affiliation_role,
  bio,
  theme_preference,
  display_mode,
  upvoted_studies_visibility,
  viewed_studies_visibility,
  updated_at
) ON TABLE public.profiles TO authenticated;

-- Extend get_my_account_profile() to return display_mode
DROP FUNCTION IF EXISTS public.get_my_account_profile();
CREATE OR REPLACE FUNCTION public.get_my_account_profile()
RETURNS TABLE (
  id uuid,
  display_name text,
  avatar_url text,
  affiliation_role public.community_role_type,
  bio text,
  aura_score int,
  theme_preference public.theme_preference_type,
  display_mode text,
  upvoted_studies_visibility public.activity_visibility_type,
  viewed_studies_visibility public.activity_visibility_type,
  role public.user_role,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.display_name,
    p.avatar_url,
    p.affiliation_role,
    p.bio,
    p.aura_score,
    p.theme_preference,
    p.display_mode,
    p.upvoted_studies_visibility,
    p.viewed_studies_visibility,
    p.role,
    p.created_at,
    p.updated_at
  FROM public.profiles p
  WHERE p.id = (select auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_account_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_account_profile() TO authenticated, service_role;
