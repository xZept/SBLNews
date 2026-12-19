# Tasks: Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall

**Input**: Design documents from `/specs/015-youtube-creator-ingestion/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/cli-and-workflow.md`, `contracts/external-apis-and-schemas.md`, `quickstart.md`

**Tests**: Unit tests for discovery pre-filtering (`pipeline/tests/test_discovery_prefilter.py`), the Two-Tier Apify Transcript Waterfall (`pipeline/tests/test_apify_waterfall.py`), and Gemini extraction/routing/zero-leakage (`pipeline/tests/test_ingest_extraction.py`) are required by `spec.md` (`SC-002`, `SC-003`, `SC-004`), `plan.md`, and Constitution Principle VI.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `US1`, `US2`, `US3`, `US4`)
- Exact file paths are included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Slim `/pipeline` runtime dependencies to native `requests` + `pydantic` only, update environment templates, and create package scaffolding.

- [X] T001 Update `pipeline/pyproject.toml` to restrict runtime dependencies strictly to `requests>=2.32.0` and `pydantic>=2.0.0` (removing `google-genai`, `supabase`, `httpx`, `feedparser`) and keep `pytest>=8.0.0` in `[project.optional-dependencies].dev`
- [X] T002 [P] Update `pipeline/.env.example` with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `APIFY_TOKEN`, `GEMINI_API_KEY`, and `DISCORD_WEBHOOK_URL`
- [X] T003 [P] Create `pipeline/providers/__init__.py` package marker

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Git-first Supabase database schema, RLS policies, private `video_transcripts` isolation, 6-channel seed, and shared PostgREST/Pydantic foundation.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Generate migration file `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` via `npx supabase migration new youtube_ingestion_pipeline`
- [X] T005 Author `public.creators`, `public.creator_videos`, `public.video_transcripts`, `public.guideline_diffs`, and `public.pipeline_runs` tables, constraints, and indexes in `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` per `data-model.md` (including `creator_slug` regex, `youtube_channel_id` `^UC[A-Za-z0-9_-]{22}$`, `external_video_id` `^[A-Za-z0-9_-]{11}$`, `status` check enum, and partial index `idx_creator_videos_discovered_queue`)
- [X] T006 Add RLS policies and least-privilege grants in `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` (enable RLS on all 5 tables; `REVOKE ALL ON TABLE public.video_transcripts FROM PUBLIC, anon, authenticated` and `GRANT ALL PRIVILEGES ON TABLE public.video_transcripts TO service_role` with zero client policies; `(select public.is_admin())` policies on admin/write paths)
- [X] T007 Add idempotent 6-channel seed `INSERT INTO public.creators ... ON CONFLICT (youtube_channel_id) DO UPDATE` in `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` (`hypertrophy-academy` `is_active = true`; `keenan-malloy`, `elijah-mundy`, `tnf`, `creator-5`, `creator-6` `is_active = false`, preserving resolved metadata on conflict)
- [X] T008 Push migration to Supabase (`npx supabase db push`) and verify 6 seeded creators and `video_transcripts` RLS isolation (`SC-001`)

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Automated Cloud Channel Discovery & Pre-Filtering (Priority: P1) 🎯 MVP

**Goal**: Automatically discover videos from active curated YouTube channels via YouTube Data API v3 (`channels.list`, `playlistItems.list`, `videos.list`), auto-resolve `Pending Resolve%` metadata and missing `uploads_playlist_id`, and deterministically pre-filter Shorts (`<= 180s`) and off-topic titles before any transcription or LLM call.

**Independent Test**: Run `python pipeline/discover_youtube.py --mode incremental` (or `--mode backfill --creator hypertrophy-academy`) and verify `hypertrophy-academy` metadata is resolved, `<= 180s` videos are `skipped_short`, keyword-matched titles are `skipped_irrelevant`, and eligible long-form videos are `discovered` idempotently.

### Implementation for User Story 1

- [X] T009 [P] [US1] Define Pydantic models (`CreatorRow`, `DiscoveredVideoRow`) and ISO-8601 YouTube duration parser (`PT#H#M#S` -> `duration_seconds`) in `pipeline/discover_youtube.py`
- [X] T010 [US1] Implement YouTube Data API v3 REST helpers (`channels.list`, `playlistItems.list`, `videos.list`) using `requests.Session` in `pipeline/discover_youtube.py`
- [X] T011 [US1] Implement automatic metadata resolution for `uploads_playlist_id IS NULL` or `Pending Resolve%` `display_name`/`handle` and `PATCH` updates to `public.creators` with explicit `?select=` projections in `pipeline/discover_youtube.py`
- [X] T012 [US1] Implement deterministic pre-filtering (`duration_seconds <= 180` -> `skipped_short`; case-insensitive title match on `gym bag`, `tiktokshop`, `emergency room`, `birthday`, `online coaching in` -> `skipped_irrelevant`; else `discovered`) and idempotent `ON CONFLICT (external_video_id)` upsert (`Prefer: resolution=ignore-duplicates`) in `pipeline/discover_youtube.py`
- [X] T013 [US1] Implement CLI entrypoint (`--mode incremental|backfill`, `--creator <slug>`, `--activate-all`) in `pipeline/discover_youtube.py`

### Tests for User Story 1

- [X] T013a [P] [US1] Write unit tests in `pipeline/tests/test_discovery_prefilter.py` covering ISO-8601 duration parsing, `<= 180s` -> `skipped_short`, case-insensitive title blocklist -> `skipped_irrelevant`, `Pending Resolve%` metadata resolution preserving immutable `creator_slug`, and duplicate-status preservation (`SC-002`, Constitution Principle VI)

**Checkpoint**: User Story 1 is independently functional and testable against `hypertrophy-academy`.

---

## Phase 4: User Story 2 - Two-Tier Apify Transcript Waterfall (Priority: P1)

**Goal**: Retrieve English transcripts via Tier 1 (`seemuapps~youtube-transcript-scraper`) in strict `<= 10`-URL chunks, mark permanent caption errors (`no_transcript`) without fallback, route only transient failures and dropped URLs to Tier 2 (`supreme_coder~youtube-transcript-scraper`) in `<= 25`-URL batches, and persist normalized segments exclusively in `public.video_transcripts`.

**Independent Test**: Run `pytest pipeline/tests/test_apify_waterfall.py -v` and verify 100% pass rate for 10-URL chunking, permanent vs. transient routing (`0` Tier 2 calls on `no_transcript`), `Authorization: Bearer $APIFY_TOKEN` header-only auth, and identical Pydantic normalization across both providers.

### Tests for User Story 2

- [X] T014 [P] [US2] Write unit tests for strict 10-URL Tier 1 chunking, permanent `no_transcript` classification (disabled captions + non-English `availableLanguages`), transient/dropped-URL routing to Tier 2 (`<= 25` URLs), `Authorization: Bearer` header-only auth (zero `?token=` query params), and identical `NormalizedTranscript` normalization in `pipeline/tests/test_apify_waterfall.py`

### Implementation for User Story 2

- [X] T015 [P] [US2] Define `NormalizedTranscriptSegment` (`text`, `start`, `duration`), `NormalizedTranscript` (`external_video_id`, `provider`, `is_auto_generated`, `segments`), and `WaterfallResult` Pydantic models in `pipeline/providers/apify_transcripts.py`
- [X] T016 [US2] Implement Tier 1 (`POST https://api.apify.com/v2/acts/seemuapps~youtube-transcript-scraper/run-sync-get-dataset-items` with `{"videoUrls": [...], "languages": ["en"], "preferManualCaptions": true, "proxyMode": "auto"}` in `<= 10`-URL chunks) and `Authorization: Bearer` header auth (reading `APIFY_TOKEN` with fallback alias `APIFY_API_TOKEN`) in `pipeline/providers/apify_transcripts.py`
- [X] T017 [US2] Implement permanent vs. transient failure classifier (disabled/unavailable captions or missing `"en"` in `availableLanguages` -> `no_transcript`; HTTP `408`/`429`/`5xx`, timeouts, proxy errors, or dropped URLs -> transient) in `pipeline/providers/apify_transcripts.py`
- [X] T018 [US2] Implement Tier 2 fallback (`POST https://api.apify.com/v2/acts/supreme_coder~youtube-transcript-scraper/run-sync-get-dataset-items` with `{"urls": [{"url": "..."}], "outputFormat": "json"}` in `<= 25`-URL batches) and identical Pydantic normalization in `pipeline/providers/apify_transcripts.py`

### Reliability Amendment (10-Video Smoke Test)

- [X] T028 [US2] Update `pipeline/providers/apify_transcripts.py` to replace `run-sync-get-dataset-items` with Apify's async run pattern (`POST /v2/acts/{actor_id}/runs` -> poll `GET /v2/actor-runs/{run_id}` every 5s up to 300s until `SUCCEEDED|FAILED|TIMED-OUT|ABORTED` -> always read `GET /v2/actor-runs/{run_id}/dataset/items` even on `FAILED`/`TIMED-OUT`), reduce Tier 1 (`seemuapps`) chunk size to `<= 5` URLs, parse `supreme_coder` verified output fields (`videoUrl`, `transcript`, `languageCode`, `snippetCount`, `videoDetails` / error `inputUrl`, `videoId`, `errorCode`, `error`), and classify `VideoUnplayable` or `"Sign in to confirm you're not a bot"` as transient `transcript_failed` (retriable), not `no_transcript`
- [X] T029 [P] [US2] Update `pipeline/tests/test_apify_waterfall.py` to cover async run polling, unconditional dataset item reads on `FAILED` and `TIMED-OUT` runs, 5-URL `seemuapps` chunking, and `VideoUnplayable` / bot-check -> `transcript_failed` classification

### Tier 1 Promotion & Supadata Fallback Amendment

- [X] T030 [US2] Retire `seemuapps~youtube-transcript-scraper` and promote `supreme_coder~youtube-transcript-scraper` to Tier 1 Primary in `pipeline/providers/apify_transcripts.py` (`<= 10`-URL batches `{"urls": [{"url": u} for u in batch], "outputFormat": "json"}`, async run + 5s poll up to 300s + unconditional `/dataset/items` read on `FAILED`/`TIMED-OUT`, normalizing `videoUrl`, `transcript`, `languageCode`, `snippetCount`, `videoDetails` into `TranscriptResult(provider="supreme_coder", ...)`)
- [X] T031 [US2] Add optional Tier 2 Supadata fallback (`SUPADATA_API_KEY`) in `pipeline/providers/apify_transcripts.py`: route ONLY `errorCode == "VideoUnplayable"` (bot check) or dropped URLs (NEVER permanent `no_transcript` errors) to `GET https://api.supadata.ai/v1/youtube/transcript?url=<url>&lang=en` (`x-api-key: $SUPADATA_API_KEY`), normalize to `TranscriptResult(provider="supadata", ...)`, or mark `transcript_failed` (retriable) with `last_error` when Supadata fails or is unconfigured
- [X] T032 [US3] Update `pipeline/ingest_apify.py` (remove `seemuapps` references, support `provider="supadata"`, report `supreme_coder_ok` and `supadata_ok` in `pipeline_runs` and Discord summary while keeping `seemuapps_ok=0` for schema backwards compatibility) and add schema migration for `supadata_ok` / `provider='supadata'`
- [X] T033 [P] [US2] Update `pipeline/tests/test_apify_waterfall.py` (and `pipeline/tests/test_ingest_extraction.py`) to test `supreme_coder` async polling + partial dataset preservation on `FAILED`, routing `VideoUnplayable` and dropped URLs to Supadata fallback, skipping fallback on permanent `no_transcript` errors, and `pipeline_runs`/Discord telemetry
- [X] T034 Run `pytest` across `pipeline/tests/` to verify all tests pass

**Checkpoint**: User Story 2 waterfall logic and unit tests pass 100% (`SC-003`, `SC-004`).

---

## Phase 5: User Story 3 - Gemini Extraction, Guideline Diffs & Telemetry Alerts (Priority: P2)

**Goal**: Dequeue up to `--max-videos` (`100` default, `published_at DESC`) `discovered` videos, run the Two-Tier Apify Waterfall, save segments privately to `public.video_transcripts`, call `gemini-3.5-flash-lite` over REST (`responseJsonSchema`) with 6–8s pacing and `429`/`503` backoff, route non-actionable banter to `skipped_irrelevant` and actionable advice to `pending` + `guideline_diffs` (and `/admin/review` bridge), persist `pipeline_runs`, and post Discord telemetry.

**Independent Test**: Run `python pipeline/ingest_apify.py --max-videos 10` and verify transcript persistence in `video_transcripts`, 6–8s Gemini pacing, `skipped_irrelevant` vs. `pending` + `guideline_diffs` routing, `pipeline_runs` telemetry row, and Discord webhook summary.

### Implementation for User Story 3

- [X] T019 [P] [US3] Implement PostgREST explicit-projection client helpers (`?select=` on every read/write, zero `SELECT *`) for `creator_videos`, `video_transcripts`, `guidelines`, `guideline_diffs`, `studies`, `consensus_drift_alerts`, and `pipeline_runs` in `pipeline/ingest_apify.py`
- [X] T020 [P] [US3] Implement Gemini `v1beta` REST structured extraction (`gemini-3.5-flash-lite` with `responseJsonSchema`, `is_actionable_training_advice`, `references_visual_context`, 19 canonical variable slugs, `ResearchAnchor` normalization) and `gemini-embedding-001` (`768`-dim) in `pipeline/ingest_apify.py`
- [X] T021 [US3] Implement 6–8s random jittered pacing, up to 3 exponential-backoff retries (`2^n` seconds + jitter) on transient HTTP `429`/`503`, and clean early exit (`exit 0`) on daily quota exhaustion (Gemini `RESOURCE_EXHAUSTED` daily limit or exhausted `429` retries) preserving prior progress in `pipeline/ingest_apify.py`
- [X] T021a [P] [US3] Write unit tests in `pipeline/tests/test_ingest_extraction.py` covering Gemini Pydantic schema validation (`is_actionable_training_advice` routing, 19 canonical slugs, zero raw-transcript leakage into `summary_json`/`studies`/embeddings), `429`/`503` backoff + clean daily-quota exit, `transcribed` queue resumption without re-calling Apify, 0-video `pipeline_runs` logging, and non-fatal Discord webhook failure (Constitution Principle VI)
- [X] T022 [US3] Implement ingestion queue & extraction orchestration in `pipeline/ingest_apify.py`: drain pre-existing `status = 'transcribed'` videos first (loading cached segments from `video_transcripts` without re-calling Apify) before dequeuing `status = 'discovered'` videos up to `--max-videos` (`100` default, optional `--creator`), run Apify waterfall -> save to `video_transcripts` -> Gemini extraction -> `skipped_irrelevant` / `pending` + `guideline_diffs` + `/admin/review` (`studies` + `consensus_drift_alerts`) sync
- [X] T022a [US3] Implement run telemetry & alerting in `pipeline/ingest_apify.py`: count `remaining_discovered`, insert `pipeline_runs` row (including zero-count rows on 0-video runs), and post compact run summary to `DISCORD_WEBHOOK_URL` (non-fatal if unset or unreachable)

**Checkpoint**: User Story 3 end-to-end ingestion, telemetry, and Discord alerting are functional.

---

## Phase 6: User Story 4 - Scheduled & Manual Cloud Orchestration (Priority: P2)

**Goal**: Automate daily cloud execution at `0 10 * * *` UTC with `workflow_dispatch` controls (`mode`, `max_videos`, `creator`) and concurrency locking, and retire the legacy `0 6 * * *` RSS/Supadata cron.

**Independent Test**: Trigger `.github/workflows/ingest-youtube.yml` via `workflow_dispatch` (`mode=incremental`, `max_videos=10`) and verify end-to-end cloud execution, concurrency protection, `pipeline_runs` persistence, and Discord summary delivery.

### Implementation for User Story 4

- [X] T023 [US4] Create `.github/workflows/ingest-youtube.yml` with `0 10 * * *` UTC cron, `workflow_dispatch` inputs (`mode`: `incremental|backfill`, `max_videos`: default `'100'`, `creator`: optional), `concurrency: { group: youtube-ingestion-pipeline, cancel-in-progress: false }`, secrets mapping (`APIFY_TOKEN: ${{ secrets.APIFY_TOKEN || secrets.APIFY_API_TOKEN }}`), Python 3.12 setup, `pip install -e ./pipeline`, and sequential execution of `discover_youtube.py` and `ingest_apify.py`
- [X] T024 [P] [US4] Disable the legacy `0 6 * * *` schedule trigger in `.github/workflows/daily-ingestion.yml` (retaining manual dispatch only) to prevent duplicate scheduled ingestion runs

**Checkpoint**: Cloud orchestration and concurrency locking are ready for smoke-test verification.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Document Step 7 multi-creator rollout (`--activate-all` CLI flag + SQL snippet) and run final verification.

- [X] T025 [P] Update `README.md` with the new `/pipeline` setup (`requests` + `pydantic`), GitHub Actions secrets list, 10-video smoke-test instructions, and Step 7 rollout documentation (`python pipeline/discover_youtube.py --activate-all --mode backfill` and the `UPDATE public.creators SET is_active = true` SQL snippet)
- [X] T026 Run `pytest pipeline/tests/ -v` across all three unit test suites (`test_discovery_prefilter.py`, `test_apify_waterfall.py`, `test_ingest_extraction.py`) and validate local `quickstart.md` checks (`SC-002`, `SC-003`, `SC-004`)
- [X] T027 Execute and verify the cloud 10-video `workflow_dispatch` smoke test (`mode=backfill`, `max_videos=10`) confirming `pipeline_runs` telemetry persistence and Discord summary delivery (`SC-005`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories (`T004`–`T008`).
- **User Story 1 (Phase 3 — P1)**: Depends on Foundational (Phase 2).
- **User Story 2 (Phase 4 — P1)**: Depends on Foundational (Phase 2); `T014`–`T018` can be developed in parallel with US1.
- **User Story 3 (Phase 5 — P2)**: Depends on Foundational (Phase 2) and User Story 2 (`apify_transcripts.py`).
- **User Story 4 (Phase 6 — P2)**: Depends on US1 (`discover_youtube.py`) and US3 (`ingest_apify.py`).
- **Polish (Phase 7)**: Depends on all user stories being complete.

### Parallel Opportunities

- `T002` and `T003` can run in parallel with `T001`.
- `T014` (US2 unit tests), `T013a` (US1 unit tests), and `T015` (Pydantic models) can run in parallel with US1 implementation (`T009`–`T013`).
- `T019` (PostgREST helpers), `T020` (Gemini REST helpers), and `T021a` (US3 unit tests) can run in parallel.
- `T024` (disable legacy cron) and `T025` (`README.md` rollout docs) can run in parallel.

---

## Implementation Strategy

### MVP First (User Stories 1 + 2 + Smoke Test)

1. Complete Phase 1 (Setup) + Phase 2 (Foundational migration & 6-channel seed).
2. Complete Phase 3 (US1: `discover_youtube.py`) and Phase 4 (US2: `apify_transcripts.py` + `test_apify_waterfall.py`).
3. Complete Phase 5 (US3: `ingest_apify.py`) and Phase 6 (US4: `ingest-youtube.yml`).
4. **STOP and VALIDATE**: Run `pytest`, then trigger `workflow_dispatch` (`max_videos=10`) for `hypertrophy-academy`.
5. **Step 7 Rollout**: Execute `--activate-all` (or the documented SQL snippet) to enable all 6 channels.
