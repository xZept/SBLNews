# Contracts: Routine Checkup v2 Analytics, Hybrid v2, Exports & Persistence

**Feature**: `029-routine-checkup-analytics-and-persistence`  
**Date**: 2026-12-31

## 1. `/api/routine-checkup` Extended Request/Response Contract

### Request (`RoutineCheckupRequestSchema`)
- Existing `mode: "paste"` (`routineText`) and `mode: "quick-form"` (`goal`, `daysPerWeek`, `priorityMuscle`, `experienceLevel`, `notes`).
- Added optional field on both variants:
  - `includeRewrite?: boolean` (defaults to `false`).

### Response (`200 OK`)
- `{ cached, tierUsed, audit, citations, quota }`
- When `includeRewrite: true`, `audit` (`RoutineCheckupOutput`) MAY include:
  ```ts
  rewrittenSplit?: {
    rationale: string; // max 240 chars
    days: Array<{
      dayLabel: string; // max 60 chars
      exercises: Array<{
        exerciseName: string; // max 80 chars
        muscleGroup: string; // max 40 chars
        sets: number; // int 1..20
        reps: string; // max 20 chars
        rirRpe: string; // max 24 chars
      }>; // 1..10
    }>; // 1..7
  } | null
  ```
- Cache key (`normalizeRoutineCheckupCacheKey`): includes `rewrite=1` or `rewrite=0` so `includeRewrite: false` and `includeRewrite: true` never collide.
- Serialized JSON guard: `JSON.stringify(audit).length <= 7900` before calling `putCachedAiSynthesis`.

## 2. Server Actions Contract (`web/src/lib/actions/routines.ts`)

All mutations use `"use server"` and validate payloads with Zod (`web/src/lib/validations/routines.ts`):
- `loadSavedRoutinesAction()`: Returns up to 10 `UserRoutineSummary` rows (explicit columns, zero `SELECT *`) plus latest audit metadata for the authenticated user.
- `saveRoutineAction(input)`: Inserts or updates a routine for `(select auth.uid())`, returning `{ ok: true, routine }` or `{ ok: false, error: "AUTH_REQUIRED" | "LIMIT_REACHED" | "VALIDATION_ERROR" | "DB_ERROR", message }`.
- `deleteRoutineAction({ routineId })`: Deletes an owner-scoped routine.
- `saveRoutineAuditAction(input)`: Saves a snapshot in `public.routine_audits` verifying routine ownership.
- `syncGuestRoutinesAction({ routines })`: Deduplicates incoming guest routines against existing cloud routines (`title + normalized rawText`), inserts up to `Math.max(0, 10 - existingCount)` items, and returns `{ ok: true, importedIds, skippedDuplicateIds, overflowIds, routines }` so the client deletes only `importedIds` + `skippedDuplicateIds` from `localStorage` and preserves `overflowIds`.

## 3. CSV & Markdown Exporters Contract (`web/src/lib/routine-checkup/exporters.ts`)

- `exportToHevyCsv(draft, title)`: Header `title,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe` (1 row per working set).
- `exportToStrongCsv(draft, title)`: Header `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE` (1 row per working set).
- `exportToGenericCsv(draft, title)`: Header `Split Title,Day,Exercise,Muscle Group,Sets,Reps,RIR/RPE` (1 row per exercise).
- `exportRoutineMarkdown({ title, draft, v2Draft, analytics, audit, citations, quickFormSummary })`: Clean Markdown export; supports quick-form splits where `draft` is `null`.
- Tracked.gg: Intentionally skipped because no documented open CSV import schema exists.
