# Data Model: Checkup Formatting Normalization & Quick-Form Refresh

**Feature Branch**: `024-checkup-refresh-normalizer`  
**Date**: 2026-12-31

> No database schema changes or SQL migrations are required. All entities below are validated TypeScript/Zod runtime structures inside `/web`.

---

## 1. Pasted Routine Input (`PasteRoutineInput`)

Represents user-pasted freeform workout split text and its deterministic normalized representation.

| Field | Type | Validation Rules | Notes |
|-------|------|------------------|-------|
| `mode` | `"paste"` | Literal `"paste"` | Discriminator for `RoutineCheckupRequestSchema` |
| `routineText` | `string` | Raw length `<= 2500`; transformed via `normalizePastedRoutine(val)`; normalized length `>= 20` | Normalized form is used for workout-signal safety check, 1,400-char prompt slice, retrieval query, and cache key |

### State Transitions (Client UI — Paste Tab)

```text
[Empty] ──(user pastes messy text)──► [Dirty / Normalizable]
                                          │
                 ┌────────────────────────┴────────────────────────┐
                 ▼ (click "Normalize formatting")                  ▼ (user edits into already-clean text)
        [Normalized + "Formatted"]                           [Already Normalized]
                 │                                                 │
                 └──(user edits text)──► [Dirty / Normalizable] ◄──┘
```

- **Empty** (`routineText.length === 0`): `Normalize formatting` disabled; `"Formatted"` hidden.
- **Dirty / Normalizable** (`routineText !== normalizePastedRoutine(routineText)`): `Normalize formatting` enabled; `"Formatted"` hidden.
- **Normalized + "Formatted"**: Text updated in place to `normalizePastedRoutine(routineText)`; `Normalize formatting` disabled; `"Formatted"` visible.
- **Already Normalized** (`routineText.length > 0 && routineText === normalizePastedRoutine(routineText)`): `Normalize formatting` disabled.

---

## 2. Quick-Form Routine Selection (`QuickFormRoutineInput`)

Represents structured parameters submitted via the 3-Step Quick Form.

| Field | Type | Allowed Values | Display Label | Prompt / Retrieval Representation |
|-------|------|----------------|---------------|-----------------------------------|
| `mode` | `"quick-form"` | Literal `"quick-form"` | — | Discriminator |
| `goal` | `RoutineGoal` | `"maximalist-hypertrophy"` \| `"balanced-hypertrophy"` \| `"minimalist-hypertrophy"` | `Maximalist Hypertrophy` / `Balanced Hypertrophy` / `Minimalist Hypertrophy` | Descriptive display label |
| `daysPerWeek` | `number` | Integer `1..7` (inclusive) | `1` → `1 day / week (maintenance)`; `2..7` → `{n} days / week` | `1 day / week (maintenance)` or `{n} days / week` (includes `maintenance` in retrieval when `1`) |
| `priorityMuscle` | `PriorityMuscle` | `"balanced"` \| `"chest"` \| `"back"` \| `"legs"` \| `"shoulders"` \| `"arms"` | `Balanced Full Body`, `Chest`, `Back`, `Legs`, `Shoulders`, `Arms (Biceps, Triceps & Forearms)` | Display label in prompt; `arms` expands to `arms biceps triceps forearms` in retrieval |
| `experienceLevel` | `ExperienceLevel` | `"beginner"` \| `"intermediate"` (default `"intermediate"`) | `Beginner` / `Intermediate (3+ yrs. intelligent training)` | Display label in prompt |
| `notes` | `string` | Optional, trimmed, max `300` chars, default `""` | Optional Context input | Included in `<user_routine>` when non-empty; checked against prompt-injection patterns |

---

## 3. Checkup Cache Key (`NormalizedCheckupCacheKey`)

Deterministic cache-key structure derived from `RoutineCheckupRequestInput` for `public.ai_search_cache` lookups (via existing `service_role` RPCs).

| Field | Type | Derivation |
|-------|------|------------|
| `cacheKey` | `string` (SHA-256 hex) | **Paste**: `sha256("routine-checkup::paste::" + normalizePastedRoutine(routineText).replace(/\s+/g, " ").toLowerCase())`<br>**Quick-Form**: `sha256("routine-checkup::quick-form\|goal=" + goal + "\|days=" + daysPerWeek + "\|muscle=" + priorityMuscle + "\|exp=" + experienceLevel + "\|notes=" + notesNorm)` |
| `normalizedQuery` | `string` (`<= 280` chars) | Human-readable summary string stored for cache telemetry/debugging |
| `filterSignature` | `string` | `"scope=routine_checkup\|mode=paste"` or `"scope=routine_checkup\|mode=quick-form"` |

### Invariants

- Two pastes with identical workout content but different whitespace, tabs, line endings, blank lines, bullet symbols, or separator dividers MUST produce the exact same `cacheKey`.
- Out-of-range frequencies (`< 1` or `> 7`, non-integer) and removed goal values (`"hypertrophy"`, `"strength"`, `"recomp"`, `"time-efficient"`) MUST fail Zod validation before reaching cache lookup or quota checks.
