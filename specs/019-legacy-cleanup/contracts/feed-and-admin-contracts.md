# Interface Contracts: Legacy Feature Cleanup (`019-legacy-cleanup`)

**Date**: 2026-12-27 | **Branch**: `019-legacy-cleanup`

This document defines the updated internal TypeScript/Server Action interfaces and URL query contracts affected by `019-legacy-cleanup`. No public HTTP REST routes or database RPC signatures are added or modified (Constitution Principle V & FR-006).

---

## 1. Server Action Contract: `getFeedStudiesPageAction`

**File**: `web/src/lib/actions/feed.ts`  
**Caller**: `FeedClient` (`web/src/components/feed/feed-client.tsx`)

### Input Schema (`FeedPageActionSchema` via Zod)

```ts
{
  sort?: "relevance" | "hot" | "top" | "new" | "comments"; // default: "new"
  timeRange?: "hour" | "day" | "week" | "month" | "year" | "all"; // default: "all"
  hub?: "Program Design & Volume" | "Execution, Selection & Intensity" | "Recovery, Nutrition & Progress" | null;
  guidelineSlug?: string | null; // trimmed, 1..120 chars
  channelId?: string | null; // trimmed, 1..120 chars
  researchAnchoredOnly?: boolean;
  trainedOnly?: boolean;
  page?: number; // integer >= 1, default: 1
}
```

- **Graceful Fallback**: Unknown/deprecated keys (e.g., `tab: "daily"`) are stripped by Zod; invalid `sort` or `timeRange` values fall back to `"new"` / `"all"` or return a safe empty page if structurally invalid.

### Output (`FeedStudiesPageResult`)

```ts
{
  items: StudySummary[]; // strictly projected via STUDY_SUMMARY_COLUMNS
  totalCount: number;    // exact total matching count across public.studies
  currentPage: number;   // clamped to 1..totalPages
  totalPages: number;    // Math.max(1, Math.ceil(totalCount / pageSize))
}
```

### Query Efficiency Guarantee (FR-003)

- **Normal page (`1 <= page <= totalPages`)**: Strictly **1** Supabase PostgREST request using `.select(STUDY_SUMMARY_COLUMNS, { count: "exact" })`.
- **Out-of-range page (`page > totalPages` and `totalCount > 0`)**: 1 initial request detects `totalCount` and triggers 1 clamped-page fetch so pagination never renders a blank page for valid totals.

---

## 2. Main Feed URL Query Parameter Contract (`/`)

**Parser**: `parseFeedUrlParams(search: string)` in `web/src/lib/validations/search.ts`  
**Execution**: Client-side on mount inside `FeedClient` (preserving `export const revalidate = 3600;` ISR on `web/src/app/page.tsx`).

| Query Param | Valid Values | Behavior When Missing / Invalid / Deprecated |
|-------------|--------------|----------------------------------------------|
| `sort` | `relevance`, `hot`, `top`, `new`, `comments` | Fallback to `"new"` |
| `t` | `hour`, `day`, `week`, `month`, `year`, `all` | Fallback to `"all"` |
| `tab` *(deprecated)* | *(any)* | Ignored silently (no error, no crash) |
| `trainedOnly` *(legacy)* | *(any)* | Ignored silently on `/` (on `/search`, `trainedOnly` and `trained_only` remain valid) |

---

## 3. UI Component Contracts

### `FilterBar` (`web/src/components/feed/filter-bar.tsx`)

- **Props**:
  - Replaces `tab?: FeedTab` / `onTabChange?: (tab: FeedTab) => void` with:
    - `sort?: FeedSort` / `onSortChange?: (sort: FeedSort) => void`
    - `timeRange?: FeedTimeRange` / `onTimeRangeChange?: (timeRange: FeedTimeRange) => void`
  - Preserves `mode`, `hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`, `totalCount`, `channels`, `guidelines`.
- **Rendered Controls (`mode="full"` or `mode="filters-only"`)**:
  - Sort `<select id="feed-sort">` with 5 options: `Relevance`, `Hot`, `Top`, `New`, `Comment Count`.
  - Time range `<select id="feed-time-range">` with 6 options: `Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`.
  - Toggle buttons: `Research Anchored`, `Trained Focus` (preserved per FR-005), and conditional `Clear filters`.
  - Training Hub pills + `Channel` and `Variable` dropdowns (unchanged).
  - Zero `Daily` / `Weekly` / `Top` Radix tabs.

### `/admin/review` (`web/src/app/admin/review/page.tsx`)

- **Access Control**: `requireAdminPage()` unchanged (non-admin / unauthenticated redirect/denial preserved).
- **Removed UI & Query**:
  - Zero `MONTHLY CAPTION CREDIT METER` section.
  - Zero `fetchMonthlyCaptionCreditUsage()` call.
  - Zero `"monitor monthly transcript credits"` copy in header.
  - Zero `"Credits used this month"` copy in `ManualVideoSubmissionForm` success banner.
- **Preserved Sections**:
  - `MANUAL CREATOR VIDEO SUBMISSION`
  - `CURATED CHANNELS`
  - `AI SEARCH CACHE`
  - `CONSENSUS DRIFT ALERTS`
  - `PENDING CREATOR VIDEOS QUEUE`
