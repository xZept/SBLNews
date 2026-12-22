# Phase 0 Research: Future-Proofing Video Coverage & Creator-Specific Search

**Feature**: `018-future-proofing-coverage`  
**Date**: 2026-12-22  
**Status**: Complete (all unknowns resolved)

## Research Decisions

### 1. Source of Truth for Re-Analysis Candidate Selection & Visibility Preservation

- **Decision**: Select re-analysis candidates from `public.studies` (filtered by `publication_status`—defaulting to `published`, with `pending` and `all` options—and optional `--creator` mapped to `youtube_channel_id`), join in Python to `public.creator_videos` (`external_video_id = youtube_video_id`) and `public.video_transcripts` (`video_id = creator_videos.id`), and write refreshed extraction fields via targeted `PATCH` on `public.studies` by `id` (never touching `publication_status`, `upvote_count`, `comment_count`, or `ingestion_source`).
- **Rationale**: Codebase inspection of `web/src/lib/actions/moderation.ts` (`moderateStudyAction`, `bulkModerateStudiesAction`) confirmed that admin moderation updates `public.studies.publication_status` (`published` / `rejected`) while leaving `public.creator_videos.status` at `pending`. Selecting from `public.studies` therefore accurately targets live videos, and using a column-scoped `PATCH` structurally guarantees FR-002 (zero chance of reverting a `published` video to `pending`).
- **Alternatives considered**:
  - *Upserting `public.studies` on `youtube_video_id` with preserved status*: Works, but carries higher risk of accidentally overwriting non-extraction columns if payload keys drift.
  - *Selecting from `public.creator_videos` by `status = 'approved'`*: Would miss published videos because `/admin/review` updates `studies.publication_status`, not `creator_videos.status`.

### 2. Cached Transcript Compatibility & Missing-Transcript Handling

- **Decision**: Widen `CachedTranscriptRow.provider` in `pipeline/ingest_apify.py` from `Literal["supreme_coder", "supadata"]` to `Literal["seemuapps", "supreme_coder", "supadata"]` to match the PostgreSQL check constraint in `20261219150000_supadata_fallback_telemetry.sql`. Videos lacking a `creator_videos` row, a `video_transcripts` row, or non-empty `segments` are skipped safely, counted in `skipped_no_transcript`, and logged without aborting the batch or mutating `public.studies`.
- **Rationale**: Legacy or manually submitted videos (`ingestion_source = 'manual_admin'`) do not persist raw transcripts in `public.video_transcripts`, and older automated rows may have `provider = 'seemuapps'`. Widening the provider literal prevents false Pydantic validation failures while graceful skipping fulfills FR-006.
- **Alternatives considered**:
  - *Fetching missing transcripts via Apify/Supadata during re-analysis*: Rejected because FR-001 mandates zero external caption-fetching credits during re-analysis.

### 3. HITL Drift Alert Safety During Re-Analysis

- **Decision**: Route any `proposed_guideline_diffs` produced during re-analysis to `public.guideline_diffs` and `public.consensus_drift_alerts` using `Prefer: resolution=ignore-duplicates,return=minimal` (or skipping already-resolved `(guideline_id, trigger_study_id)` pairs) so newly discovered variable diffs enter the `/admin/review` queue as `pending` while previously `approved` or `dismissed` alerts are never resurrected or overwritten.
- **Rationale**: Normal `ingest_apify.py` uses `resolution=merge-duplicates` with `status: "pending"`, which on re-analysis would reset already-reviewed alerts back to `pending`. Using `ignore-duplicates` preserves prior human decisions while still surfacing brand-new variable proposals (e.g., for the 6 Round 2 variables).
- **Alternatives considered**:
  - *Overwriting existing alerts with `merge-duplicates`*: Rejected because it causes duplicate review work and erases reviewer audit history (`reviewer_id`, `reviewer_notes`, `resolved_at`).

### 4. Deterministic Single-Creator Detection & Alias Matching in `/web`

- **Decision**: Implement a pure, deterministic TypeScript module `web/src/lib/ai-search/creator-detection.ts` that derives normalized matchable aliases from active `public.creators` + `public.curated_channels` rows (`display_name`, parenthetical sub-names like `Dxklan`, `handle` with/without `@`, `creator_slug`, and unique non-stopword first-name tokens `>= 3` chars) plus a small static nickname map. Match using whole-word/phrase boundary regexes after possessive stripping (`keenan's` -> `keenan`). Apply auto-scoping ONLY when:
  1. No explicit manual `channelId` filter is active (FR-010), AND
  2. Exactly 1 distinct `channel_id` matches (FR-008, FR-009).
  When 1 creator matches, execute `search_studies_hybrid` with `filter_channel_id = detectedChannelId`; if `0` results match, immediately re-run `search_studies_hybrid` with `filter_channel_id = null`, reusing the already-computed 768-dim `query_embedding`.
- **Rationale**: Zero extra LLM calls (preserves free-tier quotas and latency), avoids false positives on short substrings or common fitness words, never breaks multi-creator comparisons (`"Keenan vs TNF"` matches 2 distinct `channel_id`s -> unfiltered hybrid search), and avoids a redundant Gemini embedding API call on 0-result fallback.
- **Alternatives considered**:
  - *LLM-based query intent/entity extraction*: Explicitly out of scope and violates FR-007 and free-tier latency/quota goals.
  - *Soft score boosting instead of strict scoping + fallback*: Clarified in `spec.md` Session 2026-12-22 as Option A (strict scope with automatic fallback to unfiltered hybrid search on 0 results).

### 5. Cache Key Consistency with Automatic Creator Detection

- **Decision**: Keep `normalizeAiQueryKey` (`web/src/lib/ai-search/cache-key.ts`) keyed on `normalizedQuery` + explicit `filterSignature` (`hub`, `guideline`, `channel`, `research_anchored`, `trained`). Do not mutate the user's explicit `channelId` into `filterSignature` when auto-detection fires.
- **Rationale**: Equivalent queries (`"What does keenan do for chest?"` vs `"what does keenan do for chest"`) with no manual filter normalize to the identical `normalizedQuery` and `channel=all`, producing a single shared cache key. Meanwhile, an explicit manual filter (`channel=UC...`) stays distinct from `channel=all`, avoiding cross-filter collisions.
- **Alternatives considered**:
  - *Injecting auto-detected `channelId` into `filterSignature`*: Unnecessary complexity and could cause subtle divergence if a creator alias is later added, whereas explicit invalidation handles catalog updates cleanly.

### 6. AI Search Cache Invalidation Architecture (Admin UI + Pipeline)

- **Decision**: Add a `SECURITY DEFINER` PostgreSQL RPC `public.invalidate_ai_search_cache(p_channel_id text, p_study_ids uuid[], p_creator_tokens text[], p_clear_all boolean)` returning `int`, restricted strictly to `service_role` (matching `0012_revoke_client_ai_mutation_rpcs.sql`).
  - **Admin UI (`/admin/review`)**: Add an `"AI SEARCH CACHE"` control card with active entry count and a `"CLEAR AI CACHE"` button invoking `clearAiSearchCacheAction` (`assertAdmin()` -> `createServiceRoleClient().rpc("invalidate_ai_search_cache", { p_clear_all: true })`).
  - **Pipeline (`--reanalyze --invalidate-cache`)**: When `--invalidate-cache` is passed and `>= 1` video is successfully re-analyzed, call `invalidate_ai_search_cache` via PostgREST with the affected `channel_id` (if single-creator scoped), affected `study_ids`, and lowercase creator name tokens so only stale entries citing those videos or querying those creators are cleared.
- **Rationale**: Satisfies FR-012, FR-013, and FR-015 with zero new routes, zero external cache/Redis services, defense-in-depth RBAC + `service_role` isolation, and zero cache thrashing during bulk moderation.
- **Alternatives considered**:
  - *Auto-clearing cache on every `moderateStudyAction`*: Rejected because bulk approving 20 videos would wipe the cache 20 times and waste free-tier inference quotas.
  - *Adding a new `/api/admin/clear-cache` Route Handler*: Rejected because Constitution Principle V strictly limits internal Route Handlers to 2 (`/auth/callback` and `/api/ai-search`); a Next.js Server Action in `web/src/lib/actions/moderation.ts` stays within approved scope.
