# Phase 1 Data Model: Workout Split Pre-Parser, Confirmation Step & Readiness Score

**Feature**: `025-routine-preparser-review-score`  
**Date**: 2026-12-31  
**Persistence**: Client-side in-memory domain types only (zero database schema migrations; reuses existing Supabase `ai_search_cache` via `/api/routine-checkup`).

## Core Domain Types

### 1. `CanonicalMuscleGroup`

Finite union of supported muscle categories plus graceful fallback:

```ts
export const CANONICAL_MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Calves",
  "Core / Abs",
  "Full Body",
  "Other / Unclassified",
] as const;

export type CanonicalMuscleGroup = (typeof CANONICAL_MUSCLE_GROUPS)[number];
```

- **Validation**: Must be a member of `CANONICAL_MUSCLE_GROUPS`. `"Other / Unclassified"` flags the entry as uncertain (`muscleUncertain = true`).

---

### 2. `DetectedPasteFormat`

```ts
export type DetectedPasteFormat =
  | "strong"
  | "hevy"
  | "csv"
  | "tsv"
  | "freeform";
```

---

### 3. `ParsedExerciseEntry`

Represents one exercise row inside a training day in the intermediate `ParsedSplitDraft`.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `id` | `string` | Yes | Deterministic row identifier (`day-<d>-ex-<e>`) for React keys and inline editing |
| `exerciseName` | `string` | Yes | Trimmed exercise label (`1..80` chars) with weights/checkmarks stripped |
| `muscleGroup` | `CanonicalMuscleGroup` | Yes | Heuristic match or user override; `"Other / Unclassified"` if unrecognized |
| `muscleUncertain` | `boolean` | Yes | `true` when `muscleGroup === "Other / Unclassified"` |
| `sets` | `number \| null` | Yes | Positive integer (`1..30`) or `null` when missing/unparsed (flagged in UI) |
| `reps` | `string` | Yes | Normalized rep target/range (e.g., `"8"`, `"8-10"`, `"AMRAP"`) or `""` when missing (flagged in UI) |
| `rirRpe` | `string` | Yes | Normalized proximity-to-failure string (e.g., `"2 RIR"`, `"RPE 8"`, `"RPE 8-9"`) or `""` when omitted (flagged in UI; serialized as `RIR/RPE: unspecified`) |

---

### 4. `ParsedTrainingDay`

Groups exercises belonging to a single session/day so duplicate exercises across different days (e.g., Bench Press on Monday and Thursday) are preserved distinctly.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `id` | `string` | Yes | Deterministic day identifier (`day-<index>`) |
| `dayLabel` | `string` | Yes | Normalized day heading (e.g., `"Upper A"`, `"Monday"`, `"Day 1"`) |
| `exercises` | `ParsedExerciseEntry[]` | Yes | Ordered list of exercises for this day (`>= 1` after cleanup) |

---

### 5. `ParsedSplitDraft`

Intermediate structured representation produced by `parseRoutinePaste(rawText)` and edited inline during the **"Confirm your parsed split"** step.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `detectedFormat` | `DetectedPasteFormat` | Yes | Format classification used during parsing |
| `weeklyFrequency` | `number \| null` | Yes | Integer `1..7` if detected from explicit phrase or day headers; `null` if unknown (flagged in UI) |
| `days` | `ParsedTrainingDay[]` | Yes | Non-empty list of detected days; if no day headings existed, wrapped in a single `"Workout Split"` day |
| `strippedBoilerplateCount` | `number` | Yes | Count of removed boilerplate lines/tokens (timestamps, weights, rest timers, warmups, headers) |

---

### 6. `ReadinessCriterion` & `ReadinessScoreResult`

Deterministic `0–100` completeness / audit readiness score (`20` points per core variable).

| Field (`ReadinessCriterion`) | Type | Notes |
|------------------------------|------|-------|
| `key` | `"muscles" \| "sets" \| "reps" \| "rirRpe" \| "frequency"` | Identifier for one of the 5 core variables |
| `label` | `string` | Plain-English label (e.g., `"Muscle(s) trained"`, `"Proximity to failure (RIR / RPE)"`) |
| `points` | `0 \| 20` | `20` if satisfied across the split, `0` otherwise |
| `maxPoints` | `20` | Constant `20` |
| `met` | `boolean` | `points === 20` |
| `detail` | `string` | Concise status shown in `?` tooltip (e.g., `"All 6 exercises mapped"` or `"Missing on 2 exercises"`) |

| Field (`ReadinessScoreResult`) | Type | Notes |
|--------------------------------|------|-------|
| `score` | `number` | Deterministic sum `0 | 20 | 40 | 60 | 80 | 100` |
| `maxScore` | `100` | Constant `100` |
| `tier` | `"ready" \| "partial" \| "needs-details"` | `100` -> `"ready"`, `60..80` -> `"partial"`, `0..40` -> `"needs-details"` |
| `tierLabel` | `string` | `"Audit Ready"` \| `"Good — Minor Gaps"` \| `"Needs Details"` |
| `allVariablesClean` | `boolean` | `score === 100` (controls top-of-panel single-click `"Looks good — Run Checkup"` button) |
| `criteria` | `readonly ReadinessCriterion[]` | Always length `5`, fixed order matching the 5 core variables |

---

### 7. `CanonicalSplitSummary`

Output of `serializeCanonicalSplit(draft)`.

| Field | Type | Validation / Notes |
|-------|------|--------------------|
| `summaryText` | `string` | Strictly `<= 1,400` characters (`1..1400`), deterministic formatting, explicit `RIR/RPE: unspecified` when omitted |
| `characterCount` | `number` | `summaryText.length` (`<= 1400`) |
| `wasCompacted` | `boolean` | `true` if multi-stage compaction (compact line format or per-day muscle aggregation) was required to stay within `1,400` chars |
| `compactionNotice` | `string \| null` | Plain-English explanation displayed in the confirmation step when `wasCompacted === true` |

---

## UI State Machine (Paste Tab)

```text
[Stage 1: "paste"]
   |-- User clicks "Parse & Review Split"
   |     |-- Empty / non-workout / prompt injection -> Stay in "paste", show inline error (0 quota used)
   |     +-- Valid workout entries detected -> Transition to [Stage 2: "confirm"] with ParsedSplitDraft
   |
[Stage 2: "confirm"]
   |-- User edits any field (weeklyFrequency, muscleGroup, sets, reps, rirRpe, remove row)
   |     +-- Live recompute of ReadinessScoreResult (0-100) and CanonicalSplitSummary (<= 1,400 chars)
   |-- User clicks "Back to edit paste"
   |     +-- Transition to [Stage 1: "paste"] with rawPasteText preserved intact (0 quota used)
   +-- User clicks "Looks good — Run Checkup" (when score === 100) OR "RUN CHECKUP"
         +-- POST /api/routine-checkup { mode: "paste", routineText: summaryText }
               +-- Success -> Render Keep/Tweak/Cut results + ReadinessScoreBadge with `?` tooltip
```
