# Implementation Plan: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

**Branch**: `010-ui-remediation` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-ui-remediation/spec.md`

## Summary

Remediate the home page (`/`) visual hierarchy, hero backdrop, brand logo prominence, search bar placement, and desktop spatial layout while preserving 100% of existing interactive feed filtering, pagination (12 studies/page), ISR caching (`revalidate = 3600`), theme switching, and secondary route layouts:
1. **Full-Bleed Space Hero Backdrop (`FR-001`, `FR-002`)**: Break out of the `RootLayout` `<main>` container on `/` so `web/public/img/space.png` (`/img/space.png`) spans `100%` of the viewport width edge-to-edge (`0px` horizontal overflow via `overflow-x-clip`) and blends smoothly at its bottom edge into the `#070A12` Deep-Void Dark canvas (and `#F8FAFC` Opt-In Light canvas).
2. **Prominent Brand Logo (`FR-003`)**: Extend `BrandLogo` (`web/src/components/layout/brand-logo.tsx`) with an `xl` variant (`h-16 w-16 sm:h-20 sm:w-20`, `64px`–`80px`) and render it prominently in the upper hero focal area above/accompanying the `SBL NEWS` pixel wordmark and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle while keeping existing `sm`, `md`, and `lg` sizes intact.
3. **Title-Adjacent Search Bar (`FR-004`, `FR-005`)**: Position the search bar (`#feed-search-q` input + `SEARCH` and `ASK AI` arcade buttons + validation alert + logged-out `AskAiOAuthPrompt` drawer) directly beneath the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle inside the hero banner, synchronized with the active `studyDesign` and `trainedOnly` filter state via shared `FeedFilterContext` and `FilterBar` display modes (`"full" | "search-only" | "filters-only"`).
4. **Wide Two-Column Desktop Layout (`FR-006`, `FR-007`, `FR-008`)**: Expand the `/` main content area below the hero to a wide desktop container (`max-w-[1440px]` with balanced `px-4 sm:px-6 lg:px-10 xl:px-12` outer whitespace) using a responsive two-column grid (`grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)] gap-6 lg:gap-8`) that places `TopUsersRail` in the left column and `FeedClient` in the right column occupying **>= 70%** of the content width, while collapsing cleanly on mobile/tablet viewports and leaving all 7 secondary routes untouched (`FR-009`, `FR-010`).

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`) on Node.js 20+ (Next.js 15.2.4 App Router, React 19)

**Primary Dependencies**: Next.js 15.2.4, React 19, Tailwind CSS v4 (`@tailwindcss/postcss` 4.0.9), `@radix-ui/react-slot`, `@radix-ui/react-tabs`, `@supabase/ssr`, `@supabase/supabase-js`, `class-variance-authority`, `clsx`, `tailwind-merge`, `zod` (zero new external dependencies)

**Storage**: N/A (existing Supabase Free PostgreSQL + `pgvector` + browser `localStorage` `sbl_theme` unchanged; zero database migrations)

**Testing**: Vitest 3.0.8 (`npm test`), TypeScript strict typecheck (`npm run typecheck`), Next.js ESLint (`npm run lint`)

**Target Platform**: Vercel Hobby ($0/month recurring) web application supporting mobile, tablet, desktop, and ultra-wide viewports (`320px` to `2560px+`)

**Project Type**: Monorepo web application (`/web`) paired with existing Python ingestion worker (`/pipeline`)

**Performance Goals**: Static/ISR delivery (`revalidate = 3600`) preserved on `/` and `/guidelines`; `0px` horizontal overflow across all viewports; `>= 70%` main content width allocated to the right-hand research feed on desktop (`>= 1024px`); 12 studies per page client pagination

**Constraints**: $0/month recurring spend; zero purple/violet/indigo hues; zero smooth decorative CSS gradients (except the scoped bottom-edge hero-to-canvas fade on `app/page.tsx`), mesh backgrounds, glassmorphism (`backdrop-blur`), blurry drop-shadows, parallax effects, or GIFs; high-contrast legibility across both Default Deep-Void Dark Mode and Opt-In Light Mode; secondary routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) must retain their existing layout widths and compact headers

**Scale/Scope**: 8 approved user-facing page routes (`/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, `/profile/[id]`) and 2 internal Route Handlers (`/auth/callback`, `/api/ai-search`), with layout remediation scoped specifically to `/` and its shared branding/filter components

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Research Gate Evaluation

- **Principle I (Architecture & $0/Month Free-Tier First)**: **PASS**. All changes are confined to `/web` (Next.js App Router, TypeScript `strict: true`, Tailwind CSS v4, shadcn/ui primitives). `web/src/app/page.tsx` remains an `async` Server Component with `export const revalidate = 3600;` (ISR preserved), while interactive search, `"Ask AI"` OAuth prompt, filter synchronization, and 12-per-page pagination execute inside client islands (`FeedFilterProvider`, `FilterBar`, `FeedClient`). Zero new npm dependencies or paid services are introduced.
- **Principle II (Scientific Integrity & Deterministic AI Pipeline)**: **PASS**. Deterministic evidence scoring, badge rendering, `Full-Text` vs. `Abstract-Only` transparency badges, citation-grounded `/api/ai-search` synthesis, and HITL `/admin/review` workflows are untouched.
- **Principle III (Neo-Brutalist Sky Blue Design System)**: **PASS**. Preserves the Deep-Void Dark Mode default (`#070A12` canvas, `#0F172A` surface, `#1E293B` dividers, `#38BDF8` Sky Blue accent) and Opt-In Light Mode (`[data-theme="light"]`), 4-font typography hierarchy (`Silkscreen`, `Space Grotesk`, `Inter`, `JetBrains Mono`), sharp rectangular geometry, `< 2 KB` inline `crispEdges` pixel SVGs, double-frame RPG dialog borders on focal HUDs, and 12-studies/page pagination. Uses the owner-provided `/img/space.png` backdrop exclusively on `/` with a smooth bottom fade into `#070A12` while keeping secondary routes on compact `Silkscreen` headers and readable column widths.
- **Principle IV (Performance, Egress & Security Guardrails)**: **PASS**. Explicit column projections (`STUDY_SUMMARY_COLUMNS`, `TopAuraUser`), `<2,000`-token `/api/ai-search` prompt budget, 7/30-day shared cache lookup, atomic quota RPC, RLS policies, and Zod boundary validation remain intact.
- **Principle V (Scoped Route Discipline)**: **PASS**. Strictly preserves the 8 approved user-facing page routes and 2 internal Route Handlers; zero new routes or endpoints are added.
- **Principle VI (Verification & Deterministic Code Quality)**: **PASS**. Enforces `tsc --noEmit`, `next lint`, and Vitest unit test suites (`brand-logo.test.ts`, `filter-bar.test.ts`, `ui-refactorization.test.ts`, `pagination.test.ts`, `top-nav.test.ts`, `social.test.ts`).

### Post-Design Gate Re-Evaluation (Phase 1 Complete)

- **All Principles (I–VI)**: **PASS**. Phase 1 artifacts ([research.md](./research.md), [data-model.md](./data-model.md), [contracts/ui-remediation-contract.md](./contracts/ui-remediation-contract.md), [quickstart.md](./quickstart.md)) resolve all layout, state synchronization, and test compatibility questions with zero constitutional violations and zero Complexity Tracking exceptions.

## Project Structure

### Documentation (this feature)

```text
specs/010-ui-remediation/
├── plan.md                                  # This file (/speckit-plan command output)
├── research.md                              # Phase 0 output (/speckit-plan command)
├── data-model.md                            # Phase 1 output (/speckit-plan command)
├── quickstart.md                            # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── ui-remediation-contract.md           # Phase 1 UI layout, hero, and filter sync contract
└── tasks.md                                 # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
web/
├── public/
│   └── img/
│       ├── space.png                        # Full-screen-width space hero backdrop asset (/ only)
│       ├── hero-lab.webp                    # Retained static pixel-art asset
│       └── logo.png                         # Brand emblem asset
├── src/
│   ├── app/
│   │   ├── layout.tsx                       # RootLayout (overflow-x-clip on body; max-w-6xl main preserved for secondary routes)
│   │   └── page.tsx                         # / (ISR): Full-bleed space.png hero, BrandLogo size="xl", title-adjacent search bar, and max-w-[1440px] two-column layout (TopUsersRail left + FeedClient right)
│   └── components/
│       ├── layout/
│       │   └── brand-logo.tsx               # BrandLogo component extended with size="xl" (h-16 w-16 sm:h-20 sm:w-20) alongside sm/md/lg
│       ├── feed/
│       │   ├── feed-filter-context.tsx      # Shared client context synchronizing tab, studyDesign, trainedOnly, and totalCount between hero search bar and feed filter deck
│       │   ├── filter-bar.tsx               # FilterBar supporting mode="full" | "search-only" | "filters-only" with top-ordered search row and shared context support
│       │   └── feed-client.tsx              # Research feed column consuming shared filter state and rendering FilterBar (filters-only), StudyCard list, and ArcadePagination
│       └── social/
│           └── top-users-rail.tsx           # Left-column sticky desktop Top Users leaderboard (lg:w-[260px] xl:w-[280px]) and mobile collapsible strip
└── tests/
    ├── brand-logo.test.ts                   # Unit tests verifying sm/md/lg/xl BrandLogo sizes and hero placement
    ├── filter-bar.test.ts                   # Unit tests verifying FilterBar full/search-only/filters-only modes and filter query serialization
    └── ui-refactorization.test.ts           # Design-system compliance tests
```

**Structure Decision**: All changes are confined to the existing `/web` workspace in the `/web` + `/pipeline` monorepo, updating `page.tsx`, `layout.tsx`, `brand-logo.tsx`, `filter-bar.tsx`, `feed-client.tsx`, and `top-users-rail.tsx`, adding a lightweight client context (`feed-filter-context.tsx`) to synchronize hero search with feed filters, and updating the corresponding Vitest unit tests in `web/tests/`.

## Complexity Tracking

> **No Constitution Check violations exist. This table is intentionally empty.**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |
