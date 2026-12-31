# Interface Contract: `POST /api/routine-checkup`

**Feature Branch**: `024-checkup-refresh-normalizer`  
**Date**: 2026-12-31

## Endpoint

- **Method & Path**: `POST /api/routine-checkup`
- **Content-Type**: `application/json`
- **Auth**: Public (anonymous hashed-IP burst + rolling 24h quota) or authenticated Supabase session (daily member quota; admin unlimited). Cache hits deduct `0` quota.

---

## Request Body Schema (Discriminated Union on `mode`)

### Variant A: Paste Mode

```json
{
  "mode": "paste",
  "routineText": "Upper A\n- Bench Press 3x8-10\n- Barbell Row 3x10"
}
```

- `routineText`: Raw string `<= 2,500` chars. Deterministically normalized server-side via `normalizePastedRoutine()` before validating `>= 20` chars, running workout-safety checks, computing the cache key, and slicing to `1,400` chars for `<user_routine>`.
- Workout safety (`assessWorkoutTextSafety`): Rejects prompt-injection attempts (`422`, `reason: "PROMPT_INJECTION"`) and non-workout text (`422`, `reason: "NON_WORKOUT"`). Recognizes `forearm`, `forearms`, and `maintenance` alongside existing lifting terms.

### Variant B: Quick-Form Mode

```json
{
  "mode": "quick-form",
  "goal": "balanced-hypertrophy",
  "daysPerWeek": 1,
  "priorityMuscle": "arms",
  "experienceLevel": "intermediate",
  "notes": "45 min max, dumbbells only"
}
```

| Field | Type | Constraints |
|-------|------|-------------|
| `mode` | `"quick-form"` | Required |
| `goal` | `"maximalist-hypertrophy" \| "balanced-hypertrophy" \| "minimalist-hypertrophy"` | Required; legacy values (`hypertrophy`, `strength`, `recomp`, `time-efficient`) return `400 VALIDATION_ERROR` |
| `daysPerWeek` | `integer` | Required; `1 <= daysPerWeek <= 7`; values `< 1` or `> 7` return `400 VALIDATION_ERROR` |
| `priorityMuscle` | `"balanced" \| "chest" \| "back" \| "legs" \| "shoulders" \| "arms"` | Required |
| `experienceLevel` | `"beginner" \| "intermediate"` | Optional, default `"intermediate"` |
| `notes` | `string` | Optional, trimmed, max `300` chars, default `""`; checked for prompt injection |

---

## Response Contracts (Unchanged)

- **`200 OK`**:
  ```json
  {
    "cached": false,
    "tierUsed": "groq",
    "audit": {
      "headline": "...",
      "weeklySetGuidance": "...",
      "items": [
        {
          "category": "keep",
          "title": "...",
          "gymFloorAction": "...",
          "nerdRationale": "...",
          "guidelineSlug": "optimal-training-frequency",
          "citationLabels": ["S1"]
        }
      ]
    },
    "citations": [],
    "quota": {
      "allowed": true,
      "isAdmin": false,
      "isAnonymous": true,
      "dailyLimit": 3,
      "usedToday": 1,
      "remainingToday": 2,
      "resetsAtUtc": "2026-12-31T00:00:00Z"
    }
  }
  ```
- **`400 Bad Request`**: `{ "error": "VALIDATION_ERROR", "message": "..." }`
- **`422 Unprocessable Entity`**: `{ "error": "NON_WORKOUT_INPUT", "reason": "NON_WORKOUT" | "PROMPT_INJECTION", "message": "..." }`
- **`429 Too Many Requests`**: `RATE_LIMITED`, `ANON_QUOTA_EXCEEDED`, or `QUOTA_EXCEEDED`
- **`503 Service Unavailable`**: `SERVICE_UNAVAILABLE` or `CHECKUP_FAILED` (with automatic quota refund)

---

## Client-Side Pure Module Contract (`web/src/lib/routine-checkup/normalizer.ts`)

```ts
export function normalizePastedRoutine(raw: string): string;
```

- Pure, synchronous, deterministic, idempotent (`f(f(x)) === f(x)`).
- Zero network calls, zero AI tokens, zero side effects.
