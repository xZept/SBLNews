# Bug Verification: Historical Backfill and Lookback Fail to Ingest Papers Older Than 2026

- **Slug**: paper-lookback-error
- **Tested**: 2026-11-30
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All 23 unit and regression tests in `pipeline/tests/` pass, confirming that PubMed `esearch.fcgi` always receives both `mindate` and `maxdate`, `<MedlineDate>`/`<ArticleDate>` years are parsed accurately, and `run_ingest()`/fetchers paginate past already-ingested 2026 records. Live end-to-end reproduction via GitHub Actions against NCBI PubMed, OpenAlex, and Supabase was not executed locally, so the result is marked `partial` pending a live workflow run.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Live `Daily Literature Ingestion` GitHub Actions `workflow_dispatch` | skipped | Network/secret-dependent (requires Supabase, Gemini, NCBI, OpenAlex); covered via mocked unit tests instead |
| New / updated tests | `cd pipeline; .venv\Scripts\python.exe -m pytest tests/test_pubmed_fetcher.py tests/test_historical_lookback.py -v` | pass | 5 new tests covering `mindate`/`maxdate`, `<MedlineDate>`/`<ArticleDate>`, pagination past excluded IDs, and `run_ingest()` historical backfill |
| Regression suite | `cd pipeline; .venv\Scripts\python.exe -m pytest -v` | pass | 23 passed in 0.90s |
| Lint / type-check | N/A | skipped | No separate linter/type-check configured in `pipeline` |

## Output Excerpts

```text
============================= 23 passed in 0.90s ==============================
```

## Residual Risks

- Live NCBI E-utilities and OpenAlex API responses were mocked in unit tests; a live `workflow_dispatch` run in GitHub Actions with `start_date`/`end_date` (e.g. `2020-01-01` to `2025-12-31`) is still needed to confirm end-to-end ingestion into Supabase.

## Recommendation

Hold — all automated unit and regression checks pass, but live reproduction via GitHub Actions `workflow_dispatch` was not run in this environment. Trigger `.github/workflows/daily-ingestion.yml` with historical parameters to confirm end-to-end before closing.
