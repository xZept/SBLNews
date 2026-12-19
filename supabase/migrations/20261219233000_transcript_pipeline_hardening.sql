-- 20261219233000_transcript_pipeline_hardening.sql
-- Additive hardening migration for transcript retry tracking and Supadata cap telemetry.
-- Extends public.creator_videos and public.pipeline_runs without modifying existing RLS policies.

-- 1. public.creator_videos retry tracking columns
ALTER TABLE public.creator_videos
  ADD COLUMN IF NOT EXISTS transcript_retry_count integer NOT NULL DEFAULT 0
    CHECK (transcript_retry_count >= 0);

ALTER TABLE public.creator_videos
  ADD COLUMN IF NOT EXISTS last_transcript_attempt_at timestamptz NULL;

-- Backfill cooldown timestamp for existing failed rows so recently failed items respect cooldown.
UPDATE public.creator_videos
SET last_transcript_attempt_at = updated_at
WHERE status = 'transcript_failed'
  AND last_transcript_attempt_at IS NULL;

-- Partial index supporting deterministic dequeue of retry-eligible transcript_failed rows.
CREATE INDEX IF NOT EXISTS idx_creator_videos_transcript_failed_retry
  ON public.creator_videos (last_transcript_attempt_at ASC NULLS FIRST, published_at DESC)
  WHERE status = 'transcript_failed';

-- 2. public.pipeline_runs telemetry columns
ALTER TABLE public.pipeline_runs
  ADD COLUMN IF NOT EXISTS supadata_capped integer NOT NULL DEFAULT 0
    CHECK (supadata_capped >= 0);

ALTER TABLE public.pipeline_runs
  ADD COLUMN IF NOT EXISTS retried_count integer NOT NULL DEFAULT 0
    CHECK (retried_count >= 0);
