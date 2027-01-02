# Interface Contracts: Clickable Creators & Creator-Scoped Search

**Feature**: `032-clickable-creators`  
**Date**: 2027-01-02  
**Spec**: [spec.md](./spec.md)

> **Route Handler Count**: Remains strictly **3** (`/auth/callback`, `/api/ai-search`, `/api/routine-checkup`). Zero new Next.js Route Handlers are added (FR-013, SC-007).

---

## 1. Page Route Contract: `/creators/[slug]`

- **File**: `web/src/app/creators/[slug]/page.tsx` (+ `not-found.tsx`)
- **Rendering**: ISR (`export const revalidate = 3600`); zero `searchParams`, `cookies()`, or `headers()` reads in the Server Component.
- **URL Parameters**:
  - `slug`: Either a canonical `creators.creator_slug` (e.g., `hypertrophy-academy`) OR a YouTube channel ID fallback (`UCSoSg7Zhjsjl1-Vo7coevDA`).
- **Response Semantics**:
  - Valid creator resolved -> HTTP `200`, renders compact `Silkscreen` `h1` creator header (display name, total published video count, validated outbound `YouTube Channel ↗` link if available, non-affiliation cue linking to `/guide#disclaimer`) + `CreatorPageClient` interactive island.
  - Valid creator with `0` published videos -> HTTP `200`, renders full creator header with `0` count and helpful empty state linking to `/feed` and `/search`.
  - Invalid or unknown `slug` -> HTTP `404` via Next.js `notFound()`, rendering `web/src/app/creators/[slug]/not-found.tsx` with navigation links back to `/feed` and `/search`.
- **Metadata (`generateMetadata`)**:
  - Title: `${creator.displayName} — Science-Based Lifting Breakdowns | SBL News`
  - Description: `Browse and search indexed science-based lifting video breakdowns from ${creator.displayName} on SBL News.`
  - Unknown slug: `Creator Not Found — SBL News`

---

## 2. Server Action Contract: `searchCreatorVideosAction`

- **File**: `web/src/lib/actions/creators.ts` (`"use server"`)
- **Purpose**: Executes inline creator-scoped public hybrid search (`keyword + pgvector`) without adding a new Route Handler.
- **Input Schema (Zod)**:

```ts
const CreatorSearchActionSchema = z.object({
  channelId: z
    .string()
    .trim()
    .regex(/^UC[A-Za-z0-9_-]{22}$/, "Valid YouTube channel ID is required"),
  q: z.string().trim().min(1).max(300),
  hub: GuidelineHubEnum.nullable().optional(),
  guidelineSlug: z.string().trim().min(1).max(120).nullable().optional(),
  researchAnchoredOnly: z.boolean().optional(),
  trainedOnly: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
});
```

- **Output Contract (`CreatorSearchPageResult`)**:

```ts
{
  items: CreatorVideoSummary[]; // strictly STUDY_SUMMARY_COLUMNS, max FEED_PAGE_SIZE (12)
  totalCount: number;           // total matching published videos for channelId
  currentPage: number;          // clamped 1..totalPages
  totalPages: number;           // >= 1
  usedSemantic: boolean;        // true when pgvector embedding was generated & used
}
```

- **Invariants**:
  1. `channelId` is mandatory and validated; action NEVER executes an unscoped search.
  2. Every returned item has `publication_status === 'published'` (enforced by `search_studies_hybrid` RPC + RLS) and `channel_id === input.channelId`.
  3. Zero raw transcripts, zero `chunk_text`, zero `embedding` vectors, zero pending/rejected items are returned.
  4. Invalid input fails safely with `{ items: [], totalCount: 0, currentPage: 1, totalPages: 1, usedSemantic: false }`.

---

## 3. Existing Server Action Reuse: `getFeedStudiesPageAction`

- **File**: `web/src/lib/actions/feed.ts` (unchanged interface)
- **Usage**: Called by `CreatorPageClient` in `browse` mode with `channelId` permanently locked to `creator.channelId`, supporting `sort` (`relevance | hot | top | new | comments`), `timeRange` (`week | month | year | all`), `hub`, `guidelineSlug`, `researchAnchoredOnly`, `trainedOnly`, and `page`.

---

## 4. Internal Link & Handoff Contracts

### Creator Link Builder (`buildCreatorHref`)

- **File**: `web/src/lib/creators/links.ts`
- **Signature**:

```ts
export function buildCreatorHref(
  channelId: string | null | undefined,
  creatorSlugByChannelId?: Readonly<Record<string, string>>
): string | null;
```

- **Behavior**:
  - Returns `null` if `channelId` is null/empty or fails `^UC[A-Za-z0-9_-]{22}$`.
  - If `creatorSlugByChannelId?.[channelId]` is a valid slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), returns `/creators/${slug}`.
  - Otherwise returns `/creators/${channelId}`.

### Outbound YouTube Channel URL Validator (`toSafeYouTubeChannelUrl`)

- **File**: `web/src/lib/creators/links.ts`
- **Signature**:

```ts
export function toSafeYouTubeChannelUrl(
  rawUrl: string | null | undefined
): string | null;
```

- **Behavior**:
  - Accepts only `http:` or `https:` URLs whose hostname is `youtube.com`, `www.youtube.com`, `m.youtube.com`, or `youtu.be`.
  - Rejects `javascript:`, `data:`, non-YouTube domains, malformed URLs, or empty strings by returning `null`.

### Ask AI Handoff URL Contract (Creator Page -> `/search`)

- **Builder**: Reuses `buildAskAiReturnPath` from `web/src/components/search/ask-ai-oauth-prompt.tsx`.
- **Target URL**: `/search?ai=1&channel_id=<channelId>[&q=<encodedQuery>][&hub=...][&guideline_slug=...][&research_anchored_only=true][&trained_only=true]`
- **Site-Wide Search Expansion URL (Zero-Result Empty State)**:
  - Reuses `buildStandardSearchPath({ query, hub, guidelineSlug, researchAnchoredOnly, trainedOnly })` (omitting `channelId`) -> `/search?q=<encodedQuery>...`.

---

## 5. UI Component Prop Extensions (Backward-Compatible)

1. **`StudyCard`** (`web/src/components/feed/study-card.tsx`):
   - Add optional `creatorSlugByChannelId?: Readonly<Record<string, string>>`.
   - When `buildCreatorHref(study.channel_id, creatorSlugByChannelId)` is non-null, render `study.creator_name` as `<Link href={creatorHref}>`; otherwise render non-linked `<span>`.
2. **`MetadataBreakdown`** (`web/src/components/study/metadata-breakdown.tsx`):
   - Add optional `creatorHref?: string | null`.
   - Render `study.creator_name` as `<Link href={creatorHref}>` (or plain `<span>` if `null`), and render a separate explicit outbound `YouTube Channel ↗` link when `toSafeYouTubeChannelUrl(study.channel_url)` is non-null.
3. **`AiSynthesisPanel`** (`web/src/components/search/ai-synthesis-panel.tsx`):
   - Add optional `creatorSlugByChannelId?: Readonly<Record<string, string>>`.
   - Render cited video `study.creator_name` as `<Link href={creatorHref}>` when `study.channel_id` resolves to a valid href.
4. **`AiSearchWorkspace`** (`web/src/components/search/ai-search-workspace.tsx`):
   - Preserve `channelId` option in the Channel `<select>` even when `initialChannelId` belongs to an inactive creator not returned by `fetchCuratedChannels()`.
