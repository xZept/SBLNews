-- 20261218162712_youtube_ingestion_pipeline.sql
-- Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall
-- Creates creators, creator_videos, video_transcripts (service_role only),
-- guideline_diffs, and pipeline_runs with RLS, least-privilege grants, and 6-channel seed.

-- 1. public.creators
CREATE TABLE IF NOT EXISTS public.creators (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  creator_slug text NOT NULL UNIQUE CHECK (creator_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120),
  platform text NOT NULL DEFAULT 'youtube' CHECK (platform = 'youtube'),
  handle text NOT NULL CHECK (char_length(btrim(handle)) BETWEEN 1 AND 120),
  youtube_channel_id text NOT NULL UNIQUE CHECK (youtube_channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  uploads_playlist_id text NULL CHECK (uploads_playlist_id IS NULL OR uploads_playlist_id ~ '^UU[A-Za-z0-9_-]{22}$'),
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_creators_platform_handle UNIQUE (platform, handle)
);

CREATE INDEX IF NOT EXISTS idx_creators_is_active
  ON public.creators (is_active, creator_slug)
  WHERE is_active = true;

-- 2. public.creator_videos
CREATE TABLE IF NOT EXISTS public.creator_videos (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES public.creators(id) ON DELETE CASCADE,
  external_video_id text NOT NULL UNIQUE CHECK (external_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 500),
  description text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL,
  duration_seconds integer NOT NULL CHECK (duration_seconds >= 0),
  status text NOT NULL DEFAULT 'discovered' CHECK (
    status IN (
      'discovered',
      'skipped_short',
      'skipped_irrelevant',
      'no_transcript',
      'transcript_failed',
      'transcribed',
      'pending',
      'approved',
      'rejected'
    )
  ),
  is_actionable_training_advice boolean NULL,
  references_visual_context boolean NULL,
  summary_json jsonb NULL CHECK (summary_json IS NULL OR jsonb_typeof(summary_json) = 'object'),
  last_error text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_creator_videos_creator_id
  ON public.creator_videos (creator_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_creator_videos_discovered_queue
  ON public.creator_videos (published_at DESC, id)
  WHERE status = 'discovered';

CREATE INDEX IF NOT EXISTS idx_creator_videos_status
  ON public.creator_videos (status, published_at DESC);

-- 3. public.video_transcripts (service_role only)
CREATE TABLE IF NOT EXISTS public.video_transcripts (
  video_id uuid NOT NULL PRIMARY KEY REFERENCES public.creator_videos(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('seemuapps', 'supreme_coder')),
  is_auto_generated boolean NOT NULL DEFAULT false,
  segments jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(segments) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. public.guideline_diffs
CREATE TABLE IF NOT EXISTS public.guideline_diffs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  creator_video_id uuid NOT NULL REFERENCES public.creator_videos(id) ON DELETE CASCADE,
  guideline_id uuid NOT NULL REFERENCES public.guidelines(id) ON DELETE CASCADE,
  guideline_slug text NOT NULL,
  drift_type text NOT NULL DEFAULT 'update_proposal' CHECK (drift_type IN ('update_proposal', 'conflict_detected')),
  drift_rationale text NOT NULL CHECK (char_length(btrim(drift_rationale)) BETWEEN 15 AND 600),
  supporting_claims jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(supporting_claims) = 'array'),
  proposed_consensus_summary text NULL,
  proposed_practical_prescription text NULL,
  proposed_evidence_grade public.evidence_grade_type NULL,
  status public.drift_alert_status_type NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_guideline_diffs_video_guideline UNIQUE (creator_video_id, guideline_id)
);

CREATE INDEX IF NOT EXISTS idx_guideline_diffs_creator_video_id
  ON public.guideline_diffs (creator_video_id);

CREATE INDEX IF NOT EXISTS idx_guideline_diffs_guideline_id
  ON public.guideline_diffs (guideline_id);

CREATE INDEX IF NOT EXISTS idx_guideline_diffs_status
  ON public.guideline_diffs (status, created_at DESC);

-- 5. public.pipeline_runs
CREATE TABLE IF NOT EXISTS public.pipeline_runs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  seemuapps_ok integer NOT NULL DEFAULT 0 CHECK (seemuapps_ok >= 0),
  supreme_coder_ok integer NOT NULL DEFAULT 0 CHECK (supreme_coder_ok >= 0),
  no_transcript integer NOT NULL DEFAULT 0 CHECK (no_transcript >= 0),
  transcript_failed integer NOT NULL DEFAULT 0 CHECK (transcript_failed >= 0),
  pending integer NOT NULL DEFAULT 0 CHECK (pending >= 0),
  skipped_irrelevant integer NOT NULL DEFAULT 0 CHECK (skipped_irrelevant >= 0),
  remaining_discovered integer NOT NULL DEFAULT 0 CHECK (remaining_discovered >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_runs_started_at
  ON public.pipeline_runs (started_at DESC);

-- 6. Row-Level Security (RLS) & Least-Privilege Grants
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guideline_diffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_runs ENABLE ROW LEVEL SECURITY;

-- public.creators grants & policies
REVOKE ALL ON TABLE public.creators FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.creators TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.creators TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.creators TO service_role;

DROP POLICY IF EXISTS "creators_select_active" ON public.creators;
CREATE POLICY "creators_select_active"
  ON public.creators FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "creators_admin_all" ON public.creators;
CREATE POLICY "creators_admin_all"
  ON public.creators FOR ALL
  TO authenticated
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- public.creator_videos grants & policies
REVOKE ALL ON TABLE public.creator_videos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.creator_videos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.creator_videos TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.creator_videos TO service_role;

DROP POLICY IF EXISTS "creator_videos_select_approved" ON public.creator_videos;
CREATE POLICY "creator_videos_select_approved"
  ON public.creator_videos FOR SELECT
  TO anon, authenticated
  USING (status = 'approved');

DROP POLICY IF EXISTS "creator_videos_admin_all" ON public.creator_videos;
CREATE POLICY "creator_videos_admin_all"
  ON public.creator_videos FOR ALL
  TO authenticated
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- public.video_transcripts: strictly service_role only (zero client policies)
REVOKE ALL ON TABLE public.video_transcripts FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.video_transcripts TO service_role;

-- public.guideline_diffs grants & policies
REVOKE ALL ON TABLE public.guideline_diffs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.guideline_diffs TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.guideline_diffs TO service_role;

DROP POLICY IF EXISTS "guideline_diffs_admin_all" ON public.guideline_diffs;
CREATE POLICY "guideline_diffs_admin_all"
  ON public.guideline_diffs FOR ALL
  TO authenticated
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

-- public.pipeline_runs grants & policies
REVOKE ALL ON TABLE public.pipeline_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.pipeline_runs TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.pipeline_runs TO service_role;

DROP POLICY IF EXISTS "pipeline_runs_admin_select" ON public.pipeline_runs;
CREATE POLICY "pipeline_runs_admin_select"
  ON public.pipeline_runs FOR SELECT
  TO authenticated
  USING ((select public.is_admin()));

-- 7. Idempotent 6-channel seed
INSERT INTO public.creators (
  creator_slug,
  display_name,
  platform,
  handle,
  youtube_channel_id,
  uploads_playlist_id,
  is_active
)
VALUES
  ('hypertrophy-academy', 'Hypertrophy Academy', 'youtube', 'Pending Resolve 1', 'UCSoSg7Zhjsjl1-Vo7coevDA', NULL, true),
  ('keenan-malloy', 'Keenan Malloy', 'youtube', 'Pending Resolve 2', 'UCZMLNVZW6RVGzyYOfos4TYg', NULL, false),
  ('elijah-mundy', 'Elijah Mundy', 'youtube', 'Pending Resolve 3', 'UCPGKTqWgO_XtDOL1ECRRmKg', NULL, false),
  ('tnf', 'TNF', 'youtube', 'Pending Resolve 4', 'UCnZH_HMJwxseGWN1qyG4Y1g', NULL, false),
  ('creator-5', 'Pending Resolve 5', 'youtube', 'Pending Resolve 5', 'UC2vtoPWPQ9monjgRl_yZR5w', NULL, false),
  ('creator-6', 'Pending Resolve 6', 'youtube', 'Pending Resolve 6', 'UCGlWEW-B0qyCGaq0FUgWLEw', NULL, false)
ON CONFLICT (youtube_channel_id) DO UPDATE
SET
  display_name = CASE
    WHEN public.creators.display_name LIKE 'Pending Resolve%' THEN EXCLUDED.display_name
    ELSE public.creators.display_name
  END,
  handle = CASE
    WHEN public.creators.handle LIKE 'Pending Resolve%' THEN EXCLUDED.handle
    ELSE public.creators.handle
  END,
  uploads_playlist_id = COALESCE(public.creators.uploads_playlist_id, EXCLUDED.uploads_playlist_id),
  updated_at = now();
