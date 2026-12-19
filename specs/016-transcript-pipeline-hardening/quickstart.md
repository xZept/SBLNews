# Quickstart Validation Guide: Transcript Pipeline Hardening

**Feature**: `016-transcript-pipeline-hardening`  
**Date**: 2026-12-19  
**Contracts**: [contracts/transcript-pipeline-contract.md](./contracts/transcript-pipeline-contract.md) | **Data Model**: [data-model.md](./data-model.md)

## Prerequisites

- Python 3.12 virtual environment in `pipeline/.venv` with `pipeline` installed in editable mode (`pip install -e ./pipeline[dev]`).
- For live Supabase validation (optional; unit tests require zero network access): Supabase CLI or project credentials with `supabase/migrations/20261219233000_transcript_pipeline_hardening.sql` applied.

## 1. Automated Unit Test Validation (Zero Live Network)

Run the full pipeline unit test suite from the repository root:

```powershell
.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_apify_waterfall.py pipeline/tests/test_ingest_extraction.py -v
```

### Expected Verified Outcomes

1. **Supadata Safeguards (US1 / FR-001, FR-002, FR-003, FR-006)**:
   - Every Supadata GET request passes `mode=native` alongside `url` and `lang=en`.
   - HTTP `206 Partial Content` / `transcript-unavailable` from Supadata classifies the video as permanent `no_transcript` (never retried).
   - Batch-level Tier 1 Apify failures (HTTP 5xx, timeout with 0 items, `RequestException`, invalid JSON) produce **0** Supadata requests and mark all batch items `transcript_failed`.
   - Per-run cap (`SUPADATA_MAX_PER_RUN`, default `10`, and `0` kill-switch) stops Supadata calls once reached, records remaining eligible videos as `transcript_failed`, and increments `supadata_capped`.
   - HTTP `402`/`429` from Supadata short-circuits remaining fallback calls in the run.
2. **Bounded `transcript_failed` Retry Handling (US2 / FR-004, FR-005, FR-006)**:
   - Retry-eligible `transcript_failed` videos (`transcript_retry_count < 3` and `last_transcript_attempt_at` older than 24 hours or `NULL`) are dequeued after `transcribed` and `discovered` videos within `--max-videos`.
   - Successful retry transitions `status` → `transcribed` → `pending` (or `skipped_irrelevant`) and clears `last_error`.
   - Failed retry increments `transcript_retry_count` and stamps `last_transcript_attempt_at`.
   - Rows with `transcript_retry_count >= 3` or within the 24-hour cooldown are excluded from automatic retry.
   - Permanent no-caption detection during a retry transitions immediately to `no_transcript`.
3. **Primary Batch Size Bump (US3 / FR-007)**:
   - A 50-video queue is partitioned into 2 batches of 25 URLs (`[25, 25]`) by default, and respects `TIER1_BATCH_SIZE` within `20..25` (rejecting out-of-range values).
   - Partial batch outcomes classify each video independently without losing successful items.
4. **Telemetry & Discord Notifications (FR-008)**:
   - `pipeline_runs` insert payload and Discord embed include `supreme_coder_ok`, `supadata_ok`, `supadata_capped`, `retried_count`, `no_transcript`, `transcript_failed`, `pending`, `skipped_irrelevant`, and `remaining_discovered`.

## 2. Database Migration Verification (Optional Live DB Check)

Apply the migration via Supabase CLI or SQL Editor:

```powershell
supabase db push
```

Verify the new columns and partial index exist on `public.creator_videos` and `public.pipeline_runs`:

- `creator_videos.transcript_retry_count` (`integer NOT NULL DEFAULT 0`)
- `creator_videos.last_transcript_attempt_at` (`timestamptz NULL`)
- `idx_creator_videos_transcript_failed_retry` (partial index `WHERE status = 'transcript_failed'`)
- `pipeline_runs.supadata_capped` (`integer NOT NULL DEFAULT 0`)
- `pipeline_runs.retried_count` (`integer NOT NULL DEFAULT 0`)

## 3. Manual Smoke Run (Optional)

Run a small bounded ingestion check with safe defaults (or `SUPADATA_MAX_PER_RUN=0` to dry-run without touching Supadata quota):

```powershell
$env:SUPADATA_MAX_PER_RUN = "0"
$env:TIER1_BATCH_SIZE = "25"
.\pipeline\.venv\Scripts\python.exe pipeline/ingest_apify.py --max-videos 5
```

Confirm stdout logs the `PipelineRunSummary` JSON including `supadata_capped` and `retried_count`, and the corresponding row appears in `public.pipeline_runs`.
