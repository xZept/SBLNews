# Data Model: Clickable Creators & Creator-Scoped Search

**Feature**: `032-clickable-creators`  
**Date**: 2027-01-02  
**Spec**: [spec.md](./spec.md)

> **Schema Impact**: **None (0 SQL migrations required).** This feature operates strictly over existing Supabase tables (`public.creators`, `public.curated_channels`, `public.studies`), existing indexes (`idx_creators_is_active`, `idx_studies_channel_id`, `idx_studies_feed`, `idx_studies_search_tsv`, `idx_studies_embedding`), and existing RPC (`public.search_studies_hybrid`) with explicit summary column projections.

---

## 1. Existing Database Tables & Allowed Public Projections

### `public.creators` (Read-Only, RLS: `is_active = true`)

| Column Projected | Type | Constraints / Notes |
|------------------|------|---------------------|
| `youtube_channel_id` | `text` | UNIQUE, `^UC[A-Za-z0-9_-]{22}$` |
| `creator_slug` | `text` | UNIQUE, `^[a-z0-9]+(?:-[a-z0-9]+)*$` |
| `display_name` | `text` | 1–120 chars; may contain `"Pending Resolve..."` placeholder on unpolled rows |
| `handle` | `text` | 1–120 chars |
| `is_active` | `boolean` | Public `anon`/`authenticated` RLS enforces `is_active = true` |

**Explicit Projection Constant**: `PUBLIC_CREATOR_COLUMNS` (`youtube_channel_id, creator_slug, display_name, handle, is_active`).  
**Never Projected**: No `SELECT *`; no joins to `video_transcripts`, `video_transcript_chunks`, or `creator_videos` pending rows.

### `public.curated_channels` (Read-Only, RLS: `USING (true)`)

| Column Projected | Type | Constraints / Notes |
|------------------|------|---------------------|
| `channel_id` | `text` | PK, `^UC[A-Za-z0-9_-]{22}$` |
| `display_name` | `text` | 1–120 chars; may contain `"Curated Creator (UC...)"` fallback |
| `channel_url` | `text` | Generated `'https://www.youtube.com/channel/' \|\| channel_id` |
| `is_active` | `boolean` | Readable publicly regardless of active state so published videos never dead-link |

**Explicit Projection Constant**: `PUBLIC_CHANNEL_CREATOR_COLUMNS` (`channel_id, display_name, channel_url, is_active`).

### `public.studies` (Read-Only, RLS: `publication_status = 'published'`)

Reuses existing `STUDY_SUMMARY_COLUMNS` from `web/src/lib/queries/projections.ts`:
- `id`, `youtube_video_id`, `channel_id`, `creator_name`, `channel_url`, `title`, `publication_year`, `published_at`, `primary_url`, `video_embed_url`, `duration_seconds`, `primary_hub`, `matched_guideline_slugs`, `summary_takeaway`, `research_anchors`, `has_research_anchor`, `cites_meta_analysis`, `cites_human_rct`, `is_trained_population`, `upvote_count`, `comment_count`.
- **Explicitly Excluded**: `embedding`, `claims_search_text`, `extracted_claims` (list view), pending/rejected records, and any raw transcript or transcript chunk text.

---

## 2. Application Domain Entities (TypeScript)

### `PublicCreatorProfile`

Resolved read-only view model for `/creators/[slug]`:

```ts
export interface PublicCreatorProfile {
  /** Authoritative YouTube channel ID (e.g., UCSoSg7Zhjsjl1-Vo7coevDA). */
  channelId: string;
  /** Canonical URL segment: creators.creator_slug when active, otherwise channelId. */
  canonicalSlug: string;
  /** Human-readable creator display name resolved with placeholder fallbacks. */
  displayName: string;
  /** Validated safe external YouTube channel URL, or null if unavailable/unsafe. */
  channelUrl: string | null;
  /** Whether the creator is marked active in public.creators / curated_channels. */
  isActive: boolean;
  /** Resolution source for diagnostics and unit test verification. */
  resolutionSource: "creators" | "curated_channels";
}
```

### `CreatorSlugMap`

Compact lookup table passed from Server Components (`/`, `/feed`, `/search`, `/study/[id]`, `/creators/[slug]`) to client components (`StudyCard`, `MetadataBreakdown`, `AiSynthesisPanel`):

```ts
export type CreatorSlugMap = Readonly<Record<string, string>>;
// Key: youtube_channel_id (e.g. "UCSoSg7Zhjsjl1-Vo7coevDA")
// Value: creator_slug (e.g. "hypertrophy-academy")
```

### `AiCitationStudy` (Backward-Compatible Extension)

Extends `AiCitationStudy` in `web/src/lib/queries/projections.ts` with one optional field (already selected by `AI_CITATION_STUDY_COLUMNS`):

```ts
channel_id?: string | null;
```

### `CreatorSearchPageResult`

Response shape returned by `searchCreatorVideosAction` for inline creator-scoped hybrid search:

```ts
export interface CreatorSearchPageResult {
  items: CreatorVideoSummary[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  usedSemantic: boolean;
}
```

---

## 3. Validation & Resolution Rules

1. **Slug Parameter Validation (`CreatorSlugParamSchema`)**:
   - Trimmed string, length `1..120`.
   - Must match either:
     - `CREATOR_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/`
     - `YOUTUBE_CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{22}$/`
   - Any other value is rejected immediately (triggers `notFound()` on `/creators/[slug]`).

2. **Creator Display Name Precedence**:
   - Skip placeholder strings matching `/^Pending Resolve\b/i` or `/^Curated Creator \(UC/i`.
   - Order: `creators.display_name` (if non-placeholder) -> `curated_channels.display_name` (if non-placeholder) -> first published study's `creator_name` -> `creators.display_name` -> `curated_channels.display_name` -> `channelId`.

3. **Outbound YouTube URL Validation (`toSafeYouTubeChannelUrl`)**:
   - Parses via `new URL(rawUrl)`.
   - Requires `protocol === "https:" || protocol === "http:"`.
   - Requires hostname in `{"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}`.
   - Returns normalized `parsed.toString()`, or `null` if invalid/missing (never `"#"`).

4. **Creator Page Mode State Machine (`CreatorPageClient`)**:
   - **`browse` mode** (`activeSearchQuery === ""`):
     - Driven by `getFeedStudiesPageAction({ channelId, sort, timeRange, hub, guidelineSlug, researchAnchoredOnly, trainedOnly, page })`.
     - Changing any filter or sort resets `currentPage` to `1`.
   - **`search` mode** (`activeSearchQuery.length > 0`):
     - Driven by `searchCreatorVideosAction({ channelId, q: activeSearchQuery, hub, guidelineSlug, researchAnchoredOnly, trainedOnly, page })`.
     - Submitting empty/whitespace-only query transitions back to `browse` mode and resets `currentPage` to `1`.
     - Clicking `"Clear search"` transitions back to `browse` mode.
     - Clicking `"ASK AI"` navigates to `/search?ai=1&channel_id=<channelId>&q=<query>&...` via `buildAskAiReturnPath`.
