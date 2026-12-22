# Bug Verification: Harden Gemini Transient Retries, Circuit-Break on Sustained 5xx, and Separate Step 3 Errors

- **Slug**: schedule-ingestion-error
- **Tested**: 2026-12-23T00:05:00+08:00
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All local unit, regression, and syntax checks pass (`106 passed`, `py_compile OK`), including deterministic reproductions of sustained Gemini `503` in both `extract` and `embed` stages, `408`/`500`/`502`/`503`/`504` + network error retries with `Retry-After`, secret-free logging, and fail-fast Gemini `401`/`403`/`404` handling. Marked `partial` strictly because the live scheduled GitHub Actions run against Google's Gemini API and Supabase cannot be deterministically reproduced locally (upstream `503` cannot be forced on demand) and the changes have not yet been committed/pushed to trigger the live workflow.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (simulated post-fix) | `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests -q` (includes `test_run_ingestion_circuit_breaks_cleanly_on_gemini_503[extract|embed]`) | pass | Sustained `503` retries 5 times with capped backoff, circuit-breaks Step 3 cleanly on `vid-1`, writes `pipeline_runs`, sends Discord notice, and returns `exit code 0`. |
| Reproduction (live GitHub Actions) | Live `.github/workflows/ingest-youtube.yml` run with `MAX_VIDEOS="100"` | skipped | Network-dependent / external upstream Google `503` cannot be forced on demand; fix is not yet committed/pushed to remote. |
| New / updated tests | `test_gemini_retry_handles_transient_statuses_and_raises_unavailable`, `test_gemini_retry_handles_network_errors_and_retry_after`, `test_run_ingestion_circuit_breaks_cleanly_on_gemini_503`, `test_gemini_fatal_4xx_fails_fast_and_is_not_swallowed_as_postgrest_error`, `test_429_503_backoff_and_clean_daily_quota_exit` (within full `pytest pipeline/tests -q`) | pass | All 11 new test cases and updated `test_429_503_backoff_and_clean_daily_quota_exit` pass. |
| Regression suite | `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests -q` | pass | Full pipeline suite: `106 passed in 154.65s (0:02:34)` across all 8 test modules. |
| Syntax check | `.\pipeline\.venv\Scripts\python.exe -m py_compile pipeline/ingest_apify.py pipeline/tests/test_ingest_extraction.py` | pass | `py_compile OK` (exit code `0`). |
| Lint / type-check | *(none configured in `pipeline/pyproject.toml`)* | not-run | No linter or type-checker (`ruff`/`mypy`/`pyright`) configured for `pipeline/`. |

## Output Excerpts

```text
py_compile OK
........................................................................ [ 67%]
..................................                                       [100%]
106 passed in 154.65s (0:02:34)
```

## Residual Risks

- Uncommitted changes in `pipeline/ingest_apify.py` and `pipeline/tests/test_ingest_extraction.py` (containing both `postgrest400-error` and `schedule-ingestion-error` fixes) must be committed and pushed before the next scheduled GitHub Actions run picks them up.
- Prolonged model-specific `gemini-3.5-flash-lite` outages will still pause extraction early (preserving cached `status = 'transcribed'` rows cleanly with `exit 0` and Discord warning) unless an optional fallback model (e.g., `gemini-3.6-flash` / `gemini-3.8-flash`) is added later.
- In `pipeline/ingest_apify.py`, if a run stops cleanly with `exit 0` on sustained Gemini `5xx`, operators must watch the Discord telemetry embed rather than relying on GitHub Actions failure emails.

## Recommendation

Hold final closure until the changes are committed/pushed and one live GitHub Actions `workflow_dispatch` smoke run (e.g., `max_videos=2` or `max_videos=5`) succeeds cleanly in production—draining cached `status = 'transcribed'` rows without crashing and posting the `pipeline_runs` / Discord summary. Once that smoke run is green, close the bug.
