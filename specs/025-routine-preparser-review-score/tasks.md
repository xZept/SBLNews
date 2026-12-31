# Tasks: Workout Split Pre-Parser, Confirmation Step, Clean-Data Guidance & Criteria Score

**Input**: Design documents from `/specs/025-routine-preparser-review-score/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/preparser-and-api.md`, `quickstart.md`

**Tests**: Automated Vitest unit tests are included because Constitution Principle VI and `spec.md` SC-001/SC-006/SC-007 explicitly require deterministic fixture coverage for messy exports, compaction, scoring, and cache equivalence.

**Organization**: Tasks are grouped by user story in priority order (`US1` P1 → `US2` P1 → `US3` P2 → `US4` P2) so each story can be built and verified independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`)
- All file paths are repository-relative under `/web`

---

## Phase 1: Setup & Foundational Domain Modules

**Purpose**: Create the shared deterministic types, finite heuristic muscle map, readiness scorer, and canonical serializer that all user stories rely on. Zero database migrations, zero new npm packages, and zero new routes.

- [X] T001 [P] Create finite heuristic exercise-to-muscle classifier in `web/src/lib/routine-checkup/muscle-map.ts` exporting `CANONICAL_MUSCLE_GROUPS` (`"Chest"`, `"Back"`, `"Quads"`, `"Hamstrings"`, `"Glutes"`, `"Shoulders"`, `"Biceps"`, `"Triceps"`, `"Forearms"`, `"Calves"`, `"Core / Abs"`, `"Full Body"`, `"Other / Unclassified"`), `CanonicalMuscleGroup`, and pure `inferMuscleGroup(exerciseName)` returning `{ muscleGroup, uncertain }` with `"Other / Unclassified"` (`uncertain: true`) fallback
- [X] T002 [P] Create deterministic audit-readiness scorer in `web/src/lib/routine-checkup/readiness-score.ts` exporting `ReadinessCriterion`, `ReadinessScoreResult`, and `computeReadinessScore(draft)` implementing the `0–100` scale (`20` points per core variable: Muscle(s) trained, Sets, Reps, Proximity to failure RIR/RPE, Weekly frequency; `tier`: `"ready"` at `100`, `"partial"` at `60–80`, `"needs-details"` at `0–40`; `allVariablesClean: score === 100`)
- [X] T003 Update `ROUTINE_CHECKUP_SYSTEM_PROMPT` in `web/src/lib/routine-checkup/prompt-builder.ts` to instruct the model that when `RIR/RPE: unspecified` appears inside `<user_routine>`, it MUST NOT assume a default intensity value and SHOULD surface a targeted note or Tweak on tracking proximity to failure (RIR/RPE)

**Checkpoint**: Shared muscle map, readiness scorer, and prompt rule are ready with zero side effects.

---

## Phase 2: User Story 1 — Pre-Parse Messy Workout Exports Into Five Core Variables (Priority: P1) 🎯 MVP

**Goal**: Deterministically strip Strong, Hevy, CSV/TSV spreadsheet, and freeform boilerplate at `0` LLM token cost and serialize the parsed split into a compact canonical summary strictly `<= 1,400` characters preserving the five core variables.

**Independent Test**: Run `vitest run tests/routine-preparser.test.ts` verifying Strong, Hevy, CSV/TSV, freeform, unrecognized exercise fallback, long `> 1,400`-char compaction, duplicate exercises across days, and empty/non-workout rejection.

- [X] T004 [US1] Implement multi-format deterministic pre-parser in `web/src/lib/routine-checkup/pre-parser.ts` exporting `DetectedPasteFormat` (`"strong" | "hevy" | "csv" | "tsv" | "freeform"`), `ParsedExerciseEntry`, `ParsedTrainingDay`, `ParsedSplitDraft`, `ParseRoutinePasteResult`, and `parseRoutinePaste(rawText)` using `assessWorkoutTextSafety`, stripping dates/timestamps/logged weights/rest timers/checkmarks/warmup rows/redundant headers, aggregating Strong/Hevy multi-line `Set 1/2/3` rows, preserving duplicate exercises across distinct days, and flagging unrecognized muscles via `inferMuscleGroup`
- [X] T005 [US1] Implement deterministic canonical serializer and multi-stage compactor in `web/src/lib/routine-checkup/canonicalizer.ts` exporting `MAX_CANONICAL_SUMMARY_CHARS = 1400`, `CanonicalSplitSummary`, and `serializeCanonicalSplit(draft)` emitting explicit `RIR/RPE: unspecified` when omitted, compacting long splits deterministically to `<= 1,400` chars with `wasCompacted` and `compactionNotice`, and ensuring identical confirmed splits produce byte-identical `summaryText` for SHA-256 cache reuse
- [X] T006 [P] [US1] Create comprehensive fixture unit tests in `web/tests/routine-preparser.test.ts` covering Strong export, Hevy export, CSV/TSV spreadsheet rows, freeform notations (`3x8-10 @2 RIR`, `3 sets of 10`, `12 reps x 3`), duplicate exercises across days, `"Other / Unclassified"` fallback, `> 1,400`-char compaction, empty/non-workout/prompt-injection rejection, explicit `RIR/RPE: unspecified`, deterministic `0–100` readiness score, and cross-format cache-key equivalence

**Checkpoint**: User Story 1 pre-parser, canonicalizer, and unit tests work independently with `0` LLM tokens and `<= 1,400`-char output.

---

## Phase 3: User Story 4 — Criteria-Backed Readiness Score With Accessible `?` Tooltip (Priority: P2)

**Goal**: Provide a reusable Neo-Brutalist `0–100` Readiness Score badge with an accessible `?` trigger revealing the exact 5-criterion rubric (`20` pts each) on hover, keyboard focus, and mobile tap.

**Independent Test**: Render `ReadinessScoreBadge` and trigger `?` via hover, `Tab` focus, tap/click, and `Escape` dismissal across `390px`, `768px`, and `1440px` with zero clipping or horizontal overflow.

- [X] T007 [US4] Create accessible, zero-dependency `ReadinessScoreBadge` component in `web/src/components/routine-checkup/readiness-score-badge.tsx` displaying `result.score / 100`, `result.tierLabel`, and a `?` button (`type="button"`, `aria-label`, `aria-expanded`, `aria-describedby`, `role="tooltip"`) supporting hover, keyboard focus, touch/click toggle, `Escape` dismissal, outside-click close, viewport-safe width (`w-72 max-w-[calc(100vw-2rem)]`), and strict Neo-Brutalist Sky Blue tokens across Deep-Void Dark and Light themes

**Checkpoint**: `ReadinessScoreBadge` is ready to embed in both the confirmation review step and the results header.

---

## Phase 4: User Story 2 — Review & Confirm the Parsed Split Before Consuming Quota (Priority: P1)

**Goal**: Add the lightweight **"Confirm your parsed split"** review step between raw paste and `/api/routine-checkup` submission so lifters can inspect detected days/exercises, fix flagged missing or unrecognized fields, use the top single-click `"Looks good — Run Checkup"` button when `score === 100`, or return to edit the preserved raw paste with zero quota consumed.

**Independent Test**: Paste a routine missing RIR/RPE on `/routine-checkup`, verify the confirmation panel opens with zero `/api/routine-checkup` network call, edit flagged fields inline to reach `100/100`, verify `"Looks good — Run Checkup"` appears at top, and verify `"Back to edit paste"` preserves the original paste intact.

- [X] T008 [US2] Create `ConfirmSplitPanel` component in `web/src/components/routine-checkup/confirm-split-panel.tsx` displaying `ReadinessScoreBadge`, a prominent top single-click `"Looks good — Run Checkup"` arcade CTA when `score.allVariablesClean === true`, optional `canonical.compactionNotice` banner when `wasCompacted === true`, weekly frequency selector (`1–7` days/week), day-grouped inline-editable exercise rows (`muscleGroup` dropdown with `CANONICAL_MUSCLE_GROUPS`, `sets`, `reps`, `rirRpe`, remove row), visual flags for missing RIR/RPE or `"Other / Unclassified"` muscle groups, `"Back to edit paste"` button, and `"RUN CHECKUP"` submit button styled with Neo-Brutalist Sky Blue tokens

---

## Phase 5: User Story 3 & Paste-Tab Integration — Clean-Data Guidance & 2-Stage Flow (Priority: P2)

**Goal**: Wire the upfront clean-data disclaimer (explicitly defining all 5 core variables), the 2-stage Paste flow (`paste` → `confirm` → results), and the `ReadinessScoreBadge` into `RoutineCheckupClient` while keeping the 3-step quick form completely unchanged.

**Independent Test**: Open `/routine-checkup`, verify the clean-data disclaimer names all 5 core variables, verify invalid pastes fail inline without touching quota, verify valid pastes transition to `ConfirmSplitPanel` before firing `/api/routine-checkup`, and verify `3-Step Quick Form` tab remains unchanged.

- [X] T009 [US3] Update `web/src/components/routine-checkup/routine-checkup-client.tsx` to: (1) render the upfront clean-data disclaimer on the Paste tab explicitly defining clean data as Muscle/Exercise, Sets, Reps, RIR/RPE, and Weekly frequency; (2) expand raw textarea client input limit to `8,000` chars so long Strong/Hevy/CSV exports are stripped before compaction; (3) add `"paste" | "confirm"` stage state preserving raw `routineText` when returning from confirmation; (4) run `parseRoutinePaste` on `"Parse & Review Split"` with zero network/quota call on error or confirmation; (5) submit `canonical.summaryText` to `POST /api/routine-checkup` only upon confirmation; (6) show `ReadinessScoreBadge` in the results header when a paste checkup completes; and (7) leave the 3-step quick form completely untouched
- [X] T010 [US3] Update UI smoke assertions in `web/tests/routine-checkup.test.ts` to verify the clean-data disclaimer explicitly names all five core variables and that the updated Paste tab action (`Parse & Review Split`) and existing `3-Step Quick Form` render cleanly

**Checkpoint**: All four user stories (`US1`, `US2`, `US3`, `US4`) are integrated end-to-end inside `/routine-checkup`.

---

## Phase 6: Polish & Cross-Cutting Verification

**Purpose**: Run mandatory automated gates and live multi-viewport Playwright MCP visual/interaction QA per `quickstart.md` and Constitution Principle VI.

- [X] T011 Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` in `web/` and resolve any reported TypeScript, ESLint, Vitest, or build issues
- [X] T012 Execute Playwright MCP live-browser QA on `http://localhost:3000/routine-checkup` across `390x844` (mobile), `768x1024` (tablet), and `1440x900` (desktop) in both Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes and Gym-Floor/Nerd modes verifying: clean-data disclaimer visibility, invalid paste rejection with zero `/api/routine-checkup` call, messy export → confirmation step → inline edit → live `100/100` score + `"Looks good — Run Checkup"` button, `"Back to edit paste"` preservation, `?` tooltip hover/focus/tap/`Escape` with zero clipping or horizontal overflow, 3-step quick form regression check, and zero console/hydration errors

---

## Dependencies & Execution Order

- **Phase 1 (Foundational)**: `T001`, `T002`, `T003` can run in parallel immediately.
- **Phase 2 (US1)**: `T004` depends on `T001`; `T005` depends on `T004`; `T006` can run after `T004`/`T005`/`T002` (covers all deterministic modules).
- **Phase 3 (US4)**: `T007` depends on `T002`.
- **Phase 4 (US2)**: `T008` depends on `T001`, `T002`, `T004`, `T005`, `T007`.
- **Phase 5 (US3 & Integration)**: `T009` depends on `T008`; `T010` depends on `T009`.
- **Phase 6 (Verification)**: `T011` and `T012` run after `T006` and `T010`.

## Parallel Opportunities

- `T001` (`muscle-map.ts`), `T002` (`readiness-score.ts`), and `T003` (`prompt-builder.ts`) are independent files and can be implemented in parallel.
- `T006` (`tests/routine-preparser.test.ts`) and `T007` (`readiness-score-badge.tsx`) can be implemented in parallel once `T002`–`T005` are complete.

## Implementation Strategy

1. **MVP First (`T001`–`T006`)**: Ship the zero-token deterministic pre-parser, canonicalizer, readiness scorer, and full fixture test suite.
2. **UI Review & Score (`T007`–`T010`)**: Add the accessible `ReadinessScoreBadge`, `ConfirmSplitPanel`, clean-data disclaimer, and 2-stage Paste-tab flow in `RoutineCheckupClient`.
3. **Verify (`T011`–`T012`)**: Pass all static/unit/build gates and multi-viewport Playwright MCP QA.


## Phase 7: Convergence

- [X] T013 Replace foreground pastel text/icon usages (`text-badge-abstract`, `text-badge-meta`, `text-badge-trained`) on light/dark canvas surfaces in `web/src/components/routine-checkup/confirm-split-panel.tsx` and `web/src/components/routine-checkup/readiness-score-badge.tsx` with high-contrast badge pills (`bg-badge-*` paired with `text-accent-ink` `#0F172A`) or `text-ink` labels so flagged missing fields and tooltip status indicators remain crisp and legible in both Deep-Void Dark and Light (`[data-theme="light"]`) themes, then re-verify with Playwright MCP in Light theme per Constitution III & FR-016 (contradicts)
- [X] T014 Update the Paste tab clean-data disclaimer copy in `web/src/components/routine-checkup/routine-checkup-client.tsx` to explicitly state that cleaner data produces a more accurate assessment while defining clean data across all five core variables per FR-013 & US3/AC1 (partial)
