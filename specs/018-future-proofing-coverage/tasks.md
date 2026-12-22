# Tasks: Future-Proofing Video Coverage & Creator-Specific Search

**Input**: Design documents from `specs/018-future-proofing-coverage/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/pipeline-reanalyze-cli.md`, `contracts/web-search-and-cache.md`, `quickstart.md`
**Tests**: Unit tests in `/pipeline` (`pytest`) and `/web` (`vitest`), typecheck/lint gates, and Playwright MCP live browser verification on `/admin/review` and `/search` are included per SBL News Constitution v2.2.1 Principle VI.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`)
- All file paths are repository-relative

---

## Phase 1: Foundational (Database Migration & RPC Contract)

**Purpose**: Create the single additive SQL migration required by US1 (`--invalidate-cache` + `pipeline_runs` telemetry) and US3 (`clearAiSearchCacheAction`).

- [X] T001 Create additive SQL migration `supabase/migrations/20261222000000_ai_cache_invalidation_and_reanalysis.sql` defining:
  - `public.invalidate_ai_search_cache(p_channel_id text DEFAULT NULL, p_study_ids uuid[] DEFAULT NULL, p_creator_tokens text[] DEFAULT NULL, p_clear_all boolean DEFAULT false) RETURNS integer` (`SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL` from `PUBLIC, anon, authenticated`, `GRANT EXECUTE` strictly to `service_role`), handling full clear (`p_clear_all = true`) and targeted invalidation by `filter_signature LIKE '%channel=' || p_channel_id || '%'`, `citations` JSONB `id` match, and whole-word/boundary `normalized_query` match for `p_creator_tokens`.
  - Three additive telemetry columns on `public.pipeline_runs`: `run_mode text NOT NULL DEFAULT 'ingest' CHECK (run_mode IN ('ingest', 'reanalyze'))`, `reanalyzed_count integer NOT NULL DEFAULT 0 CHECK (reanalyzed_count >= 0)`, and `skipped_no_transcript integer NOT NULL DEFAULT 0 CHECK (skipped_no_transcript >= 0)`.

**Checkpoint**: Database migration authored and ready before US1/US3 server/pipeline calls. (Note: US2 has no DB migration dependency and can start in parallel.)

---

## Phase 2: User Story 1 — Refresh Historical Video Coverage for New Variables (Priority: P1) 🎯 MVP

**Goal**: Provide an on-demand, bounded `--reanalyze` mode in `pipeline/ingest_apify.py` (and `.github/workflows/ingest-youtube.yml`) that re-extracts historical videos from cached `public.video_transcripts` with 0 external caption credits, preserves `public.studies.publication_status = 'published'`, skips missing transcripts cleanly, routes new diffs to pending HITL review without overwriting resolved alerts, and supports optional `--invalidate-cache`.

**Independent Test**: Run `pytest pipeline/tests/test_reanalyze_mode.py -v` (and optionally `python pipeline/ingest_apify.py --reanalyze --max-videos 2 --creator hypertrophy-academy --invalidate-cache` against a target Supabase project) confirming 0 Apify/Supadata calls, `publication_status` unchanged, new diffs inserted as `pending`, missing transcripts skipped cleanly, and `pipeline_runs` telemetry recorded.

### Implementation for User Story 1

- [X] T002 [US1] Widen `CachedTranscriptRow.provider` in `pipeline/ingest_apify.py` to `Literal["seemuapps", "supreme_coder", "supadata"]` and extend `PipelineRunSummary` with `run_mode: Literal["ingest", "reanalyze"] = "ingest"`, `reanalyzed_count: int = Field(default=0, ge=0)`, and `skipped_no_transcript: int = Field(default=0, ge=0)`.
- [X] T003 [US1] Add PostgREST helper methods to `PostgrestClient` in `pipeline/ingest_apify.py`:
  - `fetch_studies_for_reanalysis(limit, status, channel_id)` using explicit column projection (`id,youtube_video_id,channel_id,creator_name,publication_status,published_at,duration_seconds`) where `status` maps `published` → `eq.published`, `pending` → `eq.pending`, `all` → `in.(published,pending)`.
  - `fetch_creator_videos_by_external_ids(external_ids)` projecting `id,creator_id,external_video_id,title,description,published_at,duration_seconds,status`.
  - `patch_study_extraction(study_id, fields)` performing a column-scoped `PATCH` on `public.studies` by `id` (never modifying `publication_status`, `upvote_count`, `comment_count`, `ingestion_source`, or `youtube_video_id`).
  - `insert_guideline_diffs_ignore_duplicates(diffs_payload)` and `insert_consensus_drift_alerts_ignore_duplicates(alerts_payload)` using `Prefer: resolution=ignore-duplicates,return=minimal`.
  - `invalidate_ai_search_cache(channel_id, study_ids, creator_tokens, clear_all)` calling `POST /rest/v1/rpc/invalidate_ai_search_cache`.
- [X] T004 [US1] Implement `run_reanalysis(...)` and CLI flags `--reanalyze`, `--status {published,pending,all}` (default `published`), and `--invalidate-cache` in `pipeline/ingest_apify.py`:
  - Never call `fetch_transcripts_waterfall` (`supreme_coder_ok = 0`, `supadata_ok = 0`).
  - Always perform full re-extraction (`extract_video_with_gemini` against live `public.guidelines` + `generate_embedding_with_gemini` from non-verbatim text, paced 6–8s apart).
  - Skip videos missing `creator_videos` row, `video_transcripts` row, or non-empty `segments` (`skipped_no_transcript += 1`) without aborting the batch.
  - Leave existing `public.studies` row untouched if extraction returns `is_actionable_training_advice = False` or raises a row-level error; stop cleanly on `GeminiDailyQuotaExhausted` preserving completed updates.
  - Call `invalidate_ai_search_cache` when `invalidate_cache=True` and `reanalyzed_count >= 1`.
  - Record `public.pipeline_runs` telemetry and send optional Discord summary.
- [X] T005 [P] [US1] Extend `workflow_dispatch` inputs in `.github/workflows/ingest-youtube.yml` with `mode` option `reanalyze`, `reanalyze_status` (`published`, `pending`, `all`, default `published`), and `invalidate_cache` (`boolean`, default `true`), skipping `discover_youtube.py` and passing `--reanalyze`, `--status`, and optional `--invalidate-cache` to `pipeline/ingest_apify.py` when `mode == 'reanalyze'`.

### Tests for User Story 1

- [X] T006 [US1] Add unit tests in `pipeline/tests/test_reanalyze_mode.py` covering:
  - `--reanalyze` makes 0 Apify/Supadata HTTP calls and sets `run_mode="reanalyze"`, `supreme_coder_ok=0`, `supadata_ok=0`.
  - Column-scoped `PATCH` payload excludes `publication_status` so `published` videos stay `published`.
  - `seemuapps`, `supreme_coder`, and `supadata` cached transcripts all validate cleanly.
  - Videos without cached transcripts increment `skipped_no_transcript` and do not abort the batch.
  - Non-actionable extraction leaves existing published `public.studies` row untouched.
  - `GeminiDailyQuotaExhausted` stops gracefully and still writes `pipeline_runs` telemetry.
  - Proposed guideline diffs use `resolution=ignore-duplicates` so resolved alerts are not overwritten.
  - `--invalidate-cache` invokes `rpc/invalidate_ai_search_cache` with affected `study_ids`, `channel_id`, and creator tokens only when `reanalyzed_count >= 1`.

**Checkpoint**: User Story 1 is complete and independently verifiable via `pytest pipeline/tests/test_reanalyze_mode.py -v`.

---

## Phase 3: User Story 2 — Natural-Language Creator-Specific Search Routing (Priority: P2)

**Goal**: Add deterministic (non-LLM) single-creator detection in `/web` so unambiguous single-creator natural-language queries strictly scope hybrid retrieval to that creator with automatic 0-result fallback to unfiltered hybrid search (reusing the query embedding), while keeping multi-creator comparisons, ambiguous queries, explicit manual filters, and `normalizeAiQueryKey` cache keys consistent.

**Independent Test**: Run `npx vitest run web/tests/creator-detection.test.ts` verifying single-creator alias/handle/possessive matching, multi-creator comparison non-scoping (`"Keenan vs TNF"`), common-word non-false-positive, explicit `channelId` precedence, 0-result fallback with single embedding call, and identical cache keys for equivalent query variations.

### Implementation for User Story 2

- [X] T007 [P] [US2] Create pure deterministic creator detection module `web/src/lib/ai-search/creator-detection.ts` exporting `CreatorDetectionRecord`, `CreatorDetectionResult`, and `detectSingleCreatorFromQuery(rawQuery, creators, explicitChannelId)`:
  - Immediate `source: "explicit"` return when `explicitChannelId` is non-empty (FR-010).
  - Derive normalized aliases from `displayName`, parenthetical sub-names, `handle` (with/without `@`), `creatorSlug` (hyphens to spaces), unique non-stopword first-name tokens `>= 3` chars, and curated static nickname overrides (e.g., `"declan"` → Hypertrophy Academy).
  - Strip possessive `'s`/`’s` and match on strict whole-word/phrase boundaries `(^|[^a-z0-9])<alias>($|[^a-z0-9])`.
  - Return `source: "auto"` only when exactly `1` distinct `channelId` matches; return `source: "none"` for `0` or `2+` distinct creators.
- [X] T008 [US2] Add `fetchCreatorDetectionRecords()` (explicit projection from `public.creators` and `public.curated_channels` where `is_active = true`) and integrate `detectSingleCreatorFromQuery` into `searchStudiesHybrid` in `web/src/lib/queries/studies.ts`:
  - Generate the 768-dim `query_embedding` **once** before RPC execution.
  - When `!params.channelId` and `params.q` is non-empty, run creator detection and pass `filter_channel_id = detected.channelId ?? null`.
  - When `detected.source === "auto"` and the creator-scoped RPC returns `0` rows, immediately re-run `search_studies_hybrid` with `filter_channel_id = null`, reusing the already-computed `query_embedding`.
  - Keep `normalizeAiQueryKey` in `web/src/lib/ai-search/cache-key.ts` unchanged so equivalent queries with no explicit filter share the same `cache_key`.

### Tests for User Story 2

- [X] T009 [US2] Add unit tests in `web/tests/creator-detection.test.ts` covering:
  - Single-creator matches by display name, alias (`"dxklan"`, `"declan"`), handle (`"@keenanmalloy"`), slug, and possessive (`"keenan's"`).
  - Multi-creator comparison (`"Keenan vs TNF"`) returns `source: "none"`, `matchCount: 2`, `channelId: null`.
  - Common fitness words / short substrings do not false-positive.
  - Explicit manual `channelId` takes precedence over query text.
  - Equivalent query variations (`"What does keenan do for chest?"` vs `"  what does keenan do for chest?!  "`) produce identical `normalizeAiQueryKey` values.

**Checkpoint**: User Story 2 is complete and independently verifiable via `npx vitest run web/tests/creator-detection.test.ts`.

---

## Phase 4: User Story 3 — Controllable AI Search Answer Freshness (Priority: P3)

**Goal**: Provide an admin-only `"AI SEARCH CACHE"` control card in `/admin/review` with active entry count and a `"CLEAR AI CACHE"` button invoking `clearAiSearchCacheAction` (`assertAdmin()` → `service_role` RPC `invalidate_ai_search_cache(p_clear_all: true)`), without changing bulk moderation auto-invalidation behavior.

**Independent Test**: Run `npx vitest run web/tests/ai-cache-invalidation.test.ts` confirming RBAC rejection for unauthenticated/non-admin callers and RPC invocation for admins, plus Playwright MCP verification of `/admin/review` in dark and light themes.

### Implementation for User Story 3

- [X] T010 [P] [US3] Add `getAiSearchCacheStats()` (admin-guarded via `assertAdmin()`, returning active non-expired row count via `head: true, count: "exact"` with explicit `cache_key` column projection) to `web/src/lib/queries/admin.ts`.
- [X] T011 [P] [US3] Add `ClearAiCacheActionResult` and `clearAiSearchCacheAction()` to `web/src/lib/actions/moderation.ts`:
  - Call `await assertAdmin()` first; return `UNAUTHORIZED` / `FORBIDDEN` on failure with zero DB mutation.
  - Invoke `createServiceRoleClient().rpc("invalidate_ai_search_cache", { p_clear_all: true })`.
  - Call `revalidatePath("/admin/review")` and return `{ ok: true, deletedCount, message }`.
- [X] T012 [US3] Create Neo-Brutalist Sky Blue client component `web/src/components/admin/ai-cache-control-panel.tsx` displaying the active cached entry count badge (`N Active Entries`), concise 7–30 day TTL explanation, and `"CLEAR AI CACHE"` arcade button with loading/success/error feedback (sharp `rounded-sm` corners, `Silkscreen`/`JetBrains Mono` typography, Sky Blue accent, zero purple/violet/indigo hues).
- [X] T013 [US3] Integrate `getAiSearchCacheStats()` and `<AiCacheControlPanel initialCount={aiCacheStats.activeEntries} />` into `web/src/app/admin/review/page.tsx` under an `"AI SEARCH CACHE"` section (heading + badge + control panel).

### Tests for User Story 3

- [X] T014 [US3] Add unit tests in `web/tests/ai-cache-invalidation.test.ts` covering:
  - Unauthenticated caller returns `UNAUTHORIZED` and does not call `invalidate_ai_search_cache`.
  - Non-admin caller returns `FORBIDDEN` and does not call `invalidate_ai_search_cache`.
  - Verified admin caller invokes `invalidate_ai_search_cache` with `{ p_clear_all: true }`, calls `revalidatePath("/admin/review")`, and returns `{ ok: true, deletedCount, message }`.
  - RPC error returns `{ ok: false, error: "DB_ERROR", message }`.

**Checkpoint**: User Story 3 is complete and independently verifiable via `npx vitest run web/tests/ai-cache-invalidation.test.ts`.

---

## Phase 5: Verification, Polish & Live Browser Checks

**Purpose**: Run full automated gates across both workspaces and live Playwright MCP verification on `/admin/review` and `/search` per Constitution Principle VI.

- [X] T015 [P] Run `/pipeline` unit test suite (`cd pipeline && pytest -v`) and confirm all existing and new tests pass with zero warnings/errors.
- [X] T016 [P] Run `/web` static and unit gates (`cd web && npm run typecheck && npm run lint && npm test`) and confirm zero TypeScript, ESLint, or Vitest errors.
- [X] T017 Verify `/admin/review` and `/search` in a live browser via Playwright MCP (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes, confirming `"AI SEARCH CACHE"` styling compliance, `"CLEAR AI CACHE"` interaction feedback, and clean console/network logs.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Foundational)**: No dependencies — start immediately.
- **Phase 2 (US1 — P1)**: Depends on Phase 1 (uses `pipeline_runs` new columns and `invalidate_ai_search_cache` RPC).
- **Phase 3 (US2 — P2)**: Independent of Phase 1 and Phase 2 — can run in parallel with US1.
- **Phase 4 (US3 — P3)**: Depends on Phase 1 (uses `invalidate_ai_search_cache` RPC). Can run in parallel with US1 and US2.
- **Phase 5 (Verification & Polish)**: Depends on completion of US1, US2, and US3.

### Parallel Opportunities

- `T005` (GHA workflow) can run in parallel with `T002`–`T004` (`pipeline/ingest_apify.py`).
- `T007` (creator detection pure module) can run in parallel with `T001`–`T006`.
- `T010` (`admin.ts` stats query) and `T011` (`moderation.ts` server action) can run in parallel.
- `T015` (`/pipeline` `pytest`) and `T016` (`/web` typecheck/lint/test) can run in parallel.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (`T001` SQL migration).
2. Complete Phase 2 (`T002`–`T006` pipeline `--reanalyze` + workflow dispatch + tests).
3. Validate US1 independently with `pytest pipeline/tests/test_reanalyze_mode.py -v`.

### Incremental Delivery

1. Phase 1 → Foundational RPC & telemetry ready.
2. Phase 2 (US1) → Zero-credit historical video re-analysis live.
3. Phase 3 (US2) → Deterministic single-creator search routing with fallback live.
4. Phase 4 (US3) → Admin `"CLEAR AI CACHE"` control live in `/admin/review`.
5. Phase 5 → Full automated gates + Playwright MCP dark/light verification.

## Phase 6: Convergence

- [X] T018 Expand `_collect_creator_tokens` in `pipeline/ingest_apify.py` (and add unit test coverage in `pipeline/tests/test_reanalyze_mode.py`) to derive base and parenthetical display-name aliases, unique non-stopword first-name tokens (`>= 3` chars), and static nickname overrides (e.g., `"declan"`) while ignoring `"Pending Resolve..."` placeholder handles so `--reanalyze --invalidate-cache` invalidates cached single-creator natural-language queries matching `web/src/lib/ai-search/creator-detection.ts` per FR-012 / SC-005 (partial)
