# Quickstart & Validation Guide: YouTube Creator Ingestion & Two-Tier Apify Waterfall

**Feature**: `015-youtube-creator-ingestion`  
**Date**: 2026-12-19

This guide outlines the end-to-end validation steps for applying the database schema, running unit tests, executing the controlled 10-video cloud smoke test on `hypertrophy-academy`, and rolling out all 6 curated channels in Step 7.

---

## Prerequisites

1. **Python 3.12+** installed locally for unit testing.
2. **Supabase CLI** (`npx supabase --version`) linked to your Supabase project.
3. **GitHub Repository Secrets** configured under *Settings -> Secrets and variables -> Actions*:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `YOUTUBE_API_KEY`
   - `APIFY_TOKEN` (or `APIFY_API_TOKEN`)
   - `GEMINI_API_KEY`
   - `DISCORD_WEBHOOK_URL`

See [contracts/cli-and-workflow.md](./contracts/cli-and-workflow.md) for full environment variable and CLI flag specifications.

---

## Step 1: Apply Database Migration & Verify Seed / RLS

Push the migration in `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` to Supabase:

```bash
npx supabase db push
```

**Expected Outcome (`SC-001`, `FR-001`–`FR-003`)**:
- Tables `public.creators`, `public.creator_videos`, `public.video_transcripts`, `public.guideline_diffs`, and `public.pipeline_runs` exist with RLS enabled.
- `public.creators` contains 6 seeded rows: `hypertrophy-academy` (`is_active = true`) and 5 inactive rows (`keenan-malloy`, `elijah-mundy`, `tnf`, `creator-5`, `creator-6`).
- Querying `public.video_transcripts` with an `anon` or non-service-role `authenticated` key returns permission denied / 0 rows (service-role isolation verified per [data-model.md](./data-model.md)).

---

## Step 2: Install Minimal Pipeline Dependencies & Run Unit Tests

Install `/pipeline` (`requests` + `pydantic` only, plus `pytest` for tests) and execute the waterfall test suite:

```bash
cd pipeline
pip install -e ".[dev]"
pytest tests/ -v
```

**Expected Outcome (`SC-002`, `SC-003`, `SC-004`, Constitution Principle VI)**:
- 100% pass rate across all three unit test suites (`test_discovery_prefilter.py`, `test_apify_waterfall.py`, `test_ingest_extraction.py`) verifying:
  - ISO-8601 duration parsing, `<= 180s` Shorts exclusion, title-keyword filtering, `Pending Resolve%` metadata resolution with immutable `creator_slug`, and duplicate-status preservation.
  - Strict 10-URL chunking on Tier 1 (`seemuapps~youtube-transcript-scraper`).
  - Permanent failures (captions disabled or missing `"en"` in `availableLanguages`) map to `no_transcript` and trigger **0** Tier 2 calls.
  - Transient failures (HTTP `429`/`5xx`, timeouts, proxy errors, and dropped URLs) route to Tier 2 (`supreme_coder~youtube-transcript-scraper`) in batches of `<= 25` URLs.
  - `Authorization: Bearer <token>` header is sent on all Apify requests and `?token=` never appears in request URLs.
  - Tier 1 and Tier 2 outputs normalize into identical `NormalizedTranscript` Pydantic objects.
  - Gemini Pydantic extraction schema routing, zero raw-transcript leakage, `429`/`503` backoff + clean daily-quota exit, `transcribed` resumption without re-calling Apify, and non-fatal Discord telemetry.

---

## Step 3: Cloud Smoke Test (`workflow_dispatch`, 10 Videos)

Trigger `.github/workflows/ingest-youtube.yml` from the GitHub Actions tab:

1. Open **Actions -> YouTube Creator Ingestion** (`ingest-youtube.yml`).
2. Click **Run workflow** with:
   - `mode`: `backfill` (or `incremental` after initial discovery)
   - `max_videos`: `10`
3. Wait for the job to complete.

**Expected Outcome (`SC-002`, `SC-005`)**:
- `discover_youtube.py` resolves `hypertrophy-academy`'s `uploads_playlist_id` and `handle`, marks Shorts (`<= 180s`) as `skipped_short`, marks title-matched non-training uploads as `skipped_irrelevant`, and queues long-form uploads as `discovered`.
- `ingest_apify.py` processes up to 10 `discovered` videos (`published_at DESC`), stores normalized segments privately in `public.video_transcripts`, paces Gemini `gemini-3.5-flash-lite` requests at 6–8s intervals, routes non-actionable banter to `skipped_irrelevant`, and promotes actionable videos to `pending` with reviewable diffs visible in `/admin/review`.
- A telemetry row is inserted into `public.pipeline_runs` and a compact summary message appears in the configured Discord channel.

---

## Step 4 (Rollout / Step 7): Activate All 6 Curated Channels

Once the 10-video smoke test is verified, activate the remaining 5 creators (`keenan-malloy`, `elijah-mundy`, `tnf`, `creator-5`, `creator-6`) using **either** the CLI flag or the SQL snippet (also documented in `README.md`):

### Option A — CLI Flag
```bash
python pipeline/discover_youtube.py --activate-all --mode backfill
```

### Option B — Supabase SQL Editor Snippet
```sql
UPDATE public.creators
SET is_active = true,
    updated_at = now()
WHERE is_active = false;
```

On the next workflow run (`0 10 * * *` UTC daily or manual `workflow_dispatch` with `mode=backfill`, `max_videos=100`), `discover_youtube.py` will automatically resolve the `Pending Resolve%` metadata for `creator-5` and `creator-6` and queue long-form videos across all 6 channels.
