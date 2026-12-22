# Contract: Web Creator Detection, Hybrid Retrieval & Admin Cache Invalidation

**Feature**: `018-future-proofing-coverage`  
**Owner**: `/web/src/lib/ai-search/`, `/web/src/lib/queries/studies.ts`, `/web/src/lib/actions/moderation.ts`, `/web/src/app/admin/review/page.tsx`

---

## 1. Deterministic Single-Creator Detection (`web/src/lib/ai-search/creator-detection.ts`)

### Types

```ts
export interface CreatorDetectionRecord {
  channelId: string;
  displayName: string;
  handle?: string | null;
  creatorSlug?: string | null;
}

export interface CreatorDetectionResult {
  channelId: string | null;
  displayName: string | null;
  matchedAlias: string | null;
  matchCount: number; // number of distinct curated creators matched (0, 1, or 2+)
  source: "explicit" | "auto" | "none";
}
```

### Function Contract

```ts
export function detectSingleCreatorFromQuery(
  rawQuery: string,
  creators: readonly CreatorDetectionRecord[],
  explicitChannelId?: string | null
): CreatorDetectionResult
```

### Deterministic Rules

1. **Explicit Precedence (FR-010)**: If `explicitChannelId?.trim()` is non-empty, return `{ channelId: explicitChannelId.trim(), displayName: null, matchedAlias: null, matchCount: 1, source: "explicit" }` immediately.
2. **Alias Derivation**: For each active creator, normalize and collect aliases from:
   - Full `displayName` (e.g., `"keenan malloy"`, `"hypertrophy academy (dxklan)"`)
   - Parenthetical parts of `displayName` (e.g., `"hypertrophy academy"`, `"dxklan"`)
   - `handle` with and without leading `@` (e.g., `"@keenanmalloy"`, `"keenanmalloy"`)
   - `creatorSlug` with hyphens replaced by spaces
   - Distinctive first-name token (`>= 3` chars) if NOT in the fitness/English stopword set (`the`, `how`, `for`, `set`, `rep`, `max`, `min`, `low`, `high`, `gym`, `fit`, `pro`, `lab`, `doc`, `dr`, `coach`, `science`, `fitness`, `training`, `hypertrophy`, `strength`, `muscle`, `lifting`, etc.) AND unique across all provided active creators.
   - Curated static nickname overrides (e.g., `"declan"` -> Hypertrophy Academy).
3. **Whole-Word / Phrase Matching**:
   - Normalize `rawQuery` to lowercase, strip trailing possessive `'s` / `’s` on tokens (`"keenan's"` -> `"keenan"`), and match aliases on strict token boundaries `(^|[^a-z0-9])<alias>($|[^a-z0-9])`.
4. **Unambiguous Resolution (FR-008, FR-009)**:
   - `matchedCreators.size === 1` -> `source: "auto"`, returning that creator's `channelId`, `displayName`, and `matchedAlias`.
   - `matchedCreators.size === 0` or `matchedCreators.size >= 2` -> `source: "none"`, `channelId: null`.

---

## 2. Hybrid Retrieval with Automatic Fallback (`web/src/lib/queries/studies.ts`)

### Behavior in `searchStudiesHybrid` & `getAiCitationStudies`

1. Generate the 768-dim `query_embedding` **once** (when `params.q` is non-empty).
2. If `!params.channelId` and `params.q` is non-empty, load active creators (explicit projection from `public.creators` + fallback `public.curated_channels`) and run `detectSingleCreatorFromQuery(params.q, creators, params.channelId)`.
3. Execute `supabase.rpc("search_studies_hybrid", ...)` with `filter_channel_id = params.channelId ?? detected.channelId ?? null`.
4. **Automatic Fallback (FR-008)**: If `detected.source === "auto"` (i.e. no explicit channel filter was set) AND the creator-scoped RPC returns `0` rows, immediately re-run `search_studies_hybrid` with `filter_channel_id = null`, reusing the already-generated `query_embedding`.
5. **No Raw Transcripts (FR-014)**: Returned rows strictly project `STUDY_SUMMARY_COLUMNS` / `AI_CITATION_STUDY_COLUMNS` (zero `embedding`, zero `claims_search_text`, zero raw transcripts).

### Cache-Key Consistency (`web/src/lib/ai-search/cache-key.ts`)

- `normalizeAiQueryKey(input)` continues to hash `${normalizedQuery}::${filterSignature}` using the caller's explicit filters.
- Equivalent query variations (`"What does keenan do for chest?"` vs `"what does keenan do for chest"`) with no explicit channel filter map to the exact same `cache_key`.
- Explicit channel filters (`channelId = "UC..."`) map to a distinct `filterSignature` (`channel=UC...` vs `channel=all`).

---

## 3. Admin Cache Invalidation Server Action (`web/src/lib/actions/moderation.ts`)

### Signature

```ts
export type ClearAiCacheActionResult =
  | { ok: true; deletedCount: number; message: string }
  | {
      ok: false;
      error: "UNAUTHORIZED" | "FORBIDDEN" | "DB_ERROR";
      message: string;
    };

export async function clearAiSearchCacheAction(): Promise<ClearAiCacheActionResult>
```

### Security & Execution Contract

1. Calls `await assertAdmin()` first; unauthenticated callers receive `UNAUTHORIZED` and non-admin members receive `FORBIDDEN` with zero database mutations (FR-013).
2. Uses `createServiceRoleClient().rpc("invalidate_ai_search_cache", { p_clear_all: true })`.
3. Calls `revalidatePath("/admin/review")`.
4. Returns `{ ok: true, deletedCount, message }`.

### Admin UI Contract (`/admin/review`)

- Renders an `"AI SEARCH CACHE"` section via `AiCacheControlPanel` (`web/src/components/admin/ai-cache-control-panel.tsx`) showing:
  - Active cached answer count badge (`N Active Entries`, fetched via admin-guarded `getAiSearchCacheStats()`).
  - Concise explanation of 7–30 day cache TTL and when to clear.
  - Explicit `"CLEAR AI CACHE"` Neo-Brutalist Sky Blue arcade button with loading/result feedback.
- Existing `moderateStudyAction` and `bulkModerateStudiesAction` remain unchanged and do NOT auto-clear `public.ai_search_cache`.
