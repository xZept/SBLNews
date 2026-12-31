# Phase 0 Research: Routine Checkup v2 — Analytics, Hybrid v2, Exports & Persistence

**Feature**: `029-routine-checkup-analytics-and-persistence`  
**Date**: 2026-12-31

## Technical Decisions & Rationale

### 1. Direct-Sets-Only Volume Counting vs. Fractional Synergist Attribution
- **Decision**: Count **100% direct sets only** per exercise's assigned `CanonicalMuscleGroup`; track `Full Body` and `Other / Unclassified` separately in `unmappedOrFullBodySets` without fractional distribution.
- **Rationale**: Fractional counting (e.g., assigning 0.5 sets of triceps to bench press) varies wildly across studies and confuses lifters comparing against practical gym-floor set targets (`6–12` beginner, `10–20` intermediate). Direct-sets-only is transparent, deterministic, matches user edits in `ConfirmSplitPanel`, and avoids misattributing compound movements like deadlifts.
- **Alternatives Considered**: 0.5x synergist weights; rejected because it hides actual exercise edits and conflicts with per-exercise muscle group overrides.

### 2. Horizontal Push vs. Horizontal Pull Ratio Classifier
- **Decision**: Use a deterministic regex classifier over `Chest` exercises (matching horizontal pressing/fly movements such as bench press, push-ups, pec deck, chest press, flyes — excluding dips unless horizontal chest press) vs. `Back` horizontal rows (barbell/dumbbell/cable/seated/chest-supported/t-bar/pendlay/meadows/seal/inverted rows, face pulls — excluding vertical pulldowns/pull-ups/chin-ups/shrugs).
- **Rationale**: Lifters frequently over-index on horizontal pressing while relying solely on vertical pulling (pulldowns), skewing scapular/shoulder balance even when overall `Push : Pull` looks acceptable.

### 3. Hybrid v2 Split Generation (Deterministic First + Optional AI Rewrite)
- **Decision**: Compute `generateDeterministicV2Split(draft, analytics)` synchronously on the client/server with zero LLM calls, and add an opt-in `includeRewrite: boolean` (default `false`) flag to `/api/routine-checkup`.
- **Rationale**: Preserves the `$0/month` free-tier AI quota for lifters who want quick volume balancing, while offering 1-click AI rewrites within the existing 3-tier failover and `< 7,900`-char `ai_search_cache` constraint. Including `rewrite=1|0` in `normalizeRoutineCheckupCacheKey` prevents cached non-rewrite responses from satisfying `includeRewrite: true` requests.

### 4. Workout App CSV Exports & Tracked.gg Exclusion
- **Decision**: Implement `exportToHevyCsv`, `exportToStrongCsv`, `exportToGenericCsv`, and `exportRoutineMarkdown` (with quick-form fallback when `parsed_draft` is `null`). Cleanly skip **Tracked.gg** and document the omission in the UI and spec.
- **Rationale**: Hevy and Strong have well-established tabular workout log CSV column layouts (`title,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe` and `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE`), whereas Tracked.gg lacks a documented open routine/workout CSV import schema. Guessing an undocumented CSV format would produce broken imports.
- **Formula Safety**: Escape CSV fields with RFC 4180 quoting and prefix spreadsheet-formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) when needed so exported CSVs remain safe in Excel/Sheets.

### 5. Persistence via Server Actions + Advisory-Locked 10-Split Cap (No 4th Route Handler)
- **Decision**: Persist signed-in routines and audit snapshots in `public.user_routines` and `public.routine_audits` using Next.js Server Actions (`"use server"` in `web/src/lib/actions/routines.ts`) and read helpers (`web/src/lib/queries/routines.ts`), preserving Constitution Principle V's limit of 3 internal Route Handlers.
- **Concurrency Safety**: Use `pg_advisory_xact_lock(hashtext('user_routines_' || NEW.user_id::text))` inside the `BEFORE INSERT` trigger `enforce_user_routines_limit` so concurrent inserts for the same user cannot race past the 10-split ceiling.
- **Quick-Form Support**: Allow `source_mode = 'quick-form'` rows with `parsed_draft IS NULL` and `raw_text = ''` so users can save quick-form audits cleanly.

### 6. Guest Persistence, Auto-Merge Lock & Overflow Preservation
- **Decision**: Store up to 3 guest splits in `localStorage` under `"sbl_saved_routines"`. On sign-in, `AccountProfileProvider` guards `syncGuestRoutinesAction` with a module/ref in-flight lock so simultaneous mount + `SIGNED_IN` events never double-sync. Import up to `10 - existingCount` deduplicated splits (`title + normalized rawText`) and delete **only** the synced IDs from `localStorage`, retaining any overflow splits locally.
- **SSR / Test Safety**: Export `useOptionalAccountProfile()` returning `null` when rendered outside `AccountProfileProvider` so `renderToStaticMarkup(<RoutineCheckupClient />)` in unit tests and static pre-rendering never throw. Hydrate cloud routines strictly client-side after mount so ISR routes (`/`, `/routine-checkup`) never call `cookies()`.
