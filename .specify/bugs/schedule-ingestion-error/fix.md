# Bug Fix: Harden Gemini Transient Retries, Circuit-Break on Sustained 5xx, and Separate Step 3 Errors

- **Slug**: schedule-ingestion-error
- **Fixed**: 2026-12-23T00:00:30+08:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Hardened `_post_gemini_with_retry()` in `pipeline/ingest_apify.py` to retry transient Gemini HTTP statuses (`408`, `429`, `500`, `502`, `503`, `504`) and network `Timeout`/`ConnectionError` failures with capped exponential backoff (honoring numeric `Retry-After` headers and logging safe warnings without `x-goog-api-key`), added `GeminiTransientUnavailableError` circuit-breaking in Step 3 so sustained Gemini unavailability stops cleanly while preserving cached `status = 'transcribed'` rows and recording Step 4 telemetry + Discord summary, and separated PostgREST `HTTPError` handling from Gemini `HTTPError` handling in Step 3 so fatal Gemini `401`/`403`/`404` errors fail fast.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `pipeline/ingest_apify.py` | modified | Increased `MAX_GEMINI_RETRIES` to `5`, added `MAX_GEMINI_BACKOFF_SECONDS = 60.0`, expanded `_TRANSIENT_GEMINI_STATUSES` to `{408, 429, 500, 502, 503, 504}`, added `GeminiTransientUnavailableError` and `_gemini_retry_backoff()`, updated `_post_gemini_with_retry()` with network-error retries, pool reset on `ConnectionError`, `Retry-After` support, and secret-free warning/error logging. Updated `send_discord_summary()` with `gemini_unavailable` flag and message. Isolated PostgREST `try`/`except HTTPError` blocks in Step 3 from Gemini calls and added `GeminiTransientUnavailableError` circuit-breaker. |
| `pipeline/tests/test_ingest_extraction.py` | modified / added tests | Updated `test_429_503_backoff_and_clean_daily_quota_exit` first-retry backoff assertion to `2.0 <= d <= 4.0`. Added 11 parametrized/unit regression test cases covering `408`/`500`/`502`/`503`/`504`, `ConnectionError`/`Timeout` + `Retry-After`, clean `503` circuit-break during `extract` and `embed`, and fail-fast Gemini `401`/`403`/`404`. |

## Diff Highlights

- **Retry policy**: `_gemini_retry_backoff()` uses `min(MAX_GEMINI_BACKOFF_SECONDS, float(2 ** (attempt + 1))) + rng.uniform(0.0, 2.0)` (roughly `2s, 4s, 8s, 16s, 32s` across 5 retries), or `min(60.0, float(Retry-After)) + jitter` when a numeric `Retry-After` header is returned.
- **Transient exhaustion**: `_post_gemini_with_retry()` raises `GeminiTransientUnavailableError` instead of raw `requests.HTTPError` when `408`/`500`/`502`/`503`/`504` or `Timeout`/`ConnectionError` persists past `MAX_GEMINI_RETRIES`. Non-retryable `4xx` errors log the truncated body snippet (never `x-goog-api-key` or headers) and call `resp.raise_for_status()`.
- **Step 3 separation**: PostgREST writes in Step 3 (`skipped_irrelevant` patch and the actionable `update_creator_video` + `upsert_guideline_diffs` + `upsert_study_for_review` + `upsert_consensus_drift_alerts` block) are wrapped in their own `try`/`except requests.exceptions.HTTPError:` blocks so Gemini `401`/`403`/`404` errors propagate out of `run_ingestion()` instead of being misclassified as row-level PostgREST errors.

## Tests Added or Updated

- `pipeline/tests/test_ingest_extraction.py::test_429_503_backoff_and_clean_daily_quota_exit` — Updated expected first `503` retry sleep window to `2.0 <= d <= 4.0`.
- `pipeline/tests/test_ingest_extraction.py::test_gemini_retry_handles_transient_statuses_and_raises_unavailable[408|500|502|503|504]` — Pins retry count, capped backoff, safe warning logging (no `x-goog-api-key` / secret leakage), and `GeminiTransientUnavailableError` exhaustion.
- `pipeline/tests/test_ingest_extraction.py::test_gemini_retry_handles_network_errors_and_retry_after` — Pins `ConnectionError` pool reset, `ReadTimeout` retry, and numeric `Retry-After` header honoring.
- `pipeline/tests/test_ingest_extraction.py::test_run_ingestion_circuit_breaks_cleanly_on_gemini_503[extract|embed]` — Pins clean early stop on sustained `503` in both extraction and embedding stages, single-video circuit-break, `pipeline_runs` insert, Discord unavailability description, and `main()` exit code `0`.
- `pipeline/tests/test_ingest_extraction.py::test_gemini_fatal_4xx_fails_fast_and_is_not_swallowed_as_postgrest_error[401|403|404]` — Pins fail-fast propagation of non-retryable Gemini `4xx` errors on the first video.

## Local Verification

- Commands run: `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py pipeline/tests/test_apify_waterfall.py -v` → **54 passed in 151.84s (0:02:31)** (exit code `0`).

## Deviations from Assessment

- None on the preferred remediation. The two optional alternatives (fallback extraction model `gemini-3.6-flash` / `gemini-3.8-flash` on `503`, and off-minute cron jitter in `.github/workflows/ingest-youtube.yml`) were intentionally deferred pending user preference.

## Follow-ups

- Commit and push both `postgrest400-error` and `schedule-ingestion-error` changes in `pipeline/ingest_apify.py` and `pipeline/tests/test_ingest_extraction.py` before the next scheduled run.
- Run `/speckit-bug-test slug=schedule-ingestion-error` (and optionally smoke-test a small `workflow_dispatch` with `max_videos=2` or `max_videos=5` in GitHub Actions).
- Consider moving `.github/workflows/ingest-youtube.yml` cron off `0 10 * * *` (e.g., `17 10 * * *`) and/or adding an optional `GEMINI_FALLBACK_MODEL` if `gemini-3.5-flash-lite` continues experiencing prolonged `503` outages.
