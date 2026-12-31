# Feature Specification: Routine Checkup v2 — Volume Analytics, Hybrid Split Generation, Exports & Persistence

**Feature Branch**: `029-routine-checkup-analytics-and-persistence`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Milestone M3 (`029-routine-checkup-analytics-and-persistence`) in SBL News Master Specification (`SPEC.md` Section 3 R3) under Constitution `v2.5.0`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inspect Deterministic Direct-Sets-Only Weekly Volume & Antagonist Balance (Priority: P1)

A lifter pastes or edits their weekly workout split in Routine Checkup and immediately sees an accurate, zero-LLM breakdown of weekly direct working sets per muscle group, single-session junk-volume warnings, missing muscle groups, and antagonist balance ratios before spending any AI quota.

**Why this priority**: Lifters need instant, trustworthy volume math that matches evidence-based hypertrophy guidelines (never double-counting indirect/synergist work) so they can spot overstuffed sessions (`>8` or `>=11` sets) or neglected muscles immediately.

**Independent Test**: Paste a Push/Pull/Legs or 1-day Full Body split into the pre-parser and confirm that `computeVolumeAnalytics` counts 100% direct sets only, scales 1-day templates by `weeklyFrequency`, flags `>8` session sets / `>=11` junk-risk / `>20` weekly sets, computes Push:Pull, Horizontal Push:Horizontal Pull, Quads:Hamstrings, and Biceps:Triceps ratios, and tracks `Full Body` / `Other / Unclassified` separately without fractional redistribution.

**Acceptance Scenarios**:

1. **Given** a parsed split with `Bench Press 4x8` (Chest) and `Barbell Row 4x10` (Back), **When** volume analytics are computed, **Then** Chest receives 4 direct sets, Triceps and Shoulders receive 0 indirect sets from Bench Press, and Biceps receives 0 indirect sets from Barbell Row.
2. **Given** a 1-day template (`days.length === 1`) with `weeklyFrequency = 3` and 4 sets of Squats (Quads), **When** weekly volume is computed, **Then** Quads reports `weeklyDirectSets = 12`, `sessionsPerWeek = 3`, and `maxSetsInSingleSession = 4`.
3. **Given** a session with 9 Chest sets on Push Day and another session with 11 Quads sets on Leg Day, **When** analytics run, **Then** Chest is flagged as `high` (`>8` session warning) and Quads is flagged as `junk-risk` (`>=11` session alert) with their respective `junkSessionDayLabels`.
4. **Given** a split containing `Deadlift` (`Full Body`) or an unclassified movement (`Other / Unclassified`), **When** analytics run, **Then** those sets accumulate in `unmappedOrFullBodySets` and are NOT distributed fractionally across anatomical muscle groups.

---

### User Story 2 - Generate Hybrid v2 Split Adjustments & Export to Workout Apps (Priority: P1)

After reviewing their volume analytics and audit, a lifter generates a deterministic v2 split that caps excessive session/weekly volume, redistributes trimmed sets where appropriate, and fills missing major muscles—optionally requesting a 1-click AI rewrite—and exports the v1 or v2 split to Hevy CSV, Strong CSV, Generic CSV, or Markdown.

**Why this priority**: Turning diagnostic warnings into a concrete, export-ready v2 routine gives lifters immediate gym-floor utility without forcing AI calls for routine math.

**Independent Test**: Run `generateDeterministicV2Split` on an over-volumed split missing Hamstrings; verify session caps (`>8` -> `8`), weekly caps (`>20` -> `20`), safe redistribution (`<4` sets on another day & weekly `<=16`), and concrete exercise additions (`2-3 sets @ 1-2 RIR`). Export to Hevy CSV, Strong CSV, Generic CSV, and Markdown and verify headers, row counts, and quick-form fallback.

**Acceptance Scenarios**:

1. **Given** a split with 10 Chest sets on Day 1 and 2 Chest sets on Day 2 (`weekly = 12`), **When** `generateDeterministicV2Split` runs, **Then** Day 1 is capped to 8 sets and up to 2 trimmed sets are redistributed to Day 2 because Day 2 had `<4` sets and total weekly stays `<=16`.
2. **Given** a multi-day split (`days.length >= 2`) missing `Hamstrings`, **When** `generateDeterministicV2Split` runs, **Then** a concrete Hamstrings exercise (`2-3 sets @ 1-2 RIR`) is added along with an explanatory `V2Adjustment`.
3. **Given** the user toggles `includeRewrite: true` when running `/api/routine-checkup`, **When** the route handler checks cache and calls the LLM failover chain, **Then** the cache key isolates `includeRewrite=true` from `includeRewrite=false` and the optional bounded `rewrittenSplit` keeps total serialized JSON under `7,900` characters.
4. **Given** a parsed split (or a quick-form saved split with `parsed_draft = null`), **When** the lifter exports, **Then** Hevy/Strong/Generic CSV exporters emit valid escaped CSVs with exact target app headers (or prompt clearly when no parsed exercises exist), Markdown export works for both pasted and quick-form splits, and UI notes that Tracked.gg is intentionally omitted because it lacks a documented open CSV import schema.

---

### User Story 3 - Save Routines Locally as Guest (Max 3) and Sync to Cloud Account (Max 10) (Priority: P1)

A guest lifter saves up to 3 workout splits and audit snapshots in browser `localStorage`; when they sign in via OAuth, their saved routines automatically merge into their cloud account (up to the 10-split server cap) without duplicates or silent data loss, and they can load, rename, delete, and revisit past splits from any device.

**Why this priority**: Persistence transforms Routine Checkup from a single-use calculator into a recurring training workspace while keeping guest onboarding frictionless (`0` auth wall).

**Independent Test**: Save 3 splits in guest `localStorage` (`"sbl_saved_routines"`), enforce the 3-split guest limit, sign in with an account that already has 8 cloud routines, verify `syncGuestRoutinesAction` deduplicates and imports at most 2 splits while leaving the unsynced 3rd split in `localStorage` (not deleted), and verify SQL trigger + RLS enforce `<= 10` splits/user and strict `auth.uid()` ownership.

**Acceptance Scenarios**:

1. **Given** an unauthenticated guest saves splits in the browser, **When** they save a 4th split while 3 are stored in `"sbl_saved_routines"`, **Then** guest storage refuses the 4th split with a clear sign-in prompt (`max 3` guest splits, `10` when signed in).
2. **Given** a signed-in user already has 9 cloud routines and 2 distinct guest routines in `localStorage`, **When** `AccountProfileProvider` runs its sign-in auto-merge behind an in-flight lock, **Then** exactly 1 new routine is synced to `public.user_routines`, only that synced routine is removed from `localStorage`, and the 1 remaining overflow routine stays safely in `localStorage`.
3. **Given** concurrent insert attempts to `public.user_routines` for the same user, **When** the `BEFORE INSERT` trigger `enforce_user_routines_limit` executes, **Then** `pg_advisory_xact_lock` serializes per-user inserts and rejects the 11th row with SQLSTATE `P0001`.
4. **Given** a `quick-form` routine saved with `parsed_draft = null` and `raw_text = ''`, **When** loaded into Routine Checkup or exported to Markdown, **Then** `VolumeAnalyticsPanel` displays a clear quick-form message instead of crashing and Markdown export still produces a valid summary.

---

### Edge Cases

- **Concurrent sign-in events**: `AccountProfileProvider` runs `refreshAccountProfile` on mount and on `SIGNED_IN` auth events; an in-flight/dedup ref lock prevents duplicate guest-to-cloud routine syncs.
- **Standalone SSR / static markup tests**: Components using `useOptionalAccountProfile()` render cleanly outside `<AccountProfileProvider>` without throwing context errors.
- **Single-`<h1>` invariant on `/`**: `RoutineCheckupClient` uses `<h2>` and `<h3>` headings only so `/` retains a single `<h1>` (`SBL NEWS`), while `/routine-checkup` provides its own page `<h1>`.
- **CSV formula injection**: Cell values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are safely quoted/escaped or neutralized so spreadsheet imports remain safe.
- **`routine_audits` cross-user insertion**: RLS `INSERT` policy checks both `(select auth.uid()) = user_id` AND that the referenced `routine_id` belongs to `(select auth.uid())`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST compute weekly volume analytics strictly using **100% direct working sets** per exercise's assigned `CanonicalMuscleGroup` (zero synergist/indirect fractional counting).
- **FR-002**: System MUST track `Full Body` and `Other / Unclassified` sets separately in `unmappedOrFullBodySets` without distributing them across anatomical muscles.
- **FR-003**: System MUST scale 1-day templates (`days.length === 1 && weeklyFrequency > 1`) by `weeklyFrequency` when computing `weeklyDirectSets` and `sessionsPerWeek`, keeping `maxSetsInSingleSession` per single session.
- **FR-004**: System MUST classify per-muscle status (`missing` | `low` | `optimal` | `high` | `junk-risk`), flag `>8` session sets (`>=11` junk-risk) with `junkSessionDayLabels`, flag `>20` weekly sets, compute the 4 antagonist ratios (`push-pull`, `horizontal-push-pull`, `quad-hamstring`, `bicep-tricep`), and report `missingMajorMuscles`, `missingAccessoryMuscles`, and `unspecifiedRirExerciseCount`.
- **FR-005**: System MUST provide `generateDeterministicV2Split(draft, analytics)` capping session sets `>8` to `8`, weekly sets `>20` to `20`, redistributing trimmed sets only when another day has `<4` sets for that muscle and weekly stays `<=16`, and adding concrete exercises (`2-3 sets @ 1-2 RIR`) for `missingMajorMuscles` when `days.length >= 2`.
- **FR-006**: `/api/routine-checkup` MUST support optional `includeRewrite: boolean` (default `false`), encode `includeRewrite` in `normalizeRoutineCheckupCacheKey`, and bound optional `rewrittenSplit` (max 7 days, max 10 exercises/day) so serialized output stays `< 7,900` chars.
- **FR-007**: Database migration MUST create `public.user_routines` (supporting `source_mode = 'quick-form'` with `parsed_draft IS NULL`, `raw_text = ''`, and transactional `enforce_user_routines_limit` max-10 trigger) and `public.routine_audits` with strict `(select auth.uid()) = user_id` RLS and zero `anon` access.
- **FR-008**: Saved routine mutations MUST use Next.js Server Actions (`"use server"`) with Zod validation and explicit column projections (zero `SELECT *`, zero new API Route Handlers).
- **FR-009**: Guest routines MUST persist in `localStorage` under `"sbl_saved_routines"` capped at 3 splits, and `AccountProfileProvider` MUST auto-merge up to `10 - existingCount` deduplicated splits on sign-in while preserving overflow splits in `localStorage`.
- **FR-010**: System MUST export parsed splits to Hevy CSV, Strong CSV, Generic CSV, and Markdown (with quick-form fallback), cleanly omitting Tracked.gg with an explicit UI/spec note.
- **FR-011**: UI components MUST adhere to Constitution Principle III Neo-Brutalist Sky Blue tokens (zero purple/indigo, zero `lucide-react`, inline `<2 KB` SVGs only, `<h2>`/`<h3>` inside `RoutineCheckupClient`) and render safely outside `AccountProfileProvider` via `useOptionalAccountProfile()`.

### Key Entities *(include if feature involves data)*

- **`UserRoutine` (`public.user_routines`)**: User-owned saved split (`id`, `user_id`, `title`, `source_mode`, `raw_text`, `parsed_draft`, `v2_draft`, `weekly_frequency`, `experience_level`, `created_at`, `updated_at`), capped at 10 rows per user.
- **`RoutineAudit` (`public.routine_audits`)**: Saved audit snapshot linked to a `UserRoutine` (`id`, `routine_id`, `user_id`, `audit_kind`, `readiness_score`, `volume_analytics`, `audit_output`, `citations`, `created_at`).
- **`GuestSavedRoutine`**: Browser `localStorage` entry (`id`, `title`, `sourceMode`, `rawText`, `parsedDraft`, `v2Draft`, `weeklyFrequency`, `experienceLevel`, `lastAudit`, `createdAt`, `updatedAt`), capped at 3 entries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of direct-set volume, 1-day template scaling, junk-volume threshold (`>8`, `>=11`, `>20`), and antagonist ratio calculations are deterministic, zero-LLM, and verified by automated unit tests.
- **SC-002**: `generateDeterministicV2Split` deterministically eliminates `>8` session sets and `>20` weekly sets and fills `missingMajorMuscles` on multi-day splits without ever calling an external API.
- **SC-003**: Serialized `/api/routine-checkup` output with `includeRewrite: true` remains `< 7,900` characters and never collides in cache with `includeRewrite: false`.
- **SC-004**: Guest storage caps at 3 splits, signed-in storage caps at 10 splits (enforced by advisory-locked DB trigger + server action), and sign-in auto-merge preserves overflow splits in `localStorage`.
- **SC-005**: Typecheck (`tsc --noEmit`) and all routine-checkup Vitest suites (`routine-checkup.test.ts`, `routine-analytics.test.ts`, `routine-persistence.test.ts`, `routine-preparser.test.ts`) pass with exit code `0`.
