---

description: "Task list for Checkup Formatting Normalization & Quick-Form Refresh"
---

# Tasks: Checkup Formatting Normalization & Quick-Form Refresh

**Input**: Design documents from `/specs/024-checkup-refresh-normalizer/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/routine-checkup-api.md`, `quickstart.md`

**Tests**: Included per Constitution Principle VI (deterministic Vitest coverage + Playwright MCP live-browser QA for `/web` UI changes).

**Organization**: Tasks are grouped by user story (`US1`, `US2`, `US3`) to enable independent implementation, verification, and MVP delivery.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`US1`, `US2`, `US3`) — omitted for Foundational and Polish phases
- Every task includes an exact repository-relative file path

---

## Phase 1: Foundational (Shared Prerequisite)

**Purpose**: Create the pure deterministic paste normalizer module shared by client UI, Zod validation, cache-key derivation, and prompt assembly.

- [X] T001 Create pure deterministic normalizer `normalizePastedRoutine(raw: string): string` in `web/src/lib/routine-checkup/normalizer.ts` implementing the 5-step pipeline: (1) convert `\r\n` and `\r` to `\n`, (2) replace `\u00A0` with `" "` and strip `\u200B`/`\uFEFF`, (3) per line trim `[ \t]`, drop separator-only lines matching `/^[\s\-=_*~─━═]{3,}$/`, normalize decorative leading bullets (`•●◦▪▸►‣⁃–—→⇒✓✔☑` or ASCII `*`, `+`, `-` followed by whitespace) to `- <text>` while dropping bare bullet-only lines, collapse internal `[ \t]+` to `" "`, and re-trim, (4) collapse `\n{3,}` to `\n\n`, and (5) trim outer whitespace; preserve all exercise names, sets/reps (`3x8-10`), weights, RPE/RIR cues, rest periods, numbered lists, superset labels, and inline slashes/dashes.

**Checkpoint**: `normalizePastedRoutine` is ready and idempotent (`0` network calls, `0` AI tokens).

---

## Phase 2: User Story 1 - Normalize Messy Pasted Workout Splits (Priority: P1) 🎯 MVP

**Goal**: Replace `"Load sample Upper/Lower split"` with a deterministic **`Normalize formatting`** button on the **Paste My Split** tab, automatically run the same normalization server-side before enforcing the `1,400`-character prompt budget and cache-key derivation, and recognize `forearm`, `forearms`, and `maintenance` as valid workout signals.

**Independent Test**: Paste a messy split containing repeated spaces, tabs, excessive blank lines, decorative bullets, and divider lines into **Paste My Split**. Verify **Normalize formatting** compacts in place, shows `"Formatted"`, disables once normalized, re-enables on edit, and matches direct submission without clicking first.

### Implementation for User Story 1

- [X] T002 [P] [US1] Update `PasteRoutineInputSchema` and `WORKOUT_SIGNAL_PATTERN` in `web/src/lib/routine-checkup/schema.ts`: enforce raw `max(2500)` on `routineText`, transform via `normalizePastedRoutine`, validate normalized `min(20, "Paste at least 20 characters describing your weekly workout split.")`, and add `forearms?` and `maintenance` to `WORKOUT_SIGNAL_PATTERN`.
- [X] T003 [P] [US1] Update paste branch of `normalizeRoutineCheckupCacheKey` in `web/src/lib/routine-checkup/cache-key.ts` to call `normalizePastedRoutine(input.routineText)` defensively before flattening whitespace and lowercasing for SHA-256 cache-key derivation (`"routine-checkup::paste::" + normalizedText`).
- [X] T004 [P] [US1] Update paste branches of `buildRoutineRetrievalQuery` and `formatUserRoutineBlock` in `web/src/lib/routine-checkup/prompt-builder.ts` to call `normalizePastedRoutine(input.routineText)` defensively prior to `.slice(0, 260)` (retrieval) and `.slice(0, 1400)` (`<user_routine>` prompt budget).
- [X] T005 [US1] Update the **Paste My Split** tab in `web/src/components/routine-checkup/routine-checkup-client.tsx` (depends on T001): remove `SAMPLE_PASTE_SPLIT` and the `"Load sample Upper/Lower split"` button; add a `Button` (`variant="secondary"`, `size="sm"`) labeled **`Normalize formatting`** disabled when `routineText.length === 0 || routineText === normalizePastedRoutine(routineText)`; update `routineText` in place on click and display a simple `role="status"` **`"Formatted"`** label only when text changed (cleared on any subsequent textarea edit); check `normalizePastedRoutine(routineText).length < 20` in the client submit guard.

### Tests for User Story 1

- [X] T006 [US1] Expand `web/tests/routine-checkup.test.ts` (depends on T001–T004) with unit tests covering: `normalizePastedRoutine` reducing messy fixture character count by `>= 20%` while preserving 100% of exercise names/sets/reps/weights/RPE/RIR, idempotency, whitespace/separator-only input clearing to `""`, messy vs. pre-normalized cache-key equivalence in `normalizeRoutineCheckupCacheKey`, `> 1,400`-raw-char messy paste fitting inside `<user_routine>` without losing late-week days in `formatUserRoutineBlock`, and `assessWorkoutTextSafety` accepting `"forearm"`, `"forearms"`, and `"maintenance"`.

**Checkpoint**: User Story 1 (MVP) is complete and independently verifiable.

---

## Phase 3: User Story 2 - Configure Updated 3-Step Quick Form Options (Priority: P2)

**Goal**: Refresh the **3-Step Quick Form** to 3 hypertrophy goals (`Maximalist Hypertrophy`, `Balanced Hypertrophy`, `Minimalist Hypertrophy`), `1–7` days/week (with `1` displayed as `1 day / week (maintenance)`), simplified `Legs` and expanded `Arms (Biceps, Triceps & Forearms)`, and Routine-Checkup-scoped `Beginner` / `Intermediate (3+ yrs. intelligent training)`, passing descriptive human-readable labels into retrieval and prompt context.

**Independent Test**: Submit every updated quick-form combination (especially `1 day / week (maintenance)`, `7 days / week`, each hypertrophy goal, `Legs`, `Arms (Biceps, Triceps & Forearms)`, `Beginner`, and `Intermediate (3+ yrs. intelligent training)`) and verify validation, cache-key derivation, and prompt/retrieval output accept all valid entries and reject legacy goals and out-of-range frequencies (`0`, `8`, `9`).

### Implementation for User Story 2

- [X] T007 [US2] Update quick-form Zod enums, constraints, and canonical label maps in `web/src/lib/routine-checkup/schema.ts`: set `RoutineGoalEnum` to `["maximalist-hypertrophy", "balanced-hypertrophy", "minimalist-hypertrophy"]`, expand `QuickFormRoutineInputSchema.daysPerWeek` to `z.coerce.number().int().min(1).max(7)`, keep `PriorityMuscleEnum` slugs (`balanced`, `chest`, `back`, `legs`, `shoulders`, `arms`) and `experienceLevel` (`beginner`, `intermediate`, default `"intermediate"`), and export `ROUTINE_GOAL_LABELS`, `PRIORITY_MUSCLE_LABELS` (`legs: "Legs"`, `arms: "Arms (Biceps, Triceps & Forearms)"`), `EXPERIENCE_LEVEL_LABELS` (`beginner: "Beginner"`, `intermediate: "Intermediate (3+ yrs. intelligent training)"`), and `formatDaysPerWeekLabel(days)`.
- [X] T008 [US2] Update quick-form branches of `buildRoutineRetrievalQuery` and `formatUserRoutineBlock` in `web/src/lib/routine-checkup/prompt-builder.ts` (depends on T007): emit descriptive labels from `ROUTINE_GOAL_LABELS`, `formatDaysPerWeekLabel`, `PRIORITY_MUSCLE_LABELS`, and `EXPERIENCE_LEVEL_LABELS` in `<user_routine>`; in retrieval query include goal label, `"maintenance"` when `daysPerWeek === 1`, and `"arms biceps triceps forearms"` when `priorityMuscle === "arms"`.
- [X] T009 [US2] Update the **3-Step Quick Form** in `web/src/components/routine-checkup/routine-checkup-client.tsx` (depends on T007): change default `goal` state to `"balanced-hypertrophy"`, render Primary Goal `<option>` items from `ROUTINE_GOAL_LABELS`, render Days / Week options for `[1, 2, 3, 4, 5, 6, 7]` using `formatDaysPerWeekLabel(d)`, render Priority Muscle options from `PRIORITY_MUSCLE_LABELS`, and render Experience Level options from `EXPERIENCE_LEVEL_LABELS`.

### Tests for User Story 2

- [X] T010 [US2] Expand `web/tests/routine-checkup.test.ts` (depends on T007–T009) to verify: `RoutineCheckupRequestSchema` accepts all 3 new hypertrophy goals, `daysPerWeek` `1..7`, `legs`, `arms`, `beginner`, and `intermediate`; rejects removed legacy goals (`hypertrophy`, `strength`, `recomp`, `time-efficient`) and out-of-range frequencies (`0`, `8`, `9`); `buildRoutineRetrievalQuery` includes `"maintenance"` for `1` day/week and `"forearms"` for `arms`; `formatUserRoutineBlock` emits `1 day / week (maintenance)`, `Arms (Biceps, Triceps & Forearms)`, `Legs`, `Beginner`, and `Intermediate (3+ yrs. intelligent training)`; and `RoutineCheckupClient` static render contains `Normalize formatting` (not `Load sample Upper/Lower split`).

**Checkpoint**: User Stories 1 and 2 are both complete and independently testable.

---

## Phase 4: User Story 3 - Preserve Cross-App Study-Cohort Terminology & Existing Guardrails (Priority: P3)

**Goal**: Confirm `Intermediate+` / `Trained Population` labels remain unchanged outside `/routine-checkup` and that existing Keep / Tweak / Cut, citation grounding, quota/refund, and Neo-Brutalist Sky Blue guardrails remain intact.

**Independent Test**: Run non-checkup test suites (`filter-bar.test.ts`, `study-badges.test.ts`) and verify `/` and `/search` retain `Intermediate+` / `Trained Population` labels while `/routine-checkup` passes full static checks.

- [X] T011 [P] [US3] Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` from `web/` to verify zero TypeScript errors, zero ESLint errors, passing `routine-checkup.test.ts`, `filter-bar.test.ts`, and `study-badges.test.ts`, and a clean production build.

**Checkpoint**: All automated static, unit, and regression gates pass.

---

## Phase 5: Polish & Cross-Cutting Verification

**Purpose**: Live browser verification via Playwright MCP (`playwright`) per Constitution Principle VI and `quickstart.md`.

- [X] T012 Verify `/routine-checkup`, `/`, and `/search` live via Playwright MCP (`playwright`) against local dev server (`npm run dev` in `web/`): confirm `"Load sample Upper/Lower split"` is gone, test **`Normalize formatting`** enable/disable/`"Formatted"`/re-enable flow on the Paste tab, inspect all updated **3-Step Quick Form** options, confirm `Intermediate+` / `Trained Population` remain unchanged on `/` and `/search`, and audit zero horizontal overflow, clean contrast, and zero console/hydration errors across `390x844`, `768x1024`, and `1440x900` viewports in both Dark (`#070A12`) and Light (`[data-theme="light"]`) themes plus Gym-Floor and Nerd modes.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Foundational — T001)**: No dependencies — start immediately.
- **Phase 2 (US1 — T002–T006)**: Depends on T001. `T002`, `T003`, `T004` can run in parallel; `T005` touches `routine-checkup-client.tsx` (depends on T001); `T006` verifies US1.
- **Phase 3 (US2 — T007–T010)**: `T007`, `T008`, `T009` touch the same files as US1 (`schema.ts`, `prompt-builder.ts`, `routine-checkup-client.tsx`) so run sequentially after Phase 2 to avoid merge conflicts.
- **Phase 4 (US3 — T011)**: Depends on Phases 2 and 3.
- **Phase 5 (Polish — T012)**: Depends on T011.

### Parallel Opportunities

- After `T001` completes, `T002`, `T003`, and `T004` modify separate files (`schema.ts`, `cache-key.ts`, `prompt-builder.ts`) and can execute in parallel.

### Suggested MVP Scope

- Complete **Phase 1 (T001)** + **Phase 2 (T002–T006)** to ship the deterministic paste normalizer (**US1**) independently.
