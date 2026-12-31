# Implementation Plan: Workout Split Pre-Parser, Confirmation Step, Clean-Data Guidance & Criteria Score

**Branch**: `025-routine-preparser-review-score` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/025-routine-preparser-review-score/spec.md`

## Summary

Upgrade the `/routine-checkup` Paste workflow with a zero-token, deterministic multi-format pre-parser (Strong, Hevy, CSV/TSV spreadsheets, and freeform plain-text notes) that strips export boilerplate and structures workouts around the five core audit variables (**Muscle(s) trained**, **Sets**, **Reps**, **RIR / RPE**, and **Weekly frequency**). Introduce a lightweight **"Confirm your parsed split"** review step before calling `/api/routine-checkup` (protecting daily free-tier quotas), complete with inline edits for flagged missing/unrecognized fields, a top single-click **"Looks good — Run Checkup"** fast path when all five variables are cleanly detected, explicit `RIR/RPE: unspecified` serialization when omitted, deterministic `<= 1,400`-character canonical compaction for cache reuse, an upfront clean-data disclaimer on the Paste deck, and a deterministic `0–100` Audit Readiness Score (`20` points per core variable) paired with an accessible hover/focus/tap `?` criteria tooltip.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`) on Next.js 15.2 (App Router), React 19  
**Primary Dependencies**: Tailwind CSS v4, Zod 3.24, shadcn/ui primitives + inline `< 2 KB` `crispEdges` pixel SVGs (zero new npm dependencies)  
**Storage**: N/A — client-side in-memory draft state; reuses existing Supabase `ai_search_cache` via `/api/routine-checkup` with zero schema migrations  
**Testing**: Vitest 3.0 (`npm run test`), `tsc --noEmit` (`npm run typecheck`), ESLint (`npm run lint`), `npm run build`, and Playwright MCP (`playwright`) live browser verification across `390x844`, `768x1024`, and `1440x900` viewports  
**Target Platform**: Web application deployed on Vercel Hobby (`$0/month`)  
**Project Type**: Web application (`/web` workspace inside SBL News monorepo; `/pipeline` untouched)  
**Performance Goals**: Synchronous client-side pre-parsing, scoring, and canonical serialization in `< 10 ms` for pastes up to `8,000` characters; zero extra network requests or LLM tokens before user confirmation  
**Constraints**: `$0/month` recurring cost; zero extra LLM calls; canonical summary strictly `<= 1,400` characters so `/api/routine-checkup` stays strictly `< 2,000` prompt tokens; zero new routes, Route Handlers, DB migrations, or third-party packages; strict Neo-Brutalist Sky Blue design tokens across Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes  
**Scale/Scope**: Scoped entirely to `/routine-checkup` UI components, `web/src/lib/routine-checkup/*` deterministic modules, a targeted prompt rule in `prompt-builder.ts`, and `web/tests/*` unit tests; 3-step quick form unchanged

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-verified after Phase 1 design.*

| Principle | Pre-Design Check | Post-Design Check | Compliance Notes |
|-----------|------------------|-------------------|------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Pure client-side TypeScript pre-parser, scorer, and accessible tooltip; zero extra LLM calls, zero new npm packages, zero DB migrations, zero Redis/orchestrators. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | 100% deterministic parsing, muscle-group heuristics, and `0–100` completeness scoring (`20` pts/variable). Never arbitrarily scores creator authority or evidence quality; explicitly passes `RIR/RPE: unspecified` rather than fabricating defaults. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | All new surfaces (`ConfirmSplitPanel`, `ReadinessScoreBadge`, clean-data disclaimer, `?` tooltip) use existing CSS tokens (`bg-canvas`, `bg-surface`, `border-border`, `shadow-card`, `bg-badge-meta`/`trained`/`abstract`), `rounded-sm`, `Silkscreen`/`Space Grotesk`/`Inter`/`JetBrains Mono`, and inline pixel SVGs; zero purple/violet/indigo hues, gradients, or blur; works in both Deep-Void Dark and Light themes and Gym-Floor/Nerd modes. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Client-side validation & pre-parsing reject empty/non-workout/prompt-injection pastes before any network request or quota deduction. Canonical summary capped strictly at `<= 1,400` chars preserving `< 2,000`-token budget and deterministic SHA-256 cache-key reuse. |
| **V. Scoped Route Discipline** | PASS | PASS | Zero new page routes or Route Handlers; operates exclusively inside approved `/routine-checkup` and `/api/routine-checkup`. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Plan includes `tsc --noEmit`, ESLint, `npm run build`, comprehensive Vitest fixtures (Strong, Hevy, CSV/TSV, freeform, compaction, scoring, cache equivalence), and conditional Playwright MCP live-browser QA across `390x844`, `768x1024`, `1440x900`, Dark/Light themes, and Gym-Floor/Nerd modes. |

## Project Structure

### Documentation (this feature)

```text
specs/025-routine-preparser-review-score/
├── plan.md                              # This file (/speckit-plan output)
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── quickstart.md                        # Phase 1 output
├── contracts/
│   └── preparser-and-api.md             # Phase 1 output
└── tasks.md                             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   ├── routine-checkup/
│   │   │   └── page.tsx                 # Existing page (unchanged route)
│   │   └── api/
│   │       └── routine-checkup/
│   │           └── route.ts             # Existing POST handler (unchanged contract)
│   ├── components/
│   │   └── routine-checkup/
│   │       ├── routine-checkup-client.tsx   # Updated Paste tab: disclaimer + 2-stage flow (paste -> confirm -> results)
│   │       ├── confirm-split-panel.tsx      # New lightweight "Confirm your parsed split" inline review step
│   │       └── readiness-score-badge.tsx    # New deterministic 0-100 score badge + accessible `?` criteria tooltip
│   └── lib/
│       └── routine-checkup/
│           ├── normalizer.ts            # Existing low-level sanitizer (preserved)
│           ├── muscle-map.ts            # New finite heuristic exercise-to-muscle map + fallback
│           ├── pre-parser.ts            # New Strong/Hevy/CSV/TSV/freeform deterministic pre-parser
│           ├── readiness-score.ts       # New deterministic 0-100 (20 pts x 5 variables) scorer
│           ├── canonicalizer.ts         # New <= 1,400-char canonical serializer & multi-stage compactor
│           ├── prompt-builder.ts        # Updated system prompt rule for `RIR/RPE: unspecified`
│           ├── cache-key.ts             # Existing SHA-256 normalizer (reused as-is)
│           └── schema.ts                # Existing Zod schemas & safety guard (reused as-is)
└── tests/
    ├── routine-checkup.test.ts          # Existing + updated client smoke tests
    └── routine-preparser.test.ts        # New fixture suite: Strong/Hevy/CSV/TSV/freeform, compaction, score, cache equivalence
```

**Structure Decision**: All changes live inside the existing `/web` workspace under `web/src/lib/routine-checkup/`, `web/src/components/routine-checkup/`, and `web/tests/`. No `/pipeline` files, database migrations, or new routes are needed.

## Verification Strategy (Playwright MCP + Automated Gates)

Because this feature modifies user-facing `/web` UI on `/routine-checkup`, implementation and verification MUST execute:
1. **Static & Unit Gates**: `npm run typecheck`, `npm run lint`, `npm run test` (Vitest), and `npm run build` in `/web`.
2. **Playwright MCP Browser Verification (`playwright`)**: Against a local `/web` server on `/routine-checkup` across `390x844` (mobile), `768x1024` (tablet), and `1440x900` (desktop), covering:
   - Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes
   - Gym-Floor Mode and Nerd Mode
   - Clean-data disclaimer visibility (all 5 variables named)
   - Invalid paste rejection with zero `/api/routine-checkup` network call
   - Messy export -> `"Confirm your parsed split"` review step -> inline edit -> live score update to `100/100` -> top single-click `"Looks good — Run Checkup"` button visibility -> `"Back to edit paste"` text preservation (all with zero uncached LLM calls triggered during layout/UI checks)
   - `?` criteria tooltip interaction via hover, keyboard focus (`Tab`), touch/click, and `Escape` dismissal with zero viewport clipping or horizontal overflow
   - 3-Step Quick Form regression check
   - Clean `browser_console_messages` (zero errors / hydration warnings)

## Complexity Tracking

No Constitution violations were identified; no waivers or amendments are required.
