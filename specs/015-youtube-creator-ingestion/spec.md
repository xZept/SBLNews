# Feature Specification: Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall

**Feature Branch**: `015-youtube-creator-ingestion`  
**Created**: 2026-12-19  
**Status**: Draft  
**Input**: User description: "Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Automated Cloud Channel Discovery & Pre-Filtering (Priority: P1)

As a platform operator, I want the system to automatically discover new videos from a curated list of 6 science-based lifting YouTube channels on a daily cloud schedule (or on-demand backfill) and filter out Shorts and obvious non-training videos before transcription, so that free-tier transcription and AI extraction quotas are spent only on relevant long-form content.

**Why this priority**: Without automated discovery, seeding, and deterministic pre-filtering, no videos enter the ingestion pipeline and free-tier quotas would be wasted on Shorts and off-topic uploads.

**Independent Test**: Can be tested by applying the database schema/seed and running the discovery step in incremental or backfill mode for a single active creator (`hypertrophy-academy`), verifying that placeholder channel metadata is resolved, Shorts (`<= 180` seconds) are marked `skipped_short`, off-topic titles are marked `skipped_irrelevant`, and remaining videos are queued as `discovered`.

**Acceptance Scenarios**:

1. **Given** the database is initialized with the 6 seeded channels where only `hypertrophy-academy` has `is_active = true`, **When** discovery runs without a `--creator` override, **Then** only `hypertrophy-academy` is processed and inactive channels remain untouched.
2. **Given** a creator record has a missing `uploads_playlist_id` or placeholder `display_name`/`handle` matching `Pending Resolve%`, **When** discovery runs for that channel, **Then** the channel's uploads playlist ID, display name, and handle are automatically resolved and persisted.
3. **Given** discovered videos include a video with duration `<= 180` seconds, **When** pre-filtering runs, **Then** its status is set to `skipped_short` and it is excluded from transcript fetching.
4. **Given** a long-form video (`> 180` seconds) has a title matching non-training keywords (`gym bag`, `tiktokshop`, `emergency room`, `birthday`, `online coaching in`), **When** pre-filtering runs, **Then** its status is set to `skipped_irrelevant` and it is excluded from transcript fetching.
5. **Given** a long-form video passes pre-filtering, **When** discovery completes, **Then** its status is set to `discovered` with `external_video_id`, `title`, `published_at`, and `duration_seconds` persisted idempotently.

---

### User Story 2 - Two-Tier Transcript Waterfall (`supreme_coder` + Optional Supadata Fallback) (Priority: P1)

As a platform operator, I want transcript retrieval to use `supreme_coder~youtube-transcript-scraper` as Tier 1 Primary in 10-URL batches via Apify's async run API and fall back to Supadata (`SUPADATA_API_KEY`) exclusively for `VideoUnplayable` bot-check errors or dropped URLs, while keeping raw transcripts isolated from public reads, so that transcript coverage is maximized within free-tier limits without wasting fallback credits on videos that permanently lack English captions.

**Why this priority**: Reliable, cost-controlled transcript acquisition is the core bottleneck of the ingestion pipeline; retiring the bot-blocked `seemuapps` actor, promoting `supreme_coder` to Tier 1 in 10-URL batches, and routing only `VideoUnplayable`/dropped URLs to optional Supadata fallback prevents wasted credits and ensures data privacy.

**Independent Test**: Can be tested with unit tests and mock/smoke runs covering 10-URL `supreme_coder` batching, async Apify run polling with partial dataset recovery on `FAILED`/`TIMED-OUT`, permanent caption errors (captions disabled/unavailable or no English track in `availableLanguages`) skipping fallback, `VideoUnplayable`/dropped URLs routing to Supadata when `SUPADATA_API_KEY` is configured (or marking `transcript_failed` when unconfigured/failing), and identical normalized output schemas across both transcript providers.

**Acceptance Scenarios**:

1. **Given** 25 `discovered` videos are queued for transcription, **When** the Tier 1 Primary provider (`supreme_coder~youtube-transcript-scraper`) runs, **Then** requests are dispatched via Apify's async run API in batches of at most 10 URLs (`{"urls": [{"url": u} for u in batch], "outputFormat": "json"}`) so partial failures only affect small batches.
2. **Given** a video fails in Tier 1 (`supreme_coder`) due to a permanent caption error (captions disabled/unavailable or no English track in `availableLanguages`), **When** the waterfall evaluates the result, **Then** the video is marked `no_transcript` and is NEVER sent to the Tier 2 Supadata fallback.
3. **Given** a video fails in Tier 1 (`supreme_coder`) with `errorCode == "VideoUnplayable"` (bot check) or is dropped from the dataset, **When** `SUPADATA_API_KEY` is configured, **Then** the video is retried via Tier 2 Supadata (`GET https://api.supadata.ai/v1/youtube/transcript?url=<url>&lang=en` with `x-api-key: $SUPADATA_API_KEY`) and normalized to `TranscriptResult(provider="supadata", ...)`.
4. **Given** a video succeeds in either Tier 1 (`supreme_coder`) or Tier 2 (`supadata`), **When** the transcript is normalized, **Then** both providers produce the identical normalized Pydantic segment structure and persist raw segments only in the private, service-role-only `video_transcripts` table.
5. **Given** a video fails in Tier 1 with `VideoUnplayable`/dropped URL and Supadata either fails or `SUPADATA_API_KEY` is not configured, **When** transcription finishes, **Then** the video is marked `transcript_failed` (retriable) with `last_error` recorded so it does not silently disappear.

---

### User Story 3 - Gemini Extraction, Guideline Diffs & Telemetry Alerts (Priority: P2)

As an administrator, I want transcribed videos to be processed by the structured Gemini extractor with rate-limit pacing, routing non-actionable banter to `skipped_irrelevant` and actionable training advice to `pending` with reviewable guideline diffs, and posting a run summary to Discord, so that I can review new evidence in `/admin/review` and monitor pipeline health daily without manual checks.

**Why this priority**: Structured extraction, HITL diff generation, and Discord observability complete the end-to-end automated ingestion loop while protecting Gemini free-tier quotas.

**Independent Test**: Can be tested by running extraction on a small batch (`--max-videos 10`), verifying rate pacing (6–8s), 429/503 backoff and clean exit on daily quota exhaustion, status routing (`skipped_irrelevant` vs. `pending` + `guideline_diffs`), `pipeline_runs` telemetry persistence, and Discord webhook delivery.

**Acceptance Scenarios**:

1. **Given** more than `--max-videos` (default 100) `discovered` videos exist, **When** the ingestion run executes, **Then** at most `--max-videos` videos are processed, ordered by `published_at desc`.
2. **Given** a transcribed video contains only sponsor reads, lifestyle/cereal banter, or coaching-business advice (`is_actionable_training_advice == false`), **When** Gemini extraction completes, **Then** the video status is set to `skipped_irrelevant` and no guideline diff is created.
3. **Given** a transcribed video contains actionable training advice (`is_actionable_training_advice == true`), **When** Gemini extraction completes, **Then** `summary_json` and `references_visual_context` are saved, the video status is set to `pending`, and corresponding `guideline_diffs` entries are inserted for admin review.
4. **Given** the Gemini API returns HTTP `429` or `503`, **When** extracting a video, **Then** the worker applies exponential backoff; if daily quota is exhausted, it exits cleanly preserving all progress made so far.
5. **Given** an ingestion run completes (or exits cleanly on quota exhaustion), **When** the run finishes, **Then** telemetry counts (`supreme_coder_ok`, `supadata_ok`, `seemuapps_ok` kept as `0` for schema backwards compatibility, `no_transcript`, `transcript_failed`, `pending`, `skipped_irrelevant`, `remaining_discovered`, `started_at`, `finished_at`) are recorded in `pipeline_runs` and a compact summary is posted to the Discord webhook.

---

### User Story 4 - Scheduled & Manual Cloud Orchestration (Priority: P2)

As a platform operator, I want a cloud-hosted daily workflow with manual dispatch controls and concurrency locking, so that ingestion runs reliably at `0 10 * * *` UTC and I can trigger a controlled smoke test or backfill without overlapping runs.

**Why this priority**: Cloud-only execution via GitHub Actions eliminates local machine dependencies and prevents race conditions between concurrent runs.

**Independent Test**: Can be tested by triggering `.github/workflows/ingest-youtube.yml` via `workflow_dispatch` with `mode=incremental` and `max_videos=10` and verifying end-to-end execution, concurrency protection, and Discord telemetry output.

**Acceptance Scenarios**:

1. **Given** the workflow `.github/workflows/ingest-youtube.yml` is configured, **When** `10:00 UTC` arrives daily, **Then** the workflow triggers automatically in `incremental` mode with `max_videos=100`.
2. **Given** an operator triggers `workflow_dispatch` with `mode` (`incremental` or `backfill`) and `max_videos` (default `100`), **When** the job starts, **Then** those parameters are passed to the ingestion pipeline.
3. **Given** an ingestion workflow run is already in progress, **When** a second run is triggered, **Then** concurrency locking prevents simultaneous overlapping ingestion runs.

---

### Edge Cases

- What happens when a YouTube channel has zero new videos since the last incremental check? Discovery completes cleanly with 0 new `discovered` rows, no Apify/Gemini calls are made (unless pre-existing `transcribed` videos are queued), and `pipeline_runs` records zero counts.
- What happens when `--creator <slug>` is passed for an inactive channel (`is_active = false`)? Discovery targets that specific creator explicitly without modifying `is_active`, while leaving all other inactive channels untouched.
- What happens when the primary Apify actor (`supreme_coder`) returns fewer items than the 10-URL batch (dropped URLs)? Dropped URLs are routed to the optional Tier 2 Supadata fallback (or marked `transcript_failed` if `SUPADATA_API_KEY` is unset or Supadata fails).
- What happens when a video has captions in non-English languages (e.g., Spanish/Portuguese auto-captions) but no English track in `availableLanguages`? It is classified as a permanent `no_transcript` failure and does NOT trigger Tier 2 fallback.
- What happens when `creator-5` or `creator-6` is enabled in the future with `Pending Resolve%` placeholder metadata? On its first discovery run, the pipeline resolves and updates its real `display_name`, `handle`, and `uploads_playlist_id` while keeping `creator_slug` immutable.
- What happens when a video is already in `creator_videos` (duplicate `external_video_id`)? Upsert/conflict handling preserves existing state without resetting already-processed (`transcribed`, `pending`, `approved`, `rejected`, `skipped_short`, `skipped_irrelevant`, `no_transcript`, `transcript_failed`) statuses; `transcript_failed` remains terminal (with `last_error` recorded) until manually reset to `discovered`.
- What happens when unauthenticated or standard authenticated users query Supabase directly? RLS and `REVOKE ALL` block all access to `video_transcripts` (service-role only), preventing public exposure of raw transcripts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (Database Schema & RLS)**: System MUST define Git-first SQL migrations under `supabase/migrations/` creating `public.creators`, `public.creator_videos`, `public.video_transcripts`, `public.guideline_diffs`, and `public.pipeline_runs` with Row-Level Security (RLS) enabled on every table.
- **FR-002 (Private Transcript Isolation)**: `public.video_transcripts` MUST be restricted to service-role access only, isolating raw transcript `segments` JSONB from all public and standard-user reads.
- **FR-003 (Idempotent Creator Seeding)**: Migrations/seed SQL MUST idempotently seed the 6 curated YouTube channels:
  - `hypertrophy-academy` (`UCSoSg7Zhjsjl1-Vo7coevDA`, `is_active = true`)
  - `keenan-malloy` (`UCZMLNVZW6RVGzyYOfos4TYg`, `is_active = false`)
  - `elijah-mundy` (`UCPGKTqWgO_XtDOL1ECRRmKg`, `is_active = false`)
  - `tnf` (`UCnZH_HMJwxseGWN1qyG4Y1g`, `is_active = false`)
  - `creator-5` (`UC2vtoPWPQ9monjgRl_yZR5w`, `is_active = false`)
  - `creator-6` (`UCGlWEW-B0qyCGaq0FUgWLEw`, `is_active = false`)
- **FR-004 (Channel Discovery & Metadata Resolution)**: Discovery MUST use YouTube Data API v3 (`channels.list`, `playlistItems.list`, `videos.list`), support `--mode backfill|incremental`, optional `--creator <slug>` (which processes that creator even if `is_active = false`), and `--activate-all` (activating all 6 seeded channels for rollout), and automatically resolve missing `uploads_playlist_id` and placeholder `display_name`/`handle` values (`Pending Resolve%`) while keeping `creator_slug` immutable.
- **FR-005 (Deterministic Pre-Filtering)**: Before transcription, discovery MUST classify videos deterministically:
  - `duration_seconds <= 180` -> `skipped_short`
  - Titles matching obvious non-training keywords (`gym bag`, `tiktokshop`, `emergency room`, `birthday`, `online coaching in`, case-insensitive) -> `skipped_irrelevant`
  - All other videos -> `discovered`
- **FR-006 (Two-Tier Transcript Waterfall: `supreme_coder` + Optional Supadata Fallback)**: Transcript retrieval MUST:
  - Retire `seemuapps~youtube-transcript-scraper` (removed due to persistent bot-blocking even with `proxyMode: "auto"`).
  - Execute Tier 1 Primary (`supreme_coder~youtube-transcript-scraper`) via Apify's async run pattern:
    - Start run: `POST https://api.apify.com/v2/acts/supreme_coder~youtube-transcript-scraper/runs` with `Authorization: Bearer` header and payload `{"urls": [{"url": u} for u in batch], "outputFormat": "json"}` in batches of up to 10 URLs per run.
    - Poll run status: `GET https://api.apify.com/v2/actor-runs/{run_id}` every 5s up to 300s until status is in `{"SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"}`.
    - Read dataset items: ALWAYS call `GET https://api.apify.com/v2/actor-runs/{run_id}/dataset/items` even if the run status is `FAILED` or `TIMED-OUT`, so partial transcripts scraped before an uncaught exception are preserved.
    - Normalize `videoUrl`, `transcript`, `languageCode`, `snippetCount`, and `videoDetails` into `TranscriptResult(provider="supreme_coder", ...)`.
  - Classify missing/disabled captions or missing English track in `availableLanguages` as permanent failures (`no_transcript`) and NEVER send them to Tier 2.
  - Route ONLY videos where `supreme_coder` returns `errorCode == "VideoUnplayable"` (bot check) or drops the URL from the dataset (or batch-level transient failure) to optional Tier 2 fallback via Supadata (`GET https://api.supadata.ai/v1/youtube/transcript?url=<url>&lang=en` with header `x-api-key: $SUPADATA_API_KEY`) when `SUPADATA_API_KEY` is set, normalizing to `TranscriptResult(provider="supadata", ...)`.
  - Mark remaining unrecovered failures (including when `SUPADATA_API_KEY` is unset or Supadata fails) as `transcript_failed` (retriable) with `last_error` saved.
- **FR-007 (Video Processing Budget, Resumption & Ordering)**: Each ingestion run MUST process up to `--max-videos` (default `100`) videos ordered by `published_at desc`, **first draining any existing `status = 'transcribed'` videos** (loading cached segments from `public.video_transcripts` without re-calling Apify) before dequeuing `status = 'discovered'` videos with the remaining budget.
- **FR-008 (Gemini Extraction & Pacing)**: For each transcribed video, the pipeline MUST store raw segments in `public.video_transcripts`, invoke the `gemini-3.5-flash-lite` Pydantic-validated REST extractor (`v1beta` `responseJsonSchema`, zero LLM SDKs) with 6–8 second jittered pacing between requests, apply up to 3 exponential-backoff retries (`2^n` seconds + jitter) on transient HTTP `429`/`503`, and exit cleanly (`exit 0`, preserving prior progress and recording telemetry) on daily quota exhaustion (Gemini `RESOURCE_EXHAUSTED` / daily quota error or exhausted `429` retries).
- **FR-009 (Actionable Advice Routing & Guideline Diffs)**: The extractor MUST ignore sponsor reads, lifestyle/cereal banter, and coaching-business advice; videos with `is_actionable_training_advice == false` MUST transition to `skipped_irrelevant`, while videos with `is_actionable_training_advice == true` MUST transition to `pending`, insert reviewable `public.guideline_diffs` records, and sync non-verbatim synthesis + `768`-dim `gemini-embedding-001` vectors into `public.studies` (`publication_status = 'pending'`) and `public.consensus_drift_alerts` (`status = 'pending'`) for immediate `/admin/review` visibility.
- **FR-010 (Telemetry & Discord Alerting)**: Each run MUST record execution counts (`supreme_coder_ok`, `supadata_ok`, `seemuapps_ok` kept as `0` for schema backwards compatibility, `no_transcript`, `transcript_failed`, `pending`, `skipped_irrelevant`, `remaining_discovered`, `started_at`, `finished_at`) in `public.pipeline_runs` (including zero-count rows on 0-video runs) and post a compact run summary to the configured Discord webhook (non-fatal if `DISCORD_WEBHOOK_URL` is unset or unreachable).
- **FR-011 (CI/CD Workflow)**: `.github/workflows/ingest-youtube.yml` MUST run daily on cron `0 10 * * *` UTC, support `workflow_dispatch` inputs (`mode`: `incremental|backfill`, `max_videos`: default `100`, optional `creator`), enforce workflow concurrency locking, and supersede/disable the legacy `0 6 * * *` cron schedule in `.github/workflows/daily-ingestion.yml`.

### Key Entities

- **Creator (`public.creators`)**: Curated YouTube channel configuration. Attributes: `id`, `creator_slug` (unique), `display_name`, `platform`, `handle`, `youtube_channel_id` (unique), `uploads_playlist_id`, `is_active` (default `false`), timestamps, and unique `(platform, handle)`.
- **Creator Video (`public.creator_videos`)**: Discovered video and its lifecycle state. Attributes: `id`, `creator_id` (FK to `creators`), `external_video_id` (unique), `title`, `description`, `published_at`, `duration_seconds`, `status` (`discovered | skipped_short | skipped_irrelevant | no_transcript | transcript_failed | transcribed | pending | approved | rejected`), `is_actionable_training_advice`, `references_visual_context`, `summary_json`, `last_error`, timestamps.
- **Video Transcript (`public.video_transcripts`)**: Service-role-only private transcript store. Attributes: `video_id` (PK/FK to `creator_videos`), `provider`, `is_auto_generated`, `segments` (JSONB), `created_at`, `updated_at`.
- **Guideline Diff (`public.guideline_diffs`)**: Proposed guideline update or conflict alert for HITL review. Attributes: `id`, `creator_video_id` (FK to `creator_videos`), `guideline_id` (FK to `guidelines`), `guideline_slug`, `drift_type`, `drift_rationale`, `supporting_claims` (JSONB), `proposed_consensus_summary`, `proposed_practical_prescription`, `proposed_evidence_grade`, `status`, timestamps.
- **Pipeline Run (`public.pipeline_runs`)**: Per-run telemetry record. Attributes: `id`, `seemuapps_ok` (always `0` for backwards compatibility), `supreme_coder_ok`, `supadata_ok`, `no_transcript`, `transcript_failed`, `pending`, `skipped_irrelevant`, `remaining_discovered`, `started_at`, `finished_at`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Database migrations apply cleanly (`npx supabase db push`) and idempotently seed all 6 creators with exactly 1 active creator (`hypertrophy-academy`) and 5 inactive creators.
- **SC-002**: 100% of Shorts (`<= 180` seconds) and title-matched non-training videos are filtered out prior to any transcript or LLM API call.
- **SC-003**: 0% of permanent caption failures (`no_transcript`) trigger Tier 2 fallback calls, verified by unit tests.
- **SC-004**: Automated unit test suite (`pytest`) achieves 100% pass rate covering 10-URL `supreme_coder` batching, async polling and partial dataset preservation on `FAILED`/`TIMED-OUT`, routing `VideoUnplayable` and dropped URLs to optional Supadata fallback, skipping fallback on permanent `no_transcript` errors, and identical Pydantic normalization across both transcript providers (`supreme_coder` and `supadata`).
- **SC-005**: A manual 10-video `workflow_dispatch` smoke test completes end-to-end in the cloud, persists telemetry to `pipeline_runs`, and delivers a compact summary message to Discord.

## Assumptions

- **Cloud-Only Execution & Secrets**: GitHub Actions has repository secrets configured for `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `APIFY_TOKEN` (supporting `APIFY_API_TOKEN` as a fallback alias), `GEMINI_API_KEY`, `DISCORD_WEBHOOK_URL`, and optional `SUPADATA_API_KEY` for Tier 2 fallback.
- **REST Extractor & `guideline_diffs` Table**: The SQL migration creates `public.guideline_diffs`, while the new pure-`requests` Gemini `v1beta` REST extractor (`ingest_apify.py`) reuses the canonical 19-variable Pydantic schema rules from the existing codebase and bridges `pending` results into `public.studies` and `public.consensus_drift_alerts` for `/admin/review`.
- **Constitution Alignment Note**: Project Constitution `v2.2.0` has been amended to authorize YouTube Data API v3 discovery, the Two-Tier Apify Free-Tier Transcript Waterfall, and service-role-only `public.video_transcripts` staging while upholding `$0/month` recurring limits, zero public raw transcripts, and mandatory `/admin/review` HITL approval.
