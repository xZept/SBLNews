-- 0015_creator_video_guidelines_pivot.sql
-- Pivot SBL News from primary academic literature to curated science-based
-- lifting YouTube creator videos, 19 canonical training variables across 3 hubs,
-- atomic <100/month Supadata native-caption credit ledger, and HITL drift diffs.

-- ============================================================================
-- 1. Legacy Academic Cleanup (FR-001, SC-005)
-- ============================================================================
TRUNCATE TABLE public.ai_search_cache;
DELETE FROM public.studies;
DROP TABLE IF EXISTS public.secondary_commentaries CASCADE;

-- Drop legacy hybrid search RPC before altering studies & guideline_hub_type
DROP FUNCTION IF EXISTS public.search_studies_hybrid(
  text,
  vector,
  public.study_design_type,
  numeric,
  boolean,
  integer
);

-- ============================================================================
-- 2. Domain Enums
-- ============================================================================
DELETE FROM public.guidelines;

ALTER TABLE public.guidelines
  ALTER COLUMN hub TYPE text;

DROP TYPE IF EXISTS public.guideline_hub_type;
CREATE TYPE public.guideline_hub_type AS ENUM (
  'Program Design & Volume',
  'Execution, Selection & Intensity',
  'Recovery, Nutrition & Progress'
);

ALTER TABLE public.guidelines
  ALTER COLUMN hub TYPE public.guideline_hub_type
  USING hub::public.guideline_hub_type;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'video_ingestion_source_type') THEN
    CREATE TYPE public.video_ingestion_source_type AS ENUM (
      'scheduled_rss',
      'manual_admin'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'video_ingestion_status_type') THEN
    CREATE TYPE public.video_ingestion_status_type AS ENUM (
      'reserved',
      'processed',
      'skipped_no_captions',
      'deferred_quota_cap',
      'failed_transient'
    );
  END IF;
END $$;

-- ============================================================================
-- 3. Curated YouTube Channels Allowlist
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.curated_channels (
  channel_id text PRIMARY KEY CHECK (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  uulf_playlist_id text NOT NULL GENERATED ALWAYS AS ('UULF' || substring(channel_id FROM 3)) STORED,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120),
  channel_url text NOT NULL GENERATED ALWAYS AS ('https://www.youtube.com/channel/' || channel_id) STORED,
  is_active boolean NOT NULL DEFAULT true,
  last_polled_at timestamptz NULL,
  last_poll_status text NULL,
  consecutive_failures int NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_curated_channels_active
  ON public.curated_channels (is_active, channel_id)
  WHERE is_active = true;

ALTER TABLE public.curated_channels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "curated_channels_select_public" ON public.curated_channels;
CREATE POLICY "curated_channels_select_public"
  ON public.curated_channels FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "curated_channels_insert_admin" ON public.curated_channels;
CREATE POLICY "curated_channels_insert_admin"
  ON public.curated_channels FOR INSERT
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "curated_channels_update_admin" ON public.curated_channels;
CREATE POLICY "curated_channels_update_admin"
  ON public.curated_channels FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "curated_channels_delete_admin" ON public.curated_channels;
CREATE POLICY "curated_channels_delete_admin"
  ON public.curated_channels FOR DELETE
  USING ((select public.is_admin()));

GRANT SELECT ON TABLE public.curated_channels TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.curated_channels TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.curated_channels TO service_role;

INSERT INTO public.curated_channels (channel_id, display_name, is_active)
VALUES
  ('UCSoSg7Zhjsjl1-Vo7coevDA', 'Curated Creator (UCSoSg7Zhjsjl1-Vo7coevDA)', true),
  ('UCZMLNVZW6RVGzyYOfos4TYg', 'Curated Creator (UCZMLNVZW6RVGzyYOfos4TYg)', true),
  ('UCPGKTqWgO_XtDOL1ECRRmKg', 'Curated Creator (UCPGKTqWgO_XtDOL1ECRRmKg)', true),
  ('UC2vtoPWPQ9monjgRl_yZR5w', 'Curated Creator (UC2vtoPWPQ9monjgRl_yZR5w)', true),
  ('UCnZH_HMJwxseGWN1qyG4Y1g', 'Curated Creator (UCnZH_HMJwxseGWN1qyG4Y1g)', true),
  ('UCGlWEW-B0qyCGaq0FUgWLEw', 'Curated Creator (UCGlWEW-B0qyCGaq0FUgWLEw)', true)
ON CONFLICT (channel_id) DO NOTHING;

-- ============================================================================
-- 4. Evolve public.studies In-Place -> Creator Video Item
-- ============================================================================
DROP INDEX IF EXISTS public.idx_studies_feed;
DROP INDEX IF EXISTS public.idx_studies_filters;
DROP INDEX IF EXISTS public.idx_studies_search_tsv;

ALTER TABLE public.studies
  DROP CONSTRAINT IF EXISTS studies_canonical_id_check,
  DROP CONSTRAINT IF EXISTS studies_publication_year_check;

ALTER TABLE public.studies
  DROP COLUMN IF EXISTS search_tsv,
  DROP COLUMN IF EXISTS abstract_text,
  DROP COLUMN IF EXISTS doi,
  DROP COLUMN IF EXISTS pubmed_id,
  DROP COLUMN IF EXISTS openalex_id,
  DROP COLUMN IF EXISTS journal,
  DROP COLUMN IF EXISTS study_design,
  DROP COLUMN IF EXISTS population,
  DROP COLUMN IF EXISTS is_human,
  DROP COLUMN IF EXISTS is_acute_emg_only,
  DROP COLUMN IF EXISTS sample_size_n,
  DROP COLUMN IF EXISTS duration_weeks,
  DROP COLUMN IF EXISTS primary_outcome,
  DROP COLUMN IF EXISTS inspection_depth,
  DROP COLUMN IF EXISTS quality_score;

ALTER TABLE public.studies
  ADD COLUMN youtube_video_id text NOT NULL UNIQUE CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  ADD COLUMN channel_id text NULL REFERENCES public.curated_channels(channel_id) ON DELETE SET NULL,
  ADD COLUMN creator_name text NOT NULL CHECK (char_length(btrim(creator_name)) BETWEEN 1 AND 120),
  ADD COLUMN channel_url text NOT NULL CHECK (channel_url ~ '^https://(www\.)?youtube\.com/'),
  ADD COLUMN video_embed_url text NOT NULL,
  ADD COLUMN duration_seconds int NULL CHECK (duration_seconds IS NULL OR duration_seconds >= 120),
  ADD COLUMN primary_hub public.guideline_hub_type NOT NULL,
  ADD COLUMN matched_guideline_slugs text[] NOT NULL DEFAULT '{}',
  ADD COLUMN extracted_claims jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(extracted_claims) = 'array'),
  ADD COLUMN research_anchors jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(research_anchors) = 'array'),
  ADD COLUMN has_research_anchor boolean NOT NULL GENERATED ALWAYS AS (jsonb_array_length(research_anchors) > 0) STORED,
  ADD COLUMN cites_meta_analysis boolean NOT NULL DEFAULT false,
  ADD COLUMN cites_human_rct boolean NOT NULL DEFAULT false,
  ADD COLUMN ingestion_source public.video_ingestion_source_type NOT NULL DEFAULT 'scheduled_rss',
  ADD COLUMN claims_search_text text NOT NULL DEFAULT '';

ALTER TABLE public.studies
  ADD CONSTRAINT studies_publication_year_check CHECK (publication_year BETWEEN 2005 AND 2100),
  ADD CONSTRAINT studies_title_length_check CHECK (char_length(btrim(title)) BETWEEN 3 AND 300),
  ADD CONSTRAINT studies_summary_takeaway_length_check CHECK (char_length(btrim(summary_takeaway)) BETWEEN 20 AND 650);

ALTER TABLE public.studies
  ADD COLUMN search_tsv tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(creator_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary_takeaway, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(claims_search_text, '')), 'B')
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_studies_channel_id
  ON public.studies (channel_id)
  WHERE channel_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_studies_feed
  ON public.studies (publication_status, published_at DESC, upvote_count DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_studies_filters
  ON public.studies (publication_status, primary_hub, has_research_anchor, is_trained_population);

CREATE INDEX IF NOT EXISTS idx_studies_guideline_slugs
  ON public.studies USING GIN (matched_guideline_slugs);

CREATE INDEX IF NOT EXISTS idx_studies_search_tsv
  ON public.studies USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_studies_embedding
  ON public.studies USING hnsw (embedding vector_cosine_ops);

DROP POLICY IF EXISTS "studies_select_published_or_admin" ON public.studies;
CREATE POLICY "studies_select_published_or_admin"
  ON public.studies FOR SELECT
  USING (publication_status = 'published' OR (select public.is_admin()));

DROP POLICY IF EXISTS "studies_insert_admin" ON public.studies;
CREATE POLICY "studies_insert_admin"
  ON public.studies FOR INSERT
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "studies_update_admin" ON public.studies;
CREATE POLICY "studies_update_admin"
  ON public.studies FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

DROP POLICY IF EXISTS "studies_delete_admin" ON public.studies;
CREATE POLICY "studies_delete_admin"
  ON public.studies FOR DELETE
  USING ((select public.is_admin()));

-- ============================================================================
-- 5. Expand public.guidelines & Seed 19 Canonical Training Variables
-- ============================================================================
ALTER TABLE public.guidelines
  ADD COLUMN IF NOT EXISTS research_anchors jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.guidelines
  DROP CONSTRAINT IF EXISTS guidelines_research_anchors_array_check;
ALTER TABLE public.guidelines
  ADD CONSTRAINT guidelines_research_anchors_array_check CHECK (jsonb_typeof(research_anchors) = 'array');

INSERT INTO public.guidelines (
  slug,
  hub,
  variable_name,
  display_order,
  evidence_grade,
  consensus_summary,
  practical_prescription,
  anchor_study_ids,
  research_anchors,
  changelog
)
VALUES
  (
    'training-days-per-week',
    'Program Design & Volume',
    'How Many Days Per Week Should You Train',
    1,
    'A',
    'Weekly hypertrophy and strength outcomes depend primarily on total weekly volume and effort rather than a single mandatory number of training days. Training 3–6 days per week allows lifters to distribute productive sets while managing fatigue and schedule adherence.',
    'Train 3–6 days per week based on schedule consistency and total weekly set targets.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'best-training-split',
    'Program Design & Volume',
    'Best Training Split For Your Schedule',
    2,
    'B',
    'Full-body, upper/lower, push/pull/legs, and hybrid splits produce comparable hypertrophy when weekly volume, proximity to failure, and exercise quality are equated. Split choice should optimize recovery between sessions and personal adherence.',
    'Match split to weekly days: Full-Body (2–3d), Upper/Lower (4d), or PPL/Hybrid (5–6d).',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'optimal-training-frequency',
    'Program Design & Volume',
    'Optimal Training Frequency',
    3,
    'A',
    'Training each muscle group 2+ times per week generally outperforms once-weekly training when higher weekly set volumes are distributed, largely by improving per-set stimulus quality and limiting intra-session fatigue.',
    'Train each target muscle 2–3x per week, splitting weekly sets across sessions.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'adjusting-frequency-experienced',
    'Program Design & Volume',
    'Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency',
    4,
    'B',
    'Experienced lifters often require higher weekly volumes or targeted specialization blocks, where 2–4x weekly frequency per muscle helps maintain high mechanical tension without excessive soreness or joint overload.',
    'Use 2–4x/week frequency for priority muscles and 1–2x/week maintenance for others.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'sets-per-session',
    'Program Design & Volume',
    'Sets per Session',
    5,
    'A',
    'Hypertrophy stimulus per session follows diminishing returns as fatigue accumulates. Most lifters capture the majority of productive growth within roughly 3–8 hard sets per muscle group per session before junk volume rises.',
    'Cap hard working sets at ~3–8 per muscle group per session; split higher volumes across days.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'training-volume-and-experience',
    'Program Design & Volume',
    'Training Volume and Experience',
    6,
    'A',
    'Novice lifters grow robustly on lower weekly set volumes (6–10 sets/muscle/week), whereas intermediate and advanced lifters typically benefit from 10–20+ fractional sets/week depending on recovery capacity and effort.',
    'Start near 8–10 weekly sets/muscle; progress toward 12–20 sets only as recovery permits.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'exercise-order-muscle-prioritisation',
    'Program Design & Volume',
    'Exercise Order and Muscle Prioritisation',
    7,
    'A',
    'Exercises performed earliest in a workout consistently receive higher force output, motor-unit recruitment, and long-term strength/hypertrophy adaptations compared to movements placed late in a fatigued session.',
    'Program priority muscle groups and heavy compound movements first in each session.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'maximalist-vs-minimalist-selection',
    'Execution, Selection & Intensity',
    'Maximalist vs Minimalist Exercise Selection',
    8,
    'B',
    'Minimalist programs built around stable multi-joint compounds achieve most of the hypertrophy and strength ceiling with high time efficiency, while targeted isolation additions help address regional muscle heads and joint-friendly volume.',
    'Anchor routines with 2–4 core compounds; add targeted isolations for lagging regions.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'principles-of-exercise-selection',
    'Execution, Selection & Intensity',
    'Principles of Exercise Selection',
    9,
    'A',
    'Effective hypertrophy movements provide high external stability, align resistance profiles with the target muscle''s leverage, allow full or lengthened-bias range of motion, and permit safe progressive overload.',
    'Choose stable exercises that load the target muscle through a full, controlled ROM.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'optimal-rep-ranges-hypertrophy',
    'Execution, Selection & Intensity',
    'Optimal Rep Ranges for Hypertrophy',
    10,
    'A',
    'Sets taken close to failure produce similar muscle growth across a wide loading spectrum (~5–30 reps). Moderate loads (6–15 reps) typically offer the best balance of mechanical tension, joint comfort, and manageable systemic fatigue.',
    'Perform most hypertrophy work in the 6–15 rep range, mixing 5–8 and 12–20 reps by lift.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'training-intensity-and-rir',
    'Execution, Selection & Intensity',
    'Training Intensity and Reps in Reserve',
    11,
    'A',
    'Hypertrophy requires high motor-unit recruitment achieved within 0–3 Reps in Reserve (RIR). Leaving 4+ RIR on working sets substantially blunts growth unless total volume is disproportionately increased.',
    'Keep working hypertrophy sets at 1–3 RIR (RPE 7–9); reserve 0 RIR for safe isolations.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'training-to-failure-long-term',
    'Execution, Selection & Intensity',
    'Training to Failure and Long-Term Progress',
    12,
    'B',
    'Training every set to concentric failure increases neuromuscular fatigue and recovery demand without reliably outperforming 1–2 RIR over multi-week blocks. Strategic failure on final sets or isolation lifts maximizes stimulus safely.',
    'Avoid routine failure on heavy axial compounds; use 0–1 RIR selectively on final isolation sets.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'managing-intra-session-fatigue',
    'Execution, Selection & Intensity',
    'Managing Fatigue Within a Session',
    13,
    'A',
    'Inadequate rest intervals (< 60s) and excessive metabolic fatigue reduce subsequent set rep performance and mechanical tension. Resting 2–3+ minutes on compounds preserves volume load and hypertrophy.',
    'Rest 2–3+ minutes between heavy compound sets and 90–120s on isolations.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'optimal-session-length',
    'Execution, Selection & Intensity',
    'Optimal Session Length',
    14,
    'C',
    'No strict hormonal cutoff invalidates longer workouts, but practical session quality often declines past 60–90 minutes due to central fatigue, focus drift, and glycogen depletion.',
    'Target 45–75 minute focused sessions; split excess volume across additional training days.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'managing-training-fatigue',
    'Recovery, Nutrition & Progress',
    'Managing Training Fatigue',
    15,
    'B',
    'Accumulated systemic and joint fatigue masks strength expression and impairs recovery when hard blocks exceed recovery capacity. Proactive deloads or reactive volume reductions restore readiness without losing muscle.',
    'Schedule reactive or planned 4–7 day deloads (reduce sets ~40–50%) every 4–8 hard weeks.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'pain-injury-and-recovery',
    'Recovery, Nutrition & Progress',
    'Pain, Injury and Recovery',
    16,
    'B',
    'Training through sharp joint pain degrades movement mechanics and prolongs tissue irritation. Modifying ROM, tempo, load, or exercise angle maintains stimulus while allowing irritated tissues to desensitize and adapt.',
    'Modify load, ROM, or exercise variation to train pain-free rather than complete rest.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'expected-rates-of-progress',
    'Recovery, Nutrition & Progress',
    'Expected Rates of Progress',
    17,
    'B',
    'Muscle hypertrophy and strength gains decelerate substantially with training age. Novices may add strength weekly, whereas intermediate and advanced lifters progress across mesocycles via small rep or load increments.',
    'Track multi-week rep/load trends; aim for gradual double progression rather than daily PRs.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'nutrition-sleep-stress-management',
    'Recovery, Nutrition & Progress',
    'Nutrition, Sleep and Stress Management',
    18,
    'A',
    'Adequate daily protein (~1.6–2.2 g/kg/day), appropriate energy balance, 7–9 hours of sleep, and controlled life stress are primary multipliers of muscle protein synthesis, session performance, and injury resilience.',
    'Hit 1.6–2.2 g/kg/day protein, sleep 7–9 hours nightly, and align calories with goals.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  ),
  (
    'supplementation',
    'Recovery, Nutrition & Progress',
    'Supplementation',
    19,
    'A',
    'Only a narrow tier of ergogenic supplements meaningfully support lifting outcomes. Creatine monohydrate (3–5 g/day) and pre-session caffeine (3–6 mg/kg) hold the strongest human evidence; protein powder serves as convenient food.',
    'Prioritize creatine monohydrate (3–5 g/day) and optional caffeine; skip unproven blends.',
    '{}',
    '[]'::jsonb,
    '[{"updated_at": "2026-12-17T00:00:00Z", "summary": "Seeded canonical 19-variable Living Evidence Matrix baseline.", "study_id": null}]'::jsonb
  );

-- ============================================================================
-- 6. Extend public.consensus_drift_alerts for Pre-Drafted HITL Diffs
-- ============================================================================
ALTER TABLE public.consensus_drift_alerts
  ADD COLUMN IF NOT EXISTS drift_type text NOT NULL DEFAULT 'update_proposal',
  ADD COLUMN IF NOT EXISTS supporting_claims jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS proposed_consensus_summary text NULL,
  ADD COLUMN IF NOT EXISTS proposed_practical_prescription text NULL,
  ADD COLUMN IF NOT EXISTS proposed_evidence_grade public.evidence_grade_type NULL;

ALTER TABLE public.consensus_drift_alerts
  DROP CONSTRAINT IF EXISTS consensus_drift_alerts_drift_type_check,
  DROP CONSTRAINT IF EXISTS consensus_drift_alerts_supporting_claims_check;

ALTER TABLE public.consensus_drift_alerts
  ADD CONSTRAINT consensus_drift_alerts_drift_type_check
    CHECK (drift_type IN ('update_proposal', 'conflict_detected')),
  ADD CONSTRAINT consensus_drift_alerts_supporting_claims_check
    CHECK (jsonb_typeof(supporting_claims) = 'array');

CREATE INDEX IF NOT EXISTS idx_consensus_drift_alerts_trigger_study_id
  ON public.consensus_drift_alerts (trigger_study_id);

CREATE INDEX IF NOT EXISTS idx_consensus_drift_alerts_reviewer_id
  ON public.consensus_drift_alerts (reviewer_id)
  WHERE reviewer_id IS NOT NULL;

-- ============================================================================
-- 7. Monthly Native Caption Credit & Attempt Ledger + Atomic RPCs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.video_ingestion_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youtube_video_id text NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  billing_month text NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM')) CHECK (billing_month ~ '^\d{4}-\d{2}$'),
  source public.video_ingestion_source_type NOT NULL DEFAULT 'scheduled_rss',
  status public.video_ingestion_status_type NOT NULL DEFAULT 'reserved',
  credits_charged int NOT NULL DEFAULT 1 CHECK (credits_charged IN (0, 1)),
  video_url text NOT NULL,
  video_title text NULL,
  detail_message text NULL,
  study_id uuid NULL REFERENCES public.studies(id) ON DELETE SET NULL,
  submitted_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_ingestion_ledger_month_credits
  ON public.video_ingestion_ledger (billing_month, credits_charged);

CREATE INDEX IF NOT EXISTS idx_video_ingestion_ledger_video_id
  ON public.video_ingestion_ledger (youtube_video_id, attempted_at DESC);

CREATE INDEX IF NOT EXISTS idx_video_ingestion_ledger_study_id
  ON public.video_ingestion_ledger (study_id)
  WHERE study_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_video_ingestion_ledger_submitted_by
  ON public.video_ingestion_ledger (submitted_by)
  WHERE submitted_by IS NOT NULL;

ALTER TABLE public.video_ingestion_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "video_ingestion_ledger_select_admin" ON public.video_ingestion_ledger;
CREATE POLICY "video_ingestion_ledger_select_admin"
  ON public.video_ingestion_ledger FOR SELECT
  USING ((select public.is_admin()));

GRANT SELECT ON TABLE public.video_ingestion_ledger TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.video_ingestion_ledger TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_supadata_credit(
  p_youtube_video_id text,
  p_video_url text,
  p_source public.video_ingestion_source_type DEFAULT 'scheduled_rss',
  p_submitted_by uuid DEFAULT NULL,
  p_monthly_cap int DEFAULT 95
)
RETURNS TABLE (
  allowed boolean,
  ledger_id uuid,
  used_this_month int,
  monthly_cap int,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_month text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');
  v_safe_cap int := greatest(1, least(coalesce(p_monthly_cap, 95), 99));
  v_used int := 0;
  v_ledger_id uuid;
BEGIN
  -- Serialize monthly credit reservations to prevent race overruns (< 100/month)
  PERFORM pg_advisory_xact_lock(hashtext('supadata_credit_' || v_month));

  SELECT coalesce(sum(l.credits_charged), 0)::int
    INTO v_used
  FROM public.video_ingestion_ledger l
  WHERE l.billing_month = v_month
    AND l.credits_charged > 0;

  IF v_used >= v_safe_cap THEN
    INSERT INTO public.video_ingestion_ledger (
      youtube_video_id,
      billing_month,
      source,
      status,
      credits_charged,
      video_url,
      detail_message,
      submitted_by
    )
    VALUES (
      p_youtube_video_id,
      v_month,
      p_source,
      'deferred_quota_cap',
      0,
      p_video_url,
      format('Deferred: monthly %s-credit cap reached (%s/%s used)', v_safe_cap, v_used, v_safe_cap),
      p_submitted_by
    )
    RETURNING id INTO v_ledger_id;

    RETURN QUERY SELECT false, v_ledger_id, v_used, v_safe_cap, 'MONTHLY_CAP_REACHED'::text;
    RETURN;
  END IF;

  INSERT INTO public.video_ingestion_ledger (
    youtube_video_id,
    billing_month,
    source,
    status,
    credits_charged,
    video_url,
    submitted_by
  )
  VALUES (
    p_youtube_video_id,
    v_month,
    p_source,
    'reserved',
    1,
    p_video_url,
    p_submitted_by
  )
  RETURNING id INTO v_ledger_id;

  RETURN QUERY SELECT true, v_ledger_id, (v_used + 1), v_safe_cap, 'RESERVED'::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_supadata_credit(
  p_ledger_id uuid,
  p_status public.video_ingestion_status_type,
  p_credits_charged int,
  p_video_title text DEFAULT NULL,
  p_study_id uuid DEFAULT NULL,
  p_detail_message text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_safe_credits int := CASE WHEN coalesce(p_credits_charged, 0) > 0 THEN 1 ELSE 0 END;
BEGIN
  UPDATE public.video_ingestion_ledger
  SET
    status = p_status,
    credits_charged = v_safe_credits,
    video_title = coalesce(p_video_title, video_title),
    study_id = coalesce(p_study_id, study_id),
    detail_message = coalesce(p_detail_message, detail_message),
    updated_at = now()
  WHERE id = p_ledger_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_supadata_credit(text, text, public.video_ingestion_source_type, uuid, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_supadata_credit(uuid, public.video_ingestion_status_type, int, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reserve_supadata_credit(text, text, public.video_ingestion_source_type, uuid, int) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_supadata_credit(uuid, public.video_ingestion_status_type, int, text, uuid, text) TO service_role;

-- ============================================================================
-- 8. Updated Creator-Video Hybrid Search RPC (Egress-Safe Summary Projection)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.search_studies_hybrid(
  query_text text DEFAULT '',
  query_embedding vector(768) DEFAULT NULL,
  filter_hub public.guideline_hub_type DEFAULT NULL,
  filter_guideline_slug text DEFAULT NULL,
  filter_channel_id text DEFAULT NULL,
  filter_research_anchored_only boolean DEFAULT NULL,
  filter_trained_only boolean DEFAULT NULL,
  match_limit int DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  youtube_video_id text,
  channel_id text,
  creator_name text,
  channel_url text,
  title text,
  publication_year int,
  published_at date,
  primary_url text,
  video_embed_url text,
  duration_seconds int,
  primary_hub public.guideline_hub_type,
  matched_guideline_slugs text[],
  summary_takeaway text,
  research_anchors jsonb,
  has_research_anchor boolean,
  cites_meta_analysis boolean,
  cites_human_rct boolean,
  is_trained_population boolean,
  upvote_count int,
  comment_count int,
  hybrid_score float
)
LANGUAGE sql
STABLE
AS $$
  WITH params AS (
    SELECT
      nullif(trim(coalesce(query_text, '')), '') AS clean_query,
      greatest(1, least(coalesce(match_limit, 20), 50)) AS safe_limit,
      60.0::float AS rrf_k
  ),
  filtered AS (
    SELECT
      s.id,
      s.youtube_video_id,
      s.channel_id,
      s.creator_name,
      s.channel_url,
      s.title,
      s.publication_year,
      s.published_at,
      s.primary_url,
      s.video_embed_url,
      s.duration_seconds,
      s.primary_hub,
      s.matched_guideline_slugs,
      s.summary_takeaway,
      s.research_anchors,
      s.has_research_anchor,
      s.cites_meta_analysis,
      s.cites_human_rct,
      s.is_trained_population,
      s.upvote_count,
      s.comment_count,
      s.search_tsv,
      s.embedding
    FROM public.studies s
    WHERE s.publication_status = 'published'
      AND (filter_hub IS NULL OR s.primary_hub = filter_hub)
      AND (filter_guideline_slug IS NULL OR filter_guideline_slug = ANY(s.matched_guideline_slugs))
      AND (filter_channel_id IS NULL OR s.channel_id = filter_channel_id)
      AND (filter_research_anchored_only IS NOT TRUE OR s.has_research_anchor = true)
      AND (filter_trained_only IS NOT TRUE OR s.is_trained_population = true)
  ),
  fts_ranked AS (
    SELECT
      f.id,
      row_number() OVER (
        ORDER BY ts_rank_cd(f.search_tsv, websearch_to_tsquery('english', p.clean_query)) DESC,
                 f.published_at DESC,
                 f.upvote_count DESC
      ) AS fts_rank
    FROM filtered f
    CROSS JOIN params p
    WHERE p.clean_query IS NOT NULL
      AND f.search_tsv @@ websearch_to_tsquery('english', p.clean_query)
    LIMIT 100
  ),
  vec_ranked AS (
    SELECT
      f.id,
      row_number() OVER (
        ORDER BY f.embedding <=> query_embedding ASC,
                 f.published_at DESC
      ) AS vec_rank
    FROM filtered f
    WHERE query_embedding IS NOT NULL
      AND f.embedding IS NOT NULL
    LIMIT 100
  ),
  scored AS (
    SELECT
      f.id,
      CASE
        WHEN p.clean_query IS NULL AND query_embedding IS NULL THEN
          (extract(epoch FROM f.published_at)::float / 10000000000.0) + (f.upvote_count::float / 10000.0)
        ELSE
          coalesce(1.0 / (p.rrf_k + fr.fts_rank), 0.0) +
          coalesce(1.0 / (p.rrf_k + vr.vec_rank), 0.0)
      END AS hybrid_score
    FROM filtered f
    CROSS JOIN params p
    LEFT JOIN fts_ranked fr ON fr.id = f.id
    LEFT JOIN vec_ranked vr ON vr.id = f.id
    WHERE
      (p.clean_query IS NULL AND query_embedding IS NULL)
      OR fr.id IS NOT NULL
      OR vr.id IS NOT NULL
  )
  SELECT
    f.id,
    f.youtube_video_id,
    f.channel_id,
    f.creator_name,
    f.channel_url,
    f.title,
    f.publication_year,
    f.published_at,
    f.primary_url,
    f.video_embed_url,
    f.duration_seconds,
    f.primary_hub,
    f.matched_guideline_slugs,
    f.summary_takeaway,
    f.research_anchors,
    f.has_research_anchor,
    f.cites_meta_analysis,
    f.cites_human_rct,
    f.is_trained_population,
    f.upvote_count,
    f.comment_count,
    sc.hybrid_score
  FROM scored sc
  JOIN filtered f ON f.id = sc.id
  CROSS JOIN params p
  ORDER BY sc.hybrid_score DESC, f.published_at DESC, f.upvote_count DESC
  LIMIT (SELECT safe_limit FROM params);
$$;

GRANT EXECUTE ON FUNCTION public.search_studies_hybrid(
  text,
  vector,
  public.guideline_hub_type,
  text,
  text,
  boolean,
  boolean,
  integer
) TO anon, authenticated, service_role;
