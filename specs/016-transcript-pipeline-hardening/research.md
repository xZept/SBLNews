# Phase 0 Research: Transcript Pipeline Hardening

**Feature**: `016-transcript-pipeline-hardening`  
**Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md)

## Research Tasks & Decisions

### 1. Supadata Native-Only Caption Enforcement (`mode=native`)

- **Decision**: Pass `mode=native` in every Supadata `GET https://api.supadata.ai/v1/youtube/transcript` query alongside `url` and `lang=en`. Explicitly inspect HTTP `206 Partial Content` (and JSON `error == "transcript-unavailable"`) as a **permanent `no_transcript`** outcome rather than a transient failure, and short-circuit remaining Supadata calls in the current run on HTTP `402` or `429`.
- **Rationale**:
  - In the Supadata Transcript API, `mode=native` restricts retrieval strictly to existing platform captions (manual or auto-generated YouTube tracks) and forbids falling back to AI speech-to-text generation (`mode=generate`), directly upholding FR-001 and Constitution Principle II ("MUST NOT invoke paid AI speech-to-text transcription").
  - When a video has no native captions under `mode=native`, Supadata returns HTTP `206 Partial Content` with `{"error": "transcript-unavailable", ...}`. Because `206` falls within `200 <= status < 300`, a naive `2xx` check would misclassify it as a malformed response and mark the video `transcript_failed`—causing up to 3 wasted future retries (and 3 extra Supadata credits). Classifying `206` / `transcript-unavailable` directly as `no_transcript` satisfies FR-006 and conserves free-tier quota.
  - Short-circuiting on HTTP `402 Payment Required` or `429 Too Many Requests` prevents a run from repeatedly hitting an exhausted or rate-limited Supadata key.
- **Alternatives considered**:
  - *Default Supadata mode (`auto`)*: Rejected because `auto` silently falls back to paid/higher-credit AI transcription when native captions are absent, violating FR-001 and the `$0/month` free-tier budget.
  - *Treating HTTP `206` as `transcript_failed`*: Rejected because videos without native captions would be needlessly re-attempted on future retry runs.

---

### 2. Preventing Whole-Batch Cascade on Tier 1 Failures

- **Decision**: In `pipeline/providers/apify_transcripts.py:fetch_transcripts_waterfall()`, when `_post_apify_batch()` returns a batch-level failure (`batch_err is not None` or `items is None`), mark every video in that batch directly in `result.transcript_failed` and **never** append them to `fallback_queue`. Only individual video-level transient errors (`VideoUnplayable` / bot-check phrases) or individually dropped URLs from a completed batch with returned items may enter `fallback_queue`.
- **Rationale**:
  - Previously, a single Apify timeout, HTTP 5xx, or network exception on a 10–25 URL batch cascaded all URLs in that batch directly to Supadata. With `TIER1_BATCH_SIZE` raised to `25`, a single Tier 1 outage could burn 25+ Supadata credits in seconds.
  - Recording batch-level failures as `transcript_failed` lets bounded automatic retry (US2) recover them cleanly on the next run via Tier 1 without draining Tier 2 quota.
  - Preserving partial dataset extraction when an Apify run finishes `FAILED`/`TIMED-OUT` *with* returned `items` ensures successful transcripts in that batch are never discarded (Edge Case 4), while any remaining dropped URLs are still strictly bounded by `SUPADATA_MAX_PER_RUN`.
- **Alternatives considered**:
  - *Cascading only the first N videos of a failed batch*: Rejected because FR-002 and SC-001 strictly require 0% of batch-level failures to trigger secondary fallback requests.
  - *Retrying the failed Apify batch immediately within the same run*: Rejected to avoid compounding GitHub Actions wall-clock time during an upstream Apify outage; next-run retry with 24h cooldown is safer and deterministic.

---

### 3. Per-Run Supadata Cap (`SUPADATA_MAX_PER_RUN`)

- **Decision**: Add `SUPADATA_MAX_PER_RUN` (default `10`, configurable via environment variable and optional function argument `supadata_max_per_run`, validated `>= 0`). Track `supadata_calls` across the entire `fetch_transcripts_waterfall()` invocation; once `supadata_calls >= cap`, stop calling Supadata for the rest of the run, record remaining fallback-eligible videos in `result.transcript_failed` with a clear cap-reached reason, and increment `result.supadata_capped`.
- **Rationale**:
  - Guarantees a hard upper bound on monthly Supadata credit consumption even during widespread YouTube bot-check spikes.
  - Supports `SUPADATA_MAX_PER_RUN=0` as a clean kill-switch (Edge Case 1) that disables Supadata without requiring unsetting `SUPADATA_API_KEY`.
  - Running discovered + retry-eligible videos through a single `fetch_transcripts_waterfall()` call ensures one unified per-run cap applies across the entire run.
- **Alternatives considered**:
  - *Per-batch cap instead of per-run cap*: Rejected because a 100-video run (4 batches of 25) could still issue `4 × cap` Supadata calls.
  - *Database-backed monthly cap*: Rejected as unnecessary complexity for Phase 1; a deterministic per-run cap on a daily cron (`10/day`) already provides predictable free-tier protection and zero extra DB round-trips.

---

### 4. Bounded Automatic Retry for `transcript_failed` Videos

- **Decision**: Add `transcript_retry_count integer NOT NULL DEFAULT 0 CHECK (transcript_retry_count >= 0)` and `last_transcript_attempt_at timestamptz NULL` to `public.creator_videos`, backed by a partial index `idx_creator_videos_transcript_failed_retry` on `(last_transcript_attempt_at ASC NULLS FIRST, published_at DESC) WHERE status = 'transcript_failed'`. Configure retry bounds via `MAX_TRANSCRIPT_RETRIES` (default `3`, `>= 0`) and `TRANSCRIPT_RETRY_COOLDOWN_HOURS` (default `24`, `>= 0`).
- **Rationale**:
  - **Retry semantics**:
    - Initial attempt (`status = 'discovered'`): on transient failure, sets `status = 'transcript_failed'`, keeps `transcript_retry_count = 0`, and sets `last_transcript_attempt_at = now_utc`.
    - Eligible for retry when `status = 'transcript_failed'`, `transcript_retry_count < MAX_TRANSCRIPT_RETRIES`, and (`last_transcript_attempt_at IS NULL` OR `last_transcript_attempt_at <= now_utc - cooldown`).
    - On each retry failure, increments `transcript_retry_count` by `1` and updates `last_transcript_attempt_at = now_utc`. After 3 failed retries (`transcript_retry_count == 3`), the row is permanently excluded from automatic retries unless an operator manually resets it.
    - On retry success, transitions to `transcribed` (then `pending` / `skipped_irrelevant`), clears `last_error = NULL`, and updates `last_transcript_attempt_at = now_utc`.
    - On permanent no-caption detection during retry, transitions immediately to `no_transcript` (FR-006).
  - **Backfill**: Existing `transcript_failed` rows in production are backfilled with `last_transcript_attempt_at = updated_at` so recently failed rows respect the 24-hour cooldown while older failed rows become immediately retry-eligible.
  - **Budget priority**: Existing `transcribed` videos drain first, then newly `discovered` videos, and finally retry-eligible `transcript_failed` videos fill any remaining `--max-videos` budget—ensuring fresh creator uploads are never starved by retries (Spec Assumptions).
  - **Postgres best practices**: Using a partial index restricted to `WHERE status = 'transcript_failed'` keeps index size tiny and makes PostgREST retry queue scans index-backed.
- **Alternatives considered**:
  - *Reusing `updated_at` instead of adding `last_transcript_attempt_at`*: Rejected because any unrelated row edit (e.g., manual admin inspection) would mutate `updated_at` and unintentionally reset cooldown windows.
  - *Introducing a separate `transcript_retry_exhausted` enum/status*: Rejected because `status = 'transcript_failed'` with `transcript_retry_count >= MAX_TRANSCRIPT_RETRIES` avoids breaking existing status CHECK constraints, dashboard queries, or manual inspection filters.
  - *Reserving a fixed percentage of `--max-videos` for retries*: Rejected in favor of prioritizing `transcribed` → `discovered` → `transcript_failed` within `--max-videos`, which matches the spec assumption and naturally processes retries on normal daily runs (where daily new uploads are small relative to `--max-videos=100`).

---

### 5. Primary Batch Size Increase (`TIER1_BATCH_SIZE`: `10` → `25`)

- **Decision**: Raise default `TIER1_BATCH_SIZE` in `pipeline/providers/apify_transcripts.py` from `10` to `25`, configurable via `TIER1_BATCH_SIZE` environment variable (and optional `tier1_batch_size` parameter) strictly validated within `[20, 25]`.
- **Rationale**:
  - Reduces Apify actor cold-start cycles by 60% for a 50-video queue (2 batches of 25 instead of 5 batches of 10), exceeding SC-004's ≥ 50% reduction target.
  - Validating `[20, 25]` honors FR-007 ("batches of `25` videos per batch by default, configurable within the 20–25 range") and prevents accidental misconfiguration to tiny batches or oversized batches that could exceed `MAX_RUN_WAIT_SECONDS` (`300s`).
- **Alternatives considered**:
  - *Hardcoding `25` without env configurability*: Rejected because FR-007 explicitly requires configurability within `20–25` so operators can dial down to `20` if Apify latency increases.

---

### 6. Telemetry & Notifications (`pipeline_runs` & Discord Webhook)

- **Decision**: Add `supadata_capped integer NOT NULL DEFAULT 0 CHECK (supadata_capped >= 0)` and `retried_count integer NOT NULL DEFAULT 0 CHECK (retried_count >= 0)` to `public.pipeline_runs`, `PipelineRunSummary`, and the Discord embed fields in `send_discord_summary()`.
- **Rationale**:
  - Satisfies FR-008 by persisting exact per-run counts of primary successes (`supreme_coder_ok`), fallback successes (`supadata_ok`), fallback cap skips (`supadata_capped`), retried videos (`retried_count`), permanent no-transcripts (`no_transcript`), and failed transcripts (`transcript_failed`).
  - Backwards-compatible additive migration with `DEFAULT 0`.
- **Alternatives considered**:
  - *Logging cap skips and retries only to stdout*: Rejected because FR-008 requires recording telemetry in run summaries (`public.pipeline_runs`) and notifications (Discord webhook).
