# Phase 0 Research: Legacy Feature Cleanup (`019-legacy-cleanup`)

**Date**: 2026-12-27 | **Branch**: `019-legacy-cleanup` | **Scope**: Option A — Targeted UI/UX Cleanup (`/web` only)

---

## 1. Admin Review Header & Obsolete Caption Credit Meter Removal

- **Decision**:
  - Remove the `<section aria-labelledby="caption-credits-heading">` (`MONTHLY CAPTION CREDIT METER`) block, its `fetchMonthlyCaptionCreditUsage()` call in `Promise.all(...)`, and unused helper `getLedgerStatusBadgeVariant` / `Card` / `VideoIngestionStatusType` imports from `web/src/app/admin/review/page.tsx`.
  - Update the `/admin/review` header subtitle copy to remove `"monitor monthly transcript credits, "` so it reads: *"Human-in-the-loop (HITL) governance queue. Submit ad-hoc long-form creator videos, manage curated channels, resolve {guidelineCount}-variable Consensus Drift diffs, and moderate pending creator videos."*
  - Remove the `"• Credits used this month: {result.creditsUsedThisMonth}"` text snippet from the success banner in `web/src/components/admin/manual-video-submission-form.tsx` and reword the `QUOTA_DEFERRED` fallback heading from `"Monthly Transcript Budget Reached"` to `"Ingestion Temporarily Deferred"`, while leaving `web/src/lib/ingestion/manual-youtube-ingest.ts`, `public.video_ingestion_ledger`, and `reserve_supadata_credit` completely untouched.
  - Remove the now-unreferenced `fetchMonthlyCaptionCreditUsage()` function (and its private constants/helpers `DEFAULT_MONTHLY_CAPTION_CAP`, `MAX_MONTHLY_CAPTION_CAP`, `VIDEO_INGESTION_LEDGER_COLUMNS`, `getCurrentUtcBillingMonth`, `resolveMonthlyCaptionCap`, `MonthlyCaptionCreditUsage`) from `web/src/lib/queries/admin.ts`.
- **Rationale**:
  - Scheduled ingestion migrated to the Two-Tier Apify Free-Tier Transcript Waterfall (`pipeline/ingest_apify.py`), making the Supadata-era `MONTHLY CAPTION CREDIT METER` actively misleading on every `/admin/review` load while issuing two unnecessary Supabase queries (`video_ingestion_ledger` credits sum + 25 recent attempts).
  - Keeping `manual-youtube-ingest.ts`, `public.video_ingestion_ledger`, and `reserve_supadata_credit` intact satisfies FR-006 and avoids any backend or manual-ingestion regression risk.
- **Alternatives considered**:
  - *Keep `fetchMonthlyCaptionCreditUsage()` exported as dead code in `admin.ts`*: Rejected because grep confirms zero callers outside `admin/review/page.tsx` and zero unit tests importing it; pruning the unused query helper keeps `/web` clean without touching DB tables or RPCs.
  - *Replace the meter with an Apify credit meter*: Rejected because Apify free-tier tracking is out of scope for Option A and would require new backend/telemetry plumbing.

---

## 2. Reddit-Style 2-Layer Feed Ordering & Timeframe Controls (`/`)

- **Decision**:
  - Replace `FeedTab` (`"daily" | "weekly" | "top"`) with two orthogonal, Zod-validated enums in `web/src/lib/validations/search.ts`:
    - `FeedSortEnum`: `"relevance" | "hot" | "top" | "new" | "comments"` (default: `"new"`).
      - Display labels: `Relevance`, `Hot`, `Top`, `New`, `Comment Count`.
    - `FeedTimeRangeEnum`: `"hour" | "day" | "week" | "month" | "year" | "all"` (default: `"all"`).
      - Display labels: `Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`.
  - Default initial ISR state on `/`: `sort = "new"`, `timeRange = "all"` (matching prior chronological newest-first behavior so the initial ISR page is never empty on days with zero new uploads).
  - Render the 2-layer controls in `web/src/components/feed/filter-bar.tsx` using compact Neo-Brutalist Sky Blue `<select>` controls (`Sort` + `Time`) styled identically to the existing `Channel` and `Variable` dropdowns (`rounded-sm border-[1.5px] border-border bg-canvas font-mono text-xs font-semibold text-ink shadow-control`), replacing the legacy Radix `<Tabs>` (`Daily | Weekly | Top`).
  - Deterministic ordering semantics using only existing `public.studies` columns (zero DB migrations per FR-006):
    - **`new` (`New`)**: `published_at DESC, upvote_count DESC, id DESC` (SQL `.order()` + `.range(from, to)`).
    - **`top` (`Top`)**: `upvote_count DESC, comment_count DESC, published_at DESC, id DESC` (SQL `.order()` + `.range(from, to)`).
    - **`comments` (`Comment Count`)**: `comment_count DESC, upvote_count DESC, published_at DESC, id DESC` (SQL `.order()` + `.range(from, to)`).
    - **`relevance` (`Relevance`)**: Evidence-richness & community-signal deterministic ordering: `has_research_anchor DESC, cites_meta_analysis DESC, cites_human_rct DESC, upvote_count DESC, published_at DESC, id DESC` (SQL `.order()` + `.range(from, to)`).
    - **`hot` (`Hot`)**: Deterministic gravity-decayed engagement score computed in a pure helper `computeFeedHotScore(study, referenceMs)` where `referenceMs` is quantized to the current UTC hour (`Math.floor(nowMs / 3_600_000) * 3_600_000`) for pagination stability:
      $$\text{hotScore} = \frac{\text{upvote\_count} + 2 \cdot \text{comment\_count} + 1}{(\text{ageHours} + 2)^{1.5}}$$
      with tie-breakers `published_at DESC`, `upvote_count DESC`, `id DESC`. Applied in-memory on a bounded `STUDY_SUMMARY_COLUMNS` projection (cap `500` newest rows within the active time range & filters) and sliced to `[from, to]`.
  - Deterministic time-range cutoff helper `resolveTimeRangeCutoffIso(timeRange, nowMs)`:
    - `"hour"` → `nowMs - 3_600_000`
    - `"day"` → `nowMs - 86_400_000`
    - `"week"` → `nowMs - 7 * 86_400_000`
    - `"month"` → `nowMs - 30 * 86_400_000`
    - `"year"` → `nowMs - 365 * 86_400_000`
    - `"all"` → `null` (no `published_at` lower bound)
- **Rationale**:
  - Satisfies FR-003 and FR-006 simultaneously: all 5 sort modes and 6 time ranges have distinct, faithful, deterministic semantics without adding database columns or SQL RPCs.
  - Quantizing `referenceMs` to the UTC hour prevents rank drift between Page 1 and Page 2 during a browsing session, guaranteeing zero duplicate or missing records across pages (Acceptance Scenario 2.3).
  - Using native `<select>` controls for the 2-layer Sort + Time controls keeps the sticky `FilterBar` compact on both mobile and desktop viewports and avoids wrapping 11 separate tab buttons into multiple rows.
- **Alternatives considered**:
  - *Create a PostgreSQL RPC for `hot` sorting*: Rejected because FR-006 explicitly prohibits database schema or RPC changes in Option A.
  - *Alias `hot` to `top` or `new`*: Rejected because SC-002 requires 100% of sort controls to match their visible label semantics.
  - *Render 5 sort pills + 6 time pills as inline button strips*: Rejected because 11 additional horizontal buttons would crowd the sticky `FilterBar` HUD on mobile and desktop.

---

## 3. Eliminating Redundant Count + Data Queries in `getFeedStudiesPage`

- **Decision**:
  - Refactor `getFeedStudiesPage()` in `web/src/lib/queries/studies.ts` to combine the exact total count and page slice into a **single** Supabase PostgREST request using `.select(STUDY_SUMMARY_COLUMNS, { count: "exact" })`.
  - For SQL-ordered modes (`new`, `top`, `comments`, `relevance`):
    - Issue one query with `.range(from, to)` and `{ count: "exact" }`.
    - Only if `totalCount > 0` and the requested `page` exceeds `totalPages` (out-of-range page clamping edge case) issue a single fallback query for the clamped last page `[clampedFrom, clampedTo]`.
  - For `hot` mode:
    - Issue one query with `.select(STUDY_SUMMARY_COLUMNS, { count: "exact" })`, active filters, time range cutoff, `.order("published_at", { ascending: false }).limit(HOT_CANDIDATE_LIMIT)` (`500`), sort deterministically with `sortFeedStudies()`, clamp `page` against `totalCount`, and slice the page in memory.
- **Rationale**:
  - Previously, `getFeedStudiesPage` issued two separate PostgREST round-trips (`head: true, count: "exact"` followed by `select(STUDY_SUMMARY_COLUMNS).range(from, to)`) on every single page load and filter change. Combining `{ count: "exact" }` with the data projection cuts normal-path database queries in half (1 query instead of 2) while strictly projecting `STUDY_SUMMARY_COLUMNS` (Constitution Principle IV).
- **Alternatives considered**:
  - *Keep two queries so out-of-range page clamping always runs before fetching rows*: Rejected because FR-003 explicitly requires eliminating redundant count + data requests for the same view, and out-of-range pages are rare edge cases that can be clamped reactively when `requestedPage > totalPages`.

---

## 4. Graceful Handling of Legacy/Deprecated URL Parameters & ISR Preservation

- **Decision**:
  - Keep `web/src/app/page.tsx` completely free of `searchParams` access so `export const revalidate = 3600;` ISR remains 100% static and fast (FR-007, Constitution Principle I).
  - Add a pure, deterministic helper `parseFeedUrlParams(search: string)` in `web/src/lib/validations/search.ts` that reads optional `?sort=...&t=...` (and ignores unknown or legacy parameters such as `?tab=daily`, `?tab=weekly`, `?tab=top`, or invalid values like `?sort=invalid&t=century`) by falling back silently to `{ sort: "new", timeRange: "all" }`.
  - Invoke `parseFeedUrlParams(window.location.search)` inside a client-side `useEffect` in `FeedClient` on initial mount: if the URL specifies a valid non-default `sort` or `timeRange`, sync it into `FeedFilterContext`; if the URL has only deprecated/invalid params (e.g., `/?tab=daily` or `/?trainedOnly=true`), gracefully remain on the default ISR-hydrated feed with zero extra fetches and zero errors (FR-004, SC-003).
  - On `/search`, `HybridSearchSchema.safeParse(...)` already strips unknown keys such as `?tab=daily` and already supports both `trained_only` and `trainedOnly`.
- **Rationale**:
  - Reading `searchParams` in `HomePage` would opt `/` out of ISR into per-request SSR, violating Principle I and FR-007. Client-island parsing preserves ISR while honoring valid deep links and safely ignoring deprecated bookmarks.
- **Alternatives considered**:
  - *Add a Next.js middleware redirect to strip `?tab=...`*: Rejected as unnecessary complexity and extra edge-middleware invocation overhead for a simple client-side fallback.

---

## 5. Preserving `Trained Focus` Filter Toggle & `Trained Population` Badge (FR-005)

- **Decision**:
  - Preserve the `Trained Focus` (`trainedOnly`) filter toggle in both `FilterBar` (`/`) and `AiSearchWorkspace` (`/search`), and preserve the `Trained Population` card badge in `StudyCard` / `study-badges.ts` as explicitly clarified in `spec.md` (Session 2026-12-27 and FR-005).
  - Prune only confirmed obsolete/dead UI artifacts: the `MONTHLY CAPTION CREDIT METER` section & query on `/admin/review`, legacy `Daily` / `Weekly` / `Top` tabs & `FeedTab` types/props, and the obsolete `Credits used this month` line in `ManualVideoSubmissionForm`.
- **Rationale**:
  - Directly honors the owner's clarification in `spec.md` ("Keep both the `Trained Focus` filter toggle and the `Trained Population` card badge as-is") and keeps `019-legacy-cleanup` tightly focused.
- **Alternatives considered**:
  - *Hide `Trained Focus` on `/` only*: Rejected because FR-005 mandates preserving it on both `/` and `/search`.

---

## 6. Verification & Playwright MCP Plan (Constitution Principle VI)

- **Decision**:
  - Update and expand Vitest unit tests (`web/tests/filter-bar.test.ts`, `web/tests/server-pagination.test.ts`, `web/tests/validations.test.ts`) plus add dedicated unit tests for:
    - `FeedSortEnum`, `FeedTimeRangeEnum`, `parseFeedUrlParams` (valid combos + legacy `?tab=daily` + invalid values).
    - `resolveTimeRangeCutoffIso` across all 6 time ranges (`hour`, `day`, `week`, `month`, `year`, `all`).
    - `computeFeedHotScore` and `sortFeedStudies` determinism across all 5 sort modes (`relevance`, `hot`, `top`, `new`, `comments`).
    - Single-query execution in `getFeedStudiesPage` (asserting 1 Supabase query on normal pages and clamping on out-of-range pages).
    - `/admin/review` static source contract confirming zero `MONTHLY CAPTION CREDIT METER` markup and zero `fetchMonthlyCaptionCreditUsage` calls.
  - Because this feature modifies user-facing `/web` routes (`/`, `/search`, `/admin/review`), run `npm run typecheck`, `npm run lint`, `npm test`, and Playwright MCP live-browser verification (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes.
- **Rationale**:
  - Satisfies Constitution Principle VI and SC-004 with deterministic unit coverage and live visual/console/network verification.
