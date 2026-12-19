# Implementation Plan: Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall

**Branch**: `015-youtube-creator-ingestion` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/015-youtube-creator-ingestion/spec.md`

## Summary

Replace the legacy 15-item YouTube RSS + Supadata single-provider ingestion worker with a cloud-only, `$0/month` free-tier YouTube creator ingestion pipeline built strictly with native Python `requests` and Pydantic v2. The system introduces:
1. **Git-First Schema, Private Transcript Isolation & 6-Channel Seed** (`supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql`): Creates `public.creators`, `public.creator_videos`, `public.video_transcripts` (service-role-only RLS + `REVOKE ALL`), `public.guideline_diffs`, and `public.pipeline_runs`, seeding the 6 curated channels with only `hypertrophy-academy` active initially for safe smoke-test validation.
2. **YouTube Data API v3 Discovery & Deterministic Pre-Filtering** (`pipeline/discover_youtube.py`): Supports `--mode backfill|incremental`, `--creator <slug>`, and `--activate-all`, auto-resolving missing `uploads_playlist_id` and `Pending Resolve%` metadata while deterministically excluding Shorts (`<= 180s` -> `skipped_short`) and keyword-matched off-topic videos (`skipped_irrelevant`) prior to any transcript or LLM API call.
3. **Two-Tier Transcript Waterfall (`supreme_coder` + Optional Supadata Fallback)** (`pipeline/providers/apify_transcripts.py`): Retires `seemuapps~youtube-transcript-scraper` (bot-blocked). Promotes `supreme_coder~youtube-transcript-scraper` to Tier 1 Primary, authenticating exclusively via `Authorization: Bearer $APIFY_TOKEN` header (never `?token=`), executing via Apify's async run pattern (`POST /runs` -> 5s polling up to 300s -> unconditional `/dataset/items` read even on `FAILED`/`TIMED-OUT`) in `<= 10`-URL batches (`{"urls": [{"url": u} for u in batch], "outputFormat": "json"}`), normalizing `videoUrl`, `transcript`, `languageCode`, `snippetCount`, and `videoDetails` into `TranscriptResult(provider="supreme_coder", ...)`. Marks permanent caption failures (`no_transcript`) without fallback, and routes only `VideoUnplayable` (bot check) or dropped URLs to optional Tier 2 fallback via Supadata (`GET https://api.supadata.ai/v1/youtube/transcript?url=<url>&lang=en` with `x-api-key: $SUPADATA_API_KEY`) when `SUPADATA_API_KEY` is configured, normalizing to `TranscriptResult(provider="supadata", ...)`. Unrecovered failures or unconfigured fallback mark rows `transcript_failed` (retriable) with `last_error` saved.
4. **Paced Gemini Extraction, HITL Diffs & Telemetry** (`pipeline/ingest_apify.py`): First drains any pre-existing `status = 'transcribed'` videos (reading cached segments from `video_transcripts` without re-calling Apify) before dequeuing `discovered` videos up to `--max-videos` (`100` default, `published_at DESC`), calls `gemini-3.5-flash-lite` over REST (`responseJsonSchema`) with 6–8s pacing and up to 3 exponential `429`/`503` backoff retries (exiting cleanly on daily quota exhaustion), routes non-actionable banter to `skipped_irrelevant`, promotes actionable training advice to `pending` with reviewable `guideline_diffs` (and `/admin/review` bridge records in `studies` + `consensus_drift_alerts`), logs `pipeline_runs` telemetry, and posts a compact summary to Discord (non-fatal if unset/unreachable).
5. **Cloud Orchestration & Multi-Creator Rollout** (`.github/workflows/ingest-youtube.yml` & `README.md`): Runs daily at `0 10 * * *` UTC with `workflow_dispatch` controls, concurrency locking, and documented `--activate-all` / SQL rollout instructions for Step 7.

## Technical Context

**Language/Version**: Python 3.12+ (`/pipeline`), PostgreSQL 15 SQL (`/supabase/migrations`), GitHub Actions YAML (`/.github/workflows`)

**Primary Dependencies**: `requests>=2.32.0` and `pydantic>=2.0.0` ONLY at runtime in `/pipeline` (explicitly ZERO `apify-client`, `google-api-python-client`, `google-genai`, `supabase-py`, `httpx`, or `feedparser` SDKs)

**Storage**: Supabase PostgreSQL (`public.creators`, `public.creator_videos`, `public.video_transcripts` [service-role only], `public.guideline_diffs`, `public.pipeline_runs`, plus existing `public.guidelines`, `public.studies`, and `public.consensus_drift_alerts`) accessed via PostgREST REST API with explicit `?select=` column projections

**Testing**: `pytest>=8.0.0` (`pipeline/tests/test_discovery_prefilter.py`, `pipeline/tests/test_apify_waterfall.py`, `pipeline/tests/test_ingest_extraction.py` with `unittest.mock` / custom `requests.Session` transport mocks; zero live network calls in unit tests)

**Target Platform**: GitHub Actions `ubuntu-latest` cloud runner (`0 10 * * *` UTC cron + `workflow_dispatch`)

**Project Type**: Scheduled cloud data-ingestion CLI & SQL schema migration within the `SBLNews` monorepo (`/pipeline` + `/supabase`)

**Performance Goals**: Process up to 100 discovered videos per run within ~15–20 minutes (well inside GitHub Actions' 60-minute job timeout); `< 25` YouTube Data API units/day incremental (`< 0.25%` of 10,000-unit free daily quota); 0% Tier 2 fallback calls on permanent `no_transcript` items

**Constraints**: `$0/month` free-tier recurring spend; explicit column projections on 100% of Supabase PostgREST queries (no `SELECT *`); Apify auth strictly via `Authorization: Bearer $APIFY_TOKEN` header (never `?token=` query param); Apify async run pattern (`POST /runs`, 5s poll up to 300s, always read `/dataset/items`); Tier 1 (`supreme_coder`) `<= 10`-URL batches; Tier 2 optional Supadata (`SUPADATA_API_KEY`) strictly for `VideoUnplayable` / dropped URLs only; 6–8s Gemini request pacing; zero public raw transcript exposure

**Scale/Scope**: 6 curated science-based lifting YouTube channels (starting with 1 active for smoke test, scaling to all 6 in Step 7), ~5–20 incremental videos/week steady-state and ~100 videos/run capped backfill batches

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

### Pre-Phase 0 Gate Evaluation

| Principle | Status | Evaluation |
|-----------|--------|------------|
| **I. Architecture & $0/Month Free-Tier First** | **PASS** | Monorepo boundary (`/pipeline` vs `/web`) preserved; runs on GitHub Actions Cron + Supabase Free + YouTube Data API Free Quota + Apify Free Tier (`$0/mo`) + Gemini Free Tier. Moving `/pipeline` to pure `requests` + `pydantic` removes 4 third-party Python packages (`google-genai`, `supabase`, `httpx`, `feedparser`) and introduces zero scraper/LLM SDKs. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | **PASS** | Ingests strictly from the 6-channel owner-curated SBL allowlist via YouTube Data API v3; deterministic pre-filtering (`<= 180s` Shorts & keyword blocklist) and Pydantic-constrained `gemini-3.5-flash-lite` non-verbatim extraction; zero public raw transcripts (`video_transcripts` locked to `service_role` via RLS + `REVOKE ALL`); never mutates `public.guidelines` directly (inserts reviewable HITL diffs for `/admin/review`). Compliant with Constitution `v2.2.0`. |
| **III. Neo-Brutalist Sky Blue Design System** | **PASS (N/A)** | Pure backend/pipeline and SQL migration scope; zero `/web` UI, CSS, or design-token changes. |
| **IV. Performance, Egress & Security Guardrails** | **PASS** | Every Supabase PostgREST read/write enforces explicit `?select=` column projections (no `SELECT *`); RLS enabled on every table with `(select public.is_admin())` policies and `REVOKE ALL` on `video_transcripts`; Pydantic v2 validates all external API payloads; Apify bearer token restricted to HTTP headers. |
| **V. Scoped Route Discipline** | **PASS** | Adds zero `/web` pages or Next.js Route Handlers; feeds existing `/admin/review` HITL moderation queue. |
| **VI. Verification & Deterministic Code Quality** | **PASS** | Deterministic `pytest` suites cover discovery pre-filtering (`test_discovery_prefilter.py`), two-tier waterfall (`test_apify_waterfall.py`: 10-URL `supreme_coder` batching, async polling & `FAILED`/`TIMED-OUT` partial dataset recovery, permanent vs. `VideoUnplayable`/dropped-URL routing to optional Supadata fallback, bearer-header security, identical Pydantic normalization), and extraction/routing/zero-leakage (`test_ingest_extraction.py`). Per Principle VI, Playwright MCP browser runs are omitted because `/web` UI is untouched. |

### Post-Phase 1 Design Re-Evaluation

- **Data Model (`data-model.md`)**: Confirmed RLS enabled on `creators`, `creator_videos`, `video_transcripts`, `guideline_diffs`, and `pipeline_runs`; `video_transcripts` has zero `anon`/`authenticated` policies and `REVOKE ALL` from client roles; foreign keys are indexed; `public.guidelines` is never written by `/pipeline`. **PASS**.
- **Contracts (`contracts/`)**: Confirmed Tier 1 (`supreme_coder`, `<= 10` URLs) async run endpoints and verified JSON schemas, optional Tier 2 Supadata (`GET /v1/youtube/transcript`) fallback for `VideoUnplayable`/dropped URLs, `Authorization: Bearer` header-only auth, Gemini `v1beta` REST `responseJsonSchema`, and explicit `?select=` projections on all PostgREST queries (including `Prefer: return=minimal` / explicit `select` on mutations to avoid PostgREST's default `SELECT *` representation). **PASS**.

## Apify Async Transport, Chunking & Provider Schemas

- **Async Run Transport Pattern** (`supreme_coder`):
  1. **Start**: `POST https://api.apify.com/v2/acts/supreme_coder~youtube-transcript-scraper/runs` with `Authorization: Bearer $APIFY_TOKEN` header and `{"urls": [{"url": u} for u in batch], "outputFormat": "json"}`.
  2. **Poll**: `GET https://api.apify.com/v2/actor-runs/{run_id}` every 5s up to 300s until `status` is in `{"SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"}`.
  3. **Dataset Read**: ALWAYS call `GET https://api.apify.com/v2/actor-runs/{run_id}/dataset/items` even if the run status is `FAILED` or `TIMED-OUT`, so partial transcripts scraped before an uncaught exception are preserved.
- **Tier 1 (`supreme_coder`) Batching & Schema**:
  - **Batch Size**: Up to `10` URLs per run so partial failures only affect small batches.
  - **Success fields**: `videoUrl`, `transcript` (segment list), `languageCode`, `snippetCount`, `videoDetails` -> normalized to `TranscriptResult(provider="supreme_coder", ...)`.
  - **Error fields**: `inputUrl`, `videoId`, `errorCode`, `error`.
  - **Error classification**: Permanent no-caption errors -> `no_transcript` (never routed to Tier 2). `errorCode == "VideoUnplayable"` (bot check) or dropped URLs -> routed to optional Tier 2 Supadata fallback.
- **Tier 2 Optional Fallback (Supadata)**:
  - **Condition**: Only when `SUPADATA_API_KEY` is set in env AND `supreme_coder` returned `VideoUnplayable` or dropped the URL.
  - **Endpoint**: `GET https://api.supadata.ai/v1/youtube/transcript?url=<url>&lang=en` with header `x-api-key: $SUPADATA_API_KEY`.
  - **Outcome**: On success, normalize to `TranscriptResult(provider="supadata", ...)`. If Supadata fails or `SUPADATA_API_KEY` is unset, mark the row `transcript_failed` (retriable) with `last_error` saved.

## Project Structure

### Documentation (this feature)

```text
specs/015-youtube-creator-ingestion/
├── plan.md              # This implementation plan (/speckit-plan output)
├── research.md          # Phase 0 technical decisions & constitution alignment
├── data-model.md        # Phase 1 PostgreSQL schema, RLS matrix, seed & state machine
├── quickstart.md        # Phase 1 smoke-test & Step 7 rollout validation guide
├── contracts/           # Phase 1 CLI, workflow, and external REST contracts
│   ├── cli-and-workflow.md
│   └── external-apis-and-schemas.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── <timestamp>_youtube_ingestion_pipeline.sql   # creators, creator_videos, video_transcripts, guideline_diffs, pipeline_runs, RLS & 6-channel seed

pipeline/
├── pyproject.toml                                   # Slimmed runtime deps: requests + pydantic only (pytest in [dev])
├── .env.example                                     # Updated env template (YOUTUBE_API_KEY, APIFY_TOKEN, GEMINI_API_KEY, SUPABASE_*, DISCORD_WEBHOOK_URL)
├── discover_youtube.py                              # YouTube Data API v3 channel resolution, backfill/incremental discovery, pre-filtering & --activate-all
├── ingest_apify.py                                  # Discovered queue batching, Apify waterfall orchestration, paced Gemini REST extraction, HITL diffs & telemetry
├── providers/
│   ├── __init__.py
│   └── apify_transcripts.py                         # Tier 1 (supreme_coder <=10) async bearer-auth REST client + optional Tier 2 Supadata fallback & Pydantic normalizer
└── tests/
    ├── test_discovery_prefilter.py                  # Unit tests for ISO-8601 durations, <=180s Shorts, title blocklist, Pending Resolve%, duplicate preservation
    ├── test_apify_waterfall.py                      # Unit tests for supreme_coder async polling, FAILED/TIMED-OUT partial dataset reads, VideoUnplayable -> Supadata fallback, no_transcript skip, header auth & normalization
    └── test_ingest_extraction.py                    # Unit tests for Gemini schema routing, zero raw-transcript leakage, 429/503 backoff, transcribed resume & telemetry

.github/
└── workflows/
    ├── ingest-youtube.yml                           # Daily 0 10 * * * UTC cron + workflow_dispatch (mode, max_videos, creator) + concurrency lock
    └── daily-ingestion.yml                          # Legacy RSS/Supadata cron disabled/superseded to prevent duplicate scheduled runs

README.md                                            # Updated pipeline setup & Step 7 rollout docs (--activate-all CLI flag + SQL activation snippet)
```

**Structure Decision**: Adopts the exact module layout specified in the technical plan constraints within the existing monorepo (`/supabase/migrations`, `/pipeline`, `/.github/workflows`, `README.md`), keeping `/web` completely untouched while bridging actionable `pending` extractions into the existing `/admin/review` tables (`studies` + `consensus_drift_alerts`) alongside `guideline_diffs`.

## Complexity Tracking

> Constitution `v2.2.0` has been enacted in `.specify/memory/constitution.md`, reconciling Principle II and Principle VI with this plan (`PASS`, no pending constitution amendments).

| Governance Item | Why Needed | Simpler / Previous Alternative Rejected Because |
|-----------------|------------|-------------------------------------------------|
| **Principle II Discovery & Caption Transport** (YouTube Data API v3 + Two-Tier Apify Free-Tier Waterfall replacing `UULF` RSS + Supadata) | Enables full channel backfills (`> 15` videos), deterministic `<= 180s` Shorts filtering before caption calls, 5-URL async batching, and transient-only fallback while remaining `$0/month` and pure HTTP (`requests` + Pydantic). | YouTube `UULF` RSS feeds cap at 15 items and omit exact video duration; single-tier Supadata `< 100`/mo credits cannot support multi-creator historical backfills or recover from transient scraper/proxy drops. |
| **Principle II Internal Transcript Table** (`public.video_transcripts` with service-role-only RLS & `REVOKE ALL`) | Decouples transcript scraping from paced Gemini extraction (`6–8s`/video + clean exit on Gemini daily quota exhaustion) so fetched transcripts are not lost and re-billed if Gemini hits its daily free-tier cap mid-run. | Purely in-memory ephemeral transcripts would force re-scraping already-fetched videos on the next run whenever Gemini daily quota exits early; `REVOKE ALL` + zero client RLS policies preserves 100% zero public/client raw-transcript exposure. |
