# Phase 0 Research: Clickable Creators & Creator-Scoped Search

**Feature**: `032-clickable-creators`  
**Date**: 2027-01-02  
**Spec**: [spec.md](./spec.md)

## Research Tasks & Findings

### 1. Creator Data Model & RLS Resolution Across `public.creators` and `public.curated_channels`

- **Question**: How should `/creators/[slug]` and creator links on video cards resolve creators reliably when `public.creators` has an `is_active = true` public RLS policy while `public.studies.channel_id` references `public.curated_channels` (whose public RLS policy is `USING (true)`)?
- **Decision**: Resolve creators using a two-table read-only lookup helper (`resolvePublicCreator`) over the cookie-free `createPublicClient()` with explicit column projections (zero `SELECT *`, zero database migrations required):
  1. **Slug-to-channel link building (cards & headers)**: Fetch a compact `Record<string, string>` map (`youtube_channel_id -> creator_slug`) from `public.creators` (`is_active = true`) via `fetchCreatorSlugMap()`. A pure helper `buildCreatorHref(channelId, creatorSlugByChannelId)` returns `/creators/${slug}` when a slug exists, `/creators/${channelId}` as a guaranteed URL-safe fallback when `channelId` is valid (`^UC[A-Za-z0-9_-]{22}$`), or `null` when `channelId` is missing (rendering plain non-linked text).
  2. **Route parameter resolution (`/creators/[slug]`)**: Validate `[slug]` against either the slug regex (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) or YouTube channel ID regex (`^UC[A-Za-z0-9_-]{22}$`).
     - If `[slug]` is a `UC...` channel ID: query `public.creators` (`youtube_channel_id = slug`) and `public.curated_channels` (`channel_id = slug`) in parallel. If neither matches, return `null` (`notFound()`).
     - If `[slug]` is a slug: query `public.creators` (`creator_slug = slug`), then fetch `public.curated_channels` (`channel_id = creator.youtube_channel_id`) for authoritative `channel_url` and fallback display name. If not found in `public.creators`, return `null` (`notFound()`).
  3. **Display name & outbound URL fallback**: Prefer non-placeholder `creators.display_name` (excluding `"Pending Resolve..."`) -> non-placeholder `curated_channels.display_name` -> latest published `studies.creator_name` -> `channelId`. Validate outbound `channel_url` through `toSafeYouTubeChannelUrl()` (strictly `https:`/`http:` on YouTube hostnames) and omit the button if invalid.
- **Rationale**: Respects existing Supabase RLS policies (`creators_select_active` and `curated_channels_select_public`) without requiring `service_role`, schema consolidation, or new SQL migrations. Guarantees zero dead links for published videos even when a creator is inactive in `public.creators` or exists only in `public.curated_channels`.
- **Alternatives Considered**:
  - *Consolidating `public.creators` and `public.curated_channels` via a migration*: Rejected as invasive and explicitly out of scope; breaks pipeline assumptions unnecessarily.
  - *Using `service_role` to bypass `creators_select_active`*: Rejected to preserve least-privilege public read boundaries (Principle IV).

---

### 2. Caching & Rendering Strategy for `/creators/[slug]`

- **Question**: Should `/creators/[slug]` use ISR (`revalidate = 3600`) like `/`, `/feed`, and `/guidelines`, or `force-dynamic`?
- **Decision**: Use **ISR (`export const revalidate = 3600`)** on `web/src/app/creators/[slug]/page.tsx` without reading `searchParams`, `cookies()`, or `headers()` in the Server Component. Hydrate interactive sorting, filtering, pagination, creator-scoped hybrid search, and viewer vote/bookmark states inside a dedicated client island (`CreatorPageClient`), matching the exact architecture of `/feed` (`FeedClient`).
- **Rationale**: Complies with Constitution Principle I (fast public reads that never block on serverless cold starts) and Principle IV (minimizes Supabase Free egress and compute). Dynamic params `[slug]` are rendered on-demand on first visit and cached for 1 hour via Vercel ISR.
- **Alternatives Considered**:
  - *`force-dynamic` with server `searchParams`*: Rejected because every sort/filter/page/search click would trigger a full dynamic SSR round-trip and break ISR caching consistency with `/feed`.

---

### 3. Inline Creator-Scoped Hybrid Search Without Adding a New Route Handler

- **Question**: How should standard keyword + `pgvector` hybrid search execute inline on `/creators/[slug]` while honoring FR-013 / SC-007 (zero new Next.js Route Handlers)?
- **Decision**: Add a Zod-validated Next.js Server Action `searchCreatorVideosAction` in `web/src/lib/actions/creators.ts` that enforces a mandatory `channelId` parameter and delegates to existing `searchStudiesHybrid({ q, channelId, hub, guidelineSlug, researchAnchoredOnly, trainedOnly, limit: 48 })`, returning a paginated slice (`FEED_PAGE_SIZE = 12`) projected strictly with `STUDY_SUMMARY_COLUMNS`.
- **Rationale**:
  - Follows the established Server Action pattern (`getFeedStudiesPageAction` in `web/src/lib/actions/feed.ts` and routine actions in `web/src/lib/actions/routines.ts`) without adding a 4th Route Handler (preserving Constitution Principle V's 3-handler limit).
  - Because `channelId` is explicitly supplied to `searchStudiesHybrid`, `detectedSource` is `"explicit"`—guaranteeing the 0-result unfiltered fallback (`detectedSource === "auto"`) never triggers, so 100% of returned results belong exclusively to that creator (SC-002).
  - Submitting an empty or whitespace-only query resets `CreatorPageClient` to browse mode (`getFeedStudiesPageAction` locked to `channelId`) instead of calling `searchCreatorVideosAction`.
- **Alternatives Considered**:
  - *Adding `/api/creators/[slug]/search` Route Handler*: Rejected — violates Constitution Principle V (3-handler cap) and Spec FR-013 / SC-007.
  - *Client-side filtering of initial page only*: Rejected — would fail when a creator has >12 videos or when the visitor relies on semantic (`pgvector`) search.
  - *Redirecting standard search to `/search?channel_id=...&q=...`*: Rejected — Spec User Story 3 & FR-007 explicitly specify inline results within the creator's page context, reserving `/search` navigation for `"Ask AI"` handoff and the zero-result `"Search all creators"` escape hatch.

---

### 4. Ask AI Handoff & Inactive Channel Handling on `/search`

- **Question**: How does `"Ask AI"` handoff from `/creators/[slug]` preserve creator scope and query text without duplicating `AiSearchWorkspace`?
- **Decision**: Reuse existing `buildAskAiReturnPath({ query, channelId: creator.channelId, hub, guidelineSlug, researchAnchoredOnly, trainedOnly })` to navigate to `/search?ai=1&channel_id=<channelId>&q=<query>...`.
  - If the visitor clicks `ASK AI` with an empty query, navigate to `/search?ai=1&channel_id=<channelId>` (pre-scoped Ask AI workspace ready for input).
  - If the visitor entered 1–2 characters (`< AI_QUERY_MIN_LENGTH`), show the same inline validation prompt (`Enter at least 3 characters to ask AI.`) used by `FilterBar`.
  - In `AiSearchWorkspace`, if `initialChannelId` is non-empty and not present in the active `channels` dropdown list (e.g., an inactive creator), include a fallback `<option value={channelId}>` so the scoped channel remains visibly selected and preserved across submissions.
- **Rationale**: Zero duplication of `AiSearchWorkspace`, quota logic, SSE streaming, or OAuth prompts; 100% preservation of creator scope and query text (SC-003).
- **Alternatives Considered**:
  - *Embedding a second `AiSynthesisPanel` on `/creators/[slug]`*: Rejected — explicitly prohibited by FR-008 and increases bundle/maintenance complexity.

---

### 5. Clickable Creator Attribution Across Video Surfaces & Outbound YouTube Preservation

- **Question**: Which components currently display creator names and need clickable internal links while preserving outbound YouTube attribution?
- **Decision**:
  1. `StudyCard` (`web/src/components/feed/study-card.tsx`): Convert `<span className="font-semibold text-ink">{study.creator_name}</span>` into `<Link href={creatorHref}>` when `study.channel_id` is present (using `buildCreatorHref(study.channel_id, creatorSlugByChannelId)`), keeping the card's `YOUTUBE ↗` outbound video button intact. Used across `/` (home preview), `/feed`, `/search`, and `/creators/[slug]`.
  2. `MetadataBreakdown` (`web/src/components/study/metadata-breakdown.tsx`): Convert the creator name link in the header metadata row from an external YouTube `<a>` into an internal `<Link href={creatorHref}>` (when `study.channel_id` is present), and add a separate, clearly labeled outbound `YouTube Channel ↗` link right alongside it (whenever `toSafeYouTubeChannelUrl(study.channel_url)` is valid), in addition to the existing `VideoEmbedPlayer` attribution footer and `Watch on YouTube` CTA.
  3. `AiSynthesisPanel` (`web/src/components/search/ai-synthesis-panel.tsx`): Add optional `channel_id?: string | null` to `AiCitationStudy` (already selected by `AI_CITATION_STUDY_COLUMNS` via `STUDY_SUMMARY_COLUMNS`) and render the cited video's creator name as a clickable `<Link href={creatorHref}>` when `channel_id` is present.
- **Rationale**: Satisfies FR-001, FR-002, SC-001, and SC-004 across every video card, breakdown header, and AI citation card while maintaining unmistakable outbound YouTube attribution.

---

### 6. Constitution Governance Gate (Principle V: 13 -> 14 Approved User-Facing Routes)

- **Question**: Does adding `/creators/[slug]` require a Constitution amendment?
- **Decision**: **Yes.** Constitution v2.5.0 Principle V caps approved user-facing page routes at 13. Per Spec FR-014 and `.specify/assessments/clickable-creators/decision.md` (`go` verdict for Option B), a `MINOR` Constitution amendment (`2.5.0 -> 2.6.0`) MUST be applied prior to implementation completion, updating:
  - Principle I: Authorize ISR (`revalidate = 3600`) for `/creators/[slug]` alongside `/`, `/feed`, and `/guidelines`.
  - Principle III: List `/creators/[slug]` among secondary routes opening with compact pixel-font page headers (no hero backdrop).
  - Principle V: Expand approved user-facing page routes from `13 -> 14` by adding `/creators/[slug]` while keeping internal Route Handlers at `3`.
- **Rationale**: Maintains strict constitutional governance without blocking technical design.
