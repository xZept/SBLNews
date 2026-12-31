# Phase 1 Data Model: Routine Checkup v2 Analytics & Persistence

**Feature**: `029-routine-checkup-analytics-and-persistence`  
**Date**: 2026-12-31

## Database Schema (`supabase/migrations/20261231010000_user_routines_and_audits.sql`)

### 1. `public.user_routines`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Routine identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Owner profile ID |
| `title` | `text` | `NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120)` | User-editable split name |
| `source_mode` | `text` | `NOT NULL CHECK (source_mode IN ('paste', 'quick-form'))` | Origin mode |
| `raw_text` | `text` | `NOT NULL DEFAULT '' CHECK (char_length(raw_text) <= 8000)` | Pasted text or `''` for quick-form |
| `parsed_draft` | `jsonb` | `NULL` | `ParsedSplitDraft` JSON (`NULL` allowed for quick-form) |
| `v2_draft` | `jsonb` | `NULL` | Deterministic or AI-rewritten v2 `ParsedSplitDraft` |
| `weekly_frequency` | `int` | `NULL CHECK (weekly_frequency IS NULL OR weekly_frequency BETWEEN 1 AND 7)` | Days/week |
| `experience_level` | `text` | `NOT NULL DEFAULT 'intermediate' CHECK (experience_level IN ('beginner', 'intermediate'))` | Analytics threshold tier |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Auto-updated via trigger |

- **Indexes**:
  - `idx_user_routines_user_updated` ON `(user_id, updated_at DESC, id DESC)`
- **Triggers**:
  - `trg_user_routines_updated_at`: `BEFORE UPDATE` sets `NEW.updated_at = now()`.
  - `trg_enforce_user_routines_limit`: `BEFORE INSERT` acquires `pg_advisory_xact_lock(hashtext('user_routines_' || NEW.user_id::text))`, counts rows for `NEW.user_id`, and raises `SQLSTATE 'P0001'` if count `>= 10`.
- **RLS**: `ENABLE ROW LEVEL SECURITY`; `REVOKE ALL FROM PUBLIC, anon, authenticated`; `GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated`; `GRANT ALL TO service_role`; policies enforce `(select auth.uid()) = user_id` for `SELECT`, `INSERT`, `UPDATE`, `DELETE`.

### 2. `public.routine_audits`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Audit snapshot ID |
| `routine_id` | `uuid` | `NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE` | Parent routine |
| `user_id` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Owner profile ID |
| `audit_kind` | `text` | `NOT NULL CHECK (audit_kind IN ('deterministic', 'ai', 'hybrid_v2'))` | Snapshot type |
| `readiness_score` | `int` | `NULL CHECK (readiness_score IS NULL OR readiness_score BETWEEN 0 AND 100)` | 0–100 score |
| `volume_analytics` | `jsonb` | `NULL` | `VolumeAnalyticsResult` snapshot |
| `audit_output` | `jsonb` | `NULL` | `RoutineCheckupOutput` snapshot |
| `citations` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(citations) = 'array')` | Supporting `AiCitationStudy[]` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Snapshot timestamp |

- **Indexes**:
  - `idx_routine_audits_routine_created` ON `(routine_id, created_at DESC)`
  - `idx_routine_audits_user_created` ON `(user_id, created_at DESC)`
- **RLS**: `ENABLE ROW LEVEL SECURITY`; `REVOKE ALL FROM PUBLIC, anon, authenticated`; `GRANT SELECT, INSERT, DELETE TO authenticated`; `GRANT ALL TO service_role`.
  - `SELECT` / `DELETE`: `(select auth.uid()) = user_id`.
  - `INSERT` `WITH CHECK`: `(select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.user_routines r WHERE r.id = routine_id AND r.user_id = (select auth.uid()))`.

## TypeScript Domain Models

### `VolumeAnalyticsResult` (`web/src/lib/routine-checkup/volume-analytics.ts`)
- `MuscleVolumeSummary`: `{ muscleGroup, weeklyDirectSets, sessionsPerWeek, maxSetsInSingleSession, status, junkSessionDayLabels }`
- `AntagonistRatioSummary`: `{ id, label, leftLabel, leftSets, rightLabel, rightSets, ratio, status, guidance }`
- `VolumeAnalyticsResult`: `{ experienceLevel, totalWeeklyDirectSets, unmappedOrFullBodySets, muscleBreakdown, antagonistRatios, junkVolumeFlags, missingMajorMuscles, missingAccessoryMuscles, unspecifiedRirExerciseCount }`

### `V2GenerationResult` (`web/src/lib/routine-checkup/v2-generator.ts`)
- `V2Adjustment`: `{ kind: "cap-session" | "cap-weekly" | "redistribute" | "add-missing-muscle", muscleGroup, message, dayLabel? }`
- `V2GenerationResult`: `{ v2Draft: ParsedSplitDraft, adjustments: V2Adjustment[] }`

### `GuestSavedRoutine` (`web/src/lib/routine-checkup/guest-routines.ts`)
- Storage key: `"sbl_saved_routines"`
- Cap: `MAX_GUEST_ROUTINES = 3`
- Fields: `{ id, title, sourceMode, rawText, parsedDraft, v2Draft, weeklyFrequency, experienceLevel, lastAudit, citations, createdAt, updatedAt }`
