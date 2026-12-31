# Implementation Plan: Guide Section and Creator Attribution Disclaimer

**Branch**: `027-guide-disclaimer` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/027-guide-disclaimer/spec.md`

## Summary

Add a static, plain-English `/guide` onboarding page with an anchorable **Creator Attribution & Non-Affiliation Disclaimer** (`#disclaimer`), replace `Methodology` with `Guide` in the 5-link `TopNav` (keeping `Methodology` in `SiteFooter` and cross-linked from `/guide`), and add a concise global non-affiliation notice in `SiteFooter` linking directly to `/guide#disclaimer`. The route uses `export const dynamic = "force-static"` with zero runtime database queries, zero AI quota usage, and strict adherence to SBL News's Neo-Brutalist Sky Blue design system across Dark (default) and Light themes.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2 (App Router)  
**Primary Dependencies**: `next`, `react`, `tailwindcss` v4, existing internal UI primitives (`BrandLogo`, `Badge`, `PixelEmblemTile`, `Button`)  
**Storage**: N/A (purely static route; zero database tables, migrations, or runtime queries)  
**Testing**: Vitest 3.0 (`npm test`), TypeScript (`npm run typecheck`), ESLint (`npm run lint`), Next.js production build (`npm run build`), plus Playwright MCP live-browser verification across `390×844`, `768×1024`, and `1440×900` in Dark & Light themes  
**Target Platform**: Web (Vercel Hobby `$0/month` static edge delivery)  
**Project Type**: Monorepo web application (`/web` workspace only; `/pipeline` untouched)  
**Performance Goals**: Zero runtime DB queries, zero AI inference calls, static HTML served directly from edge (`force-static`), zero layout shift or horizontal overflow  
**Constraints**: `$0/month` free tier; zero new dependencies or env vars; Constitution Principle III Neo-Brutalist Sky Blue tokens; sticky-header-safe `#disclaimer` anchor scrolling (`scroll-mt-28 md:scroll-mt-20`); active-feature-only guide content while `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is `false`  
**Scale/Scope**: 1 new static page route (`/guide`), 2 updated shared layout components (`TopNav`, `SiteFooter`), 1 updated unit test file (`tests/top-nav.test.ts`), and 1 new unit test file (`tests/guide-and-footer.test.ts`)

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated post-Phase 1 design against Constitution v2.4.0.*

| Principle | Pre-Research Status | Post-Design Status | Compliance Evidence |
|-----------|--------------------|--------------------|---------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | `/guide` uses `export const dynamic = "force-static"` with zero Supabase, DB, or AI imports. Zero new dependencies or paid services. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | Global `SiteFooter` displays concise non-affiliation notice linking to `/guide#disclaimer`; `/guide#disclaimer` explicitly states independent aggregator status, non-affiliation, zero video ownership, YouTube-direct embeds/links, zero public raw transcripts, and GitHub Issues opt-out/contact path. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Compact `Silkscreen` `h1` (no hero banner), `max-w-4xl` centered reading column, clean `#070A12` / `#0F172A` surfaces with `1px solid #1E293B` hairline dividers (no bright box-inside-a-box outlines), `PixelEmblemTile` inline SVGs, sharp corners (`rounded-sm`), arcade press states, and active-feature-only documentation (no disabled social features listed as active). |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Zero DB queries, zero egress, zero RLS changes, zero PII/email exposure (GitHub Issues used for creator contact). |
| **V. Scoped Route Discipline** | PASS | PASS | `/guide` is explicitly authorized as the 12th approved user-facing page route in Constitution v2.4.0. Zero new API Route Handlers. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Automated `tsc --noEmit`, ESLint, Vitest (`top-nav.test.ts` + `guide-and-footer.test.ts`), `npm run build`, and Playwright MCP multi-viewport/dual-theme live-browser verification planned. |

**Gate Result**: ALL GATES PASS (zero violations; no Complexity Tracking exceptions required).

## Project Structure

### Documentation (this feature)

```text
specs/027-guide-disclaimer/
├── plan.md                                 # This file (/speckit-plan output)
├── research.md                             # Phase 0 technical decisions & rationale
├── data-model.md                           # Phase 1 static content & nav data models
├── quickstart.md                           # Phase 1 runnable validation & QA guide
├── contracts/
│   └── ui-routes-and-navigation.md         # Phase 1 route, TopNav, and SiteFooter contract
└── tasks.md                                # Phase 2 output (/speckit-tasks - not created here)
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   └── guide/
│   │       └── page.tsx                    # NEW: Static /guide page + #disclaimer section
│   └── components/
│       └── layout/
│           ├── top-nav.tsx                 # EDIT: Replace Methodology with Guide in 5-link NAV_LINKS
│           └── site-footer.tsx             # EDIT: Add Guide link + global non-affiliation notice -> /guide#disclaimer
└── tests/
    ├── top-nav.test.ts                     # EDIT: Update 5-link assertions (Guide replaces Methodology) + /guide active state
    └── guide-and-footer.test.ts            # NEW: Static guard, 6-feature coverage, #disclaimer policy, and SiteFooter tests
```

**Structure Decision**: Scoped exclusively to the existing `/web` Next.js App Router workspace. No `/pipeline` or `/supabase` files are modified because `/guide` is a pure static informational route with zero database or ingestion dependencies.

## Verification & Playwright MCP Plan

Per Constitution Principle VI and Workflow Gate 4 (required for `/web` UI changes):
1. **Static & Unit Gates** (in `web/`):
   - `npm run typecheck` (`tsc --noEmit`)
   - `npm run lint` (`next lint`)
   - `npm test` (`vitest run`, verifying `top-nav.test.ts` and `guide-and-footer.test.ts`)
   - `npm run build` (confirming `/guide` builds as `○ Static`)
2. **Playwright MCP Live-Browser Verification** (against local `web` instance):
   - Routes: `/`, `/guide`, `/guide#disclaimer`, `/guidelines`
   - Viewports: `390×844` (mobile), `768×1024` (tablet), `1440×900` (desktop)
   - Themes: Deep-Void Dark (default) and Light (`[data-theme="light"]`)
   - Assertions:
     - Active `Guide` highlight in `TopNav` on `/guide`
     - All 6 active feature launch links and `/methodology` + `/architecture` cross-links work cleanly
     - Clicking the global `SiteFooter` non-affiliation notice jumps to `/guide#disclaimer` without sticky-header overlap
     - Zero horizontal overflow (`scrollWidth <= innerWidth`), zero console/hydration errors, zero failed network requests

## Complexity Tracking

> No Constitution Check violations. No complexity exceptions required.
