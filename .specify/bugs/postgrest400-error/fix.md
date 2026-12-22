# Bug Fix: Log PostgREST 4xx Bodies, Sanitize `last_error`, and Isolate Row-Level Errors

- **Slug**: postgrest400-error
- **Fixed**: 2026-12-21T21:38:00+08:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Closed the PostgREST 4xx observability gap and batch-abort resilience gap in `pipeline/ingest_apify.py`: every non-2xx PostgREST response now logs a bounded, header-free body snippet before raising an `HTTPError` with that snippet attached; external `last_error` strings are stripped of Postgres-unsafe NUL bytes (`\x00`); schema-drift errors (`PGRST204`, `PGRST205`, `42703`, `42P01`) fail fast; and row-specific PostgREST `HTTPError`s in Step 2 and Step 3 are logged and isolated without aborting the rest of the batch.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `pipeline/ingest_apify.py` | modified | Added `import json`, `_truncate_error_body()`, `_sanitize_db_text()`, `_is_postgrest_schema_error()`, and `_raise_for_status_with_body()`. Updated `PostgrestClient._request()` to log and propagate truncated PostgREST error bodies without headers/secrets. Sanitized `last_error` in Step 2 and added schema-vs-row `HTTPError` handling in Step 2 and Step 3. |
| `pipeline/tests/test_ingest_extraction.py` | added tests | Added 3 regression tests pinning 400 body logging (secret-free), `PGRST204` fail-fast, row-specific 400 isolation, and `\x00` sanitization. |

## Diff Highlights

- `_raise_for_status_with_body()` logs `PostgREST <METHOD> <path> failed with HTTP <status>: <truncated body>` (never headers, `apikey`, or `Authorization`) and appends `| body=<snippet>` to the raised `requests.exceptions.HTTPError` while preserving `response`.
- `_is_postgrest_schema_error()` checks JSON `code` (with case-insensitive fallback substring match) for `PGRST204`, `PGRST205`, `42703`, and `42P01` so schema/cache drift aborts immediately instead of retrying 100 rows.
- `_sanitize_db_text()` strips `\x00` bytes before truncating external `last_error` values to 500 characters.

## Tests Added or Updated

- `pipeline/tests/test_ingest_extraction.py::test_postgrest_logs_400_body_without_leaking_secrets` — Verifies HTTP 400 logs the `PGRST204` body snippet, includes it in `HTTPError`, preserves `.response`, and never leaks `service_role_key`, `Authorization`, or `apikey`.
- `pipeline/tests/test_ingest_extraction.py::test_step2_schema_error_pgrst204_fails_fast` — Verifies `PGRST204` on `update_creator_video()` stops immediately on `eq.vid-1` without issuing `PATCH` for `eq.vid-2`.
- `pipeline/tests/test_ingest_extraction.py::test_step2_isolates_row_specific_400_and_strips_nul_bytes` — Verifies a non-schema `23514` 400 skips only `vid-bad`, persists `vid-nul-no-tx` and `vid-nul-fail`, and strips `\x00` from `last_error`.

## Local Verification

- Commands run: `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py pipeline/tests/test_apify_waterfall.py -v` → **43 passed in 9.89s** (exit code 0).
- Live DB checks (completed by user prior to fix):
  - All hardening columns (`last_transcript_attempt_at`, `transcript_retry_count`, `supadata_capped`, `retried_count`, `supadata_ok`) confirmed present on live Supabase.
  - All `CHECK` constraints on `public.creator_videos` match migrations verbatim; zero non-internal triggers exist.
  - Row `71621e8f-630b-4e48-9e70-e252caac9492` (`vbdiOaFJqqE`) confirmed at `status = discovered`, `last_error = null`, with `has_cached_transcript = true` (`provider = supreme_coder`).

## Deviations from Assessment

- Assessment initially ranked unapplied migration `20261219233000_transcript_pipeline_hardening.sql` as the #1 hypothesis. Live SQL inspection by the user subsequently confirmed all hardening columns, `CHECK` constraints, and zero triggers are currently present on live Supabase—pointing to a transient `PGRST204` schema-cache miss (or migration applied after `2026-12-20 15:40:55 UTC`). No new SQL migration was needed.
- Added the `Step 3` row-level PostgREST `HTTPError` guard (while keeping `GeminiDailyQuotaExhausted` and schema errors fatal) as noted under the assessment's preferred remediation.

## Follow-ups

- Run `NOTIFY pgrst, 'reload schema';` in Supabase SQL Editor if not already done, then smoke-test with `python pipeline/ingest_apify.py --max-videos 2` before resuming `MAX_VIDEOS="100"`.
- Consider adding a lightweight post-deploy verification step or `/speckit-bug-test slug=postgrest400-error` after the smoke run.
