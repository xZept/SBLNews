# Phase 0 Research: Workout Split Pre-Parser, Confirmation Step, Clean-Data Guidance & Criteria Score

**Feature**: `025-routine-preparser-review-score`  
**Date**: 2026-12-31  
**Spec**: [spec.md](./spec.md)

## Research Questions & Decisions

### 1. Deterministic Multi-Format Pre-Parser Architecture

- **Decision**: Implement a pure, synchronous, zero-dependency TypeScript parser pipeline under `web/src/lib/routine-checkup/` consisting of:
  1. `muscle-map.ts`: Finite heuristic exercise-to-muscle classifier (12 canonical muscle groups + `"Other / Unclassified"` fallback).
  2. `pre-parser.ts`: Multi-format detector and extractor supporting Strong app exports, Hevy app exports, CSV/TSV spreadsheet rows, and freeform plain-text notes, layered cleanly on top of the existing `normalizePastedRoutine` sanitizer.
  3. `readiness-score.ts`: Deterministic `0–100` completeness/readiness scorer (20 points per core variable).
  4. `canonicalizer.ts`: Deterministic `<= 1,400`-character canonical split serializer with multi-stage compaction and explicit `RIR/RPE: unspecified` serialization.
- **Rationale**:
  - Satisfies Constitution Principle I (`$0/mo` free-tier, zero extra LLM calls, zero external parser/NLP dependencies) and Principle II (deterministic Python/TypeScript logic, no LLM preprocessing).
  - Keeps `normalizePastedRoutine` intact and backward-compatible for direct API callers and existing unit tests.
  - Allows the client-side textarea to accept larger messy exports (up to 8,000 raw characters) while guaranteeing the confirmed payload sent to `/api/routine-checkup` is strictly `<= 1,400` characters, eliminating silent truncation of late-week days.
- **Alternatives Considered**:
  - *LLM-based preprocessing call*: Rejected — violates Principle I (`$0/mo` free-tier token budget) and doubles latency/rate-limit exposure.
  - *Third-party CSV/NLP npm packages (e.g., `papaparse`, `compromise`)*: Rejected — unnecessary bundle bloat and violates Principle I dependency discipline; simple RFC-4180-aware line splitting + regex handles Strong/Hevy/CSV/TSV cleanly.

### 2. Boilerplate Stripping & Set Aggregation Rules

- **Decision**:
  - Strip export metadata lines before/during exercise extraction: dates/timestamps (`Monday, Jan 12, 2026 at 6:15 PM`, ISO/US dates), workout duration/total volume summaries (`Duration: 52m`, `Volume: 14,250 lb`), rest timer lines (`Rest Timer: 2:00`, `Rest: 90s`), completion checkmarks (`✓`, `✔`, `☑`, `[x]`), warmup set rows (`W:`, `Warmup:`), and redundant spreadsheet header/weight/notes columns.
  - Aggregate Strong/Hevy multi-line working sets (`Set 1: 185 lb × 8 [RPE 8]`, `Set 2: 185 lb × 7 [RPE 9]`) under their parent exercise heading into a single `ParsedExerciseEntry` with `sets = 2`, `reps = "7-8"`, and `rirRpe = "RPE 8-9"`, while stripping logged weights (`185 lb`, `80 kg`).
  - Support common inline notations in freeform notes: `3x8-10 @2 RIR`, `3 sets of 8-10 reps (RPE 8)`, `4 x 6`, `12 reps x 3`, `3×10 @ RPE 8.5`.
  - Preserve duplicate exercises across distinct training days (e.g., Bench Press on Monday and Thursday) as separate rows under their respective days so weekly frequency and per-session volume remain accurate.
- **Rationale**: Directly resolves User Story 1 and Edge Cases in `spec.md` without losing exercise structure or confusing load numbers with rep/set counts.
- **Alternatives Considered**:
  - *Regex-only global string replacement without structured day/exercise AST*: Rejected — cannot reliably aggregate Strong/Hevy multi-line `Set 1/2/3` blocks, cannot power the inline confirmation step, and cannot compute per-variable completeness accurately.

### 3. Finite Heuristic Exercise-to-Muscle Mapping

- **Decision**: Maintain a finite, ordered rule list (~100 common resistance-training movement patterns) mapping exercise names to 12 canonical muscle groups: `Chest`, `Back`, `Quads`, `Hamstrings`, `Glutes`, `Shoulders`, `Biceps`, `Triceps`, `Forearms`, `Calves`, `Core / Abs`, and `Full Body`, with `"Other / Unclassified"` as the graceful fallback when no pattern matches.
- **Rationale**: Ordered specificity (e.g., matching `incline.*press` -> `Chest` and `romanian deadlift|rdl` -> `Hamstrings` before generic `press` or `deadlift`) yields high accuracy across standard hypertrophy splits while staying small, auditable, and easy to maintain. Any unrecognized exercise is never dropped; it is flagged for 1-click dropdown correction in the confirmation step.
- **Alternatives Considered**:
  - *External exercise database API or large JSON dataset*: Rejected — violates Principle I/IV egress & dependency constraints and is explicitly out of scope in `spec.md`.

### 4. Deterministic 0–100 Audit Readiness Score Rubric

- **Decision**: Compute the score deterministically from `ParsedSplitDraft` as the sum of five 20-point criteria (`0` to `100`):
  1. **Muscle(s) trained (+20)**: At least 1 exercise exists and all exercises have a classified muscle group (`muscleGroup !== "Other / Unclassified"`).
  2. **Sets (+20)**: At least 1 exercise exists and all exercises have a valid positive set count (`sets !== null && sets >= 1`).
  3. **Reps (+20)**: At least 1 exercise exists and all exercises have a non-empty rep target/range (`reps.trim().length > 0`).
  4. **Proximity to failure — RIR / RPE (+20)**: At least 1 exercise exists and all exercises specify an RIR/RPE value (`rirRpe.trim().length > 0`).
  5. **Weekly frequency (+20)**: A valid weekly frequency (`1`–`7` days/week) is detected or selected.
- **Rationale**:
  - Matches the clarified spec requirement verbatim (`0–100` scale, `20` points per core variable, zero AI subjectivity).
  - Transparent and instantly actionable: each criterion in the `?` tooltip shows `+20/20` or `0/20` with the exact missing count (e.g., `"Missing on 2 exercises"`), updating live as the user edits fields in the confirmation step.
  - Complies strictly with Constitution Principle II (never arbitrarily scores creator authority or evidence quality).
- **Alternatives Considered**:
  - *Fractional per-row partial credit (e.g., 13/20)*: Rejected — harder to scan at a glance in a compact `?` tooltip and obscures whether all rows are clean; binary 20/0 per variable with explicit missing-row counts makes reaching `100/100` crystal clear.

### 5. Canonical Serialization, Compaction & Cache-Key Stability

- **Decision**:
  - Serialize confirmed splits into a deterministic, human-readable canonical block (`<= 1,400` chars):
    ```text
    Weekly Frequency: 4 days/week
    Day: Upper A
    - Bench Press [Chest]: 4x8 | RIR/RPE: 2 RIR
    - Barbell Row [Back]: 4x10 | RIR/RPE: unspecified
    ```
  - When RIR/RPE is omitted on an exercise, explicitly emit `RIR/RPE: unspecified` (never an assumed default intensity), and add a concise instruction to `ROUTINE_CHECKUP_SYSTEM_PROMPT` to surface a targeted note/Tweak on tracking proximity to failure when `RIR/RPE: unspecified` appears.
  - If the serialized split exceeds `1,400` characters:
    - Stage A compaction: tighten formatting (`- Bench Press [Chest] 4x8 (2 RIR)`).
    - Stage B compaction: aggregate sets per muscle group per day while preserving sets, rep ranges, RIR/RPE, and weekly frequency, setting `wasCompacted = true` so the confirmation step notifies the user.
  - Submit the confirmed canonical string to the existing `POST /api/routine-checkup` endpoint using `{ mode: "paste", routineText: canonicalSummary }`. Because `normalizeRoutineCheckupCacheKey` already lowercases, collapses whitespace, and hashes `routineText`, equivalent confirmed splits from Strong, Hevy, CSV, or plain text automatically share the exact same cache key.
- **Rationale**: Zero changes required to the database, cache table, or API route contract; maximizes cache hit rate across formatting styles; guarantees `< 1,400`-char `<user_routine>` block and `< 2,000`-token context budget.
- **Alternatives Considered**:
  - *Adding a new `mode: "parsed-split"` to `/api/routine-checkup`*: Rejected — unnecessary API surface expansion when the canonical string already satisfies `PasteRoutineInputSchema`, `assessWorkoutTextSafety`, `normalizeRoutineCheckupCacheKey`, and `formatUserRoutineBlock` seamlessly.

### 6. Accessible Neo-Brutalist `?` Criteria Tooltip & Mobile Confirmation UX

- **Decision**:
  - Build a lightweight, zero-dependency `ReadinessScoreBadge` component (`web/src/components/routine-checkup/readiness-score-badge.tsx`) using React state + `useId()` + `aria-describedby` / `aria-expanded` / `role="tooltip"`.
  - Support mouse hover (`onMouseEnter`/`onMouseLeave`), keyboard focus (`onFocus`/`onBlur`), touch/click toggle (`onClick`), `Escape` key dismissal, and outside-click dismissal.
  - Constrain popover width (`w-72 max-w-[calc(100vw-2rem)]`) with viewport-safe alignment so it never clips or introduces horizontal scroll on `390px` mobile screens.
  - Style strictly with Neo-Brutalist Sky Blue tokens (`border-2 border-border bg-surface text-ink shadow-card rounded-sm`), semantic pastel badges (`bg-badge-meta`, `bg-badge-trained`, `bg-badge-abstract`), and crisp `16x16` inline pixel icons—zero purple/violet/indigo hues, zero blur, zero gradients.
  - In `ConfirmSplitPanel` (`web/src/components/routine-checkup/confirm-split-panel.tsx`), render a prominent single-click `"Looks good — Run Checkup"` arcade CTA at the top whenever `score === 100` (all 5 variables cleanly detected), while always allowing inline review/edits and `"Back to edit paste"` without touching quota.
- **Rationale**: Satisfies FR-011, FR-014, FR-016, SC-003, SC-005, and Constitution Principles I, III, and VI without adding any Radix or tooltip npm package.
- **Alternatives Considered**:
  - *CSS-only `:hover` tooltip*: Rejected — inaccessible on touch devices (`390px` mobile) and violates US4-AC3 / FR-014.
  - *Installing `@radix-ui/react-popover` or `@radix-ui/react-tooltip`*: Rejected — unnecessary dependency addition when a 90-line accessible component meets all requirements cleanly.
