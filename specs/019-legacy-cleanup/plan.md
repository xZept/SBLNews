# Implementation Plan: Legacy Feature Cleanup

**Branch**: `019-legacy-cleanup` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/019-legacy-cleanup/spec.md`

## Summary

Execute Option A (`Targeted UI/UX Cleanup`) strictly inside `/web` without altering database schemas, RPCs, manual ingestion internals, or `/pipeline` modules:
1. Remove the obsolete Supadata-era `MONTHLY CAPTION CREDIT METER` UI section, its page-level `fetchMonthlyCaptionCreditUsage()` query, and stale monthly-credit copy from `/admin/review` (and the `Credits used this month` display snippet in `ManualVideoSubmissionForm`), while preserving manual submission, curated channels, AI cache controls, `Consensus Drift` alerts, pending queue moderation, and admin RBAC.
2. Replace the misleading `Daily` / `Weekly` / `Top` tabs on `/` with Reddit-style 2-layer controls: a **Sort** selector (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`; default `New`) paired with a **Time Range** selector (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`; default `All Time`). Consolidate `getFeedStudiesPage()` into a single Supabase PostgREST request (`.select(STUDY_SUMMARY_COLUMNS, { count: "exact" })`) to eliminate duplicate count+data round-trips while preserving `revalidate = 3600` ISR on `/` and graceful fallback for deprecated URL parameters (`?tab=daily`, etc.).
3. Preserve the `Trained Focus` (`trainedOnly`) filter toggle on `/` and `/search` and the `Trained Population` card badge per clarification, while maintaining full Neo-Brutalist Sky Blue compliance across both Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`) on Node.js 20+ (Next.js 15.2.4 App Router, React 19.0)

**Primary Dependencies**: Next.js App Router, Tailwind CSS v4, shadcn/ui primitives, Zod 3.24, `@supabase/ssr` & `@supabase/supabase-js` (zero new dependencies added)

**Storage**: Supabase PostgreSQL (`public.studies` read-only via existing `STUDY_SUMMARY_COLUMNS` projection; zero schema/RPC/migration changes per FR-006)

**Testing**: Vitest 3.0 (`npm test`), TypeScript strict check (`npm run typecheck`), ESLint (`npm run lint`), and Playwright MCP (`playwright`) live-browser verification across Dark and Light themes

**Target Platform**: Web application deployed on Vercel Hobby ($0/month)

**Project Type**: Monorepo web application (`/web` workspace only; `/pipeline` untouched)

**Performance Goals**: Preserve `export const revalidate = 3600` static ISR on `/`; reduce `getFeedStudiesPage` from 2 Supabase queries to 1 single-round-trip query on all valid pages; eliminate 2 unnecessary `video_ingestion_ledger` queries on every `/admin/review` load

**Constraints**: $0/month free-tier only; zero DB schema/RPC/pipeline changes (FR-006); strict `STUDY_SUMMARY_COLUMNS` projection (no `SELECT *`, no embeddings/transcripts); preserve all 8 approved page routes and 2 Route Handlers; strict Neo-Brutalist Sky Blue token compliance in Dark and Light themes

**Scale/Scope**: Targeted UI/UX and feed-query cleanup spanning ~9 source files and 4 test files in `/web`

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated after Phase 1 design against Constitution v2.2.2.*

| Principle | Pre-Research Check | Post-Design Re-Check | Evidence / Notes |
|-----------|--------------------|----------------------|------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Scoped strictly to `/web`; zero new dependencies or services; `export const revalidate = 3600` ISR preserved on `/` (`HomePage` never reads `searchParams`; URL param fallback runs in client island). |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | All 5 sort modes (`relevance`, `hot`, `top`, `new`, `comments`) and 6 time ranges (`hour`, `day`, `week`, `month`, `year`, `all`) execute deterministically in SQL/TypeScript with zero LLM ranking and zero raw-transcript exposure. `/admin/review` HITL governance preserved. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Constitution v2.2.2 already reflects Reddit-style 2-layer sort + time range controls. New `Sort` and `Time` `<select>` controls reuse existing Neo-Brutalist token classes (`rounded-sm border-[1.5px] border-border bg-canvas font-mono text-xs shadow-control`) with zero purple/violet hues or gradients across Dark (`#070A12`) and Light (`[data-theme="light"]`) themes. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Strictly projects `STUDY_SUMMARY_COLUMNS` (never `SELECT *`); cuts `getFeedStudiesPage` from 2 queries to 1 query via `{ count: "exact" }`; removes 2 obsolete `video_ingestion_ledger` queries from `/admin/review`; Zod validates all `getFeedStudiesPageAction` inputs; `requireAdminPage()` RBAC on `/admin/review` preserved unchanged. |
| **V. Scoped Route Discipline** | PASS | PASS | Zero new routes or Route Handlers; touches only approved routes `/`, `/search`, and `/admin/review`. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Plan includes `tsc --noEmit`, ESLint, expanded deterministic Vitest unit tests, and mandatory Playwright MCP live-browser verification (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across Dark and Light themes. |

**Gate Result**: **ALL PASS** (zero violations, no Complexity Tracking justifications required).

## Project Structure

### Documentation (this feature)

```text
specs/019-legacy-cleanup/
├── plan.md                                 # This file (/speckit-plan output)
├── research.md                             # Phase 0 decisions & rationale
├── data-model.md                           # Phase 1 TypeScript/Zod/UI view models
├── quickstart.md                           # Phase 1 verification & Playwright MCP guide
├── contracts/
│   └── feed-and-admin-contracts.md         # Phase 1 Server Action, URL & UI contracts
└── tasks.md                                # Phase 2 output (/speckit-tasks - NOT created here)
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   ├── page.tsx                                        # Update initial getFeedStudiesPage call to { sort: "new", timeRange: "all" } (keep ISR)
│   │   ├── search/page.tsx                                 # Verify graceful unknown-param stripping & preserved Trained Focus
│   │   └── admin/review/page.tsx                           # Remove MONTHLY CAPTION CREDIT METER, fetchMonthlyCaptionCreditUsage(), & stale copy
│   ├── components/
│   │   ├── admin/
│   │   │   └── manual-video-submission-form.tsx            # Remove obsolete "Credits used this month" UI display snippet & reword QUOTA_DEFERRED heading
│   │   └── feed/
│   │       ├── feed-filter-context.tsx                     # Replace tab/setTab with sort/setSort & timeRange/setTimeRange
│   │       ├── filter-bar.tsx                              # Replace Daily/Weekly/Top Tabs with 2-layer Sort & Time Range selects; keep Trained Focus
│   │       └── feed-client.tsx                             # Wire sort + timeRange, client-side parseFeedUrlParams fallback, & deterministic client fallback sort
│   └── lib/
│       ├── actions/
│       │   └── feed.ts                                     # Update FeedPageActionSchema to validate sort + timeRange (strip deprecated tab)
│       ├── queries/
│       │   ├── admin.ts                                    # Remove unused fetchMonthlyCaptionCreditUsage() helper
│       │   └── studies.ts                                  # Refactor getFeedStudiesPage() to 1-query { count: "exact" } + 5 sorts & 6 time ranges
│       └── validations/
│           └── search.ts                                   # Replace FeedTabEnum with FeedSortEnum, FeedTimeRangeEnum, & parseFeedUrlParams()
└── tests/
    ├── filter-bar.test.ts                                  # Update & expand for 2-layer Sort + Time controls & preserved Trained Focus
    ├── server-pagination.test.ts                           # Update & expand for single-query count+data, all 5 sorts, 6 time ranges, & admin meter removal
    └── validations.test.ts                                 # Add unit tests for FeedSortEnum, FeedTimeRangeEnum, & parseFeedUrlParams legacy fallback
```

**Structure Decision**: Existing monorepo `/web` workspace structure is preserved unchanged. No files in `/pipeline` or `supabase/migrations` are created or modified.

## Complexity Tracking

> No Constitution Check violations; table intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| *(none)* | — | — |
