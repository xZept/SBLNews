# Bug Fix: Retry and Socket Reset on PostgrestClient Transient Failures

- **Slug**: postgrest-connection-retry
- **Fixed**: 2026-12-20
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Added a centralized `PostgrestClient._request(...)` helper in `pipeline/ingest_apify.py` that resets pooled keep-alive sockets (`session.close()` when available), sends `Connection: close` on retry attempts, and retries `ConnectionError`, `Timeout`, and transient HTTP `502`/`503`/`504` responses with exponential backoff and jitter across all 13 `PostgrestClient` methods.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `pipeline/ingest_apify.py` | modified | Added `DEFAULT_POSTGREST_RETRIES = 3`, `_TRANSIENT_POSTGREST_STATUSES = {502, 503, 504}`, optional `max_retries`/`sleep_fn`/`rng` on `PostgrestClient.__init__`, `_reset_connection_pool()`, and `_request()`. Routed all 13 `PostgrestClient` methods through `_request()` (with `retry_on_timeout=False` on `insert_pipeline_run`). Passed `sleep_fn` and `rng` from `run_ingestion()`. |
| `pipeline/tests/test_ingest_extraction.py` | modified | Added 7 new unit test functions (12 parametrized test cases) verifying retry, pool reset, `Connection: close` on retry, backoff, non-transient 4xx pass-through, retry exhaustion, `insert_pipeline_run` timeout behavior, and compatibility with sessions lacking `close()`. |

## Diff Highlights

- `PostgrestClient._request(...)` dispatches via `getattr(self.session, method.lower())(...)` to preserve compatibility with `FakeSession`.
- On retryable errors (`requests.exceptions.ConnectionError`, `requests.exceptions.Timeout` when `retry_on_timeout=True`, or HTTP `502`/`503`/`504`) while `attempt < self.max_retries`: calls `_reset_connection_pool()`, logs a warning with method/path/attempt/error, sleeps `(2**attempt) + rng.uniform(0.0, 1.0)`, and retries with `Connection: close`.
- `PostgrestClient.insert_pipeline_run(...)` sets `retry_on_timeout=False` so a plain `POST` telemetry insert does not duplicate rows if a read timeout occurs after server commit, while still retrying `ConnectionError` and `502`/`503`/`504`.

## Tests Added or Updated

- `pipeline/tests/test_ingest_extraction.py::test_postgrest_upsert_transcript_retries_on_connection_error_and_resets_pool` — pins down `ConnectionError` write-timeout retry, pool reset, `Connection: close` on retry, and backoff for `upsert_video_transcript`.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_retries_on_timeout_for_reads_and_patches` — verifies `ReadTimeout` retries for `fetch_discovered_videos` and `update_creator_video`.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_retries_on_transient_gateway_statuses` (`502`, `503`, `504`) — verifies transient gateway responses trigger pool reset and retry until `2xx`.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_does_not_retry_non_transient_http_errors` (`400`, `401`, `404`, `422`) — verifies client errors fail immediately without retry or pool reset.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_raises_after_exhausting_retries` — verifies `ConnectionError`, `Timeout`, and `503` raise after `DEFAULT_POSTGREST_RETRIES` retries.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_insert_pipeline_run_does_not_retry_timeout_but_retries_connection_error` — verifies plain telemetry insert skips retries on `Timeout` while retrying `ConnectionError`.
- `pipeline/tests/test_ingest_extraction.py::test_postgrest_tolerates_session_without_close_method` — verifies `FakeSession` without `close()` works cleanly.

## Local Verification

- Commands run: `& pipeline\.venv\Scripts\python.exe -m pytest pipeline\tests\test_ingest_extraction.py -v` → `21 passed in 9.62s` (exit code 0).

## Deviations from Assessment

None. `insert_pipeline_run` uses `retry_on_timeout=False` as called out as an option in the assessment's **Risks & Considerations** and **Open Questions**.

## Follow-ups

- Re-run `/speckit-bug-test slug=postgrest-connection-retry` to verify the fix report and optionally smoke-test a live batch run.
