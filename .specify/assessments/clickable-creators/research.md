# Idea Research: Clickable Creators & Creator-Scoped Search

- **Slug**: clickable-creators
- **Created**: 2027-01-02
- **Evidence confidence (overall)**: medium

## Users & Demand

- **Stated request**: The user asked for users to be able to click creators, browse creator-specific videos, and search within that creator's videos — [source: `.specify/assessments/clickable-creators/intake.md`] (confidence: high, cited)
- **Observed user behavior / demand signal**: No usage telemetry, search logs, support tickets, or user interview data quantifying demand for creator browsing or creator-scoped search exists in the repository — [source: ASSUMPTION / gap] (confidence: low)
- **Current friction on cards**: On feed/search cards, `study.creator_name` is rendered as a plain non-clickable `<span>`, so users cannot click a creator name on a card to jump to that creator's videos — [source: `web/src/components/feed/study-card.tsx:76`] (confidence: high, cited)
- **Current behavior on detail pages**: On video detail pages, `study.creator_name` links externally to the creator's YouTube channel (`safeChannelUrl`, `target="_blank"`) rather than to an internal creator view or filtered feed — [source: `web/src/components/study/metadata-breakdown.tsx:116-123`] (confidence: high, cited)

## Prior Art

- **Backend & URL-param channel filtering already exists**:
  - `getFeedStudiesPage` and `fetchPublishedStudiesPage` accept `channelId` and filter `.eq("channel_id", params.channelId)` — [source: `web/src/lib/queries/studies.ts:386,431-432,571,595-596`] (confidence: high, cited)
  - `searchStudiesHybrid` supports explicit `channelId` filtering plus automatic creator detection from query text via `detectSingleCreatorFromQuery` — [source: `web/src/lib/queries/studies.ts:936-1006`, `web/src/lib/ai-search/creator-detection.ts`] (confidence: high, cited)
  - `/search` already accepts `?channel_id=` / `?channelId=` URL query parameters and passes them to `searchStudiesHybrid` and `AiSearchWorkspace` — [source: `web/src/app/search/page.tsx:41,97`] (confidence: high, cited)
  - `FilterBar` already preserves `channel_id` when submitting searches — [source: `web/src/components/feed/filter-bar.tsx:86-119`] (confidence: high, cited)
  - Transcript-chunk hybrid RAG RPC `match_video_transcript_chunks` and server helper `matchVideoTranscriptChunks` already accept `filter_channel_id` — [source: `supabase/migrations/20261231020000_video_transcript_chunks.sql:81`, `web/src/lib/queries/chunks.ts:14,76`] (confidence: high, cited)
- **No dedicated creator route exists yet**: Under `web/src/app/`, there is no `/creators`, `/creators/[slug]`, or `/creator/[id]` route — [source: `web/src/app/` directory listing] (confidence: high, cited)
- **Related prior assessments**: `.specify/assessments/creator-video-guidelines/` and `.specify/assessments/search-improvement/` exist in the repository as prior work on creator video ingestion and hybrid search — [source: `.specify/assessments/`] (confidence: medium, cited)

## Market & Context

- **What users must do today**: To browse a single creator's videos or search within them, users currently have to navigate to `/feed` or `/search` and manually select a creator filter or type the creator's name in a search query — [source: `web/src/components/feed/filter-bar.tsx`, `web/src/app/search/page.tsx`] (confidence: high, cited)
- **Cost of doing nothing**: Creator attribution on cards remains dead text (`<span>`), and users discovering a helpful video on `/feed` or `/study/[id]` lack a one-click path to explore more content from that same creator inside SBL News — [source: `web/src/components/feed/study-card.tsx:76`] (confidence: high, cited)

## Data & Constraints

- **Dual creator schema**: Two creator-related tables exist in migrations:
  - `public.curated_channels` (`channel_id` PK `UC...`, `display_name`, `channel_url`, `is_active`), referenced by `public.studies.channel_id` FK with partial index `idx_studies_channel_id` and public `SELECT` RLS policy — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql:68-108,152,180-182`] (confidence: high, cited)
  - `public.creators` (`id`, `creator_slug`, `display_name`, `platform`, `handle`, `youtube_channel_id`, `uploads_playlist_id`, `is_active`), referenced by `public.creator_videos.creator_id` with public `SELECT` RLS restricted to `is_active = true` — [source: `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql:7-143`] (confidence: high, cited)
  - `fetchCreatorDetectionRecords` currently merges both tables — [source: `web/src/lib/queries/studies.ts:858-920`] (confidence: high, cited)
- **Seeded creator volume**: Migration seed files mark only 1 creator active (`Hypertrophy Academy`, `is_active = true`) and 5 inactive/placeholder entries (`Keenan Malloy`, `Elijah Mundy`, `TNF`, `Pending Resolve 5`, `Pending Resolve 6`). Live production database counts were not queried and may be higher — [source: `supabase/migrations/0016_update_curated_channels.sql`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql:192-200`] (confidence: medium, cited)
- **Egress constraint**: `STUDY_SUMMARY_COLUMNS` explicitly excludes `embedding`, `claims_search_text`, and raw transcript text to protect Supabase Free's 5 GB monthly egress quota; it already includes `channel_id`, `creator_name`, and `channel_url` — [source: `web/src/lib/queries/projections.ts:1-31`] (confidence: high, cited)
- **Privacy / transcript-chunk constraint**: `public.video_transcript_chunks` is strictly `service_role`-only and `chunk_text` must never be sent to clients — [source: `supabase/migrations/20261231020000_video_transcript_chunks.sql:68-73`, `web/src/lib/queries/chunks.ts:27-30`] (confidence: high, cited)
- **Creator attribution & non-affiliation policy**: `/guide` states SBL News is independent and not affiliated with any featured creator, embeds official YouTube players, links directly to YouTube so views/watch credit go to creators, and documents an opt-out process via GitHub issues — [source: `web/src/app/guide/page.tsx:147-171`] (confidence: high, cited)

## Evidence Against the Idea

- **Existing filter capability overlaps**: `/feed` and `/search` already support `channel_id` filtering via `FilterBar` and URL params (`web/src/app/search/page.tsx:41,97`, `web/src/lib/queries/studies.ts:431-432,964-990`). A dedicated creator page could duplicate existing list/search surfaces if not clearly scoped.
- **Potentially small catalog per creator**: Seed migrations only show 1 active creator (`Hypertrophy Academy`); if live production currently has only a few active creators or sparse video counts per creator, standalone creator browsing pages may have limited value until more creators are active.
- **Attribution / outbound-credit trade-off**: On `MetadataBreakdown` (`web/src/components/study/metadata-breakdown.tsx:116-123`), `creator_name` currently links directly to YouTube to give creators outbound credit, aligning with `web/src/app/guide/page.tsx:159`. Replacing that link with an internal-only link without keeping a clear YouTube link would run counter to that stated attribution principle.
- **Unverified user demand**: No analytics or external user feedback in the repository verifies how often visitors want to browse by creator versus by training topic/hub.

## Gaps & Open Questions

- [NEEDS CLARIFICATION: How many active creators and published videos exist in the live production database today?]
- [NEEDS CLARIFICATION: Should clicking a creator route to a dedicated `/creators/[slug]` page, or deep-link directly into `/feed?channel_id=...` / `/search?channel_id=...`?]
- [NEEDS CLARIFICATION: Should creator-scoped search include standard hybrid search only, Ask AI synthesis, or both?]
- [NEEDS CLARIFICATION: Are there any creators marked `is_active = false` who still have published `studies` rows, and how should those be handled?]
- [NEEDS CLARIFICATION: On `MetadataBreakdown`, should the creator name become an internal link with a separate YouTube channel link, or stay external?]

## Sources

- Repository files (local read-only inspection):
  - `.specify/assessments/clickable-creators/intake.md`
  - `web/src/components/feed/study-card.tsx`
  - `web/src/components/feed/filter-bar.tsx`
  - `web/src/components/study/metadata-breakdown.tsx`
  - `web/src/app/search/page.tsx`
  - `web/src/app/guide/page.tsx`
  - `web/src/lib/queries/studies.ts`
  - `web/src/lib/queries/projections.ts`
  - `web/src/lib/queries/chunks.ts`
  - `web/src/lib/ai-search/creator-detection.ts`
  - `supabase/migrations/0015_creator_video_guidelines_pivot.sql`
  - `supabase/migrations/0016_update_curated_channels.sql`
  - `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`
  - `supabase/migrations/20261231020000_video_transcript_chunks.sql`
- External web URLs: none fetched.
