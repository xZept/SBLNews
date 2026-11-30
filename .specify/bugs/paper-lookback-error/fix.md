# Bug Fix: Historical Backfill and Lookback Fail to Ingest Papers Older Than 2026

- **Slug**: paper-lookback-error
- **Fixed**: 2026-11-30
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Fixed three compounding issues preventing historical papers (< 2026) from being ingested: PubMed `esearch.fcgi` now always receives `maxdate` alongside `mindate`, `_parse_pub_date()` parses `<MedlineDate>` and `<ArticleDate>` before falling back to `today.year`, and `run_ingest()` loads existing identifiers from Supabase upfront so both PubMed and OpenAlex paginate past already-ingested 2026 records (while skipping RSS during historical backfills).

## Changes

| File | Change | Notes |
|------|--------|-------|
| `pipeline/src/fetchers/pubmed.py` | modified | Always set `maxdate` on `esearch.fcgi`; parse `<MedlineDate>` and `<ArticleDate>` in `_parse_pub_date()`; support `exclude_pmids`/`exclude_dois` with `retstart` pagination |
| `pipeline/src/fetchers/openalex.py` | modified | Support `exclude_ids`/`exclude_dois` with `page` pagination; fall back to `work["publication_year"]` before `today` |
| `pipeline/src/cli.py` | modified | Fetch existing identifiers from `SupabaseStore` before calling fetchers; skip RSS when `start_date`, `end_date`, or `lookback_days > 30` is used |
| `pipeline/tests/test_pubmed_fetcher.py` | modified | Added tests for `mindate`/`maxdate`, `<MedlineDate>`/`<ArticleDate>` parsing, and `retstart` pagination |
| `pipeline/tests/test_historical_lookback.py` | added | Added tests for OpenAlex pagination past excluded IDs and `run_ingest()` historical backfill behavior |

## Diff Highlights (optional)

```python
# pipeline/src/fetchers/pubmed.py
until = (
    end_date.replace("-", "/")
    if end_date
    else datetime.now(timezone.utc).date().strftime("%Y/%m/%d")
)
```

```python
# pipeline/src/cli.py
is_historical_backfill = bool(start_date or end_date or lookback_days > 30)
active_sources = 2 if is_historical_backfill else 3
per_source_limit = max(1, max_papers // active_sources + 2)
```

## Tests Added or Updated

- `pipeline/tests/test_pubmed_fetcher.py::test_fetch_pubmed_records_always_sends_mindate_and_maxdate` — pins down that `esearch.fcgi` always receives both `mindate` and `maxdate` with and without `end_date`.
- `pipeline/tests/test_pubmed_fetcher.py::test_parse_pub_date_supports_medlinedate_and_articledate` — pins down historical year extraction from `<MedlineDate>` and `<ArticleDate>` instead of defaulting to `2026`.
- `pipeline/tests/test_pubmed_fetcher.py::test_fetch_pubmed_records_paginates_past_excluded_pmids` — pins down `retstart` pagination past already-ingested PMIDs.
- `pipeline/tests/test_historical_lookback.py::test_openalex_paginates_past_excluded_ids_and_retains_pre_2026` — pins down OpenAlex pagination past excluded IDs and pre-2026 year retention.
- `pipeline/tests/test_historical_lookback.py::test_run_ingest_skips_rss_and_passes_existing_ids_for_historical_backfill` — pins down skipping RSS and passing existing Supabase identifiers during historical backfills.

## Local Verification

- Commands run: `cd pipeline; .venv\Scripts\python.exe -m pytest -v` → 23 passed in 1.12s.
- Manual checks: None (all API and Supabase interactions exercised via unit mocks).

## Deviations from Assessment

- Added a new test file `pipeline/tests/test_historical_lookback.py` (in addition to updating `pipeline/tests/test_pubmed_fetcher.py`) to keep OpenAlex and `run_ingest()` historical backfill tests organized separately from PubMed unit tests.

## Follow-ups

- Re-run the `Daily Literature Ingestion` GitHub Actions workflow with `start_date`/`end_date` (e.g., `2020-01-01` to `2025-12-31`) or large `lookback_days` to verify live ingestion of pre-2026 papers.
