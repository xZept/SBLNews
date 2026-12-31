# Feature Specification: Routine Checkup Flagship Home Pivot & Dedicated Creator Feed

**Feature Branch**: `030-routine-checkup-home-pivot`  
**Created**: 2026-12-31  
**Status**: Implemented  
**Input**: Milestone M5 (`030-routine-checkup-home-pivot`) in SBL News Master Specification (`SPEC.md` Section 3 R5 & Section 4 M5) under Constitution `v2.5.0`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Audit a Weekly Split Directly on `/` While Preserving ISR & Hero Craft (Priority: P1)

A lifter landing on `/` immediately sees the pixel-art `/img/space.webp` hero banner (`SBL NEWS` `<h1>`, updated subtitle `EVIDENCE-BASED LIFTING • ROUTINE CHECKUP & CREATOR INTEL`, quick search/`Ask AI` HUD, and quick link to `/feed`), followed immediately by **Routine Checkup v2** (`<RoutineCheckupClient />`) as the primary workspace, and a compact **Latest Creator Breakdowns** preview (`5` latest published `StudyCard`s) with a prominent `BROWSE ALL CREATOR VIDEOS →` link to `/feed`.

**Why this priority**: Elevating Routine Checkup v2 to `/` makes SBL News' highest-utility workout auditing tool the flagship entry experience while keeping creator video intel one scroll or click away and preserving `$0/month` ISR performance.

**Independent Test**: Inspect `web/src/app/page.tsx` and render output: `export const revalidate = 3600` is present, zero `cookies()`/`headers()`/`searchParams` calls exist, `/img/space.webp` + `h-24 bg-gradient-to-b from-transparent to-canvas` + single `<h1>` (`SBL NEWS`) are preserved, `<RoutineCheckupClient />` appears before the compact 5-item `Latest Creator Breakdowns` preview, and a prominent link points to `/feed`.

**Acceptance Scenarios**:

1. **Given** an unauthenticated or signed-in visitor loads `/`, **When** `/` renders via ISR (`revalidate = 3600`), **Then** the hero displays `/img/space.webp`, `BrandLogo`, `SBL NEWS` (`<h1>`), `EVIDENCE-BASED LIFTING • ROUTINE CHECKUP & CREATOR INTEL`, `FilterBar mode="search-only"`, and a quick link to `/feed`.
2. **Given** `/` renders `<RoutineCheckupClient />` above the creator preview, **When** a signed-in visitor opens `/` in the browser, **Then** saved `user_routines` hydrate strictly client-side after mount via `useOptionalAccountProfile()` without forcing SSR `cookies()` or breaking ISR.
3. **Given** `/` renders below Routine Checkup v2, **When** the Latest Creator Breakdowns section displays, **Then** it renders up to `5` published `StudyCard`s (`pageSize: 5`) with `guidelineNameBySlug` and a prominent `BROWSE ALL CREATOR VIDEOS →` link to `/feed`.

---

### User Story 2 - Browse the Full Paginated Creator Feed on `/feed` (Priority: P1)

A visitor clicking `Feed` in `TopNav`/`SiteFooter` or `BROWSE ALL CREATOR VIDEOS →` on `/` lands on `/feed`, which provides the full paginated creator video feed (`FEED_PAGE_SIZE`, sort/time-range/hub/variable/channel/experience-level filters, pagination, and optional `TopUsersRail` when `isSocialFeaturesEnabled()` is true) under a compact `Silkscreen` `<h1>CREATOR FEED</h1>` header with ISR (`revalidate = 3600`).

**Why this priority**: Moving the full paginated creator archive to `/feed` preserves every discovery, sort, filter, and pagination capability without cluttering the flagship `/` Routine Checkup workspace.

**Independent Test**: Verify `web/src/app/feed/page.tsx` exports `revalidate = 3600`, omits `cookies()`/`headers()`/`searchParams`, omits `/img/space.webp` and `bg-gradient-b`, renders `<h1>CREATOR FEED</h1>`, wraps `FilterBar mode="search-only"` and `FeedClient` inside `FeedFilterProvider`, and conditionally renders `TopUsersRail` when `socialEnabled` is true.

**Acceptance Scenarios**:

1. **Given** a visitor navigates to `/feed`, **When** `/feed` renders via ISR (`revalidate = 3600`), **Then** it opens with a compact `Silkscreen` `<h1>CREATOR FEED</h1>` header (zero `space.webp` or `bg-gradient-b`), renders `<FilterBar mode="search-only" />`, and renders `<FeedClient />` with `FEED_PAGE_SIZE` pagination.
2. **Given** `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is `true`, **When** `/feed` renders, **Then** `<TopUsersRail users={topUsers} />` is rendered alongside `<FeedClient />`; when `false`, `<FeedClient />` renders inside `mx-auto max-w-4xl`.

---

### User Story 3 - Cohesive Navigation, Footer, Guide Cross-Links, Study Back-Link & 13-Route Boundary (Priority: P1)

Across `TopNav`, `SiteFooter`, `/guide`, and `/study/[id]`, all links and active highlights reflect `/` as `Checkup`, `/feed` as `Feed`, `/routine-checkup` as a live backwards-compatible Checkup alias, and `/architecture` & `/status` as unlisted direct-URL routes, while Principle V route-boundary tests validate all 13 approved user-facing page routes.

**Why this priority**: Broken or mismatched nav highlights and back-links disorient users after a home pivot; updating every navigation surface and route-boundary guard atomically guarantees a seamless transition.

**Independent Test**: Render `TopNav` across `/`, `/routine-checkup`, `/feed`, `/study/123`, `/guidelines`, and `/guide`; render `SiteFooter`, `GuidePage`, and inspect `web/src/app/study/[id]/page.tsx`; verify Principle V route tests in `ai-search.test.ts` and `social.test.ts` assert all 13 routes including `"/feed"`.

**Acceptance Scenarios**:

1. **Given** `TopNav` renders on `/` or `/routine-checkup`, **When** active link styling evaluates, **Then** `Checkup` (`href="/"`) receives active Sky Blue classes (`bg-accent`, `text-accent-ink`, `shadow-control`).
2. **Given** `TopNav` renders on `/feed` or `/study/<id>`, **When** active link styling evaluates, **Then** `Feed` (`href="/feed"`) receives active Sky Blue classes.
3. **Given** `SiteFooter` and `GuidePage` render, **When** links are inspected, **Then** `SiteFooter` includes `Checkup` (`/`), `Feed` (`/feed`), `Training Playbook` (`/guidelines`), `Guide` (`/guide`), `Methodology` (`/methodology`), and `/guide#disclaimer` (omitting `/status` and `/architecture`), and `GuidePage` launches `feed-modes` & `video-breakdowns` to `/feed` and `routine-checkup` to `/`.
4. **Given** a visitor opens `/study/[id]`, **When** they click the back button, **Then** it navigates to `href="/feed"` labeled `Back to Creator Feed`.

---

### Edge Cases

- **Single `<h1>` on `/`**: `RoutineCheckupClient` uses `<h2>`/`<h3>` only, and `StudyCard` uses `<h2>`, so `/` preserves `SBL NEWS` as its sole `<h1>`.
- **Standalone rendering without `AccountProfileProvider`**: `RoutineCheckupClient` uses `useOptionalAccountProfile()`, keeping `/` and `/routine-checkup` safe in SSR/unit renders and ISR builds.
- **Secondary route `/img/space.webp` & `bg-gradient-b` guard**: `/feed` MUST NOT include `/img/space.webp` or `bg-gradient-b`, preserving `web/tests/ui-refactorization.test.ts` and `web/tests/home-hero.test.ts`.
- **Backwards compatibility for `/routine-checkup`**: `/routine-checkup` remains live as a dedicated route and triggers `Checkup` active highlight in `TopNav`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `web/src/app/page.tsx` MUST export `revalidate = 3600`, remain cookie-free (zero `searchParams`, `cookies()`, `headers()`), preserve `/img/space.webp`, `h-24 bg-gradient-to-b from-transparent to-canvas`, `BrandLogo`, single `<h1>SBL NEWS</h1>`, updated subtitle `EVIDENCE-BASED LIFTING • ROUTINE CHECKUP & CREATOR INTEL`, `FilterBar mode="search-only"` inside `FeedFilterProvider`, and a quick hero link to `/feed`.
- **FR-002**: `web/src/app/page.tsx` MUST render `<RoutineCheckupClient />` as the primary section inside `mx-auto max-w-4xl`, followed below by a compact **Latest Creator Breakdowns** preview (`5` latest published `StudyCard`s via `getFeedStudiesPage({ sort: "new", timeRange: "all", page: 1, pageSize: 5 })` with `guidelineNameBySlug`) and a prominent `BROWSE ALL CREATOR VIDEOS →` link to `/feed`.
- **FR-003**: `web/src/app/feed/page.tsx` MUST export `revalidate = 3600`, remain cookie-free (zero `searchParams`, `cookies()`, `headers()`), open with a compact `Silkscreen` `<h1>CREATOR FEED</h1>` header (zero `/img/space.webp`, zero `bg-gradient-b`), wrap `<FilterBar mode="search-only" />` and `<FeedClient />` (`FEED_PAGE_SIZE`) inside `FeedFilterProvider`, and render `<TopUsersRail users={topUsers} />` when `isSocialFeaturesEnabled()` is true.
- **FR-004**: `web/src/components/layout/top-nav.tsx` MUST define `NAV_LINKS` as `Checkup` (`/`), `Feed` (`/feed`), `Playbook` (`/guidelines`), `Guide` (`/guide`), highlight `Checkup` for `/` & `/routine-checkup*`, highlight `Feed` for `/feed*` & `/study*`, and keep `/architecture` and `/status` unlisted.
- **FR-005**: `web/src/components/layout/site-footer.tsx` MUST link `Checkup` (`/`), `Feed` (`/feed`), `Training Playbook` (`/guidelines`), `Guide` (`/guide`), `Methodology` (`/methodology`), and `/guide#disclaimer`, keeping `/status` and `/architecture` unlisted.
- **FR-006**: `web/src/app/guide/page.tsx` MUST set `feed-modes` & `video-breakdowns` `launchHref` to `"/feed"`, set `routine-checkup` `launchHref` to `"/"`, and keep `/architecture` unlisted.
- **FR-007**: `web/src/app/study/[id]/page.tsx` MUST set its back link to `href="/feed"` with label `"Back to Creator Feed"`.
- **FR-008**: Test suites (`home-hero.test.ts`, `top-nav.test.ts`, `guide-and-footer.test.ts`, `home-pivot.test.ts`, `ai-search.test.ts`, `social.test.ts`) MUST enforce the 13-route Principle V boundary, ISR contracts, and updated navigation/hero contracts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `web/src/app/page.tsx` and `web/src/app/feed/page.tsx` both compile as ISR (`revalidate = 3600`) with zero dynamic `cookies()`/`headers()`/`searchParams` usage.
- **SC-002**: Principle V route-boundary tests in `web/tests/ai-search.test.ts` and `web/tests/social.test.ts` verify all 13 approved user-facing page routes (`/` through `/study/[id]` including `/feed`) and 3 Route Handlers.
- **SC-003**: `npm --prefix web run typecheck` passes with 0 errors and all M5 tests pass.
