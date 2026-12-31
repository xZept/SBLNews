# Research: Routine Checkup Flagship Home Pivot (`030-routine-checkup-home-pivot`)

**Feature**: `030-routine-checkup-home-pivot`  
**Date**: 2026-12-31

## Key Architectural Decisions

### 1. Preserving ISR on Both `/` and `/feed`
- **Decision**: Keep `export const revalidate = 3600;` on both `web/src/app/page.tsx` and `web/src/app/feed/page.tsx`, using cookie-free `createPublicClient()` queries (`getFeedStudiesPage`, `fetchCuratedChannels`, `getLivingGuidelines`, `getTopAuraUsers`) and zero `searchParams`, `cookies()`, or `headers()`.
- **Rationale**: Constitution v2.5.0 Principle I mandates $0/month Vercel Hobby ISR for `/`, `/feed`, and `/guidelines`. Signed-in state (`user_routines`, `TopNav` profile, `FeedClient` votes/bookmarks) hydrates strictly client-side after mount.
- **Alternatives Considered**: Dynamic SSR (`force-dynamic`) on `/` to preload user routines on the server — rejected because it breaks ISR caching and adds cold-start latency for anonymous visitors.

### 2. Compact 5-Card Creator Preview on `/`
- **Decision**: Render `RoutineCheckupClient` first inside `mx-auto max-w-4xl`, followed by a compact **Latest Creator Breakdowns** section fetching `pageSize: 5` via `getFeedStudiesPage({ sort: "new", timeRange: "all", page: 1, pageSize: 5 })` and rendering `StudyCard`s directly without pagination controls, paired with a prominent `BROWSE ALL CREATOR VIDEOS →` link to `/feed`.
- **Rationale**: Keeps `/` focused on Routine Checkup v2 while surfacing fresh creator intel and giving visitors an unmistakable path to `/feed` for full sorting, filtering, and pagination. Note that `StudyCard` internally uses `<h2>` and `RoutineCheckupClient` uses `<h2>`/`<h3>`, preserving `SBL NEWS` as the sole `<h1>` on `/`.
- **Alternatives Considered**: Rendering full `FeedClient` with pagination on `/` — rejected because it duplicates `/feed` and weakens the Routine Checkup v2 flagship hierarchy.

### 3. `/feed` Header & Hero Exclusion
- **Decision**: Open `/feed` with a compact `Silkscreen` `<h1>CREATOR FEED</h1>` header (matching `/guidelines` and `/routine-checkup`), placing `<FilterBar mode="search-only" />` cleanly in the page header/deck and `<FeedClient />` below inside `FeedFilterProvider` (with `<TopUsersRail />` when `socialEnabled` is true).
- **Rationale**: `web/tests/ui-refactorization.test.ts` and `web/tests/home-hero.test.ts` enforce that `/img/space.webp` and `bg-gradient-b` appear exclusively on `/`. Compact pixel-font headers keep secondary routes crisp and immediately actionable.

### 4. Navigation & Active-State Grouping
- **Decision**: Order `TopNav` `NAV_LINKS` as `Checkup` (`/`), `Feed` (`/feed`), `Playbook` (`/guidelines`), `Guide` (`/guide`). Highlight `Checkup` when `pathname === "/" || pathname?.startsWith("/routine-checkup")`, and highlight `Feed` when `pathname?.startsWith("/feed") || pathname?.startsWith("/study")`.
- **Rationale**: Users accessing `/routine-checkup` via old bookmarks still see `Checkup` highlighted, and users clicking into `/study/[id]` from `/feed` or `/` see `Feed` highlighted and return cleanly via `"Back to Creator Feed"` (`href="/feed"`).
