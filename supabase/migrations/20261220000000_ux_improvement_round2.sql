-- 20261220000000_ux_improvement_round2.sql
-- User & Admin UX Improvements (Round 2):
-- 1. Atomic SECURITY INVOKER RPCs keeping public.curated_channels and public.creators synchronized.
-- 2. Standardize all 19 existing public.guidelines display names (immutable slugs) to concise US-English noun phrases.
-- 3. Insert 6 new SBL-principle / split training variables (25 active total, ordered 1..25).

-- ============================================================================
-- 1. Atomic Curated Channel Sync RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_curated_channel_sync(
  p_channel_id text,
  p_display_name text,
  p_handle text,
  p_creator_slug text,
  p_is_active boolean DEFAULT true
)
RETURNS TABLE (
  channel_id text,
  display_name text,
  handle text,
  creator_slug text,
  is_active boolean,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_channel_id text := btrim(p_channel_id);
  v_display_name text := btrim(p_display_name);
  v_handle text := btrim(p_handle);
  v_slug text := lower(btrim(p_creator_slug));
  v_is_active boolean := COALESCE(p_is_active, true);
  v_now timestamptz := now();
  v_suffix text;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Administrator privileges required'
      USING ERRCODE = '42501';
  END IF;

  IF v_channel_id IS NULL OR v_channel_id !~ '^UC[A-Za-z0-9_-]{22}$' THEN
    RAISE EXCEPTION 'Invalid YouTube channel ID format (expected UC followed by 22 characters)'
      USING ERRCODE = '22023';
  END IF;

  IF v_display_name IS NULL OR char_length(v_display_name) < 1 OR char_length(v_display_name) > 120 THEN
    RAISE EXCEPTION 'Display name must be between 1 and 120 characters'
      USING ERRCODE = '22023';
  END IF;

  IF v_handle IS NULL OR v_handle !~ '^@[A-Za-z0-9._-]{1,100}$' THEN
    RAISE EXCEPTION 'Handle must start with @ and contain 1 to 100 allowed characters'
      USING ERRCODE = '22023';
  END IF;

  IF v_slug IS NULL OR v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Invalid creator slug format'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.curated_channels cc WHERE cc.channel_id = v_channel_id)
     OR EXISTS (SELECT 1 FROM public.creators cr WHERE cr.youtube_channel_id = v_channel_id) THEN
    RAISE EXCEPTION 'Channel ID already exists'
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.creators cr
    WHERE cr.platform = 'youtube' AND lower(cr.handle) = lower(v_handle)
  ) THEN
    RAISE EXCEPTION 'Channel handle already exists'
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (SELECT 1 FROM public.creators cr WHERE cr.creator_slug = v_slug) THEN
    v_suffix := lower(regexp_replace(right(v_channel_id, 6), '[^a-zA-Z0-9]', '', 'g'));
    IF v_suffix = '' THEN
      v_suffix := 'ch';
    END IF;
    v_slug := v_slug || '-' || v_suffix;
  END IF;

  INSERT INTO public.curated_channels (
    channel_id,
    display_name,
    is_active,
    created_at,
    updated_at
  ) VALUES (
    v_channel_id,
    v_display_name,
    v_is_active,
    v_now,
    v_now
  );

  INSERT INTO public.creators (
    creator_slug,
    display_name,
    platform,
    handle,
    youtube_channel_id,
    is_active,
    created_at,
    updated_at
  ) VALUES (
    v_slug,
    v_display_name,
    'youtube',
    v_handle,
    v_channel_id,
    v_is_active,
    v_now,
    v_now
  );

  RETURN QUERY
  SELECT
    v_channel_id,
    v_display_name,
    v_handle,
    v_slug,
    v_is_active,
    v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.create_curated_channel_sync(text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_curated_channel_sync(text, text, text, text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.update_curated_channel_sync(
  p_channel_id text,
  p_display_name text,
  p_handle text DEFAULT NULL,
  p_is_active boolean DEFAULT NULL
)
RETURNS TABLE (
  channel_id text,
  display_name text,
  handle text,
  creator_slug text,
  is_active boolean,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_channel_id text := btrim(p_channel_id);
  v_display_name text := btrim(p_display_name);
  v_handle_in text := CASE WHEN p_handle IS NULL THEN NULL ELSE btrim(p_handle) END;
  v_now timestamptz := now();
  v_resolved_active boolean;
  v_resolved_handle text;
  v_resolved_slug text;
  v_existing_creator_id uuid;
  v_suffix text;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Administrator privileges required'
      USING ERRCODE = '42501';
  END IF;

  IF v_channel_id IS NULL OR v_channel_id !~ '^UC[A-Za-z0-9_-]{22}$' THEN
    RAISE EXCEPTION 'Invalid YouTube channel ID format'
      USING ERRCODE = '22023';
  END IF;

  IF v_display_name IS NULL OR char_length(v_display_name) < 1 OR char_length(v_display_name) > 120 THEN
    RAISE EXCEPTION 'Display name must be between 1 and 120 characters'
      USING ERRCODE = '22023';
  END IF;

  IF v_handle_in IS NOT NULL AND v_handle_in !~ '^@[A-Za-z0-9._-]{1,100}$' THEN
    RAISE EXCEPTION 'Handle must start with @ and contain 1 to 100 allowed characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.curated_channels cc
  SET
    display_name = v_display_name,
    is_active = COALESCE(p_is_active, cc.is_active),
    updated_at = v_now
  WHERE cc.channel_id = v_channel_id
  RETURNING cc.is_active INTO v_resolved_active;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Curated channel not found: %', v_channel_id
      USING ERRCODE = 'P0002';
  END IF;

  SELECT cr.id, cr.handle, cr.creator_slug
    INTO v_existing_creator_id, v_resolved_handle, v_resolved_slug
  FROM public.creators cr
  WHERE cr.youtube_channel_id = v_channel_id
  LIMIT 1;

  IF v_handle_in IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.platform = 'youtube'
        AND lower(cr.handle) = lower(v_handle_in)
        AND cr.youtube_channel_id <> v_channel_id
    ) THEN
      RAISE EXCEPTION 'Channel handle already exists'
        USING ERRCODE = '23505';
    END IF;
    v_resolved_handle := v_handle_in;
  END IF;

  IF v_existing_creator_id IS NOT NULL THEN
    UPDATE public.creators cr
    SET
      display_name = v_display_name,
      handle = COALESCE(v_handle_in, cr.handle),
      is_active = v_resolved_active,
      updated_at = v_now
    WHERE cr.id = v_existing_creator_id
    RETURNING cr.handle, cr.creator_slug
      INTO v_resolved_handle, v_resolved_slug;
  ELSE
    v_suffix := lower(regexp_replace(right(v_channel_id, 8), '[^a-zA-Z0-9]', '', 'g'));
    IF v_suffix = '' THEN
      v_suffix := 'ch';
    END IF;
    v_resolved_handle := COALESCE(v_handle_in, '@channel_' || v_suffix);
    v_resolved_slug := trim(both '-' FROM lower(regexp_replace(v_display_name, '[^a-zA-Z0-9]+', '-', 'g')));
    IF v_resolved_slug = '' THEN
      v_resolved_slug := 'creator-' || v_suffix;
    END IF;
    IF EXISTS (SELECT 1 FROM public.creators cr WHERE cr.creator_slug = v_resolved_slug) THEN
      v_resolved_slug := v_resolved_slug || '-' || v_suffix;
    END IF;

    INSERT INTO public.creators (
      creator_slug,
      display_name,
      platform,
      handle,
      youtube_channel_id,
      is_active,
      created_at,
      updated_at
    ) VALUES (
      v_resolved_slug,
      v_display_name,
      'youtube',
      v_resolved_handle,
      v_channel_id,
      v_resolved_active,
      v_now,
      v_now
    );
  END IF;

  RETURN QUERY
  SELECT
    v_channel_id,
    v_display_name,
    v_resolved_handle,
    v_resolved_slug,
    v_resolved_active,
    v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.update_curated_channel_sync(text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_curated_channel_sync(text, text, text, boolean) TO authenticated, service_role;

-- ============================================================================
-- 2. Standardize All 19 Existing public.guidelines Rows (Immutable Slugs)
-- ============================================================================

UPDATE public.guidelines SET variable_name = 'Weekly Training Days', display_order = 1, updated_at = now()
WHERE slug = 'training-days-per-week';

UPDATE public.guidelines SET variable_name = 'Training Split Selection', display_order = 2, updated_at = now()
WHERE slug = 'best-training-split';

UPDATE public.guidelines SET variable_name = 'Muscle Training Frequency', display_order = 3, updated_at = now()
WHERE slug = 'optimal-training-frequency';

UPDATE public.guidelines SET variable_name = 'Individualized Training Frequency', display_order = 4, updated_at = now()
WHERE slug = 'adjusting-frequency-experienced';

UPDATE public.guidelines SET variable_name = 'Sets per Session', display_order = 5, updated_at = now()
WHERE slug = 'sets-per-session';

UPDATE public.guidelines SET variable_name = 'Training Volume and Experience', display_order = 6, updated_at = now()
WHERE slug = 'training-volume-and-experience';

UPDATE public.guidelines SET variable_name = 'Exercise Order and Muscle Prioritization', display_order = 7, updated_at = now()
WHERE slug = 'exercise-order-muscle-prioritisation';

UPDATE public.guidelines SET variable_name = 'Maximalist vs. Minimalist Selection', display_order = 9, updated_at = now()
WHERE slug = 'maximalist-vs-minimalist-selection';

UPDATE public.guidelines SET variable_name = 'Exercise Selection Principles', display_order = 10, updated_at = now()
WHERE slug = 'principles-of-exercise-selection';

UPDATE public.guidelines SET variable_name = 'Hypertrophy Rep Ranges', display_order = 11, updated_at = now()
WHERE slug = 'optimal-rep-ranges-hypertrophy';

UPDATE public.guidelines SET variable_name = 'Training Intensity and RIR', display_order = 12, updated_at = now()
WHERE slug = 'training-intensity-and-rir';

UPDATE public.guidelines SET variable_name = 'Training to Failure', display_order = 13, updated_at = now()
WHERE slug = 'training-to-failure-long-term';

UPDATE public.guidelines SET variable_name = 'Intra-Session Fatigue Management', display_order = 14, updated_at = now()
WHERE slug = 'managing-intra-session-fatigue';

UPDATE public.guidelines SET variable_name = 'Session Duration', display_order = 15, updated_at = now()
WHERE slug = 'optimal-session-length';

UPDATE public.guidelines SET variable_name = 'Systemic Fatigue Management', display_order = 20, updated_at = now()
WHERE slug = 'managing-training-fatigue';

UPDATE public.guidelines SET variable_name = 'Pain, Injury, and Recovery', display_order = 21, updated_at = now()
WHERE slug = 'pain-injury-and-recovery';

UPDATE public.guidelines SET variable_name = 'Expected Rates of Progress', display_order = 22, updated_at = now()
WHERE slug = 'expected-rates-of-progress';

UPDATE public.guidelines SET variable_name = 'Nutrition & Energy Balance', display_order = 23, updated_at = now()
WHERE slug = 'nutrition-sleep-stress-management';

UPDATE public.guidelines SET variable_name = 'Supplementation', display_order = 25, updated_at = now()
WHERE slug = 'supplementation';

-- ============================================================================
-- 3. Insert 6 New SBL-Principle & Split Training Variables (Total: 25)
-- ============================================================================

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
  changelog,
  updated_at
)
VALUES
  (
    'periodization-training-blocks',
    'Program Design & Volume'::public.guideline_hub_type,
    'Periodization & Training Blocks',
    8,
    'B'::public.evidence_grade_type,
    'For hypertrophy, periodization primarily serves as a structured framework to manage fatigue, sustain adherence, and sequence emphasis blocks across training cycles rather than providing a unique direct growth stimulus when weekly volume and proximity to failure are equated.',
    'Organize training into 6-12 week blocks focused on consistent progression and targeted muscle-group emphasis. Deload or pivot when performance plateaus or connective-tissue fatigue accumulates rather than rotating exercises randomly.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Added canonical SBL variable for periodization and training block structure.","study_id":null}]'::jsonb,
    now()
  ),
  (
    'range-of-motion-lengthened-partials',
    'Execution, Selection & Intensity'::public.guideline_hub_type,
    'Range of Motion & Lengthened Partials',
    16,
    'B'::public.evidence_grade_type,
    'Training muscles through a full active range of motion—particularly emphasizing the lengthened (stretched) position—consistently matches or outperforms shortened-only partial ranges for hypertrophy across most major muscle groups.',
    'Prioritize full, controlled range of motion with tension at the bottom/stretched position of each lift. Use lengthened partials selectively at the end of a set or on stable isolation movements when joint comfort allows.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Added canonical SBL variable for range of motion and lengthened partials.","study_id":null}]'::jsonb,
    now()
  ),
  (
    'tempo-eccentric-control',
    'Execution, Selection & Intensity'::public.guideline_hub_type,
    'Tempo & Eccentric Control',
    17,
    'B'::public.evidence_grade_type,
    'A wide range of total repetition durations (roughly 2-8 seconds per rep) produces comparable hypertrophy when sets are taken close to failure. Controlling the eccentric phase improves standardization, target-muscle tension, and injury safety.',
    'Perform a controlled ~1.5-3 second eccentric lowering phase, avoid uncontrolled bouncing at the bottom, and drive the concentric phase with intent. Keep tempo consistent across sessions so load and rep progression stay measurable.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Added canonical SBL variable for tempo and eccentric control.","study_id":null}]'::jsonb,
    now()
  ),
  (
    'progressive-overload-methods',
    'Execution, Selection & Intensity'::public.guideline_hub_type,
    'Progressive Overload Methods',
    18,
    'A'::public.evidence_grade_type,
    'Progressive overload is the outcome of long-term strength and hypertrophy adaptation: as a muscle adapts, training demand must increase over time through added load, additional repetitions, or tighter execution under equivalent effort.',
    'Use double progression for most movements: work within a target rep range (e.g., 8-12 reps), add reps with identical form across sessions until you reach the top end, then increase load slightly and rebuild.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Added canonical SBL variable for progressive overload methods.","study_id":null}]'::jsonb,
    now()
  ),
  (
    'warm-up-ramp-up-sets',
    'Execution, Selection & Intensity'::public.guideline_hub_type,
    'Warm-Up & Ramp-Up Sets',
    19,
    'B'::public.evidence_grade_type,
    'Specific ramp-up sets progressively prepare joints, connective tissues, and neural recruitment patterns for heavy working sets without generating meaningful pre-fatigue that compromises working-set performance.',
    'Complete 2-4 brief, non-fatiguing ramp-up sets leading toward your working weight (e.g., 50% x 6-8, 70% x 3-4, 85-90% x 1-2) and rest 1-2 minutes before starting your first working set. Reserve lengthy mobility drills for specific restrictions.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Added canonical SBL variable for warm-up and ramp-up sets.","study_id":null}]'::jsonb,
    now()
  ),
  (
    'sleep-stress-management',
    'Recovery, Nutrition & Progress'::public.guideline_hub_type,
    'Sleep & Stress Management',
    24,
    'A'::public.evidence_grade_type,
    'Chronic sleep restriction and elevated psychosocial stress impair acute training performance, blunted anabolic signaling, and recovery capacity, directly limiting the productive training volume a lifter can tolerate and recover from.',
    'Target 7-9 hours of consistent sleep per night with a regular sleep-wake schedule. During periods of high life stress or poor sleep, trim junk volume and hold loads steady rather than forcing peak intensity.',
    '{}'::uuid[],
    '[]'::jsonb,
    '[{"updated_at":"2026-12-20T00:00:00Z","summary":"Split Sleep & Stress Management from Nutrition & Energy Balance into a dedicated canonical SBL variable.","study_id":null}]'::jsonb,
    now()
  )
ON CONFLICT (slug) DO NOTHING;

-- Ensure display_order stays aligned if any of the 6 rows already existed
UPDATE public.guidelines SET display_order = 8 WHERE slug = 'periodization-training-blocks';
UPDATE public.guidelines SET display_order = 16 WHERE slug = 'range-of-motion-lengthened-partials';
UPDATE public.guidelines SET display_order = 17 WHERE slug = 'tempo-eccentric-control';
UPDATE public.guidelines SET display_order = 18 WHERE slug = 'progressive-overload-methods';
UPDATE public.guidelines SET display_order = 19 WHERE slug = 'warm-up-ramp-up-sets';
UPDATE public.guidelines SET display_order = 24 WHERE slug = 'sleep-stress-management';
