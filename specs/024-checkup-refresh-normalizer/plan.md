# Implementation Plan: Checkup Formatting Normalization & Quick-Form Refresh

**Branch**: `024-checkup-refresh-normalizer` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/024-checkup-refresh-normalizer/spec.md`

## Summary

Refresh `/routine-checkup` and `/api/routine-checkup` inside `/web` with two cohesive, `$0/month` deterministic improvements:
1. **Deterministic Paste Formatting Normalizer**: Replace the `"Load sample Upper/Lower split"` helper with a pure, zero-AI-token **`Normalize formatting`** button backed by a shared `normalizePastedRoutine()` module (`web/src/lib/routine-checkup/normalizer.ts`). Run the exact same normalizer automatically on the server during validation, cache-key derivation, retrieval-query building, and `<user_routine>` prompt assembly (before the 1,400-character budget slice), and extend workout-signal detection to recognize `forearm`, `forearms`, and `maintenance`.
2. **Updated 3-Step Quick Form Taxonomy**: Narrow **Primary Goal** to 3 hypertrophy tiers (`Maximalist Hypertrophy`, `Balanced Hypertrophy`, `Minimalist Hypertrophy`), expand **Days / Week** to `1..7` (displaying `1` as `1 day / week (maintenance)`), update **Priority Muscle** labels to `Legs` and `Arms (Biceps, Triceps & Forearms)` (including forearms in retrieval/prompt context), and update **Experience Level** strictly within `/routine-checkup` to `Beginner` and `Intermediate (3+ yrs. intelligent training)` while keeping non-checkup `Intermediate+` / `Trained Population` study-cohort labels completely untouched.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2 App Router (`/web`)  
**Primary Dependencies**: `zod` (3.24), Tailwind CSS v4, shadcn/ui primitives (`Button`, `Card`, `Badge`), inline pixel SVGs (`@/components/ui/pixel-icons`)  
**Storage**: N/A — zero database schema changes or SQL migrations; existing Supabase `ai_search_cache` handles new normalized cache keys via TTL  
**Testing**: Vitest 3.0 (`npm test`), `tsc --noEmit` (`npm run typecheck`), ESLint (`npm run lint`), `npm run build`, and Playwright MCP (`playwright`) for multi-viewport/theme live-browser QA  
**Target Platform**: Vercel Hobby (`$0/month`) Next.js web application (desktop, tablet, mobile browsers)  
**Project Type**: Web application (`/web` workspace inside SBL News monorepo; `/pipeline` and `/supabase` untouched)  
**Performance Goals**: Instantaneous `< 5ms` synchronous client/server normalization on inputs up to 2,500 chars; >= 20% character reduction on messy pasted splits at `0` external AI tokens  
**Constraints**: `$0/month` free-tier budget, zero new dependencies, `< 2,000`-token combined AI context cap, 1,400-character `<user_routine>` slice, strict Neo-Brutalist Sky Blue token compliance, zero cross-app terminology drift outside `/routine-checkup`  
**Scale/Scope**: Scoped strictly to `/routine-checkup`, `/api/routine-checkup`, `web/src/lib/routine-checkup/*`, and `web/tests/routine-checkup.test.ts` (6 modified/created source files + 1 test file)

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated after Phase 1 design.*

| Principle | Pre-Design Status | Post-Design Status | Verification Notes |
|-----------|-------------------|--------------------|--------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Pure TypeScript inside `/web`; zero new dependencies, zero external AI calls for normalization, zero DB migrations, zero new services. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | Formatting normalization, workout-signal checks, and cache-key derivation are 100% deterministic; existing citation grounding and zero-raw-transcript rules remain untouched. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Reuses existing `Button` (`variant="secondary" size="sm"`), `Card`, `Badge`, and token classes (`border-border`, `bg-canvas`, `text-ink`, `text-accent`, `shadow-control`, `rounded-sm`); zero purple, gradients, blur, or box-inside-box clutter. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Runtime Zod validation at `/api/routine-checkup` boundary (`max(2500)` raw -> normalize -> `min(20)`), prompt-injection & non-workout checks run pre-quota, `< 2,000`-token context budget and 1,400-char routine budget preserved, cache hits deduct `0` quota, RLS untouched. |
| **V. Scoped Route Discipline** | PASS | PASS | Confined exclusively to existing approved routes `/routine-checkup` and `/api/routine-checkup`. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Covered by Vitest unit tests (`routine-checkup.test.ts`, plus existing `filter-bar.test.ts` & `study-badges.test.ts`), `tsc --noEmit`, `npm run lint`, `npm run build`, and Playwright MCP live-browser verification across `390x844`, `768x1024`, `1440x900` in Dark/Light themes and Gym-Floor/Nerd modes. |

*Gate Result*: **ALL PASS** — no constitution violations or complexity justifications required.

## Project Structure

### Documentation (this feature)

```text
specs/024-checkup-refresh-normalizer/
├── plan.md                             # This file (/speckit-plan output)
├── research.md                         # Phase 0 decisions & rationale
├── data-model.md                       # Phase 1 entities, state transitions & invariants
├── quickstart.md                       # Phase 1 runnable validation & Playwright QA guide
├── contracts/
│   └── routine-checkup-api.md          # Phase 1 API & normalizer module contract
└── tasks.md                            # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── routine-checkup/
│   │   │       └── route.ts                    # Uses normalized paste + updated schema/prompt
│   │   └── routine-checkup/
│   │       └── page.tsx                        # Unchanged page shell
│   ├── components/
│   │   └── routine-checkup/
│   │       └── routine-checkup-client.tsx      # Normalize button + "Formatted" state + refreshed Quick Form
│   └── lib/
│       └── routine-checkup/
│           ├── normalizer.ts                   # NEW: pure deterministic normalizePastedRoutine()
│           ├── schema.ts                       # Updated enums, label maps, days 1..7, workout signals, normalized paste schema
│           ├── cache-key.ts                    # Uses normalizePastedRoutine() + updated quick-form keys
│           └── prompt-builder.ts               # Uses normalizePastedRoutine() + descriptive quick-form labels & forearm retrieval
└── tests/
    └── routine-checkup.test.ts                 # Expanded unit & route-handler tests for normalizer + refreshed quick form
```

**Structure Decision**: All changes live cleanly inside the existing `/web` Next.js workspace following the established `web/src/lib/routine-checkup/` module layout. A single new pure module (`normalizer.ts`) avoids duplicating whitespace/bullet/separator cleanup rules across client and server.

## Implementation Architecture & Design Notes

1. **Deterministic Normalizer (`web/src/lib/routine-checkup/normalizer.ts`)**:
   - Export `normalizePastedRoutine(raw: string): string` implementing the 5-step pure transformation from [research.md](./research.md) (CRLF/CR → LF, NBSP/BOM cleanup, per-line trim + separator-only line removal + decorative bullet normalization to `- <text>` + internal horizontal whitespace collapse, blank-line collapse to max 1 blank line, outer trim).
   - Preserves all exercise names, sets/reps (`3x8-10`), weights, RPE/RIR, rest periods, numbered lists, superset labels, and inline slashes/dashes.
2. **Schema, Label Maps & Safety (`web/src/lib/routine-checkup/schema.ts`)**:
   - Update `RoutineGoalEnum` to `["maximalist-hypertrophy", "balanced-hypertrophy", "minimalist-hypertrophy"]`.
   - Update `QuickFormRoutineInputSchema.daysPerWeek` to `z.coerce.number().int().min(1).max(7)`.
   - Export canonical display/prompt maps (`ROUTINE_GOAL_LABELS`, `PRIORITY_MUSCLE_LABELS`, `EXPERIENCE_LEVEL_LABELS`, `formatDaysPerWeekLabel`) so client UI, prompt builder, and tests share a single source of truth.
   - Update `PasteRoutineInputSchema.routineText` to enforce `max(2500)` on raw text, normalize via `normalizePastedRoutine`, and validate `min(20)` on the normalized result.
   - Add `forearms?` and `maintenance` to `WORKOUT_SIGNAL_PATTERN`.
3. **Cache Key & Prompt Builder (`cache-key.ts`, `prompt-builder.ts`)**:
   - Call `normalizePastedRoutine` defensively in `normalizeRoutineCheckupCacheKey`, `buildRoutineRetrievalQuery`, and `formatUserRoutineBlock` (before `.slice(0, 1400)`).
   - In `buildRoutineRetrievalQuery`, include descriptive goal words, `"maintenance"` when `daysPerWeek === 1`, and `"arms biceps triceps forearms"` when `priorityMuscle === "arms"`.
   - In `formatUserRoutineBlock`, emit human-readable labels for Goal, Training Days Per Week (`1 day / week (maintenance)` or `{n} days / week`), Priority Muscle Group (`Legs`, `Arms (Biceps, Triceps & Forearms)`, etc.), and Experience Level (`Beginner` or `Intermediate (3+ yrs. intelligent training)`).
4. **Client UI (`web/src/components/routine-checkup/routine-checkup-client.tsx`)**:
   - Remove `SAMPLE_PASTE_SPLIT` and the `"Load sample Upper/Lower split"` button.
   - Add `Normalize formatting` (`Button` `variant="secondary" size="sm"`) disabled when `routineText.length === 0 || routineText === normalizedPreview`, plus subtle `role="status"` `"Formatted"` confirmation text shown after formatting changes and cleared on any subsequent textarea edit.
   - Update Paste client-side min-length guard to check `normalizePastedRoutine(routineText).length < 20`.
   - Update 3-Step Quick Form defaults (`goal = "balanced-hypertrophy"`) and `<select>` options using the shared label maps and `days = [1, 2, 3, 4, 5, 6, 7]`.
5. **Verification & Playwright MCP QA**:
   - Expand `web/tests/routine-checkup.test.ts` to cover all normalizer edge cases, >= 20% messy fixture compression, cache-key equivalence, > 1,400-raw-char paste preservation, `forearm`/`forearms`/`maintenance` safety signals, all new quick-form combinations, rejected legacy goals and out-of-range days (`0`, `8`, `9`), and descriptive prompt/retrieval output.
   - Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` in `web/`.
   - Run Playwright MCP live-browser verification per [quickstart.md](./quickstart.md) across `390x844`, `768x1024`, and `1440x900` in Dark/Light themes and Gym-Floor/Nerd modes, confirming zero horizontal overflow, zero console/hydration errors, and unchanged `Intermediate+` / `Trained Population` labels on `/` and `/search`.

## Complexity Tracking

> No Constitution Check violations exist; table intentionally omitted.
