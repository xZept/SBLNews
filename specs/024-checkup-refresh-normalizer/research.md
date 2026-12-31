# Research: Checkup Formatting Normalization & Quick-Form Refresh

**Feature Branch**: `024-checkup-refresh-normalizer`  
**Date**: 2026-12-31

## Summary

All technical context items were resolved directly from the existing `/web` codebase (`web/src/lib/routine-checkup/*`, `web/src/app/api/routine-checkup/route.ts`, `web/src/components/routine-checkup/routine-checkup-client.tsx`, `web/tests/routine-checkup.test.ts`) and the project constitution. Zero external libraries, zero database migrations, and zero new routes are required.

---

## Decision 1: Deterministic Paste Normalizer Architecture & Rules

- **Decision**: Create a dedicated pure TypeScript module `web/src/lib/routine-checkup/normalizer.ts` exporting `normalizePastedRoutine(raw: string): string`, shared by `RoutineCheckupClient`, `schema.ts`, `cache-key.ts`, and `prompt-builder.ts`.
- **Rationale**:
  - Centralizing normalization in one pure function guarantees 100% equivalence between clicking **Normalize formatting** in the UI and submitting messy text directly to `/api/routine-checkup`.
  - Runs strictly in-process with `0` network calls, `0` AI tokens, and `0` quota usage (FR-002).
  - Guarantees idempotency (`normalizePastedRoutine(normalizePastedRoutine(x)) === normalizePastedRoutine(x)`), enabling deterministic disabled-state detection (`routineText.length === 0 || routineText === normalizedPreview`) in the UI (FR-005).
- **Exact Transformation Pipeline**:
  1. Convert `\r\n` and `\r` to `\n`.
  2. Replace non-breaking spaces (`\u00A0`) with regular spaces and strip BOM/zero-width characters (`\u200B`, `\uFEFF`).
  3. Process each line:
     - Trim leading/trailing horizontal whitespace (`[ \t]`).
     - Drop separator-only lines matching `/^[\s\-=_*~─━═]{3,}$/` (repeated dashes, equals signs, underscores, asterisks, tildes, or box-drawing rules).
     - Normalize decorative leading bullet prefixes (Unicode bullets `•●◦▪▸►‣⁃–—→⇒✓✔☑` or ASCII `*`, `+`, `-` followed by one or more spaces/tabs) into a compact `- <text>` prefix; drop lines that contain only a bare bullet marker.
     - Collapse repeated horizontal whitespace (`[ \t]+`) inside the line to a single space `" "`.
     - Re-trim the line.
  4. Collapse 2+ consecutive blank lines into at most 1 blank line (`\n{3,}` → `\n\n`).
  5. Trim leading and trailing blank lines / whitespace.
- **Content Preservation**: Exercise names, sets/reps patterns (`3x8-10`), weights (`225 lb`, `100kg`), RPE/RIR cues, rest periods, numbered lists (`1.`, `1)`), superset labels (`A1:`), and inline slashes/dashes (`Upper / Lower`, `Incline DB - 3x10`) are untouched because bullet normalization only targets line-initial markers followed by whitespace and separator stripping only targets lines with zero alphanumeric content.
- **Alternatives Considered**:
  - *LLM-based routine reformatting*: Rejected — violates `$0/month` free-tier discipline, adds latency, risks mutating sets/reps, and consumes user quota.
  - *Single-line whitespace flattening*: Rejected — collapsing newlines into spaces makes the textarea unreadable when displayed back in place after clicking **Normalize formatting**; keeping clean line breaks preserves day-by-day structure while still cutting redundant whitespace by >20%.

---

## Decision 2: Server-Side Normalization Boundary & 1,400-Char Prompt Budget

- **Decision**: Enforce raw input ceiling (`max(2500)`) on `PasteRoutineInputSchema`, apply `normalizePastedRoutine` before enforcing the `min(20)` validation check, and also call `normalizePastedRoutine` defensively inside `normalizeRoutineCheckupCacheKey`, `buildRoutineRetrievalQuery`, and `formatUserRoutineBlock` (prior to `.slice(0, 1400)`).
- **Rationale**:
  - Rejects degenerate separator-only pastes (e.g., 25 dashes) with `400 VALIDATION_ERROR` because their normalized length is `< 20`.
  - Allows messy pastes that exceed 1,400 raw characters due to tabs/blank lines/separators to normalize under 1,400 characters so late-week training days are preserved in `<user_routine>`.
  - Defensive calls in `cache-key.ts` and `prompt-builder.ts` ensure unit tests invoking those helpers directly receive identical normalized behavior.
- **Alternatives Considered**:
  - *Normalizing only on the client*: Rejected — bypasses server-side protection for users who skip clicking **Normalize formatting** or call `/api/routine-checkup` directly (violates FR-006).

---

## Decision 3: Quick-Form Taxonomy, Enum Values & Human-Readable Prompt Labels

- **Decision**:
  - Update `RoutineGoalEnum` to `["maximalist-hypertrophy", "balanced-hypertrophy", "minimalist-hypertrophy"]` (removing `"hypertrophy"`, `"strength"`, `"recomp"`, `"time-efficient"`), defaulting the UI select to `"balanced-hypertrophy"`.
  - Expand `daysPerWeek` in `QuickFormRoutineInputSchema` from `.min(2).max(6)` to `.min(1).max(7)`.
  - Keep `PriorityMuscleEnum` slugs (`"balanced"`, `"chest"`, `"back"`, `"legs"`, `"shoulders"`, `"arms"`) and `ExperienceLevelEnum` slugs (`"beginner"`, `"intermediate"`), while defining canonical label/context maps in `schema.ts`:
    - Goals: `Maximalist Hypertrophy`, `Balanced Hypertrophy`, `Minimalist Hypertrophy`
    - Days / Week: `1` → `1 day / week (maintenance)`, `2..7` → `{n} days / week`
    - Priority Muscle: `legs` → `Legs`, `arms` → `Arms (Biceps, Triceps & Forearms)`
    - Experience Level (Routine Checkup only): `beginner` → `Beginner`, `intermediate` → `Intermediate (3+ yrs. intelligent training)`
  - Update `buildRoutineRetrievalQuery` to use descriptive goal terms, include `"maintenance"` when `daysPerWeek === 1`, and expand `priorityMuscle === "arms"` to include `"biceps triceps forearms"`.
  - Update `formatUserRoutineBlock` to emit the human-readable labels for goal, frequency, priority muscle, and experience level.
  - Extend `WORKOUT_SIGNAL_PATTERN` in `schema.ts` with `forearms?` and `maintenance`.
- **Rationale**:
  - Keeps Zod slugs stable for `priorityMuscle` and `experienceLevel` while updating `RoutineGoalEnum` cleanly to the 3 hypertrophy goals (legacy cached quick-form keys naturally miss and expire per TTL without DB changes).
  - Centralizing label maps in `schema.ts` ensures UI, prompt builder, retrieval query, and tests stay strictly synchronized (FR-013).
  - Scoping experience-level wording exclusively inside `web/src/lib/routine-checkup/` and `RoutineCheckupClient` guarantees zero drift in feed filters, study cards, study breakdown pages, or AI Search (`Intermediate+` / `Trained Population` untouched, FR-014).
- **Alternatives Considered**:
  - *Updating global `copy.ts` experience-level labels*: Rejected — would mislabel academic study cohorts across `/`, `/study/[id]`, and `/search` (explicitly prohibited by FR-014).
  - *Database migration for cached keys*: Rejected — quick-form options are not stored as DB columns, and `ai_search_cache` entries expire automatically via TTL.

---

## Decision 4: UI Control Styling & Feedback Behavior

- **Decision**: Replace `"Load sample Upper/Lower split"` with a compact Neo-Brutalist `Button` (`variant="secondary"`, `size="sm"`) labeled `Normalize formatting`, paired with a subtle `role="status"` `"Formatted"` text label shown only immediately after a click that changed the text, and cleared on any subsequent user edit.
- **Rationale**:
  - Reuses the existing shadcn/ui Neo-Brutalist `Button` primitive (`rounded-sm border-2 border-border shadow-control`, arcade press state, built-in `disabled:opacity-50`), guaranteeing full Principle III compliance across Dark and Light themes without custom CSS.
  - Meets the exact clarification from the spec: simple `"Formatted"` label only, no extra character-count metadata.
- **Alternatives Considered**:
  - *Inline underlined text link*: Rejected — disabled state and arcade press feedback are much clearer and more consistent with Principle III on a `Button` primitive.
