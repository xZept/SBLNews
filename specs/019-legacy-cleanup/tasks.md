---

description: "Task list for Legacy Feature Cleanup (019-legacy-cleanup)"
---

# Tasks: Legacy Feature Cleanup

**Input**: Design documents from `/specs/019-legacy-cleanup/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/feed-and-admin-contracts.md`, `quickstart.md`

**Scope**: Option A — Targeted UI/UX Cleanup (`/web` only). Zero PostgreSQL migrations, RPC refactors, or `/pipeline` edits (FR-006).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`)
- Exact file paths included in every task

---

## Phase 1: Foundational (Shared Validation & Ordering Utilities)

**Purpose**: Establish the shared Zod enums and deterministic URL-parsing / time-range helpers used by User Story 2 and User Story 3.

**⚠️ CRITICAL**: Complete T001 before User Story 2 tasks begin.

- [X] T001 Replace `FeedTabEnum` and `FeedTab` with `FeedSortEnum` (`"relevance" | "hot" | "top" | "new" | "comments"`, default `"new"`), `FeedTimeRangeEnum` (`"hour" | "day" | "week" | "month" | "year" | "all"`, default `"all"`), updated `FeedFilterSchema`, and pure `parseFeedUrlParams(search: string)` helper (silently ignoring deprecated `tab` and invalid `sort`/`t` params) in `web/src/lib/validations/search.ts`

**Checkpoint**: Shared feed sort/time-range types and URL parser ready.

---

## Phase 2: User Story 1 - Clean Admin Review Header & Remove Obsolete Quota Meter (Priority: P1) 🎯 MVP

**Goal**: Remove the obsolete Supadata-era `MONTHLY CAPTION CREDIT METER` UI section, its page-level query, and stale monthly-credit copy from `/admin/review` while keeping manual video submission, curated channels, AI search cache, `Consensus Drift` alerts, pending queue moderation, and admin RBAC intact.

**Independent Test**: Load `/admin/review` as an authenticated admin and confirm zero monthly caption credit meters or transcript-credit copy appear, while all other moderation sections and non-admin access denial continue working unchanged.

- [X] T002 [P] [US1] Remove the `<section aria-labelledby="caption-credits-heading">` block, `fetchMonthlyCaptionCreditUsage()` call, unused `getLedgerStatusBadgeVariant` / `Card` / `VideoIngestionStatusType` imports, and `"monitor monthly transcript credits, "` header subtitle phrase in `web/src/app/admin/review/page.tsx`
- [X] T003 [P] [US1] Remove the `"• Credits used this month: {result.creditsUsedThisMonth}"` snippet from the success banner and reword the `QUOTA_DEFERRED` heading from `"Monthly Transcript Budget Reached"` to `"Ingestion Temporarily Deferred"` in `web/src/components/admin/manual-video-submission-form.tsx`
- [X] T004 [P] [US1] Remove the unreferenced `fetchMonthlyCaptionCreditUsage()` helper and its private constants/types (`DEFAULT_MONTHLY_CAPTION_CAP`, `MAX_MONTHLY_CAPTION_CAP`, `VIDEO_INGESTION_LEDGER_COLUMNS`, `getCurrentUtcBillingMonth`, `resolveMonthlyCaptionCap`, `MonthlyCaptionCreditUsage`) from `web/src/lib/queries/admin.ts`
- [X] T005 [P] [US1] Add static contract assertions confirming zero `MONTHLY CAPTION CREDIT METER` markup, zero `fetchMonthlyCaptionCreditUsage` calls, and preserved moderation sections in `web/tests/server-pagination.test.ts`

**Checkpoint**: User Story 1 is complete and independently verifiable.

---

## Phase 3: User Story 2 - Accurate Feed Ordering & Timeframe Controls (Priority: P1)

**Goal**: Replace `Daily` / `Weekly` / `Top` tabs on `/` with Reddit-style 2-layer controls (**Sort**: `Relevance`, `Hot`, `Top`, `New`, `Comment Count`; **Time Range**: `Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`), consolidate `getFeedStudiesPage()` into a single Supabase PostgREST query with `{ count: "exact" }`, preserve `revalidate = 3600` ISR on `/`, and handle deprecated URL parameters gracefully.

**Independent Test**: Navigate to `/`, switch through all 5 sort modes and 6 time ranges, paginate across pages, and visit `/?tab=daily&sort=bogus&t=century`; verify deterministic ordering, accurate counts, zero duplicate/missing items, and clean fallback to `New` + `All Time`.

- [X] T006 [US2] Refactor `getFeedStudiesPage()` to accept `sort?: FeedSort` and `timeRange?: FeedTimeRange`, add pure `resolveTimeRangeCutoffIso(timeRange, nowMs)` and UTC-hour-quantized `computeFeedHotScore(study, referenceMs)` helpers, combine count + data into a single `.select(STUDY_SUMMARY_COLUMNS, { count: "exact" })` request (with reactive clamping only when `page > totalPages`), and support all 5 deterministic sort modes (`relevance`, `hot`, `top`, `new`, `comments`) in `web/src/lib/queries/studies.ts`
- [X] T007 [P] [US2] Update `FeedPageActionSchema` and `getFeedStudiesPageAction()` to validate `sort` (default `"new"`) and `timeRange` (default `"all"`) and strip unknown/deprecated `tab` keys in `web/src/lib/actions/feed.ts`
- [X] T008 [P] [US2] Replace `tab`/`setTab`/`initialTab` with `sort`/`setSort`/`initialSort` and `timeRange`/`setTimeRange`/`initialTimeRange` (including `timeRange !== "all"` in `hasActiveFilters` and resetting both in `resetFilters`) in `web/src/components/feed/feed-filter-context.tsx`
- [X] T009 [US2] Replace the legacy Radix `Daily` / `Weekly` / `Top` `<Tabs>` with Neo-Brutalist Sky Blue `<select id="feed-sort">` (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`) and `<select id="feed-time-range">` (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`) while preserving `Research Anchored`, `Trained Focus`, `Clear filters`, Hub pills, `Channel`, and `Variable` controls in `web/src/components/feed/filter-bar.tsx` (depends on T008)
- [X] T010 [US2] Update `FeedClient` to wire `sort` and `timeRange`, run `parseFeedUrlParams(window.location.search)` on mount to sync valid deep links while ignoring deprecated `?tab=...` params, pass `{ sort, timeRange }` to `getFeedStudiesPageAction()`, and mirror deterministic sorting/time-range filtering for non-server-paginated fallback in `web/src/components/feed/feed-client.tsx` (depends on T006, T007, T008, T009)
- [X] T011 [P] [US2] Update initial ISR data fetch call in `HomePage` from `{ tab: "daily", page: 1, pageSize: FEED_PAGE_SIZE }` to `{ sort: "new", timeRange: "all", page: 1, pageSize: FEED_PAGE_SIZE }` while preserving `export const revalidate = 3600;` in `web/src/app/page.tsx`
- [X] T012 [P] [US2] Update and expand unit tests for `FeedSortEnum`, `FeedTimeRangeEnum`, and `parseFeedUrlParams()` (including `?tab=daily`, invalid values, and valid deep links) in `web/tests/validations.test.ts`
- [X] T013 [P] [US2] Update unit tests for 2-layer `Sort` and `Time Range` controls, `FeedFilterProvider` defaults, and removal of `Daily`/`Weekly`/`Top` tabs in `web/tests/filter-bar.test.ts`
- [X] T014 [P] [US2] Update and expand unit tests for single-query `getFeedStudiesPage()`, all 5 sort modes, UTC-hour-quantized `hot` scoring, all 6 time ranges, and out-of-range page clamping in `web/tests/server-pagination.test.ts`

**Checkpoint**: User Story 2 is complete and independently verifiable.

---

## Phase 4: User Story 3 - Preserve `Trained Focus` & Clean Legacy Filter Experience (Priority: P2)

**Goal**: Confirm the `Trained Focus` (`trainedOnly`) filter toggle and `Trained Population` card badge remain present and functional on both `/` and `/search` (FR-005), and verify `/search` gracefully ignores deprecated URL parameters such as `?tab=daily`.

**Independent Test**: Open `/` and `/search?tab=daily&trainedOnly=true`, verify `Trained Focus` toggle and `Trained Population` badge remain visible and functional with zero errors.

- [X] T015 [P] [US3] Confirm `Trained Focus` (`trainedOnly`) toggle remains wired in `web/src/components/feed/filter-bar.tsx` and `web/src/components/search/ai-search-workspace.tsx`, and verify `web/src/app/search/page.tsx` ignores unknown `?tab=daily` params without errors while keeping `trained_only` / `trainedOnly` support intact

**Checkpoint**: User Story 3 is verified and all functional requirements FR-001 through FR-008 are satisfied.

---

## Phase 5: Polish & Cross-Cutting Verification (Constitution Principle VI)

**Purpose**: Validate strict TypeScript compilation, linting, full deterministic test suite, and live browser visual/console/network compliance across Dark and Light themes.

- [X] T016 Run `npm run typecheck`, `npm run lint`, and `npm test` in `web/` and resolve any reported errors
- [X] T017 Verify `/`, `/search?tab=daily&trainedOnly=true`, and `/admin/review` (redirect/access control + authenticated admin view if available) via Playwright MCP (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes per `specs/019-legacy-cleanup/quickstart.md`

---

## Dependencies & Execution Order

- **Phase 1 (`T001`)**: No dependencies — start immediately.
- **Phase 2 (`T002`–`T005`, US1)**: Independent of Phase 1 and Phase 3; all 4 tasks can run in parallel.
- **Phase 3 (`T006`–`T014`, US2)**: Depends on `T001`.
  - `T006`, `T007`, `T008`, `T011`, `T012`, `T013`, `T014` can run in parallel after `T001`.
  - `T009` depends on `T008`.
  - `T010` depends on `T006`, `T007`, `T008`, `T009`.
- **Phase 4 (`T015`, US3)**: Can run in parallel with or immediately after Phase 3.
- **Phase 5 (`T016`–`T017`)**: Runs after all implementation and test tasks complete.

## Parallel Example

```bash
# US1 (all parallel):
T002, T003, T004, T005

# US2 (immediately after T001):
T006, T007, T008, T011, T012, T013, T014
```

## Implementation Strategy

- **MVP Scope**: Complete **Phase 2 (User Story 1)** (`T002`–`T005`) to immediately remove the obsolete `/admin/review` `MONTHLY CAPTION CREDIT METER` and redundant ledger queries.
- **Full Option A Delivery**: Complete Phase 1 (`T001`) → Phase 2 (`T002`–`T005`) → Phase 3 (`T006`–`T014`) → Phase 4 (`T015`) → Phase 5 (`T016`–`T017`).

