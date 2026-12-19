# Interface Contracts: User & Admin UX Improvements (Round 2)

**Feature**: `017-ux-improvement-2` | **Date**: 2026-12-20

All new server mutations live as Next.js Server Actions invoked from `/admin/review` (zero new HTTP Route Handlers or page routes, preserving Principle V). Database synchronization executes via atomic PostgreSQL RPCs.

---

## 1. Bulk Moderation Server Action (`/web`)

**Module**: `web/src/lib/actions/moderation.ts`  
**Auth**: Requires `assertAdmin()` (`401`/`403` mapped to `{ ok: false, error }`).

### Input Schema (`BulkModerateStudiesSchema`)
```ts
{
  studyIds: string[];          // 1..50 unique UUIDs
  decision: "published" | "rejected";
}
```

### Output Contract (`BulkModerationActionResult`)
```ts
type BulkModerationActionResult =
  | {
      ok: true;
      decision: "published" | "rejected";
      totalRequested: number;
      succeededIds: string[];
      failedItems: Array<{
        studyId: string;
        error: string;
      }>;
    }
  | {
      ok: false;
      error: string;
    };
```

### Behavioral Guarantees
- Validates input with Zod before querying Supabase.
- Deduplicates `studyIds` and processes each item with `.eq("id", studyId).eq("publication_status", "pending").select("id")`.
- If an item updates 0 rows (e.g., concurrently moderated or deleted), appends `{ studyId, error: "Video is no longer pending." }` to `failedItems` without aborting remaining items.
- Calls `revalidatePath("/")`, `revalidatePath("/search")`, `revalidatePath("/admin/review")`, and `revalidatePath(\`/study/\${id}\`)` for each succeeded ID when `succeededIds.length > 0`.

---

## 2. Synchronized Curated Channel Server Actions & Postgres RPCs

### 2.1 PostgreSQL RPCs (Git-first SQL Migration)

Both RPCs are `SECURITY INVOKER` with `SET search_path = public` and verify `public.is_admin()` at entry (raising SQLSTATE `42501` if false). Both execute inside a single PostgreSQL transaction so `public.curated_channels` and `public.creators` never silently diverge.

#### `public.create_curated_channel_sync(p_channel_id text, p_display_name text, p_handle text, p_creator_slug text, p_is_active boolean DEFAULT true)`
- **Validations**:
  - `p_channel_id` matches `^UC[A-Za-z0-9_-]{22}$`
  - `p_display_name` trimmed length 1..120
  - `p_handle` trimmed matches `^@[A-Za-z0-9._-]{1,100}$`
  - `p_creator_slug` matches `^[a-z0-9]+(?:-[a-z0-9]+)*$`
- **Duplicate Checks**:
  - Checks if `channel_id` already exists in `curated_channels` OR `creators` → raises unique violation (`23505`) with clear message (`"Channel ID already exists"`).
  - Checks if `(platform = 'youtube', handle = p_handle)` already exists in `creators` → raises unique violation (`23505`) with clear message (`"Channel handle already exists"`).
  - If `p_creator_slug` collides in `creators`, appends a short deterministic suffix from `channel_id` (lowercase) so valid distinct channels never fail on slug collision.
- **Writes**:
  1. `INSERT INTO public.curated_channels (channel_id, display_name, is_active) VALUES (...)`
  2. `INSERT INTO public.creators (creator_slug, display_name, platform, handle, youtube_channel_id, is_active) VALUES (...)`
- **Returns**: Single row `{ channel_id, display_name, handle, creator_slug, is_active, updated_at }`.

#### `public.update_curated_channel_sync(p_channel_id text, p_display_name text, p_handle text DEFAULT NULL, p_is_active boolean DEFAULT NULL)`
- **Writes**:
  1. Updates `public.curated_channels` (`display_name`, `is_active` if provided, `updated_at = now()`) where `channel_id = p_channel_id`. Raises `P0002` if not found.
  2. Updates `public.creators` (`display_name`, `handle` if provided, `is_active` if provided, `updated_at = now()`) where `youtube_channel_id = p_channel_id`. If no matching `creators` row exists yet (reconciliation edge case), inserts one using the resolved `display_name`, `handle` (or fallback `@channel_<suffix>`), derived `creator_slug`, and `is_active`.
- **Returns**: Single row `{ channel_id, display_name, handle, creator_slug, is_active, updated_at }`.

### 2.2 Server Actions (`web/src/lib/actions/moderation.ts`)

#### `createCuratedChannelAction(input)`
- **Input Schema (`CreateCuratedChannelSchema`)**:
  ```ts
  {
    channelId: string;   // trimmed, /^UC[A-Za-z0-9_-]{22}$/
    displayName: string; // trimmed, 1..120 chars
    handle: string;      // trimmed, /^@[A-Za-z0-9._-]{1,100}$/
    isActive: boolean;   // default true
  }
  ```
- **Output**:
  ```ts
  type CuratedChannelActionResult =
    | { ok: true; channel: AdminCuratedChannel; message: string }
    | { ok: false; error: string; fieldErrors?: Record<string, string> };
  ```
- **Revalidation**: Calls `revalidatePath("/")`, `revalidatePath("/search")`, `revalidatePath("/admin/review")`.
- **No external scraping**: Never invokes YouTube Data API or Apify.

#### `updateCuratedChannelAction(input)`
- **Input Schema (`UpdateCuratedChannelSchema`)**:
  ```ts
  {
    channelId: string;    // trimmed, /^UC[A-Za-z0-9_-]{22}$/
    displayName: string;  // trimmed, 1..120 chars
    handle?: string;      // optional; if provided, trimmed /^@[A-Za-z0-9._-]{1,100}$/
    isActive?: boolean;   // optional
  }
  ```
- **Output**: Same `CuratedChannelActionResult`.
- **Revalidation**: Calls `revalidatePath("/")`, `revalidatePath("/search")`, `revalidatePath("/admin/review")`.

---

## 3. Canonical Label Lookup Contract (`/web`)

**Module**: `web/src/lib/queries/study-badges.ts`
```ts
export function resolveGuidelineLabel(
  slug: string,
  nameBySlug?: Readonly<Record<string, string>>
): string;
```
- Returns `nameBySlug[slug]` when present and non-empty.
- Falls back to `formatGuidelineSlug(slug)` when missing (e.g., legacy or deleted variable slug) so badges and pending claims never crash or render empty text.

---

## 4. Dynamic Pipeline Mapping Contract (`/pipeline`)

**Modules**: `pipeline/ingest_apify.py`, `pipeline/src/models.py`, `pipeline/src/extraction/gemini_extractor.py`

### Slug Resolution Rule
1. At runtime, load all active rows from `public.guidelines` via `PostgrestClient.fetch_guidelines()` (already present).
2. Build `active_slugs: frozenset[str] = frozenset(g.slug for g in guidelines if g.slug)` (falling back to default slugs only if `guidelines` is empty).
3. Inject all `guidelines` rows (sorted by `slug` or `display_order`) into `_format_guideline_baselines` and `_build_extraction_prompt` — no hardcoded 19-slug intersection.
4. Pydantic models (`ExtractedClaim`, `ProposedGuidelineDiff`) validate slug syntax (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) rather than a hardcoded 19-slug constant.
5. Post-extraction validation filters `matched_guideline_slugs`, `extracted_claims`, and `proposed_guideline_diffs` against `active_slugs`:
   - Any slug in `active_slugs` (including newly added SBL variables or future custom admin variables) is **accepted**.
   - Any unrecognized/hallucinated slug not in `active_slugs` is **dropped cleanly** without crashing extraction.
