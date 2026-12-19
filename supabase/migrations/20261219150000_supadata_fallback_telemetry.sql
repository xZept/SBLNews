-- Migration: Support Supadata Tier 2 fallback provider & telemetry
-- Adds 'supadata' to public.video_transcripts.provider check constraint
-- and adds supadata_ok integer column to public.pipeline_runs.

ALTER TABLE public.video_transcripts
  DROP CONSTRAINT IF EXISTS video_transcripts_provider_check;

ALTER TABLE public.video_transcripts
  ADD CONSTRAINT video_transcripts_provider_check
  CHECK (provider IN ('seemuapps', 'supreme_coder', 'supadata'));

ALTER TABLE public.pipeline_runs
  ADD COLUMN IF NOT EXISTS supadata_ok integer NOT NULL DEFAULT 0
  CHECK (supadata_ok >= 0);
