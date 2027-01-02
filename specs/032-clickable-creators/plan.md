# Implementation Plan: Clickable Creators & Creator-Scoped Search

**Branch**: `032-clickable-creators` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/032-clickable-creators/spec.md`

## Summary

Deliver **Option B — Lightweight Dedicated Creator Pages**: convert creator names across video breakdown cards (`StudyCard` on `/`, `/feed`, `/search`, and `/creators/[slug]`), video detail headers (`MetadataBreakdown` on `/study/[id]`), and AI citation cards (`AiSynthesisPanel`) into 1-click internal links to `/creators/[slug]` while keeping explicit outbound YouTube channel links accessible on both `/study/[id]` and the creator page header. Implement `/creators/[slug]` as an ISR-cached (`revalidate = 3600`) page with a compact `Silkscreen` `h1` header, resilient resolution across `public.creators` (`creator_slug`) and `public.curated_channels` (`channel_id` fallback), and a `CreatorPageClient` island supporting paginated browsing/sorting/filtering (via existing `getFeedStudiesPageAction`), inline creator-scoped hybrid search (via a new Zod-validated `"use server"` action `searchCreatorVideosAction` calling `searchStudiesHybrid`), and `"Ask AI"` handoff to `/search?ai=1&channel_id=...&q=...` with zero new Route Handlers and zero SQL migrations.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2 (App Router)  
**Primary Dependencies**: Next.js App Router, `@supabase/supabase-js`, `@supabase/ssr`, `zod`, Tailwind CSS v4, shadcn/ui primitives + inline pixel SVGs (`@/components/ui/pixel-icons`)  
**Storage**: Supabase PostgreSQL + `pgvector` (read-only queries against existing `public.creators`, `public.curated_channels`, `public.studies`, and `public.search_studies_hybrid` RPC; 0 SQL migrations)  
**Testing**: Vitest (`npm run test`), `tsc --noEmit` (`npm run typecheck`), ESLint (`npm run lint`), `npm run build`, and Playwright MCP (`playwright`) live browser verification across Dark/Light themes, Gym-Floor/Nerd modes, and `390x844` / `768x1024` / `1440x900` viewports  
**Target Platform**: Vercel Hobby ($0/month) web runtime + Supabase Free ($0/month)  
**Project Type**: Monorepo web application (`/web` only; `/pipeline` untouched)  
**Performance Goals**: ISR (`revalidate = 3600`) on `/creators/[slug]` matching `/`, `/feed`, and `/guidelines`; zero `SELECT *`; paginated `12` items/page (`FEED_PAGE_SIZE`); zero horizontal overflow across viewports  
**Constraints**: $0/month recurring free-tier budget; 0 new Next.js Route Handlers (strictly 3); 0 new third-party dependencies; 0 raw transcript or `chunk_text` exposure; formal `MINOR` Constitution amendment (`2.5.0 -> 2.6.0`, `13 -> 14` approved user-facing routes) required before implementation completion  
**Scale/Scope**: 1 new user-facing route (`/creators/[slug]` + `not-found.tsx`), 1 new Server Action file, 1 new creator query/link helper module, 1 new client island (`CreatorPageClient`), and targeted updates to `StudyCard`, `MetadataBreakdown`, `AiSynthesisPanel`, `AiSearchWorkspace`, and server pages (`/`, `/feed`, `/search`, `/study/[id]`)

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated after Phase 1 design against Constitution v2.5.0.*

| Principle | Pre-Design Status | Post-Design Status | Notes / Verification |
|-----------|-------------------|--------------------|----------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | `/creators/[slug]` uses ISR (`revalidate = 3600`) with zero `searchParams`/`cookies()`/`headers()` in the Server Component; interactive browse/search lives inside `CreatorPageClient`; zero new paid services, SDKs, or ORMs. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | Preserves attribution-first embeds and explicit 1-click outbound YouTube channel links on `/study/[id]` and `/creators/[slug]` header; displays non-affiliation cue linking to `/guide#disclaimer`; zero raw transcript or `chunk_text` exposure; deterministic SQL/hybrid retrieval only. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Compact `Silkscreen` `h1` header (no tall hero banner); `max-w-4xl` reading column on `#070A12` Dark default + `[data-theme="light"]` Light toggle; focal HUD framing reserved for the creator search/filter deck; full `Gym-Floor` vs. `Nerd Mode` support; zero purple/violet/indigo hues or blurry shadows. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Explicit column projections (`PUBLIC_CREATOR_COLUMNS`, `PUBLIC_CHANNEL_CREATOR_COLUMNS`, `STUDY_SUMMARY_COLUMNS`); zero `SELECT *`; cookie-free `createPublicClient()` respecting existing RLS (`creators_select_active`, `curated_channels_select_public`, `studies_select_published_or_admin`); Zod validation on `[slug]` and `searchCreatorVideosAction`; safe YouTube URL allowlist validation. |
| **V. Scoped Route Discipline** | **AMENDMENT REQUIRED (FR-014)** | **AMENDMENT REQUIRED (FR-014)** | Expands approved user-facing page routes from `13 -> 14` (adding `/creators/[slug]`) while keeping internal Next.js Route Handlers at `3` (inline search uses a `"use server"` Server Action, matching `getFeedStudiesPageAction` and routine actions). Authorized by `.specify/assessments/clickable-creators/decision.md` (`go`, Option B) pending formal `MINOR` Constitution amendment (`2.5.0 -> 2.6.0`) prior to implementation completion. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Plan includes `tsc --noEmit`, ESLint, Vitest unit tests for creator link/URL/resolution/action logic, `npm run build`, and Playwright MCP live browser verification across Dark/Light, Gym-Floor/Nerd, and `390x844` / `768x1024` / `1440x900` viewports. |

## Project Structure

### Documentation (this feature)

```text
specs/032-clickable-creators/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── creator-page-contracts.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
.specify/memory/
└── constitution.md                                  # MINOR amendment 2.5.0 -> 2.6.0 (Principle I, III, V: 13 -> 14 routes)

web/src/
├── app/
│   ├── page.tsx                                     # Pass creatorSlugByChannelId to home preview StudyCards
│   ├── feed/page.tsx                                # Pass creatorSlugByChannelId to FeedClient
│   ├── search/page.tsx                              # Pass creatorSlugByChannelId to StudyCards & AiSearchWorkspace
│   ├── study/[id]/page.tsx                          # Resolve creatorHref and pass to MetadataBreakdown
│   └── creators/[slug]/
│       ├── page.tsx                                 # NEW: ISR (revalidate = 3600) dedicated creator page
│       └── not-found.tsx                            # NEW: Clean 404 creator-not-found state
├── components/
│   ├── creators/
│   │   └── creator-page-client.tsx                  # NEW: Client island for browse/sort/filter + inline hybrid search + Ask AI handoff
│   ├── feed/
│   │   ├── feed-client.tsx                          # Forward creatorSlugByChannelId to StudyCard
│   │   └── study-card.tsx                           # Render creator_name as internal Link to /creators/[slug]
│   ├── search/
│   │   ├── ai-search-workspace.tsx                  # Forward creatorSlugByChannelId; preserve inactive channelId option
│   │   └── ai-synthesis-panel.tsx                   # Render cited creator_name as internal Link to /creators/[slug]
│   └── study/
│       └── metadata-breakdown.tsx                   # Internal creator Link + explicit outbound YouTube Channel ↗ link
└── lib/
    ├── actions/
    │   └── creators.ts                              # NEW: Zod-validated searchCreatorVideosAction ("use server")
    ├── creators/
    │   └── links.ts                                 # NEW: Pure buildCreatorHref, toSafeYouTubeChannelUrl, slug/channel validation
    └── queries/
        ├── creators.ts                              # NEW: fetchCreatorSlugMap & resolvePublicCreator (explicit projections)
        ├── projections.ts                           # Add optional channel_id?: string | null to AiCitationStudy
        └── studies.ts                               # Populate channel_id on AiCitationStudy mapping

web/src/__tests__/ (or colocated *.test.ts matching existing Vitest layout)
└── creators.test.ts                                 # NEW: Unit tests for links, URL sanitization, resolution, and action validation
```

**Structure Decision**: Confine all code changes strictly to `/web` (plus the `.specify/memory/constitution.md` `2.5.0 -> 2.6.0` amendment). No `/pipeline` changes and no `supabase/migrations` SQL files are required.

## Complexity Tracking

> **Constitution Check Violation Requiring Formal Amendment Gate**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| **Principle V: 13 -> 14 approved user-facing page routes** (adding `/creators/[slug]`) | Dedicated, shareable creator pages are the core requirement of Spec FR-003 and the approved Option B verdict in `.specify/assessments/clickable-creators/decision.md`, giving visitors a persistent creator header (display name, published count, outbound YouTube channel link, non-affiliation cue) and inline creator-scoped search without losing creator context. | Option A (pre-filtered `/feed?channel_id=...` / `/search?channel_id=...` keeping 13 routes) was explicitly rejected during assessment because it lacks a dedicated shareable creator destination, creator attribution header, and focused creator-scoped browsing/search experience. Mitigated by executing a formal `MINOR` Constitution amendment (`2.5.0 -> 2.6.0`) as an explicit gate prior to implementation completion (FR-014) while keeping internal Route Handlers strictly at `3`. |
