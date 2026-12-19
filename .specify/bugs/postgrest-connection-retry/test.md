# Bug Verification: Retry and Socket Reset on PostgrestClient Transient Failures

- **Slug**: postgrest-connection-retry
- **Tested**: 2026-12-20
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All unit tests and the full `pipeline/tests` regression suite (90 tests) pass, confirming that `PostgrestClient` resets pooled connections and retries `ConnectionError` (including `TimeoutError('The write operation timed out')`), `Timeout`, and HTTP `502`/`503`/`504` with backoff. A live 50-video Apify waterfall reproduction against production Supabase was skipped as network-dependent/expensive, so live end-to-end verification remains pending.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix, live) | Live 50-video `pipeline/ingest_apify.py` run against Supabase/Apify | skipped | Network-dependent and consumes Apify/Gemini quota; not run without explicit consent. |
| New / updated tests | `& pipeline\.venv\Scripts\python.exe -m pytest pipeline\tests\test_ingest_extraction.py -v` | pass | 21 passed (including 12 new retry/pool-reset/exhaustion/timeout test cases) in 9.62s (captured in `fix.md`). |
| Regression suite | `& pipeline\.venv\Scripts\python.exe -m pytest pipeline\tests -q` | pass | 90 passed in 8.92s (exit code 0). |
| Lint / type-check | Not run | skipped | No separate linter/type-checker configured or invoked in this verification pass. |

## Output Excerpts

```text
........................................................................ [ 80%]
..................                                                       [100%]
90 passed in 8.92s
```

## Residual Risks

- Live idle-socket drop behavior behind Supabase's production edge proxy after a multi-minute 50-video Apify waterfall has not yet been exercised end-to-end.
- `session.close()` closes the shared `requests.Session` connection pool used by both `PostgrestClient` and other callers in `run_ingestion()`; safe in the current single-threaded flow, as `requests` lazily reopens connections on the next request.

## Recommendation

Hold — automated unit and regression tests confirm the retry and socket-reset behavior cleanly, but live reproduction after a long waterfall run was skipped. Confirm on the next scheduled or manual 50-video `ingest_apify.py` run that no unhandled `ConnectionError` aborts `upsert_video_transcript`, then close the bug.
