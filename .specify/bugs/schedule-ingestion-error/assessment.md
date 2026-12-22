# Bug Assessment: Fatal Gemini 503 `Service Unavailable` Aborts Scheduled Ingestion Run

- **Slug**: schedule-ingestion-error
- **Created**: 2026-12-22T23:52:00+08:00
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

User report from scheduled/automated GitHub Actions workflow `.github/workflows/ingest-youtube.yml` (`"Ingest transcripts and extract guidelines"` step):

```text
Run MAX_VIDEOS="100"
2026-12-21 19:46:52,255 WARNING ingest_apify: PostgREST POST video_transcripts failed with ('Connection aborted.', TimeoutError('The write operation timed out')) (attempt 1/3); resetting pool and retrying in 1.11s.
2026-12-21 19:49:14,243 ERROR ingest_apify: Fatal ingestion error: 503 Server Error: Service Unavailable for url: https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent
Traceback (most recent call last):
  File "/home/runner/work/SBLNews/SBLNews/pipeline/ingest_apify.py", line 1404, in main
    summary = run_ingestion(
              ^^^^^^^^^^^^^^
  File "/home/runner/work/SBLNews/SBLNews/pipeline/ingest_apify.py", line 1182, in run_ingestion
    extraction = extract_video_with_gemini(
                 ^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/home/runner/work/SBLNews/SBLNews/pipeline/ingest_apify.py", line 836, in extract_video_with_gemini
    data = _post_gemini_with_retry(session, url, api_key, payload, sleep_fn, active_rng)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/home/runner/work/SBLNews/SBLNews/pipeline/ingest_apify.py", line 800, in _post_gemini_with_retry
    resp.raise_for_status()
  File "/opt/hostedtoolcache/Python/3.12.16/x64/lib/python3.12/site-packages/requests/models.py", line 1167, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 503 Server Error: Service Unavailable for url: https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent
Error: Process completed with exit code 1.
```

## Symptom

During the `"Ingest transcripts and extract guidelines"` step (`python pipeline/ingest_apify.py --max-videos 100`), Step 2 recovered cleanly from a transient Supabase PostgREST socket write timeout (`19:46:52`), but ~2 minutes 22 seconds later (`19:49:14`) Step 3 aborted the entire run with `exit code 1` when Google's Gemini API (`models/gemini-3.5-flash-lite:generateContent`) returned persistent HTTP `503 Service Unavailable` across all 3 short retry attempts (~7–10 seconds total). Expected behavior is that transient Gemini `5xx` capacity spikes are retried over a long enough backoff window to ride out standard `flash-lite` congestion bursts, and if Gemini remains unavailable, the pipeline stops cleanly (preserving cached `status = 'transcribed'` videos for the next run and still recording Step 4 `pipeline_runs` telemetry + Discord summary) rather than crashing mid-batch without telemetry.

## Reproduction

1. Queue multiple `status = 'transcribed'` or `status = 'discovered'` videos in `public.creator_videos` and run `.github/workflows/ingest-youtube.yml` (`python pipeline/ingest_apify.py --max-videos 100`).
2. Step 1/Step 2 populates `extraction_queue` and persists any newly fetched transcripts to `public.video_transcripts` (`status = 'transcribed'`). (In this run, one `POST /rest/v1/video_transcripts` hit a stale socket timeout on attempt 1/3 at `19:46:52`, reset the pool, retried in `1.11s`, and succeeded.)
3. During Step 3 (`extract_video_with_gemini`), `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent` encounters an upstream Gemini capacity spike returning HTTP `503 Service Unavailable` lasting longer than ~8–10 seconds.
4. `_post_gemini_with_retry()` exhausts `MAX_GEMINI_RETRIES = 3` (`~1.5s + ~2.5s + ~4.5s` sleep) and calls `resp.raise_for_status()`, raising `requests.exceptions.HTTPError` out of `run_ingestion()`, skipping Step 4 telemetry/Discord notification, and terminating the workflow with `exit code 1`.

[NEEDS CLARIFICATION: Confirm whether this `19:46–19:49 UTC` run was a delayed daily `cron: "0 10 * * *"` schedule trigger or a `workflow_dispatch` backlog drain, and how many videos remain in `status = 'transcribed'` in `public.creator_videos`.]

## Suspected Code Paths

*(Note: Line numbers below list committed `HEAD` `ece81b6`—which matches the GitHub Actions traceback verbatim—followed by current local working-tree line numbers where uncommitted `postgrest400-error` edits shifted lines.)*

- `.github/workflows/ingest-youtube.yml:62-80` — Defines the `"Ingest transcripts and extract guidelines"` step invoking `python pipeline/ingest_apify.py --max-videos "$MAX_VIDEOS"` with `MAX_VIDEOS="100"`.
- `pipeline/ingest_apify.py:55-58` (`HEAD`) / `:58-61` (working tree) — Defines `MAX_GEMINI_RETRIES = 3` and `_TRANSIENT_GEMINI_STATUSES = {429, 503}` (omitting `500`, `502`, `504` and capping total `503` retry wait to `1 + 2 + 4 + 3*jitter ≈ 7.0–10.0s`).
- `pipeline/ingest_apify.py:770-808` (`HEAD`) / `:830-868` (working tree) — `_post_gemini_with_retry()`:
  - Does not catch `requests.exceptions.Timeout` or `requests.exceptions.ConnectionError` on `session.post(...)`.
  - Logs no retry warnings or redacted response bodies on Gemini errors.
  - At `:795-800` (`HEAD`) / `:855-860` (working tree), converts exhausted `429` retries into `GeminiDailyQuotaExhausted` (clean exit `0`), **but calls `resp.raise_for_status()` on exhausted `503` retries**, raising a fatal `requests.exceptions.HTTPError`.
- `pipeline/ingest_apify.py:811-843` (`HEAD`, call at `:836`) / `:871-903` (working tree, call at `:896`) — `extract_video_with_gemini()` calls `_post_gemini_with_retry()` against `models/gemini-3.5-flash-lite:generateContent`.
- `pipeline/ingest_apify.py:886-907` (`HEAD`) / `:946-967` (working tree) — `generate_embedding_with_gemini()` calls the same `_post_gemini_with_retry()` helper against `models/gemini-embedding-001:embedContent` and shares the identical `503` crash path.
- `pipeline/ingest_apify.py:1172-1327` (`HEAD`, call at `:1182`) / `:1249-1420` (working tree, call at `:1259`) — `run_ingestion()` Step 3 loop:
  - In committed `HEAD`, catches **only** `GeminiDailyQuotaExhausted` (`:1324-1327`), so any `503` `HTTPError` aborts `run_ingestion()` immediately and skips Step 4 (`insert_pipeline_run` + `send_discord_summary`).
  - **Working-tree hazard (`:1405-1420`)**: Uncommitted edits from `postgrest400-error` added a broad `except requests.exceptions.HTTPError:` around the entire Step 3 `try:` block assuming every `HTTPError` comes from PostgREST. Because `_post_gemini_with_retry()` also raises `requests.exceptions.HTTPError`, committing that block as-is would misclassify Gemini `503` (and fatal `401`/`403`/`404` Gemini config errors!) as `"Row-level PostgREST error during extraction..."` and `continue` across all 100 videos.
- `pipeline/ingest_apify.py:325-387` (`HEAD`) / `:385-447` (working tree) — `PostgrestClient._request()`, which emitted the non-fatal `19:46:52 WARNING` when `POST video_transcripts` timed out on attempt 1/3 and recovered on attempt 2/3 after resetting the socket pool.

## Root Cause Hypothesis

**Confidence: High.** Two distinct events appear in the log, only the second of which caused the failure:

1. **The `19:46:52 WARNING` is benign and worked as designed**: A pooled keep-alive connection to Supabase PostgREST timed out while writing a transcript (`POST /rest/v1/video_transcripts`), triggered `PostgrestClient._reset_connection_pool()`, retried after `1.11s` with `Connection: close`, and succeeded.
2. **The `19:49:14 ERROR` is caused by an upstream Google Gemini `503 Service Unavailable` capacity spike combined with an overly short retry window (~7–10s) and asymmetric error handling in `_post_gemini_with_retry()` / `run_ingestion()`**:
   - `gemini-3.5-flash-lite` is a valid, active stable Gemini model, but high-demand `flash-lite` endpoints periodically return `503 Service Unavailable` (`service_unavailable`: *"The service is temporarily overloaded or down"*) during regional/global capacity spikes that commonly last **15–90 seconds**.
   - `_post_gemini_with_retry()` retries `503` only 3 times with `(2**attempt) + jitter` (`~1.5s`, `~2.5s`, `~4.5s`), giving up after **~7–10 seconds total** (by comparison, Google's official `google-genai` Python SDK retries transient `5xx` errors with backoff up to 60 seconds per delay).
   - Unlike exhausted `429` responses—which `_post_gemini_with_retry()` maps to `GeminiDailyQuotaExhausted` so `run_ingestion()` breaks the loop cleanly, records `pipeline_runs` telemetry + Discord summary, and exits `0`—exhausted `503` responses raise raw `requests.exceptions.HTTPError`. In committed `HEAD`, that uncaught exception aborts the batch, skips Step 4 telemetry/Discord reporting, and exits `1` (even though all transcripts fetched in Step 2 are already safely cached in `public.video_transcripts` with `status = 'transcribed'` for the next run).

## Proposed Remediation

**Preferred**:
1. **Harden `_post_gemini_with_retry()` backoff, transient coverage, and diagnostics**:
   - Expand `_TRANSIENT_GEMINI_STATUSES` to `{408, 429, 500, 502, 503, 504}` and also retry transient `requests.exceptions.Timeout` / `requests.exceptions.ConnectionError` (closing/resetting the session pool on connection errors).
   - Increase transient retry endurance (e.g., `MAX_GEMINI_RETRIES = 5` with capped exponential backoff `min(60.0, 2 ** (attempt + 1)) + rng.uniform(0.0, 2.0)` → `~2s, 4s, 8s, 16s, 32s`, ~65s total window, honoring `Retry-After` when present) so typical 15–60s Gemini `503` spikes recover inline without dropping the video.
   - Log a `WARNING` on each Gemini retry attempt (status code/exception, model endpoint, attempt `k/N`, backoff seconds) and include a truncated, header-free response body snippet on final failure (never logging `x-goog-api-key` or request headers).
2. **Add clean early-stop circuit-breaking for sustained Gemini unavailability (`GeminiTransientUnavailableError`)**:
   - Define a dedicated `GeminiTransientUnavailableError(RuntimeError)` raised by `_post_gemini_with_retry()` when transient `5xx` (`500`/`502`/`503`/`504`/`408`) or network timeout/connection errors persist after all retries.
   - In `run_ingestion()` Step 3, catch `GeminiTransientUnavailableError` cleanly (breaking immediately—or after 2 consecutive video failures—mirroring `GeminiDailyQuotaExhausted`): leave remaining queued videos at `status = 'transcribed'` (so the next run drains them from `public.video_transcripts` without re-calling Apify/Supadata), execute Step 4 (`pg.insert_pipeline_run(summary)` + `send_discord_summary(..., gemini_unavailable=True)`), and return exit code `0` (or configurable exit behavior).
3. **Separate Gemini `HTTPError`s from PostgREST `HTTPError`s in Step 3**:
   - Tighten the local uncommitted `except requests.exceptions.HTTPError:` guard in Step 3 (`pipeline/ingest_apify.py:1405-1420`) so it applies **only** to PostgREST responses (or wrap PostgREST writes separately from Gemini calls). Non-transient Gemini auth/config `4xx` errors (`401`, `403`, `404`, billing `402`) must fail fast (`exit 1`), while row-specific Gemini `400` / malformed JSON errors can skip the offending row with an accurate Gemini log message instead of looping 100 times under a `"Row-level PostgREST error"` log.

**Alternatives**:
- **Fallback extraction model on persistent `503`**: When `gemini-3.5-flash-lite` exhausts `503` retries in `extract_video_with_gemini()`, automatically fall back to a stable sibling Flash model (e.g., `gemini-3.6-flash` or `gemini-3.8-flash` via optional `GEMINI_FALLBACK_MODEL`). *Trade-off*: Higher completion rate during model-specific `flash-lite` overload, at slightly higher per-token cost and minor synthesis variance (note: `temperature` is ignored on Gemini 3.6+).
- **Off-minute cron jitter in `.github/workflows/ingest-youtube.yml`**: Move `cron: "0 10 * * *"` off the top of the hour (e.g., `"17 10 * * *"`) to avoid synchronized top-of-hour CI traffic spikes. *Trade-off*: Easy supplementary mitigation, but cannot prevent `503` crashes on its own.
- **Record Step 4 telemetry then still exit `1` on sustained `503`**: Always write `pipeline_runs` + Discord alert on `GeminiTransientUnavailableError`, then exit `1` so GitHub Actions sends failure notifications. *Trade-off*: Surfaces outage emails in GitHub Actions, but produces red CI builds on transient external Google capacity blips even though cached `transcribed` rows auto-resume next run.

**Files likely to change**:
- `pipeline/ingest_apify.py`
- `pipeline/tests/test_ingest_extraction.py`
- `.github/workflows/ingest-youtube.yml` *(optional, if off-minute cron schedule jitter is desired)*

**Tests to add or update**:
- `pipeline/tests/test_ingest_extraction.py`: Verify `_post_gemini_with_retry()` retries `500`/`502`/`503`/`504` and `Timeout`/`ConnectionError` with capped exponential backoff, logs retry warnings without leaking `x-goog-api-key`, and raises `GeminiTransientUnavailableError` when retries are exhausted.
- `pipeline/tests/test_ingest_extraction.py`: Verify `run_ingestion()` (and `main()`) stops cleanly on `GeminiTransientUnavailableError` during `extract_video_with_gemini()` or `generate_embedding_with_gemini()`, preserves previously extracted videos and remaining `transcribed` rows, records `pipeline_runs`, posts an accurate Discord summary notice, and does not grind through all remaining queued videos.
- `pipeline/tests/test_ingest_extraction.py`: Verify fatal Gemini `401`/`403`/`404` `HTTPError` fails fast (`exit 1`) rather than being caught by Step 3's PostgREST row-level `HTTPError` handler.

## Risks & Considerations

- **GitHub Actions job runtime budget**: With `MAX_VIDEOS="100"`, widening per-call backoff to ~60–65s could add ~1 minute if a transient spike hits once, which is well within GitHub Actions' default 6-hour timeout—*provided* Step 3 circuit-breaks after retry exhaustion instead of retrying 65s × 100 videos (~108 minutes).
- **No lost Apify/Supadata credits from this failure**: Because Step 2 upserts `public.video_transcripts` and sets `creator_videos.status = 'transcribed'` *before* Step 3 begins, every video transcribed prior to `19:49:14` is already cached in Supabase and will be drained first in Step 1 of the next run with zero Apify/Supadata calls.
- **Unrecorded partial-run mutations**: Any videos that *did* finish extraction during the ~2m 22s between Step 2 and `19:49:14` were persisted to `creator_videos` (`pending` / `skipped_irrelevant`), `studies`, `guideline_diffs`, and `consensus_drift_alerts`, even though no `pipeline_runs` row was written for that aborted run.
- **Secret redaction**: Gemini requests pass `x-goog-api-key` via HTTP headers; retry/error logs must log only status code, model path/URL, and truncated `resp.text`, never request headers.

## Open Questions

- [NEEDS CLARIFICATION: Should sustained Gemini `5xx` unavailability after extended retries exit `0` with a Discord warning (matching `GeminiDailyQuotaExhausted`, since remaining `transcribed` videos auto-resume on the next scheduled run) or record Step 4 telemetry + Discord alert and still exit `1` so GitHub Actions marks the run failed?]
- [NEEDS CLARIFICATION: Would you also like an automatic fallback from `gemini-3.5-flash-lite` to `gemini-3.6-flash` (or `gemini-3.8-flash`) when `503` retries are exhausted before circuit-breaking the batch?]
