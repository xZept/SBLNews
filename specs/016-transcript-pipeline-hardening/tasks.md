---

description: "Task list for Transcript Pipeline Hardening"
---

# Tasks: Transcript Pipeline Hardening

**Input**: Design documents from `/specs/016-transcript-pipeline-hardening/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/transcript-pipeline-contract.md`, `quickstart.md`

**Tests**: Included per Constitution Principle VI (deterministic `pytest` unit tests for `/pipeline` waterfall guards, retry logic, batch sizing, and telemetry). Playwright MCP browser verification is omitted because this feature has zero `/web` UI changes.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Configuration)

**Purpose**: Document new optional hardening environment variables and expose them in the scheduled GitHub Actions workflow.

- [X] T001 [P] Document optional hardening env vars (`TIER1_BATCH_SIZE=25`, `SUPADATA_MAX_PER_RUN=10`, `MAX_TRANSCRIPT_RETRIES=3`, `TRANSCRIPT_RETRY_COOLDOWN_HOURS=24`) in `pipeline/.env.example`
- [X] T002 [P] Pass optional hardening env vars (`TIER1_BATCH_SIZE`, `SUPADATA_MAX_PER_RUN`, `MAX_TRANSCRIPT_RETRIES`, `TRANSCRIPT_RETRY_COOLDOWN_HOURS`) from workflow `vars`/`env` defaults into the ingestion step in `.github/workflows/ingest-youtube.yml`

---

## Phase 2: Foundational (Database Migration & Shared Models)

**Purpose**: Additive SQL schema migration and shared Pydantic model fields required before user story implementation.

**⚠️ CRITICAL**: Complete this phase before starting User Story 2 or telemetry integration.

- [X] T003 Create additive Git-first SQL migration in `supabase/migrations/20261219233000_transcript_pipeline_hardening.sql` adding:
  - `public.creator_videos.transcript_retry_count integer NOT NULL DEFAULT 0 CHECK (transcript_retry_count >= 0)`
  - `public.creator_videos.last_transcript_attempt_at timestamptz NULL`
  - Backfill `last_transcript_attempt_at = updated_at` for existing rows where `status = 'transcript_failed'` and `last_transcript_attempt_at IS NULL`
  - Partial index `idx_creator_videos_transcript_failed_retry` on `public.creator_videos (last_transcript_attempt_at ASC NULLS FIRST, published_at DESC) WHERE status = 'transcript_failed'`
  - `public.pipeline_runs.supadata_capped integer NOT NULL DEFAULT 0 CHECK (supadata_capped >= 0)`
  - `public.pipeline_runs.retried_count integer NOT NULL DEFAULT 0 CHECK (retried_count >= 0)`
- [X] T004 [P] Add `supadata_capped: int = Field(default=0, ge=0)` to `WaterfallResult` in `pipeline/providers/apify_transcripts.py`
- [X] T005 [P] Add `status: str = "discovered"` and `transcript_retry_count: int = Field(default=0, ge=0)` to `CreatorVideoRow`, and add `supadata_capped: int = Field(default=0, ge=0)` and `retried_count: int = Field(default=0, ge=0)` to `PipelineRunSummary` in `pipeline/ingest_apify.py`

**Checkpoint**: Database schema and Pydantic telemetry/retry contracts are ready.

---

## Phase 3: User Story 1 - Protect Fallback Caption Quota with Strict Safeguards (Priority: P1) 🎯 MVP

**Goal**: Prevent Supadata credit exhaustion by enforcing `mode=native` (mapping HTTP `206` / `transcript-unavailable` to permanent `no_transcript`), stopping whole-batch cascades when a Tier 1 Apify batch fails at the batch level, enforcing `SUPADATA_MAX_PER_RUN` (default `10`, `0` disables Supadata), and short-circuiting on HTTP `402`/`429`.

**Independent Test**: Run `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_apify_waterfall.py -v` verifying zero batch-level cascades, `mode=native` on 100% of Supadata requests, `206` → `no_transcript`, per-run cap enforcement (including `0`), and `402`/`429` short-circuiting.

- [X] T006 [US1] Add `_resolve_supadata_max_per_run()` env/arg helper (`SUPADATA_MAX_PER_RUN`, default `10`, validated `>= 0` raising `ValueError` on invalid input) in `pipeline/providers/apify_transcripts.py`
- [X] T007 [US1] Update `_fetch_supadata_transcript()` in `pipeline/providers/apify_transcripts.py` to always send `mode="native"` alongside `url` and `lang="en"`, classify HTTP `206` or JSON `error == "transcript-unavailable"` as permanent `no_transcript`, and return a distinct quota-exhausted signal on HTTP `402` or `429`
- [X] T008 [US1] Update `fetch_transcripts_waterfall()` in `pipeline/providers/apify_transcripts.py` to:
  - Accept optional `supadata_max_per_run: int | None = None`
  - Record batch-level Tier 1 failures (`batch_err is not None or items is None`) directly in `result.transcript_failed` with **0** entries added to `fallback_queue`
  - Enforce `supadata_calls >= resolved_supadata_cap` and `402`/`429` short-circuiting across the entire run, recording skipped videos in `result.transcript_failed` and incrementing `result.supadata_capped`
- [X] T009 [US1] Add unit tests in `pipeline/tests/test_apify_waterfall.py` covering:
  - Every Supadata GET includes `mode=native`
  - HTTP `206` / `transcript-unavailable` maps to `no_transcript` (not `transcript_failed`)
  - Batch-level Tier 1 failure (HTTP 5xx, timeout with 0 items, `RequestException`) triggers **0** Supadata requests and marks all batch items `transcript_failed`
  - `SUPADATA_MAX_PER_RUN` cap stops Supadata calls at limit, records remainder in `transcript_failed`, and increments `supadata_capped`
  - `SUPADATA_MAX_PER_RUN=0` kill-switch issues 0 Supadata requests
  - HTTP `402` and `429` short-circuit remaining Supadata calls in the run

**Checkpoint**: User Story 1 (MVP) is independently functional and tested.

---

## Phase 4: User Story 2 - Automatically Retry Transient Transcript Failures with Bounded Limits (Priority: P2)

**Goal**: Automatically dequeue and retry eligible `status = 'transcript_failed'` videos (`transcript_retry_count < 3` and `last_transcript_attempt_at` older than `24h` or `NULL`) after `transcribed` and `discovered` videos within `--max-videos`, incrementing retry count on repeated failures, clearing errors on recovery, and never retrying `no_transcript`.

**Independent Test**: Run `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py -v` verifying retry dequeue filtering, cooldown/max-retry exclusion, priority order (`transcribed` → `discovered` → `transcript_failed`), recovery transition, retry-count increment, and permanent `no_transcript` transition.

- [X] T010 [US2] Add `fetch_retryable_failed_videos()` to `PostgrestClient` in `pipeline/ingest_apify.py` using explicit column projection (`id,creator_id,external_video_id,title,description,published_at,duration_seconds,status,transcript_retry_count`), filters `status=eq.transcript_failed`, `transcript_retry_count=lt.<max_retries>`, `or=(last_transcript_attempt_at.is.null,last_transcript_attempt_at.lte.<cutoff_utc_iso>)`, ordered by `last_transcript_attempt_at.asc.nullsfirst,published_at.desc`, with optional `creator_id` filter
- [X] T011 [US2] Add retry config resolution (`MAX_TRANSCRIPT_RETRIES` default `3`, `TRANSCRIPT_RETRY_COOLDOWN_HOURS` default `24`, both validated `>= 0`) and integrate retry dequeue into `run_ingestion()` in `pipeline/ingest_apify.py`:
  - Process `transcribed` → `discovered` → retry-eligible `transcript_failed` within `--max-videos`
  - Pass `discovered_videos + retry_videos` through a single `fetch_transcripts_waterfall()` call so one `SUPADATA_MAX_PER_RUN` cap governs the whole run
  - On initial failure: set `status="transcript_failed"`, `transcript_retry_count=0`, `last_transcript_attempt_at=attempt_at`
  - On retry failure: increment `transcript_retry_count` by `1` and update `last_transcript_attempt_at=attempt_at`
  - On success or permanent `no_transcript` (from either initial or retry): update `last_transcript_attempt_at=attempt_at`, clear `last_error=None` on success, and never retry `no_transcript`
  - Populate `retried_count` and `supadata_capped` in `PipelineRunSummary`
- [X] T012 [US2] Update `send_discord_summary()` in `pipeline/ingest_apify.py` to include `Tier 2 (supadata / capped)` and `Retried Failed` embed fields per FR-008
- [X] T013 [US2] Add unit tests in `pipeline/tests/test_ingest_extraction.py` covering:
  - Retryable `transcript_failed` query uses explicit projection and filters by `max_retries` and `cooldown`
  - Budget priority (`transcribed` → `discovered` → `transcript_failed`) within `--max-videos`
  - Retry success transitions to `transcribed` → `pending` and clears `last_error`
  - Retry failure increments `transcript_retry_count` and stamps `last_transcript_attempt_at`
  - Retry hitting permanent no-caption transitions immediately to `no_transcript`
  - `PipelineRunSummary` and Discord webhook include `supadata_capped` and `retried_count`

**Checkpoint**: User Stories 1 and 2 work together with unified per-run cap and accurate telemetry.

---

## Phase 5: User Story 3 - Increase Primary Batch Size for Faster Ingestion Throughput (Priority: P3)

**Goal**: Raise default `TIER1_BATCH_SIZE` from `10` to `25` (configurable within `20..25`) so 45–50 video queues complete in 2 batches instead of 5 while keeping independent per-item classification.

**Independent Test**: Run `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_apify_waterfall.py -k batch -v` confirming default `TIER1_BATCH_SIZE == 25`, `[25, 25]` chunking for 50 URLs, `[20..25]` validation, and independent partial-batch classification.

- [X] T014 [US3] Bump `TIER1_BATCH_SIZE` default from `10` to `25` and add `_resolve_tier1_batch_size()` env/arg helper strictly validating integer range `20 <= value <= 25` (raising `ValueError` otherwise), wired into `fetch_transcripts_waterfall(..., tier1_batch_size: int | None = None)` in `pipeline/providers/apify_transcripts.py`
- [X] T015 [US3] Update existing batch-size assertion and add unit tests in `pipeline/tests/test_apify_waterfall.py` confirming default `TIER1_BATCH_SIZE == 25`, 50 URLs chunked as `[25, 25]`, 45 URLs chunked as `[25, 20]`, valid override `20`, rejection of out-of-range values (`19`, `26`), and independent item classification inside a 25-URL partial batch

**Checkpoint**: All 3 user stories are independently functional and verified.

---

## Phase 6: Polish & Cross-Cutting Verification

**Purpose**: Run full deterministic pipeline test suite and confirm zero regressions.

- [X] T016 Run full `pipeline` test suite via `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_apify_waterfall.py pipeline/tests/test_ingest_extraction.py -v` and confirm all tests pass with zero warnings/errors

---

## Dependencies & Execution Order

- **Phase 1 (Setup)**: T001, T002 can run in parallel immediately.
- **Phase 2 (Foundational)**: T003, T004, T005 can run in parallel immediately.
- **Phase 3 (US1 — MVP)**: Depends on T004. T006 → T007 → T008 → T009.
- **Phase 4 (US2)**: Depends on T003, T005, and T008 (shared `fetch_transcripts_waterfall()` signature). T010 → T011 → T012 → T013.
- **Phase 5 (US3)**: Depends on T008 (same file `apify_transcripts.py`). T014 → T015.
- **Phase 6 (Polish)**: T016 depends on all previous phases.

## Implementation Strategy

- **MVP First**: Complete Phase 2 (T004) + Phase 3 (US1: T006–T009) to immediately stop Supadata credit leaks and batch cascades.
- **Incremental Delivery**: Add Phase 4 (US2: retry handling + migration + telemetry) and Phase 5 (US3: batch size bump to 25), then run Phase 6 verification.


## Phase 7: Convergence

- [X] T017 Prevent whole-batch Supadata cascade in `pipeline/providers/apify_transcripts.py` when a Tier 1 Apify batch finishes `SUCCEEDED` with an empty dataset (`[]`) or zero matched video items (`seen_in_batch` empty) by treating it as a batch-level `transcript_failed` error (0 Supadata requests), and add unit test coverage in `pipeline/tests/test_apify_waterfall.py` per FR-002 (partial)
