# Data Model: Legacy Feature Cleanup (`019-legacy-cleanup`)

**Date**: 2026-12-27 | **Branch**: `019-legacy-cleanup`

> **Database Schema Guarantee (FR-006)**: Zero PostgreSQL tables, columns, indexes, RLS policies, or RPCs are added, altered, or dropped by this feature. All entities below represent `/web` TypeScript domain types, Zod validation models, and UI view models backed by existing `public.studies` and `/admin/review` read projections.

---

## 1. Feed Ordering & Timeframe Enums (`web/src/lib/validations/search.ts`)

### `FeedSort`

Replaces legacy `FeedTab` (`"daily" | "weekly" | "top"`).

| Enum Value | UI Label | Deterministic Ordering Rule | Execution Path |
|------------|----------|-----------------------------|----------------|
| `"relevance"` | `Relevance` | `has_research_anchor DESC, cites_meta_analysis DESC, cites_human_rct DESC, upvote_count DESC, published_at DESC, id DESC` | Single SQL query (`.order()` + `.range()`) |
| `"hot"` | `Hot` | `hotScore DESC, published_at DESC, upvote_count DESC, id DESC`, where `hotScore = (upvote_count + 2 * comment_count + 1) / (ageHours + 2)^1.5` with `referenceMs` quantized to current UTC hour | Single SQL query (`STUDY_SUMMARY_COLUMNS`, cap `500` newest matching rows) + deterministic in-memory sort & slice |
| `"top"` | `Top` | `upvote_count DESC, comment_count DESC, published_at DESC, id DESC` | Single SQL query (`.order()` + `.range()`) |
| `"new"` *(default)* | `New` | `published_at DESC, upvote_count DESC, id DESC` | Single SQL query (`.order()` + `.range()`) |
| `"comments"` | `Comment Count` | `comment_count DESC, upvote_count DESC, published_at DESC, id DESC` | Single SQL query (`.order()` + `.range()`) |

### `FeedTimeRange`

Orthogonal date-window filter applied to `studies.published_at >= cutoffIso`.

| Enum Value | UI Label | Window Offset (`nowMs - offset`) | SQL Predicate |
|------------|----------|----------------------------------|---------------|
| `"hour"` | `Past Hour` | `3_600_000` ms (1 hour) | `.gte("published_at", cutoffIso)` |
| `"day"` | `Past 24 Hours` | `86_400_000` ms (24 hours) | `.gte("published_at", cutoffIso)` |
| `"week"` | `Past Week` | `7 * 86_400_000` ms (7 days) | `.gte("published_at", cutoffIso)` |
| `"month"` | `Past Month` | `30 * 86_400_000` ms (30 days) | `.gte("published_at", cutoffIso)` |
| `"year"` | `Past Year` | `365 * 86_400_000` ms (365 days) | `.gte("published_at", cutoffIso)` |
| `"all"` *(default)* | `All Time` | `null` | *(no lower bound)* |

---

## 2. Feed Filter State (`FeedFilterContextValue`)

Client-side state shared across the hero `FilterBar` (`mode="search-only"`), the sticky `FilterBar` (`mode="filters-only"`), and `FeedClient` on `/`.

| Field | Type | Default | Notes |
|-------|------|---------|-------|
| `sort` | `FeedSort` | `"new"` | Replaces `tab` |
| `timeRange` | `FeedTimeRange` | `"all"` | New orthogonal timeframe filter |
| `hub` | `GuidelineHubType \| "all"` | `"all"` | Unchanged |
| `guidelineSlug` | `string \| "all"` | `"all"` | Unchanged; resets to `"all"` if incompatible with newly selected `hub` |
| `channelId` | `string \| "all"` | `"all"` | Unchanged |
| `researchAnchoredOnly` | `boolean` | `false` | Unchanged |
| `trainedOnly` | `boolean` | `false` | Preserved per FR-005 |
| `searchQuery` | `string` | `""` | Unchanged |
| `totalCount` | `number` | `initialTotalCount` | Exact total matching count from `getFeedStudiesPage` |
| `hasActiveFilters` | `boolean` (derived) | `false` | `true` when any filter (`hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`, non-empty `searchQuery`, or non-default `timeRange !== "all"`) is active |

### State Transitions

1. **Initial ISR Load (`/`)**: `HomePage` fetches `getFeedStudiesPage({ sort: "new", timeRange: "all", page: 1, pageSize: FEED_PAGE_SIZE })` statically (`revalidate = 3600`). `FeedClient` mounts without triggering a redundant Server Action fetch when state matches the default ISR payload.
2. **Legacy / Deep-Link URL Sync**: On client mount, `parseFeedUrlParams(window.location.search)` inspects `sort` and `t`:
   - Valid `sort` / `t` values update `sort` / `timeRange` (triggering a single Server Action fetch if different from default).
   - Deprecated (`?tab=daily`, `?tab=weekly`, `?tab=top`) or invalid (`?sort=foo`, `?t=decade`) params are silently ignored and fall back to `sort: "new"`, `timeRange: "all"`.
3. **Filter / Sort / Time Range Change**: Changing `sort`, `timeRange`, `hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, or `trainedOnly` resets `currentPage` to `1` and issues one `getFeedStudiesPageAction` call.
4. **Reset Filters (`resetFilters`)**: Resets `sort` → `"new"`, `timeRange` → `"all"`, `hub` → `"all"`, `guidelineSlug` → `"all"`, `channelId` → `"all"`, `researchAnchoredOnly` → `false`, `trainedOnly` → `false`, `searchQuery` → `""`, and `currentPage` → `1`.

---

## 3. Moderation Queue View (`/admin/review`)

Server-rendered admin workspace view model in `web/src/app/admin/review/page.tsx`.

| Section | Data Source | Status in `019-legacy-cleanup` |
|---------|-------------|--------------------------------|
| Header & Admin Badge | `requireAdminPage()` + `guidelines.length` | Retained; copy updated to remove `"monitor monthly transcript credits, "` (FR-002) |
| Manual Creator Video Submission | `ManualVideoSubmissionForm` | Retained; obsolete `"Credits used this month"` display line removed from success banner (FR-001, FR-002); backend ingestion untouched (FR-006) |
| Curated Channels | `getAdminCuratedChannels()` | Retained unchanged |
| ~~Monthly Caption Credit Meter~~ | ~~`fetchMonthlyCaptionCreditUsage()`~~ | **Removed** (FR-001) |
| AI Search Cache | `getAiSearchCacheStats()` | Retained unchanged |
| Consensus Drift Alerts | `getPendingReviewQueue()` (`pendingAlerts`) | Retained unchanged |
| Pending Creator Videos Queue | `getPendingReviewQueue()` (`pendingStudies`, `totalPendingCount`, `currentPage`, `totalPages`) | Retained unchanged |
