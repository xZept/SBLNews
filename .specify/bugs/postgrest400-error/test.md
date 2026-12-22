# Bug Verification: PostgREST 400 Error Logging, Sanitization & Row Isolation

- **Slug**: postgrest400-error
- **Tested**: 2026-12-21T21:39:00+08:00
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All 95 deterministic unit and regression tests in `pipeline/tests/` pass, confirming that PostgREST 4xx error bodies are logged without leaking secrets, `PGRST204` schema errors fail fast, row-specific 400 errors are isolated, and NUL bytes (`\x00`) are stripped from `last_error`. Result is marked `partial` strictly because a live end-to-end smoke run (`--max-videos 2`) against production Supabase/Apify/Gemini was skipped to avoid external API spend and live DB mutations.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (automated equivalent) | `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py -k "400 or pgrst204 or nul" -v` | pass | Simulated `PGRST204` on `update_creator_video()`, row-specific `23514` 400, and `\x00` in `last_error`. |
| New / updated tests | `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py pipeline/tests/test_apify_waterfall.py -v` | pass | 43 passed (from fix run). |
| Regression suite | `.\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/ -v` | pass | **95 passed in 10.81s** (exit code 0). |
| Live DB schema check | Read-only SQL run by user in Supabase SQL Editor | pass | All hardening columns, exact `CHECK` constraints, and zero non-internal triggers confirmed present; `vbdiOaFJqqE` confirmed cached (`has_cached_transcript = true`). |
| Live smoke test | `python pipeline/ingest_apify.py --max-videos 2` | skipped | Skipped to avoid live Apify/Gemini quota spend and DB mutation without explicit user consent. |
| Lint / type-check | Not configured in this check run | skipped | No live network calls performed. |

## Output Excerpts

```text
============================= 95 passed in 10.81s =============================
```

Key verified tests:
- `pipeline\tests\test_ingest_extraction.py::test_postgrest_logs_400_body_without_leaking_secrets PASSED`
- `pipeline\tests\test_ingest_extraction.py::test_step2_schema_error_pgrst204_fails_fast PASSED`
- `pipeline\tests\test_ingest_extraction.py::test_step2_isolates_row_specific_400_and_strips_nul_bytes PASSED`

## Residual Risks

- A live end-to-end smoke test (`--max-videos 2`) against production Supabase has not yet been executed post-fix.
- If the `2026-12-20 15:40:55 UTC` error was caused by a stale PostgREST schema cache (`PGRST204`), running `NOTIFY pgrst, 'reload schema';` in Supabase SQL Editor ensures the live cache is fresh before resuming `MAX_VIDEOS="100"`.

## Recommendation

Ready for a safe live smoke test: run `NOTIFY pgrst, 'reload schema';` in Supabase SQL Editor (if not already done), execute `python pipeline/ingest_apify.py --max-videos 2` (or GitHub Actions `workflow_dispatch` with `max_videos=2`), verify exit code `0` and a new `pipeline_runs` row, then close the bug and resume `MAX_VIDEOS="100"`.
