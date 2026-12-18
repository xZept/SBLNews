# CLI & Cloud Workflow Contracts

**Feature**: `015-youtube-creator-ingestion`  
**Date**: 2026-12-19

---

## 1. Environment Variables Contract

All secrets are supplied via GitHub Actions Repository Secrets (cloud) or `pipeline/.env` (local validation). No secret may ever be passed as a URL query parameter on Apify or Gemini requests.

| Variable | Required By | Description |
|----------|-------------|-------------|
| `SUPABASE_URL` | `discover_youtube.py`, `ingest_apify.py` | Project URL (e.g., `https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | `discover_youtube.py`, `ingest_apify.py` | Service-role JWT used in `apikey` and `Authorization: Bearer` headers |
| `YOUTUBE_API_KEY` | `discover_youtube.py` | YouTube Data API v3 key |
| `APIFY_TOKEN` (alias `APIFY_API_TOKEN`) | `ingest_apify.py`, `apify_transcripts.py` | Apify API bearer token (`Authorization: Bearer $APIFY_TOKEN` header ONLY) |
| `GEMINI_API_KEY` | `ingest_apify.py` | Google Gemini API key (`x-goog-api-key` header) |
| `DISCORD_WEBHOOK_URL` | `ingest_apify.py` | Discord webhook URL for end-of-run telemetry summary (non-fatal if unset/unreachable) |

---

## 2. Discovery CLI Contract (`pipeline/discover_youtube.py`)

### Invocation
```bash
python pipeline/discover_youtube.py [--mode incremental|backfill] [--creator <creator_slug>] [--activate-all]
```

### Arguments
| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--mode` | `incremental \| backfill` | `incremental` | `incremental` stops paginating `playlistItems.list` once known/older videos for that creator are reached; `backfill` walks the full uploads playlist. |
| `--creator` | `str` (optional) | `None` | Restricts discovery to a single `creator_slug` (processes that creator even when `is_active = false` if explicitly targeted, or filters active creators when omitted). When omitted, queries ONLY `is_active = true` creators. |
| `--activate-all` | `bool` flag | `False` | Step 7 rollout helper: sets `is_active = true` on all 6 seeded rows in `public.creators` before running discovery (or exits cleanly when combined with `--activate-all` rollout). |

### Deterministic Pre-Filtering Contract (`FR-005`)
1. **Metadata Auto-Resolution (`FR-004`)**: If `uploads_playlist_id IS NULL` or `display_name LIKE 'Pending Resolve%'` or `handle LIKE 'Pending Resolve%'`, invoke `channels.list` and `PATCH` `public.creators` with resolved `uploads_playlist_id`, `display_name`, and `handle`.
2. **Shorts Filter**: `duration_seconds <= 180` -> `status = 'skipped_short'`.
3. **Keyword Blocklist Filter** (`duration_seconds > 180`): Case-insensitive substring match against `("gym bag", "tiktokshop", "emergency room", "birthday", "online coaching in")` -> `status = 'skipped_irrelevant'`.
4. **Eligible Long-Form Queue**: Otherwise -> `status = 'discovered'`.
5. **Idempotency**: Existing `external_video_id` rows in `public.creator_videos` are never reset or downgraded (`on_conflict=external_video_id` with `Prefer: resolution=ignore-duplicates`).

### Exit Codes
- `0`: Discovery (and/or `--activate-all`) completed cleanly (including 0 new videos found).
- `1`: Invalid CLI arguments, missing required environment variables, or unrecoverable YouTube/Supabase configuration failure.

---

## 3. Transcript Waterfall & Extraction CLI Contract (`pipeline/ingest_apify.py`)

### Invocation
```bash
python pipeline/ingest_apify.py [--max-videos <int>] [--creator <creator_slug>]
```

### Arguments
| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--max-videos` | `int` (`>= 1`) | `100` | Maximum number of `status = 'discovered'` videos (`ORDER BY published_at DESC`) to process in this run (`FR-007`). |
| `--creator` | `str` (optional) | `None` | Optional `creator_slug` filter restricting which `discovered` videos are dequeued. |

### Execution Pipeline Contract
1. **Resume `transcribed` & Select `discovered` Batch (`FR-007`)**:
   - First drain up to `--max-videos` rows from `public.creator_videos` where `status = 'transcribed'` (`ORDER BY published_at DESC`), loading cached segments from `public.video_transcripts` without re-calling Apify.
   - With remaining budget (`max_videos - len(transcribed_batch)`), fetch rows from `public.creator_videos` where `status = 'discovered'` (`ORDER BY published_at DESC`) using explicit column projection (`id,creator_id,external_video_id,title,description,published_at,duration_seconds`).
2. **Two-Tier Apify Transcript Waterfall (for `discovered` items only)**:
   - Dispatch selected `discovered` URLs through `fetch_transcripts_waterfall()` (`pipeline/providers/apify_transcripts.py`):
     - Tier 1 (`seemuapps~youtube-transcript-scraper`): chunks of `<= 10` URLs.
     - Permanent caption errors -> update `creator_videos` (`status = 'no_transcript'`, `last_error = ...`); **never** sent to Tier 2.
     - Transient failures / dropped URLs -> Tier 2 (`supreme_coder~youtube-transcript-scraper`) in batches of `<= 25` URLs.
     - Unrecovered Tier 2 failures -> update `creator_videos` (`status = 'transcript_failed'`, `last_error = ...`).
   - Persist normalized transcripts to `public.video_transcripts` (`provider`, `is_auto_generated`, `segments`) and set `creator_videos.status = 'transcribed'`.
3. **Paced Gemini Extraction (`gemini-3.5-flash-lite`)**:
   - Pace requests by `6.0–8.0` seconds between calls.
   - Apply up to 3 exponential-backoff retries (`2^n` seconds + jitter) on transient HTTP `429` / `503`; on daily quota exhaustion (Gemini `RESOURCE_EXHAUSTED` / daily quota error or exhausted `429` retries), break loop cleanly (`exit 0`) preserving all previously persisted videos and `transcribed` rows.
   - If `is_actionable_training_advice == false`: update `creator_videos` (`status = 'skipped_irrelevant'`, `is_actionable_training_advice = false`, `references_visual_context`, `summary_json`).
   - If `is_actionable_training_advice == true`: update `creator_videos` (`status = 'pending'`, `is_actionable_training_advice = true`, `references_visual_context`, `summary_json`), insert proposed diffs into `public.guideline_diffs`, and sync pending review rows to `public.studies` + `public.consensus_drift_alerts`.
4. **Telemetry & Discord Summary (`FR-010`)**:
   - Count remaining `status = 'discovered'` rows in `public.creator_videos`.
   - Insert run summary into `public.pipeline_runs` (including zero-count rows on 0-video runs).
   - Post compact run summary to `DISCORD_WEBHOOK_URL` (non-fatal if unset or unreachable).

### Exit Codes
- `0`: Run completed (including 0 discovered videos or clean early stop on Gemini daily quota exhaustion).
- `1`: Fatal configuration/schema error.

---

## 4. GitHub Actions Workflow Contract (`.github/workflows/ingest-youtube.yml`)

- **Triggers**:
  - `schedule`: `cron: "0 10 * * *"` (Daily at 10:00 UTC; executes `mode=incremental`, `max_videos=100`).
  - `workflow_dispatch`:
    - `mode`: choice (`incremental` | `backfill`), default `incremental`
    - `max_videos`: string/number, default `"100"`
    - `creator`: string (optional), default `""`
- **Concurrency Lock (`FR-011`)**:
  ```yaml
  concurrency:
    group: youtube-ingestion-pipeline
    cancel-in-progress: false
  ```
- **Secrets Mapping**: Map `APIFY_TOKEN: ${{ secrets.APIFY_TOKEN || secrets.APIFY_API_TOKEN }}` alongside `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `GEMINI_API_KEY`, and `DISCORD_WEBHOOK_URL` so either secret name works seamlessly.
- **Steps**:
  1. Checkout repository (`actions/checkout@v4`)
  2. Setup Python 3.12 (`actions/setup-python@v5`)
  3. Install minimal dependencies (`pip install -e ./pipeline` -> `requests` + `pydantic` only)
  4. Run `python pipeline/discover_youtube.py --mode <mode> [--creator <creator>]`
  5. Run `python pipeline/ingest_apify.py --max-videos <max_videos> [--creator <creator>]`
