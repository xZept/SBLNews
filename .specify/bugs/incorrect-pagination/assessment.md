# Bug Assessment: Incorrect Pending Queue and Main Feed Video Counts & Pagination

- **Slug**: incorrect-pagination
- **Created**: 2026-12-25T22:56:35+08:00
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> The pending creator videos for approval and number of videos on the main feed  does not reflect correctly

## Symptom

Both the Admin Review pending creator videos queue (`/admin/review`) and the main feed (`/`) silently truncate results using hardcoded SQL `.limit(...)` caps (`50` and `100`, respectively) and then compute displayed totals and pagination page counts strictly from the truncated in-memory array length. As a result, once there are more than 50 pending creator videos or more than 100 published creator videos, the displayed video counts, pagination totals, and reachable pages do not reflect the actual database state—and client-side filtering/sorting on the main feed omits older published videos beyond the 100 most recent.

## Reproduction

1. Ensure `public.studies` has more than 50 rows with `publication_status = 'pending'`.
2. Visit `/admin/review` as an authenticated admin.
   - Observed: The `PENDING CREATOR VIDEOS QUEUE` badge displays `50 Pending`, and pagination caps at 5 pages (`ceil(50 / 12)`). Approving or rejecting items keeps the badge stuck at `50 Pending` on refresh until the true DB count drops below 50.
   - Expected: The badge displays the exact count of pending creator videos in `public.studies`, and pagination allows navigating through all pending videos.
3. Ensure `public.studies` has more than 100 rows with `publication_status = 'published'`.
4. Visit `/` (main feed).
   - Observed: The `QUEST BOARD • FILTER & SEARCH DECK` counter displays `100 videos`, pagination caps at 9 pages (`ceil(100 / 12)`), and switching tabs (e.g., `Top`) or applying filters (Channel, Hub, Variable, Research Anchored, Trained Focus) only counts/displays matches within the 100 most recently published videos.
   - Expected: The counter reflects the true total of published creator videos matching the active tab/filters, and pagination covers the full matching set.

## Suspected Code Paths

- `web/src/lib/queries/admin.ts:144-154` — `getPendingReviewQueue()` fetches pending studies with a hardcoded `.limit(50)` and does not query an exact total count (`{ count: "exact" }`).
- `web/src/app/admin/review/page.tsx:248-250` — Renders `{pendingStudies.length} Pending` directly from the capped 50-row array instead of a true database count.
- `web/src/components/admin/pending-studies-table.tsx:77` — Paginates the capped `items` prop client-side (`paginateItems(items, currentPage, FEED_PAGE_SIZE)`), limiting the moderation queue to at most 50 items (5 pages of 12).
- `web/src/lib/queries/studies.ts:171-196` — `getFeedStudies(limit = 100)` fetches published studies with a hardcoded default `.limit(100)` and no exact count.
- `web/src/app/page.tsx:16-39` — Calls `getFeedStudies()` with the default `100` limit and passes `initialTotalCount={studies.length}` into `FeedFilterProvider` and `initialStudies={studies}` into `FeedClient`.
- `web/src/components/feed/feed-client.tsx:86-153` — Performs all tab (`daily`, `weekly`, `top`), hub, guideline, channel, research-anchor, and trained-population filtering plus client-side pagination over `initialStudies` (max 100 items), setting `totalCount` to `filteredAndSorted.length`.
- `web/src/components/feed/filter-bar.tsx:314-316` — Displays `{activeTotalCount} videos`, which reflects the truncated client-side array length.
- `supabase/config.toml:9` — PostgREST `max_rows = 1000`, which would also silently truncate unpaginated queries even if `.limit(50)` / `.limit(100)` were simply removed.

## Root Cause Hypothesis

Both `/admin/review` and `/` were built around a "fetch a bounded slice on the server, then paginate and count on the client" pattern: `getPendingReviewQueue()` caps pending studies at `.limit(50)` and `getFeedStudies()` caps published studies at `.limit(100)`. Neither query requests `{ count: "exact" }` from Supabase/PostgREST, and neither implements server-side offset/range pagination or multi-batch fetching. Because `PendingStudiesTable` and `FeedClient` derive both the displayed total count and `totalPages` from `items.length`, any dataset exceeding 50 pending videos or 100 published videos is silently truncated. (Secondary note: `/` also uses `export const revalidate = 3600` in `web/src/app/page.tsx:13`; while admin moderation actions call `revalidatePath("/")`, any video published outside those Server Actions—such as direct pipeline/SQL updates—would also lag behind the ISR cache.) Confidence: **high**.

## Proposed Remediation

**Preferred**: Implement true server-side pagination with exact total counts (`select(..., { count: "exact" })` and `.range(from, to)`) on both `/admin/review` and `/`:
1. **Admin Review (`/admin/review`)**: Accept a `page` query parameter in `AdminReviewPage` (`searchParams`), query pending studies with `{ count: "exact" }` and `.range(from, to)` using `FEED_PAGE_SIZE` (12), clamp out-of-range page numbers via `clampPageNumber`, and display `{totalPendingCount} Pending` in the section header badge. Update `PendingStudiesTable` to use URL-driven `ArcadePagination` (`hrefConfig={{ pathname: "/admin/review" }}`) and trigger `router.refresh()` after single/bulk moderation mutations so the current page and exact count stay synchronized.
2. **Main Feed (`/`)**: Move feed filtering (`tab`, `hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`), sorting (`daily`, `weekly`, `top`), and pagination (`page`) to a server-backed query using `{ count: "exact" }` and `.range(from, to)` (either via URL search params on `/` or a lightweight Route Handler / Server Action called by `FeedClient`, backed by an updated `fetchPublishedStudiesPage` in `web/src/lib/queries/studies.ts`). This ensures accurate counts and pagination across the entire published catalog regardless of size, avoids PostgREST's `max_rows = 1000` ceiling, and keeps per-request payload size constant at 12 cards.

**Alternatives**:
- **Chunked full-catalog fetch (short-term / ISR-preserving)**: Replace `.limit(50)` in `getPendingReviewQueue()` and `.limit(100)` in `getFeedStudies()` with a helper that fetches all matching rows in 1,000-row `.range(offset, offset + 999)` batches (respecting PostgREST `max_rows = 1000`) plus `{ count: "exact" }`. Trade-off: Preserves static ISR (`revalidate = 3600`) and instant zero-network client-side filtering on `/` with minimal component refactoring, but RSC HTML payload size and client memory grow linearly (`O(N)`) as the video catalog grows.

**Files likely to change**:
- `web/src/lib/queries/admin.ts`
- `web/src/app/admin/review/page.tsx`
- `web/src/components/admin/pending-studies-table.tsx`
- `web/src/lib/queries/studies.ts`
- `web/src/app/page.tsx`
- `web/src/components/feed/feed-client.tsx`
- `web/src/components/feed/feed-filter-context.tsx` (if URL/server pagination state is synchronized)
- `web/tests/pagination.test.ts` (and new query/component tests for admin queue and feed counts)

**Tests to add or update**:
- Unit/integration tests verifying `getPendingReviewQueue()` (or paginated pending query) returns the exact total count and pages beyond 50 pending videos.
- Unit/integration tests verifying main feed query returns exact total count and pages beyond 100 published videos, including when filters (`hub`, `channelId`, `guidelineSlug`, `researchAnchoredOnly`, `trainedOnly`) and tabs (`daily`, `weekly`, `top`) are active.
- Regression test verifying `PendingStudiesTable` and `AdminReviewPage` reflect accurate pending counts after single/bulk approval or rejection and clamp page numbers when the last item on the final page is moderated.

## Risks & Considerations

- **PostgREST `max_rows = 1000`**: Simply removing `.limit(50)` / `.limit(100)` without `.range()` pagination or chunked fetching will still silently truncate at 1,000 rows (`supabase/config.toml:9`).
- **ISR vs. dynamic rendering on `/`**: Reading `searchParams` directly in `web/src/app/page.tsx` opts the home page out of static ISR (`revalidate = 3600`) into dynamic rendering unless initial load remains ISR and client filter/page changes fetch via a Route Handler or Server Action.
- **Bulk moderation 50-item cap**: `BulkModerateStudiesSchema` in `web/src/lib/validations/moderation.ts` enforces a maximum of 50 UUIDs per bulk request. Server-side pagination (12 items/page) naturally keeps per-page selection well within that cap; if cross-page selection is retained, the UI should guard or chunk > 50 selections.
- **Related bounded queries**: `getPendingReviewQueue()` also caps `consensus_drift_alerts` at `.limit(30)` (`web/src/lib/queries/admin.ts:195`), and `/search` defaults to `limit: 48` (max `50` in `CreatorVideoSearchSchema`, `web/src/lib/queries/studies.ts:104`). These are outside the reported surfaces but share the same pattern if those sets grow.

## Open Questions

- [NEEDS CLARIFICATION: Should `/` keep ISR (`revalidate = 3600`) on initial load with client-triggered server pagination/filtering, or switch `/` to URL-driven dynamic SSR (`?page=2&tab=...`)?]
- [NEEDS CLARIFICATION: Should `/search` (currently capped at 48/50 results) and Consensus Drift Alerts (currently capped at 30) also be updated in the same fix or tracked separately?]
