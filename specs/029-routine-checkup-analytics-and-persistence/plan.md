# Implementation Plan: Routine Checkup v2 — Volume Analytics, Hybrid Split Generation, Exports & Persistence

**Branch**: `029-routine-checkup-analytics-and-persistence` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/029-routine-checkup-analytics-and-persistence/spec.md`

## Summary

Upgrade Routine Checkup into a full v2 workout analytics, split-optimization, export, and persistence workspace:
1. Pure deterministic direct-sets-only weekly volume analytics (`volume-analytics.ts`) covering all 11 anatomical muscle groups, 1-day template scaling, session/weekly junk-volume thresholds, and 4 antagonist ratios.
2. Hybrid v2 split generation combining deterministic auto-tweaks (`v2-generator.ts`) with optional 1-click AI rewrite (`includeRewrite: boolean`) inside `/api/routine-checkup` under `< 7,900`-char serialized JSON and isolated cache keys.
3. Workout app exporters (`exporters.ts`) for Hevy CSV, Strong CSV, Generic CSV, and Markdown (omitting Tracked.gg cleanly).
4. Guest `localStorage` persistence (`"sbl_saved_routines"`, max 3 splits), signed-in PostgreSQL persistence (`public.user_routines` max 10 splits via advisory-locked trigger + `public.routine_audits` via Server Actions), and deduplicated overflow-safe sign-in auto-merge in `AccountProfileProvider`.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2 (App Router), PostgreSQL 15+  
**Primary Dependencies**: `next`, `react`, `zod`, `@supabase/ssr`, `@supabase/supabase-js`, `tailwindcss` v4  
**Storage**: Supabase PostgreSQL (`public.user_routines`, `public.routine_audits` via `20261231010000_user_routines_and_audits.sql`) + browser `localStorage` (`"sbl_saved_routines"`)  
**Testing**: Vitest 3.0 (`routine-analytics.test.ts`, `routine-persistence.test.ts`, `routine-checkup.test.ts`, `routine-preparser.test.ts`), `tsc --noEmit`  
**Target Platform**: Web (Vercel Hobby + Supabase Free `$0/month`)  
**Project Type**: `/web` Next.js App Router + `/supabase/migrations` (zero `/pipeline` changes)  
**Performance Goals**: Zero LLM tokens for volume analytics or deterministic v2 generation; client-side post-mount hydration of saved cloud splits so `/` and `/routine-checkup` remain ISR/static-compatible (`0` SSR `cookies()`)  
**Constraints**: Constitution `v2.5.0`: no 4th Route Handler (Server Actions only), no `SELECT *`, no `lucide-react`, no purple/indigo hues, single `<h1>` per page (`RoutineCheckupClient` uses `<h2>`/`<h3>` only), `useOptionalAccountProfile()` safe outside provider  

## Constitution Check

*GATE: Evaluated against Constitution v2.5.0.*

| Principle | Status | Compliance Evidence |
|-----------|--------|---------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | Zero paid services, zero extra SDKs, Server Actions instead of a 4th Route Handler, client-side hydration of saved splits preserves ISR on `/` and `/routine-checkup`. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | Direct-sets-only math & deterministic v2 adjustments never rely on ungrounded LLM guesses; AI rewrite reuses grounded Playbook + `pgvector` retrieval. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | Uses `#070A12`/`#0F172A`/`#38BDF8` & pastel badge tokens, inline `<2 KB` `pixel-icons.tsx` SVGs, `<h2>`/`<h3>` headings inside `RoutineCheckupClient` (preserving single `<h1>`). |
| **IV. Performance, Egress & Security Guardrails** | PASS | Explicit column projections (`USER_ROUTINE_SUMMARY_COLUMNS`), `(select auth.uid()) = user_id` RLS, `pg_advisory_xact_lock` max-10 trigger, `< 7,900`-char AI JSON bound, isolated `rewrite=1|0` cache key. |
| **V. Scoped Route Discipline** | PASS | Zero new page routes or Route Handlers; uses existing `/routine-checkup` and `/api/routine-checkup` plus Server Actions. |
| **VI. Verification & Deterministic Code Quality** | PASS | Full `tsc --noEmit` + Vitest coverage (`routine-analytics.test.ts`, `routine-persistence.test.ts`, `routine-checkup.test.ts`, `routine-preparser.test.ts`). |

**Gate Result**: ALL GATES PASS.

## Project Structure

```text
specs/029-routine-checkup-analytics-and-persistence/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/requirements.md
└── contracts/routine-analytics-and-persistence.md

supabase/migrations/
└── 20261231010000_user_routines_and_audits.sql

web/src/
├── lib/
│   ├── routine-checkup/
│   │   ├── volume-analytics.ts
│   │   ├── v2-generator.ts
│   │   ├── exporters.ts
│   │   ├── guest-routines.ts
│   │   ├── schema.ts
│   │   ├── prompt-builder.ts
│   │   └── cache-key.ts
│   ├── validations/routines.ts
│   ├── queries/routines.ts
│   └── actions/routines.ts
├── app/
│   ├── api/routine-checkup/route.ts
│   └── routine-checkup/page.tsx
└── components/
    ├── layout/account-profile-provider.tsx
    └── routine-checkup/
        ├── volume-analytics-panel.tsx
        ├── saved-routines-drawer.tsx
        └── routine-checkup-client.tsx

web/tests/
├── routine-analytics.test.ts
├── routine-persistence.test.ts
└── routine-checkup.test.ts
```

## Complexity Tracking

> No Constitution Check violations. No complexity exceptions required.
