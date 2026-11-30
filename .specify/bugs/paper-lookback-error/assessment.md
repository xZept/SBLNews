# Bug Assessment: Historical Backfill and Lookback Fail to Ingest Papers Older Than 2026

- **Slug**: paper-lookback-error
- **Created**: 2026-11-30
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> "I cannot ingest papers older than year 2026 even if  github workflow was run with correct parameterss"

## Symptom

When running the GitHub Actions workflow (`Daily Literature Ingestion`) via `workflow_dispatch` with historical parameters (e.g., `lookback_days=3650`, `max_papers=150`, or explicit `start_date`/`end_date` before 2026), the ingestion pipeline fails to fetch and store papers older than 2026. Instead, PubMed searches either reject the date filter (when `end_date` is omitted) or return only the newest 2026 papers, OpenAlex only fetches a single page sorted newest-first (`publication_date:desc`) before deduplicating against already-stored 2026 records, and PubMed articles bearing `<MedlineDate>` instead of `<Year>` fall back to `today.year` (2026).

## Reproduction

1. Trigger `.github/workflows/daily-ingestion.yml` via `workflow_dispatch` with `lookback_days: "3650"` and `max_papers: "150"` (leaving `end_date` empty), OR with `start_date: "2020-01-01"` and `end_date: ""` (or `end_date: "2025-12-31"`).
2. In `pipeline/src/fetchers/pubmed.py`, `esearch.fcgi` is queried with `datetype="pdat"` and `mindate=since`, but `maxdate` is only set if `end_date` was explicitly provided. Per NCBI E-utilities rules, `esearch` requires **both** `mindate` and `maxdate` whenever a date range filter is used; omitting `maxdate` causes PubMed to ignore `mindate` (or return an error/default sort of most recent 2026 items).
3. In `pipeline/src/cli.py`, `per_source_limit = max(1, max_papers // 3 + 2)` caps the single API request per source prior to database deduplication (`deduplicate_records` is called *after* fetching). Because both PubMed (default sort by newest UID/date) and OpenAlex (`sort: "publication_date:desc"`) return the newest records in the range first, any date range whose upper bound is in 2026 (such as using `lookback_days` without `end_date`) fills the single-page `per_source_limit` buffer exclusively with 2026 papers—many of which are then dropped as duplicates of already-ingested 2026 studies.
4. For PubMed articles that specify publication dates using `<MedlineDate>` (common in older print issues, e.g., `<MedlineDate>2023 Jan-Feb</MedlineDate>`) or `<ArticleDate>` without `<JournalIssue><PubDate><Year>`, `_parse_pub_date()` in `pipeline/src/fetchers/pubmed.py` finds `year_el = None` and silently defaults `year = today.year` (`2026`), mislabeling older papers as 2026.

## Suspected Code Paths

- `pipeline/src/fetchers/pubmed.py:121-153` — `fetch_pubmed_records()` sets `mindate=since` on `esearch.fcgi` with `datetype="pdat"`, but only sets `maxdate` when `end_date` is truthy (`if until: esearch_params["maxdate"] = until`). NCBI E-utilities `esearch` requires **both** `mindate` and `maxdate` to apply a date range filter; without `maxdate`, the `mindate` parameter is ignored by NCBI ESearch and only the latest (2026) records are returned.
- `pipeline/src/fetchers/pubmed.py:26-49` — `_parse_pub_date()` only looks up `.//JournalIssue/PubDate/Year` and falls back to `today.year` (`2026`) whenever `<Year>` is absent (e.g., when PubMed XML uses `<MedlineDate>` or `<ArticleDate>/Year`), stamping older papers with `publication_year=2026`.
- `pipeline/src/fetchers/openalex.py:29-48` — `fetch_openalex_records()` queries a single page (`per-page: max_papers`) sorted strictly by `publication_date:desc`. When `lookback_days` is used (no `end_date`), the top `per_source_limit` results are all from 2026. Furthermore, lines 63–70 fall back to `datetime.now(timezone.utc).date()` (2026) if `publication_date` fails parsing.
- `pipeline/src/cli.py:31-78` — `run_ingest()` computes `per_source_limit = max(1, max_papers // 3 + 2)`, fetches only a single batch of `per_source_limit` from each source *before* checking `existing_dois` / `existing_pmids` / `existing_oa`, and always includes the RSS fetcher (which only contains current 2026 feed items) whenever `end_date` is omitted.
- `.github/workflows/daily-ingestion.yml:55-62` — Passes `--lookback-days`, `--max-papers`, and optional `--start-date` / `--end-date` to `python -m src.cli ingest`, which exposes the flaws above when users run the workflow with large `lookback_days` or historical ranges.

## Root Cause Hypothesis

**Confidence: High.** There are three compounding defects in `pipeline/src/` that prevent historical papers (< 2026) from being ingested even when the GitHub workflow is dispatched with valid parameters:
1. **Missing default `maxdate` in PubMed ESearch (`pipeline/src/fetchers/pubmed.py:128, 144-148`)**: NCBI's ESearch API explicitly requires *both* `mindate` and `maxdate` when `datetype` is specified. When a user runs the workflow with a large `lookback_days` (or `start_date` without `end_date`), `maxdate` is omitted, causing PubMed to ignore `mindate` and return the newest 2026 publications.
2. **Newest-first single-page truncation before deduplication (`pipeline/src/cli.py:31, 73-78` & `pipeline/src/fetchers/openalex.py:44-45`)**: Both PubMed and OpenAlex fetch only `per_source_limit = max_papers // 3 + 2` items sorted newest-first (`2026` downwards) *before* deduplicating against already-stored identifiers in Supabase. When looking back from today (2026) via `lookback_days`, the small `per_source_limit` window is 100% saturated by 2026 papers (and already-ingested 2026 papers eat up the quota before `deduplicate_records` filters them out), so the fetchers never reach 2025 or earlier.
3. **PubMed XML date parsing fallback to `today.year` (2026) (`pipeline/src/fetchers/pubmed.py:26-35`)**: `_parse_pub_date()` only checks `.//JournalIssue/PubDate/Year`. Many older PubMed records store their year inside `<JournalIssue><PubDate><MedlineDate>` (e.g., `2022 Nov-Dec`) or `<ArticleDate><Year>`. When `<Year>` is missing, `_parse_pub_date()` defaults to `today.year` (2026), causing even successfully fetched older papers to be recorded with `publication_year = 2026`.

## Proposed Remediation

**Preferred**:
1. **Always supply `maxdate` to PubMed `esearch.fcgi`**: In `pipeline/src/fetchers/pubmed.py`, default `until` to `datetime.now(timezone.utc).date().strftime("%Y/%m/%d")` when `end_date` is not provided, and always pass `maxdate=until` alongside `mindate=since` and `datetype="pdat"`.
2. **Parse `<MedlineDate>` and `<ArticleDate>` in `_parse_pub_date()`**: In `pipeline/src/fetchers/pubmed.py`, if `.//JournalIssue/PubDate/Year` is missing, extract a 4-digit year (`\b(19\d\d|20\d\d)\b`) from `.//JournalIssue/PubDate/MedlineDate` or fall back to `.//Article/ArticleDate/Year` before falling back to `today.year`.
3. **Support pagination / over-fetching past existing records and historical date-windowing**:
   - Pass `existing_dois`, `existing_pmids`, and `existing_openalex_ids` (or paginate in the fetchers / increase fetch multiplier when `lookback_days > 30` or `start_date` is set) so already-ingested 2026 papers do not consume the `per_source_limit` quota before older papers are reached.
   - Skip `fetch_rss_records()` not only when `end_date` is set, but also when `start_date` is set or when backfilling historical ranges where RSS feeds (which only hold the latest ~20 issue items) are irrelevant, and divide `per_source_limit` across active fetchers (`max_papers // 2 + 2` when RSS is skipped).
   - For historical backfills (e.g., when `start_date` is provided or `lookback_days` spans multiple years without `end_date`), allow sorting or paginating across the date range (or support `sort="relevance"` / ascending / paged windows) so results are not exclusively pinned to the top `per_source_limit` days of 2026.

**Alternatives** (optional):
- **Chunked date-window iteration in `run_ingest()`**: When `since` to `until` spans more than e.g. 90 days, split the date range into smaller chronological or reverse-chronological sub-windows and fetch across windows until `max_papers` *new* (unseen) records are collected. Trade-off: Slightly more API requests during large `lookback_days` runs, but guarantees uniform historical coverage across years even when `end_date` is not specified.

**Files likely to change**:
- `pipeline/src/fetchers/pubmed.py`
- `pipeline/src/fetchers/openalex.py`
- `pipeline/src/cli.py`
- `pipeline/tests/test_pubmed_fetcher.py`

**Tests to add or update**:
- Unit test in `pipeline/tests/test_pubmed_fetcher.py` verifying that `esearch.fcgi` always receives both `mindate` and `maxdate` (both when `start_date`/`end_date` are provided and when only `lookback_days` is used).
- Unit test in `pipeline/tests/test_pubmed_fetcher.py` verifying that `_parse_pub_date()` extracts the correct historical year from `<MedlineDate>` and `<ArticleDate><Year>` rather than defaulting to `2026`.
- Unit test for `run_ingest()` / fetchers verifying that historical backfill parameters (`start_date`/`end_date` or large `lookback_days`) return and retain pre-2026 papers even when 2026 papers already exist in the store.

## Risks & Considerations

- **NCBI and OpenAlex Rate Limits**: If pagination or multi-window fetching is introduced to skip already-ingested 2026 records during a large lookback, ensure `rate_limit_delay` (`0.11s` with key / `0.35s` without key) and a reasonable maximum page cap are enforced so GitHub Actions runs do not hit HTTP 429 or time out.
- **Backward Compatibility with Daily Cron**: The default daily cron (`lookback_days=3`, `max_papers=25`, no `start_date`/`end_date`) must continue to fetch the newest papers over the last 3 days with minimal API calls.

## Open Questions

- None — the code paths in `pipeline/src/fetchers/pubmed.py`, `pipeline/src/fetchers/openalex.py`, and `pipeline/src/cli.py` directly explain the behavior.
