# Implementation Plan: Admin-Managed Indexed Variables in Guidelines

**Branch**: `011-admin-indexed-variables` | **Date**: 2026-11-30 | **Spec**: [spec.md](file:///C:/Users/allen/Documents/SBLNews/specs/011-admin-indexed-variables/spec.md)

**Input**: Feature specification from `/specs/011-admin-indexed-variables/spec.md`

## Summary

Keep the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) intact on `/guidelines` while adding a client-gated administrator workflow inside the `INDEXED VARIABLES` section so authenticated administrators can create and publish new training variables assigned to any of the three core hubs. The solution preserves static ISR caching (`export const revalidate = 3600;`) on `/guidelines` for all public visitors by mounting the `"Add Variable"` trigger and double-framed RPG dialog inside a client island (`AdminAddVariablePanel`) gated on `useAccountProfile()`, enforces strict defense-in-depth RBAC/RLS + Zod validation in a new `createGuidelineVariableAction` Server Action (`assertAdmin()` + Supabase `guidelines_insert_admin` RLS policy), and upgrades `/pipeline` (`StudyExtractionSchema`, `SupabaseStore`, and `extract_study_metadata`) to dynamically recognize all active guideline variable slugs in `public.guidelines` for `Consensus Drift` alert generation.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`, Next.js 16 App Router on Node.js 20+) in `/web`; Python 3.12 in `/pipeline`

**Primary Dependencies**: Next.js App Router, React 19, Tailwind CSS v4, shadcn/ui primitives + custom `< 2 KB` inline `crispEdges` pixel SVGs, `@supabase/ssr` / `@supabase/supabase-js`, Zod (`/web`); Pydantic v2, `google-genai`, `supabase` Python client (`/pipeline`)

**Storage**: Supabase PostgreSQL (`public.guidelines`, `public.studies`, `public.consensus_drift_alerts`, `public.profiles`) with existing Row-Level Security (`guidelines_select_public` and `guidelines_insert_admin`)

**Testing**: Vitest (`npm test`), TypeScript (`npx tsc --noEmit`), and ESLint (`npm run lint`) in `/web`; `pytest` in `/pipeline`

**Target Platform**: Vercel Hobby ($0/month) with Incremental Static Regeneration (ISR) for `/web`; GitHub Actions scheduled cron ($0/month) for `/pipeline`

**Project Type**: Monorepo with `/web` (Next.js frontend + Server Actions) and `/pipeline` (Python batch literature ingestion worker)

**Performance Goals**: Preserve 100% static/ISR cacheability on `/guidelines` (`revalidate = 3600`) with zero per-request session rendering overhead for public visitors; immediate on-demand ISR cache invalidation (`revalidatePath("/guidelines")`) when an administrator publishes a variable

**Constraints**: $0/month recurring free-tier architecture; zero new user-facing page routes or Next.js Route Handlers (strictly adhering to the 8 approved page routes and 2 internal Route Handlers); no `SELECT *` queries; strict 16-bit retro-RPG gallery design system compliance across default dark (`#070A12`) and opt-in light (`[data-theme="light"]`) themes; automated pipeline must never directly mutate `public.guidelines`

**Scale/Scope**: 3 fixed Core Evidence Hubs, dynamic `INDEXED VARIABLES` directory (5 seeded variables expandable by administrators to tens of variables), ~7 modified/new files across `/web` and `/pipeline`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Phase 0 Gate Evaluation

| Principle | Status | Evaluation |
|-----------|--------|------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | Operates entirely within `/web` (Vercel Hobby) and `/pipeline` (GitHub Actions) on Supabase Free. `/guidelines` remains an ISR Server Component (`revalidate = 3600`) using the cookie-free `createPublicClient()`, while the admin creation control is mounted as a client-side island (`AdminAddVariablePanel`). Zero new dependencies, ORMs, or paid services. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | Only human administrators can publish new variables on `/guidelines` via `createGuidelineVariableAction`. In `/pipeline`, `SupabaseStore.fetch_active_guideline_slugs()` reads active slugs from `public.guidelines` so newly ingested systematic reviews/meta-analyses matching new variables queue `Consensus Drift` alerts in `/admin/review` without ever mutating `public.guidelines` directly. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | Preserves the compact `Silkscreen` `h1` header, 3-column `CORE EVIDENCE HUBS` grid, and 4-column `INDEXED VARIABLES` directory with `112px–120px` `PixelEmblemTile` headers and clean `bg-surface/40 border-b border-divider` reading surfaces. The admin creation modal/drawer uses the focal double-frame RPG dialog (`<Card variant="dialog">`), `Silkscreen` CTA buttons with arcade press states, `JetBrains Mono` labels/slug preview, and zero purple/violet/indigo hues or blurry shadows in both dark and light themes. |
| **IV. Performance, Egress & Security Guardrails** | PASS | All queries use explicit column projections (`GUIDELINE_COLUMNS`, `ANCHOR_STUDY_OPTION_COLUMNS`, `STUDY_SUMMARY_COLUMNS`)—never `SELECT *`. `createGuidelineVariableAction` enforces `assertAdmin()` (`401`/`403`), Zod runtime validation (`CreateGuidelineVariableSchema`), and PostgreSQL RLS (`guidelines_insert_admin` with `WITH CHECK (public.is_admin())`). |
| **V. Scoped Route Discipline** | PASS | Introduces zero new page routes and zero new Route Handlers. All UI lives inside `/guidelines` and mutations use Next.js Server Actions in `web/src/lib/actions/moderation.ts`. |
| **VI. Verification & Deterministic Code Quality** | PASS | Covered by deterministic unit tests in `/web` (Zod validation, slug normalization/collision handling, admin RBAC enforcement, ISR & UI contract checks) and `/pipeline` (`pytest` tests for dynamic `GuidelineSlugStr` validation and `Consensus Drift` alert generation for newly added variable slugs). |

### Post-Phase 1 Gate Re-Evaluation

All six Constitution Principles remain **PASS** after Phase 1 design (`data-model.md`, `contracts/admin-guideline-variable.md`, `quickstart.md`). No schema-breaking migrations, unapproved routes, or third-party dependencies were introduced.

## Project Structure

### Documentation (this feature)

```text
specs/011-admin-indexed-variables/
├── plan.md                                  # This file (/speckit-plan command output)
├── research.md                              # Phase 0 output (/speckit-plan command)
├── data-model.md                            # Phase 1 output (/speckit-plan command)
├── quickstart.md                            # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── admin-guideline-variable.md          # Phase 1 output (/speckit-plan command)
└── tasks.md                                 # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   └── guidelines/
│   │       └── page.tsx                     # ISR Server Component passing guidelines + anchorStudyOptions to HubGrid & VariableDirectory
│   ├── components/
│   │   └── guidelines/
│   │       ├── admin-add-variable-panel.tsx # NEW: Client-gated admin "+ ADD VARIABLE" trigger & double-framed RPG creation dialog
│   │       ├── hub-grid.tsx                 # Existing 3-column Core Evidence Hubs grid (unchanged 3 hubs, reflects new variables dynamically)
│   │       └── variable-directory.tsx       # Mounts AdminAddVariablePanel in the INDEXED VARIABLES header bar
│   └── lib/
│       ├── actions/
│       │   └── moderation.ts                # Adds createGuidelineVariableAction with assertAdmin(), slug collision check, display_order & revalidatePath
│       ├── queries/
│       │   └── guidelines.ts                # Adds egress-safe getPublishedAnchorStudyOptions() alongside getLivingGuidelines()
│       └── validations/
│           └── moderation.ts                # Adds slugifyGuidelineVariableName() and CreateGuidelineVariableSchema
└── tests/
    └── validations.test.ts                  # Unit tests for slugifyGuidelineVariableName, CreateGuidelineVariableSchema, and admin variable workflow

pipeline/
├── src/
│   ├── cli.py                               # Fetches active guideline slugs from SupabaseStore and passes them to extract_study_metadata
│   ├── models.py                            # Replaces hardcoded 5-slug literal on StudyExtractionSchema with dynamic kebab-case GuidelineSlugStr + DEFAULT_GUIDELINE_SLUGS
│   ├── extraction/
│   │   └── gemini_extractor.py              # Accepts active_guideline_slugs and injects them into the extraction prompt
│   └── storage/
│       └── supabase_store.py                # Adds read-only fetch_active_guideline_slugs() helper
└── tests/
    ├── test_drift_alerts.py                 # Verifies Consensus Drift alert creation for newly added dynamic variable slugs
    └── test_models.py                       # Verifies StudyExtractionSchema accepts dynamic kebab-case slugs and rejects malformed slugs
```

**Structure Decision**: Existing `/web` + `/pipeline` monorepo layout. All `/web` changes fit within existing `src/app/guidelines`, `src/components/guidelines`, `src/lib/actions`, `src/lib/queries`, and `src/lib/validations` directories; all `/pipeline` changes update the existing `src/models.py`, `src/extraction/gemini_extractor.py`, `src/storage/supabase_store.py`, and `src/cli.py` modules.

## Complexity Tracking

> No Constitution violations; table omitted.
