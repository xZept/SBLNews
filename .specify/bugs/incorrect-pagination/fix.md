# Bug Fix: Server-Side Pagination and Exact Counts for Pending Queue & Main Feed

- **Slug**: incorrect-pagination
- **Fixed**: 2026-12-25T23:15:30+08:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Replaced hardcoded SQL `.limit(50)` and `.limit(100)` caps in the Admin Review pending creator videos queue (`/admin/review`) and the main feed (`/`) with exact database counts (`{ head: true, count: "exact" }`) and server-side `.range(from, to)` pagination using `FEED_PAGE_SIZE` (12). Both views now display accurate total counts and allow paging across the entire dataset while keeping `/` ISR (`revalidate = 3600`) and preserving Constitution Principle V route boundaries.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `web/src/lib/queries/admin.ts` | modified | Updated `getPendingReviewQueue()` to accept `{ page, pageSize }`, count exact pending studies with `{ head: true, count: "exact" }`, clamp out-of-range pages, and fetch `.range(from, to)` ordered by `created_at DESC, id DESC`. |
| `web/src/app/admin/review/page.tsx` | modified | Parsed `searchParams.page`, passed `{ page: rawPage }` to `getPendingReviewQueue()`, rendered `{totalPendingCount} Pending`, and forwarded pagination props to `PendingStudiesTable`. |
| `web/src/components/admin/pending-studies-table.tsx` | modified | Added optional `totalPendingCount`, `currentPage`, and `totalPages` props; rendered URL-driven `ArcadePagination` (`hrefConfig={{ pathname: "/admin/review" }}`) when server-paginated; called `router.refresh()` after single and bulk moderation actions. |
| `web/src/lib/queries/studies.ts` | modified | Added `getFeedStudiesPage()` with exact head count, clamped page numbers, `.range(from, to)` pagination, and server-side tab (`daily`, `weekly`, `top`) and filter (`hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`) support. |
| `web/src/lib/actions/feed.ts` | added | Added Zod-validated Server Action `getFeedStudiesPageAction` wrapping `getFeedStudiesPage()` for client-triggered filter/page updates without adding a new route handler. |
| `web/src/app/page.tsx` | modified | Switched initial feed load from `getFeedStudies()` to `getFeedStudiesPage({ tab: "daily", page: 1, pageSize: FEED_PAGE_SIZE })`, passed exact `totalCount` and `totalPages` to `FeedFilterProvider` and `FeedClient`, and kept `export const revalidate = 3600;`. |
| `web/src/components/feed/feed-client.tsx` | modified | Wired server-backed pagination and filtering via `getFeedStudiesPageAction` with monotonic request-ID race protection, preserving initial SSR/ISR render with zero extra mount fetch on defaults. |
| `web/tests/server-pagination.test.ts` | added | Added unit and contract tests verifying exact counts > 50 (pending queue) and > 100 (main feed), `.range(from, to)` calculation, out-of-range page clamping, active filters/sort orders, and UI wiring. |

## Tests Added or Updated

- `web/tests/server-pagination.test.ts` — Verifies `getPendingReviewQueue()` returns exact `totalPendingCount` (> 50) and clamps out-of-range pages; `getFeedStudiesPage()` returns exact `totalCount` (> 100), applies all feed filters/tab sort orders, and clamps out-of-range pages; `PendingStudiesTable` renders URL-driven pagination links; `AdminReviewPage` uses `totalPendingCount`; and `HomePage` uses `getFeedStudiesPage` while keeping `revalidate = 3600`.

## Local Verification

- Commands run: `Set-Location web; npm run typecheck; if ($LASTEXITCODE -eq 0) { npm test }` → exit code 0 (`tsc --noEmit` clean; Vitest `22 passed (22)`, `241 passed (241)`).
- Manual checks: none (no live Supabase instance queried in this environment).

## Deviations from Assessment

- Used a Server Action (`web/src/lib/actions/feed.ts::getFeedStudiesPageAction`) instead of a new `/api/feed` Route Handler because `web/tests/ai-search.test.ts` enforces Constitution Principle V route boundaries (strictly `/api/ai-search` and `/auth/callback` route handlers). This keeps `/` ISR (`revalidate = 3600`) intact without violating the route contract.

## Follow-ups

- Monitor Postgres query latency on `studies` as the catalog grows; consider adding composite indexes matching `(publication_status, published_at DESC, upvote_count DESC, id DESC)` and `(publication_status, created_at DESC, id DESC)` if needed.
- Separately assess whether `/search` (capped at `limit: 48` / max `50`) and Consensus Drift Alerts (capped at `.limit(30)`) should receive the same server-side pagination treatment.
