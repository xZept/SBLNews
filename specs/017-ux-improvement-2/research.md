# Phase 0 Research: User & Admin UX Improvements (Round 2)

**Feature**: `017-ux-improvement-2` | **Date**: 2026-12-20

## 1. Bulk Moderation in `/admin/review`

- **Decision**: Add client-side multi-select state (per-row checkboxes + current-page-only Select All checkbox), a focal Neo-Brutalist confirmation dialog showing the action (`Approve Selected` or `Reject Selected`) and exact selected count, and a dedicated `bulkModerateStudiesAction` Next.js Server Action in `web/src/lib/actions/moderation.ts` that enforces `assertAdmin()`, validates input with Zod (`BulkModerateStudiesSchema`: `studyIds` array of 1–50 unique UUIDs, `decision: "published" | "rejected"`), processes each ID cleanly, and returns a structured per-item outcome summary (`succeededIds`, `failedItems: Array<{ studyId, title?, error }>`).
- **Rationale**:
  - `PendingStudiesTable` (`web/src/components/admin/pending-studies-table.tsx`) already renders up to 50 pending rows per load (`getPendingReviewQueue()` limit 50) and calls `moderateStudyAction` one row at a time.
  - Processing each item in a single server action round-trip with `.eq("publication_status", "pending")` (so already-moderated or concurrently removed rows are detected and reported as per-item failures without aborting valid rows) satisfies FR-001 through FR-005 and the concurrent-moderation edge case.
  - Revalidating `/`, `/search`, `/admin/review`, and each succeeded `/study/[id]` once at the end of the batch avoids redundant cache invalidation overhead.
- **Alternatives considered**:
  - *Looping `moderateStudyAction` from the client*: Rejected because it fires N sequential/parallel HTTP requests and N redundant `revalidatePath` calls, increasing latency and partial-state UI jitter.
  - *Single SQL `UPDATE ... WHERE id = ANY(...)` without per-row tracking*: Rejected because it cannot distinguish per-item errors (e.g., concurrently moderated row vs. missing row) or provide clear per-item failure reasons.

## 2. Synchronized Curated Channel Management (`curated_channels` ↔ `creators`)

- **Decision**: Introduce two atomic PostgreSQL RPC functions (`create_curated_channel_sync` and `update_curated_channel_sync`) in a new sequential Git-first SQL migration, invoked by admin-only Next.js Server Actions (`createCuratedChannelAction`, `updateCuratedChannelAction`) from an in-page `CuratedChannelsPanel` component inside `/admin/review`.
- **Rationale**:
  - Codebase inspection confirmed two separate channel tables:
    1. `public.curated_channels` (`channel_id` PK `^UC[A-Za-z0-9_-]{22}$`, `display_name`, `is_active`, generated `uulf_playlist_id` and `channel_url`) — queried by `/web` (`fetchCuratedChannels()`), and referenced via FK from `public.studies.channel_id`.
    2. `public.creators` (`id` UUID PK, `creator_slug` UNIQUE `^[a-z0-9]+(?:-[a-z0-9]+)*$`, `display_name`, `platform = 'youtube'`, `handle` UNIQUE `(platform, handle)`, `youtube_channel_id` UNIQUE `^UC[A-Za-z0-9_-]{22}$`, `uploads_playlist_id` nullable, `is_active`) — queried by active `/pipeline/discover_youtube.py` and `/pipeline/ingest_apify.py`.
  - Wrapping the dual-table write inside `SECURITY INVOKER` PostgreSQL RPCs (with `SET search_path = public` and an explicit `IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;`) executes both writes inside a single ACID transaction. If either table rejects a duplicate `channel_id`, duplicate `(platform, handle)`, or invalid format, the entire transaction rolls back cleanly with zero silent divergence.
  - Required inputs on create (FR-009): `channelId` (`^UC[A-Za-z0-9_-]{22}$`), `displayName` (1–120 chars), `handle` (`^@[A-Za-z0-9._-]{1,100}$`), and `isActive` (default `true`). `creator_slug` is deterministically derived from `handle` (stripping `@`, lowercasing, replacing non-alphanumerics with `-`, falling back to `displayName` or channel ID suffix if needed).
  - Neither create nor update triggers any live YouTube API call or backfill (FR-011); `discover_youtube.py` already resolves `uploads_playlist_id` lazily on the next scheduled cron run.
- **Alternatives considered**:
  - *Two sequential PostgREST calls from TypeScript Server Action*: Rejected because a network error or constraint violation on the second table would leave `curated_channels` and `creators` out of sync.
  - *Merging `curated_channels` and `creators` into one table*: Explicitly out of scope per `spec.md` Assumptions (preserves existing table split while synchronizing at the admin boundary).

## 3. Variable Standardization & 25 SBL-Only Living Evidence Matrix

- **Decision**: Author a sequential SQL migration updating all 19 existing `public.guidelines` rows to concise American-English noun phrases (`<= 40` chars, strictly under `maxLength={80}` in `GuidelineVariableForm` and `UpdateGuidelineVariableSchema`) while keeping all 19 existing `slug` values immutable, splitting `nutrition-sleep-stress-management` (renamed to `Nutrition & Energy Balance`, keeping its original slug immutable) with new companion `sleep-stress-management` (`Sleep & Stress Management`), and inserting the 5 owner-approved SBL-principle variables (`periodization-training-blocks`, `range-of-motion-lengthened-partials`, `tempo-eccentric-control`, `progressive-overload-methods`, `warm-up-ramp-up-sets`) for **25 active variables** total.
- **Rationale**:
  - Fixes the 87-character `adjusting-frequency-experienced` variable name (`Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency`) that currently violates `UpdateGuidelineVariableSchema` (`max(80)`) and `GuidelineVariableForm` (`maxLength={80}`).
  - Eliminates British spellings (`Prioritisation`, `Individualising`), question titles (`How Many Days Per Week Should You Train`), and slash-joined titles.
  - Keeping all 19 original `slug` values immutable preserves `/guidelines#<slug>` anchor links, `studies.matched_guideline_slugs`, and `consensus_drift_alerts` FK/slug references with zero broken links.
  - Each of the 6 newly inserted rows ships with well-structured initial SBL `consensus_summary`, `practical_prescription`, `evidence_grade`, `display_order`, and initial `changelog` entry.
- **Alternatives considered**:
  - *Renaming slugs to match the new titles*: Rejected because it violates FR-013 and breaks existing `/guidelines#<slug>` bookmarks and `studies.matched_guideline_slugs` historical mappings.
  - *Raising form `maxLength` above 80 instead of shortening names*: Rejected because it leaves inconsistent clickbait/question/slash titles in the UI and violates FR-012.

## 4. Dynamic Variable Counts, Canonical Labels, Stale Copy & Dynamic Pipeline Mapping

- **Decision**:
  1. **Dynamic Counts (FR-015)**: Replace all hardcoded `"19"` strings in `web/src/components/feed/filter-bar.tsx` (`All ${visibleGuidelines.length} Variables`), `web/src/components/search/ai-search-workspace.tsx`, `web/src/app/guidelines/page.tsx` (header + dynamic metadata/copy using live `guidelines.length`), `web/src/app/admin/review/page.tsx` (pass live guideline count), and `web/src/app/methodology/page.tsx`.
  2. **Canonical Labels (FR-016)**: Add a pure helper `resolveGuidelineLabel(slug: string, nameBySlug?: Record<string, string>): string` in `web/src/lib/queries/study-badges.ts` that returns `nameBySlug?.[slug] ?? formatGuidelineSlug(slug)`. Pass the `guidelineNameBySlug` map from server/context into `StudyCard`, `PendingStudiesTable`, `MetadataBreakdown`, and `AiSynthesisPanel` so badges and review claims render canonical display names with graceful fallback for legacy/deleted slugs.
  3. **Stale Pipeline Copy (FR-019)**: Update `/admin/review` header, badges, `PendingStudiesTable` source badge (`"Scheduled Pipeline"` instead of `"Scheduled RSS"`), `ManualVideoSubmissionForm` copy, and the caption/transcript budget banner copy in `web/src/app/admin/review/page.tsx` to remove `Supadata`, `Native Captions Only`, and `Scheduled RSS` references in favor of accurate YouTube Data API v3 + Apify transcript waterfall terminology (while keeping underlying DB enum `scheduled_rss` untouched for zero breaking schema churn).
  4. **Dynamic Pipeline Allowlist (FR-017)**: In `pipeline/ingest_apify.py` (and `pipeline/src/extraction/gemini_extractor.py` + `pipeline/src/models.py`), remove the hardcoded 19-slug `_CANONICAL_SLUG_SET` gate from Pydantic `@field_validator`s (validate slug syntax `^[a-z0-9]+(?:-[a-z0-9]+)*$` in Pydantic) and validate extracted `matched_guideline_slugs`, `extracted_claims[].variable_slug`, and `proposed_guideline_diffs[].variable_slug` against the live `active_slugs = frozenset(g.slug for g in guidelines)` fetched from `public.guidelines` at runtime (falling back to default slugs only if Supabase returns 0 guidelines). Drop unrecognized slugs cleanly while preserving all valid live slugs.
- **Rationale**:
  - `PostgrestClient.fetch_guidelines()` in `pipeline/ingest_apify.py` already queries all live rows from `public.guidelines`; removing the `_CANONICAL_SLUG_SET` intersection unlocks dynamic mapping for the 6 new variables and any future admin-added custom variables with zero extra network calls.
  - Keeping the DB `ingestion_source` enum value `'scheduled_rss'` intact while updating its display label avoids risky enum migrations while satisfying FR-019.
- **Alternatives considered**:
  - *Updating `CANONICAL_19_GUIDELINE_SLUGS` to a hardcoded `CANONICAL_25_GUIDELINE_SLUGS`*: Rejected because any future custom variable added via `/guidelines` would still be silently dropped by the pipeline, violating FR-017.

## 5. End-User UX Polish (`/` Clear Filters & `/guidelines` Client-Side Quick Filter)

- **Decision**:
  1. **One-Click "Clear filters" on `/` (FR-020)**: Add a `hasActiveFilters` boolean and `resetFilters()` callback to `FeedFilterProvider` (`web/src/components/feed/feed-filter-context.tsx`) covering `hub !== "all"`, `guidelineSlug !== "all"`, `channelId !== "all"`, `researchAnchoredOnly`, `trainedOnly`, and non-empty search text in `FilterBar`. Render a sharp Neo-Brutalist `"Clear filters"` button in `FilterBar` only when `hasActiveFilters` is true.
  2. **Client-Side Quick Search & Hub Filter on `/guidelines` (FR-021, FR-022)**: Extract a lightweight `"use client"` island (`GuidelinesDirectoryClient`) wrapping the variable directory on `/guidelines` (while `web/src/app/guidelines/page.tsx` remains a static ISR Server Component with `export const revalidate = 3600` and cookie-free `createPublicClient()`). The island provides a case-insensitive, whitespace-trimmed search input (matching `variable_name`, `hub`, `practical_prescription`, and `consensus_summary`), hub filter pills (`All` + 3 hubs), live match count readout, and a clear empty state with a one-click reset button when 0 variables match.
- **Rationale**:
  - Keeping `/guidelines/page.tsx` as an ISR Server Component and isolating filtering in a client island preserves Principle I (`revalidate = 3600`, zero per-request SSR overhead) and delivers instantaneous zero-round-trip filtering (SC-006).
- **Alternatives considered**:
  - *URL query-param server-side filtering on `/guidelines`*: Rejected because reading `searchParams` opts `/guidelines` out of ISR static caching, violating Principle I and FR-021.

## 6. Constitution Alignment Note

- **Decision**: Note that `.specify/memory/constitution.md` (v2.2.0) currently references `"19 canonical training variables"` in Principle II and Principle V. Per `spec.md` Assumptions, include a minor PATCH wording update (`2.2.0 -> 2.2.1`) to `.specify/memory/constitution.md` replacing hardcoded `"19"` phrasing with dynamic canonical variable phrasing so governance docs remain consistent with the 25-variable matrix.
- **Rationale**: Preserves all 6 non-negotiable principles unchanged while keeping documentation accurate.
