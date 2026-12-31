# Phase 1 Interface Contracts: Pre-Parser, Readiness Scorer & `/api/routine-checkup`

**Feature**: `025-routine-preparser-review-score`  
**Date**: 2026-12-31

## 1. Internal Deterministic Module Contracts (`web/src/lib/routine-checkup/`)

### `muscle-map.ts`

```ts
export function inferMuscleGroup(exerciseName: string): {
  muscleGroup: CanonicalMuscleGroup;
  uncertain: boolean;
};
```

- Pure, synchronous, case-insensitive heuristic match against the finite ordered movement dictionary.
- Always returns a valid `CanonicalMuscleGroup`. Returns `{ muscleGroup: "Other / Unclassified", uncertain: true }` when unrecognized.

### `pre-parser.ts`

```ts
export type ParseRoutinePasteResult =
  | {
      ok: true;
      draft: ParsedSplitDraft;
    }
  | {
      ok: false;
      reason: "EMPTY" | "PROMPT_INJECTION" | "NON_WORKOUT" | "NO_EXERCISES";
      message: string;
    };

export function parseRoutinePaste(rawText: string): ParseRoutinePasteResult;
```

- Runs `assessWorkoutTextSafety(rawText)` first; rejects empty, prompt-injection, or non-workout pastes with actionable error messages and zero network/quota side effects.
- Strips boilerplate (dates, timestamps, logged weights, rest timers, completion marks, warmup rows, decorative separators, redundant spreadsheet columns).
- Extracts `ParsedSplitDraft` organized by training days and `ParsedExerciseEntry` rows across Strong, Hevy, CSV, TSV, and freeform formats.
- Deterministic: identical `rawText` always produces deep-equal `ParsedSplitDraft`.

### `readiness-score.ts`

```ts
export function computeReadinessScore(
  draft: ParsedSplitDraft
): ReadinessScoreResult;
```

- Pure, synchronous, deterministic `0–100` calculation (`20` points each for Muscles, Sets, Reps, RIR/RPE, Weekly frequency).
- Zero AI calls, zero subjectivity, identical inputs always yield identical score and criteria details.

### `canonicalizer.ts`

```ts
export const MAX_CANONICAL_SUMMARY_CHARS = 1400;

export function serializeCanonicalSplit(
  draft: ParsedSplitDraft
): CanonicalSplitSummary;
```

- Produces a compact, deterministic canonical summary guaranteed `summaryText.length <= 1400`.
- When `entry.rirRpe.trim() === ""`, emits `RIR/RPE: unspecified` (never assumes a default RIR/RPE).
- Applies multi-stage deterministic compaction if full line-by-line output exceeds `1,400` characters, setting `wasCompacted: true` and populating `compactionNotice`.
- Two differently formatted pastes (e.g., Strong export vs. plain-text note) that confirm to identical `ParsedSplitDraft` values produce byte-identical `summaryText` strings.

---

## 2. Existing HTTP API Contract (`POST /api/routine-checkup`)

No new Route Handler or breaking schema change is introduced. The existing endpoint continues to accept:

### Request Body (Paste Mode)

```json
{
  "mode": "paste",
  "routineText": "Weekly Frequency: 4 days/week\nDay: Upper A\n- Bench Press [Chest]: 4x8 | RIR/RPE: 2 RIR\n- Barbell Row [Back]: 4x10 | RIR/RPE: unspecified"
}
```

- `routineText`: Confirmed `CanonicalSplitSummary.summaryText` (`20..1400` chars; server schema continues accepting up to `2500` chars for backward compatibility with direct API callers).
- `mode: "quick-form"`: Completely unchanged.

### Server Behavior Guarantees

- **Validation & Safety**: Rejects invalid JSON (`400`), schema failures (`400`), and non-workout/prompt-injection inputs (`422 NON_WORKOUT_INPUT`) before quota checks.
- **Cache Reuse**: `normalizeRoutineCheckupCacheKey` hashes the normalized `routineText` via SHA-256; byte-identical canonical summaries hit the shared Supabase TTL cache at `0` quota cost.
- **Prompt Handling**: `ROUTINE_CHECKUP_SYSTEM_PROMPT` instructs the model that when `RIR/RPE: unspecified` appears inside `<user_routine>`, it MUST NOT assume a default intensity value and SHOULD include a targeted note/Tweak about tracking proximity to failure (RIR/RPE).
- **Quota & Refund**: Existing anonymous hashed-IP (`3`/24h) and authenticated (`10`/day, admin unlimited) quotas and automatic failure refunds remain unchanged.

---

## 3. UI Component Contracts (`web/src/components/routine-checkup/`)

### `ReadinessScoreBadge`

```ts
export interface ReadinessScoreBadgeProps {
  result: ReadinessScoreResult;
  compact?: boolean;
}
```

- Renders the deterministic `0–100` score badge + tier label + accessible `?` button (`type="button"`, `aria-label="How this readiness score is calculated"`, `aria-expanded`, `aria-describedby`).
- Hovering, focusing via keyboard, or tapping `?` reveals the 5-item criteria breakdown (`20 pts` each, current earned points, and missing-field detail). Dismisses on `Escape`, blur/mouse-leave, or outside click.

### `ConfirmSplitPanel`

```ts
export interface ConfirmSplitPanelProps {
  draft: ParsedSplitDraft;
  score: ReadinessScoreResult;
  canonical: CanonicalSplitSummary;
  submitting: boolean;
  onChangeDraft: (next: ParsedSplitDraft) => void;
  onBackToPaste: () => void;
  onConfirmRun: () => void;
}
```

- Displays live `ReadinessScoreBadge`, optional top single-click `"Looks good — Run Checkup"` button when `score.allVariablesClean === true`, compaction notice when `canonical.wasCompacted === true`, weekly frequency selector, and inline-editable exercise rows with flagged missing/uncertain fields.
- Zero horizontal overflow at `390px`, `768px`, and `1440px` across Dark and Light themes.
