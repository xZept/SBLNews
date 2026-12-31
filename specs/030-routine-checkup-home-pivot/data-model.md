# Data Model & State Boundaries: `030-routine-checkup-home-pivot`

**Feature**: `030-routine-checkup-home-pivot`  
**Date**: 2026-12-31

## Database Impact

None. Milestone M5 introduces zero SQL migrations, tables, or RPC changes. All database schemas (`user_routines`, `routine_audits`, `video_transcript_chunks`, `studies`, `guidelines`, `profiles`) were established prior to M5.

## Page Data & Client State Boundaries

### `/` (`web/src/app/page.tsx`) — ISR (`revalidate = 3600`)
- **Server-fetched public projections** (cookie-free `createPublicClient()`):
  - `feedPage`: `getFeedStudiesPage({ sort: "new", timeRange: "all", page: 1, pageSize: 5 })` (`items` <= 5, `totalCount` for `FilterBar` search-only context).
  - `channels`: `fetchCuratedChannels()` for `FeedFilterProvider`.
  - `guidelines`: `getLivingGuidelines()` mapped to `guidelineOptions` and `guidelineNameBySlug`.
- **Client-hydrated islands**:
  - `FilterBar` (`mode="search-only"`) inside `FeedFilterProvider`.
  - `RoutineCheckupClient` (uses `useOptionalAccountProfile()`, hydrates `user_routines` from Supabase client-side after mount when signed in, or `sbl_saved_routines` in `localStorage` for guests).
  - `StudyCard` list (5 compact cards, client-side bookmark/upvote/display-mode hydration).

### `/feed` (`web/src/app/feed/page.tsx`) — ISR (`revalidate = 3600`)
- **Server-fetched public projections** (cookie-free `createPublicClient()`):
  - `feedPage`: `getFeedStudiesPage({ sort: "new", timeRange: "all", page: 1, pageSize: FEED_PAGE_SIZE })`.
  - `channels`: `fetchCuratedChannels()`.
  - `guidelines`: `getLivingGuidelines()`.
  - `topUsers`: `socialEnabled ? getTopAuraUsers(10) : []`.
- **Client-hydrated islands**:
  - `FilterBar` (`mode="search-only"`) in the header/deck + `FeedClient` (`FilterBar mode="filters-only"`, paginated `StudyCard`s, `ArcadePagination`).
