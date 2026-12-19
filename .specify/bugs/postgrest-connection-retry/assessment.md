# Bug Assessment: Missing Retry and Socket Reset on PostgrestClient Transient Failures

- **Slug**: postgrest-connection-retry
- **Created**: 2026-12-20
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> In pipeline/ingest_apify.py, PostgrestClient.upsert_video_transcript failed with requests.exceptions.ConnectionError: ('Connection aborted.', TimeoutError('The write operation timed out')) after a long 50-video Apify waterfall run because the idle keep-alive TLS socket to Supabase was dropped and PostgrestClient has no retry/socket-reset handling on ConnectionError, Timeout, or transient 502/503/504 responses.

## Symptom

After a long Apify/Supadata transcript waterfall run (e.g., 50 videos), `PostgrestClient.upsert_video_transcript` fails with `requests.exceptions.ConnectionError: ('Connection aborted.', TimeoutError('The write operation timed out'))`, crashing the entire `ingest_apify.py` run and discarding all remaining in-memory transcripts fetched during that batch. Expected behavior is for `PostgrestClient` to reset the stale connection/socket and retry transient transport errors (`ConnectionError`, `Timeout`) and transient HTTP gateway errors (`502`, `503`, `504`) with backoff before failing.

## Reproduction

1. Run `pipeline/ingest_apify.py` against Supabase with a batch large enough (e.g., `--max-videos 50`) that `fetch_transcripts_waterfall(...)` takes longer than the Supabase/edge idle keep-alive timeout.
2. Observe that `PostgrestClient` opens a pooled keep-alive TLS connection to `<SUPABASE_URL>/rest/v1` during Step 1 / Step 2 dequeue calls (`fetch_creators`, `fetch_guidelines`, `fetch_transcribed_videos`, `fetch_discovered_videos`, `fetch_retryable_failed_videos`).
3. While `fetch_transcripts_waterfall(...)` executes, the pooled Supabase TLS socket remains idle and is dropped/half-closed by the remote edge.
4. When the waterfall finishes and Step 2 begins persisting transcripts via `pg.upsert_video_transcript(video.id, transcript)`, `self.session.post(...)` attempts to write the transcript JSON body over the stale keep-alive socket and raises `requests.exceptions.ConnectionError: ('Connection aborted.', TimeoutError('The write operation timed out'))`, terminating `run_ingestion()`.

## Suspected Code Paths

- `pipeline/ingest_apify.py:291-545` — `PostgrestClient` issues raw `self.session.get/post/patch/head(...)` calls followed immediately by `resp.raise_for_status()` in all 13 methods (`fetch_creators`, `fetch_transcribed_videos`, `fetch_discovered_videos`, `fetch_retryable_failed_videos`, `fetch_cached_transcripts`, `upsert_video_transcript`, `update_creator_video`, `fetch_guidelines`, `upsert_guideline_diffs`, `upsert_study_for_review`, `upsert_consensus_drift_alerts`, `count_remaining_discovered`, `insert_pipeline_run`), with no retry loop, no backoff, and no stale-socket/pool reset.
- `pipeline/ingest_apify.py:429-445` — `PostgrestClient.upsert_video_transcript` posts the full normalized `segments` JSON payload over the reused `requests.Session` without retry or connection reset; large write payloads are especially prone to write timeouts on half-closed TLS sockets.
- `pipeline/ingest_apify.py:995-997` — `run_ingestion()` constructs a single `requests.Session` (`active_session`) shared across `PostgrestClient`, `fetch_transcripts_waterfall`, Gemini calls, and Discord, keeping Supabase pool connections open across long-running external phases.
- `pipeline/ingest_apify.py:1054-1105` — Long-running `fetch_transcripts_waterfall(...)` executes between Supabase dequeue queries and the `pg.upsert_video_transcript` / `pg.update_creator_video` persistence loop, creating a multi-minute idle window for the pooled Supabase TLS socket.
- `pipeline/ingest_apify.py:1108-1242` — Paced Gemini extraction and embedding loop (6–8s inter-call sleep plus model latency/retries) creates additional idle windows between Supabase writes (`update_creator_video`, `upsert_guideline_diffs`, `upsert_study_for_review`, `upsert_consensus_drift_alerts`, `count_remaining_discovered`, `insert_pipeline_run`).

## Root Cause Hypothesis

`PostgrestClient` reuses a `requests.Session` whose underlying `urllib3` HTTPS connection pool retains keep-alive TLS sockets to Supabase across multi-minute gaps (most notably the 50-video Apify/Supadata waterfall in Step 2, and secondarily paced Gemini calls in Step 3). When Supabase or its edge proxy silently drops an idle keep-alive socket, `urllib3` reuses the stale socket on the next `POST` (`upsert_video_transcript`), causing a TLS write timeout surfaced as `requests.exceptions.ConnectionError`. Because `PostgrestClient` has no centralized request wrapper to reset the connection pool and retry on `ConnectionError`, `Timeout`, or transient `502`/`503`/`504` HTTP responses, any single dropped socket or gateway blip aborts the entire ingestion run. Confidence: **high**.

## Proposed Remediation

**Preferred**: Add a centralized `_request(self, method: str, path: str, *, params=None, prefer=None, json_body=None)` helper on `PostgrestClient` and route all 13 `PostgrestClient` methods through it. Configure `PostgrestClient.__init__` with optional `sleep_fn: Callable[[float], None] = time.sleep`, `rng: random.Random | None = None`, and `max_retries: int = DEFAULT_POSTGREST_RETRIES` (e.g., 3), and pass `sleep_fn=sleep_fn, rng=active_rng` from `run_ingestion()`. Inside `_request`:
- Dispatch via `getattr(self.session, method.lower())(...)` so existing test doubles (`FakeSession`, which implements `get`/`post`/`patch`/`head`) remain fully compatible.
- Catch `(requests.exceptions.ConnectionError, requests.exceptions.Timeout)` and inspect HTTP responses for transient status codes `{502, 503, 504}`.
- On a retryable failure (while `attempt < self.max_retries`), reset pooled connections before retrying (calling `self.session.close()` if available on `self.session` to drop stale keep-alive sockets in `urllib3`'s pool, and/or sending `"Connection": "close"` on retry attempts), log a warning with method, path, attempt count, and error/status, and sleep with exponential backoff + jitter (matching `_post_gemini_with_retry`'s pattern).
- On non-retryable `4xx`/`5xx` responses (e.g., `400`, `401`, `403`, `404`, `409`, `422`, `500`), fail immediately via `resp.raise_for_status()` without retrying.

**Alternatives**:
- *`urllib3.util.retry.Retry` mounted on `HTTPAdapter`*: Handles low-level retries automatically for real `requests.Session` instances, but by default does not retry `POST`/`PATCH` unless `allowed_methods` is expanded, does not exercise retry behavior cleanly against the existing `FakeSession` test double in `pipeline/tests/test_ingest_extraction.py`, and offers less explicit control over socket reset logging and deterministic `sleep_fn` injection.
- *Send `Connection: close` on every `PostgrestClient` request*: Eliminates stale keep-alive sockets completely, but adds a full TCP + TLS handshake per PostgREST call (noticeable during 50–100 video persistence loops) and still would not recover from transient `Timeout` or `502`/`503`/`504` responses without a retry loop.

**Files likely to change**:
- `pipeline/ingest_apify.py`
- `pipeline/tests/test_ingest_extraction.py`

**Tests to add or update**:
- Unit test verifying `PostgrestClient.upsert_video_transcript` (and other methods such as `fetch_discovered_videos` / `update_creator_video`) retries on `requests.exceptions.ConnectionError` (including `TimeoutError('The write operation timed out')`) and `requests.exceptions.Timeout`, resets the session/socket (`session.close()`), backs off via `sleep_fn`, and succeeds on a subsequent attempt.
- Unit test verifying `PostgrestClient` retries on HTTP `502`, `503`, and `504` responses and succeeds when a later attempt returns `2xx`.
- Unit test verifying `PostgrestClient` does **not** retry non-transient HTTP errors (e.g., `400`, `401`, `404`, `422`) and re-raises immediately.
- Unit test verifying `PostgrestClient` raises the underlying `ConnectionError` / `Timeout` / `HTTPError` once `max_retries` is exhausted.

## Risks & Considerations

- **Non-idempotent telemetry insert**: 12 of the 13 `PostgrestClient` methods are reads (`GET`/`HEAD`), deterministic `PATCH`es, or `POST` upserts (`resolution=merge-duplicates`), which are safe to retry. Only `insert_pipeline_run` (`POST /pipeline_runs` without `on_conflict`) is a plain insert; retrying after a server-side commit whose response timed out could theoretically create a duplicate telemetry row in `public.pipeline_runs`. This is low-impact for a telemetry table, or `insert_pipeline_run` can opt out of retries on `Timeout` if strict deduplication is desired.
- **Shared `requests.Session` pool closure**: `run_ingestion()` passes `active_session` to both `PostgrestClient` and other HTTP callers. Calling `self.session.close()` on a real `requests.Session` closes all mounted adapters' connection pools; `requests` lazily opens fresh connections on the next request, so this is safe and single-threaded here, though worth verifying in tests that `FakeSession` (which currently does not define `close()`) is handled via `getattr(self.session, "close", None)`.
- **Test double compatibility**: `FakeSession` in `pipeline/tests/test_ingest_extraction.py` only defines `get`, `post`, `patch`, and `head` (not `request`). Dispatching through those method names preserves all existing tests without modification.
- **Total run time under prolonged Supabase outage**: With `max_retries = 3` and exponential backoff (e.g., `1s, 2s, 4s` + jitter), worst-case overhead per failed call is ~7–10s, which is negligible compared to a 50-video waterfall run.

## Open Questions

- None blocking remediation; confirm during `/speckit-bug-fix` whether `insert_pipeline_run` should also retry on `Timeout` (accepting rare duplicate telemetry rows) or retry only on `ConnectionError` and `502`/`503`/`504`.
