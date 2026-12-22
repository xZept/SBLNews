# Bug Assessment: Fatal Supabase PostgREST 400 Error on `creator_videos` PATCH

- **Slug**: postgrest400-error
- **Created**: 2026-12-21T21:20:00+08:00
- **Source**: pasted text (incident report from `MAX_VIDEOS="100"` ingestion run on `2026-12-20 15:40:55 UTC`)
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

- **Command / Run**: `pipeline/ingest_apify.py` with `MAX_VIDEOS="100"` (exit code `1`, `2026-12-20 15:40:55 UTC`)
- **Failing call chain**:
  - `pipeline/ingest_apify.py:1404` → `main()` calls `run_ingestion()`
  - `pipeline/ingest_apify.py:1161` → `run_ingestion()` calls `pg.update_creator_video(...)`
  - `pipeline/ingest_apify.py:498` → `update_creator_video()` calls `self._request(...)`
  - `pipeline/ingest_apify.py:386` → `_request()` calls `resp.raise_for_status()`
- **Error**: `requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: ***/rest/v1/creator_videos?id=eq.71621e8f-630b-4e48-9e70-e252caac9492`
- **Observability gap**: `resp.text` (containing the PostgREST/PostgreSQL error code and message) was swallowed by `resp.raise_for_status()`.

## Symptom

During a `MAX_VIDEOS="100"` scheduled/manual ingestion run, `pipeline/ingest_apify.py` aborts with HTTP `400 Bad Request` on `PATCH /rest/v1/creator_videos?id=eq.<uuid>` immediately after upserting the video's transcript into `public.video_transcripts`. Expected behavior is that the video transitions to `status = 'transcribed'` with `last_error = NULL` and `last_transcript_attempt_at` stamped, and any PostgREST 4xx error logs the redacted response body so the exact PostgREST/Postgres error code is visible.

## Reproduction

1. Ensure `supabase/migrations/20261219233000_transcript_pipeline_hardening.sql` has **not** been applied to the target Supabase database (or PostgREST's schema cache does not contain `public.creator_videos.last_transcript_attempt_at`).
2. Ensure at least `100` rows exist in `public.creator_videos` with `status = 'discovered'` (so `retry_budget = max(0, 100 - len(discovered_videos)) == 0`, bypassing `fetch_retryable_failed_videos()`).
3. Run `python pipeline/ingest_apify.py --max-videos 100`.
4. After `fetch_transcripts_waterfall()` returns at least one transcript and `pg.upsert_video_transcript()` succeeds, `pg.update_creator_video()` at `pipeline/ingest_apify.py:1161` issues `PATCH /rest/v1/creator_videos?id=eq.<uuid>` with `last_transcript_attempt_at`, returning HTTP `400 Bad Request` (`PGRST204`) and aborting the run with exit code `1`.

[NEEDS CLARIFICATION: Confirm live Supabase migration history and `information_schema.columns` on `public.creator_videos` / `public.pipeline_runs` using the read-only SQL query below.]

## Suspected Code Paths

- `pipeline/ingest_apify.py:1124` — Generates `attempt_at = datetime.now(timezone.utc).isoformat()`.
- `pipeline/ingest_apify.py:1132-1169` — All three `for video in candidate_videos:` branches (`no_transcript` at `:1133`, `transcript_failed` at `:1148`, `transcribed` at `:1161`) write `last_transcript_attempt_at` to `public.creator_videos` (and `:1148` also writes `transcript_retry_count`).
- `pipeline/ingest_apify.py:1160-1168` — Succeeds on `pg.upsert_video_transcript(video.id, transcript)` (`:1160`), then calls `pg.update_creator_video(video.id, {"status": "transcribed", "last_error": None, "last_transcript_attempt_at": attempt_at})` (`:1161`).
- `pipeline/ingest_apify.py:1094-1109` — Computes `retry_budget = max(0, remaining_budget - len(discovered_videos))`; when `discovered_videos` fills the 100-video budget, `fetch_retryable_failed_videos()` is skipped, explaining why the missing column was not hit until `:1161`.
- `pipeline/ingest_apify.py:496-504` — `PostgrestClient.update_creator_video()` dispatches `PATCH creator_videos?id=eq.<id>` with `Prefer: return=minimal`.
- `pipeline/ingest_apify.py:325-389` — `PostgrestClient._request()` retries only `{502, 503, 504}` (`:53`, `:370`) and calls `resp.raise_for_status()` (`:386`) without logging `resp.status_code` or `resp.text`, hiding the PostgREST error code.
- `supabase/migrations/20261219233000_transcript_pipeline_hardening.sql:6-31` — Additive migration (committed in `a3f43a32` on `2026-12-20 00:38:12 +0800` / `2026-12-19 16:38:12 UTC`) that adds `last_transcript_attempt_at` and `transcript_retry_count` to `public.creator_videos` and `supadata_capped` and `retried_count` to `public.pipeline_runs`.

## Root Cause Hypothesis

### Ranked Hypotheses

1. **Primary (Confidence: High — ~95%)**: **Unapplied migration `20261219233000_transcript_pipeline_hardening.sql` causing PostgREST `PGRST204` (`Could not find the 'last_transcript_attempt_at' column of 'creator_videos' in the schema cache`).**
   - At `pipeline/ingest_apify.py:1161-1168`, the exact JSON body sent in `PATCH /rest/v1/creator_videos?id=eq.71621e8f-630b-4e48-9e70-e252caac9492` is:
     ```json
     {
       "status": "transcribed",
       "last_error": null,
       "last_transcript_attempt_at": "<UTC ISO-8601 string>"
     }
     ```
   - `"status": "transcribed"` is a hardcoded ASCII literal explicitly permitted by the `CHECK` constraint in `20261218162712_youtube_ingestion_pipeline.sql:33-45`.
   - `"last_error": None` serializes to JSON `null` for a nullable `text NULL` column (`20261218162712_youtube_ingestion_pipeline.sql:49`).
   - `"last_transcript_attempt_at": attempt_at` (`datetime.now(timezone.utc).isoformat()`) is a valid `timestamptz` string, **and is the only field in the payload introduced by `20261219233000_transcript_pipeline_hardening.sql`** (committed ~23 hours before the failing run).
   - Because `MAX_VIDEOS="100"` was saturated by `discovered_videos` (`retry_budget == 0`), `fetch_retryable_failed_videos()` (which selects `transcript_retry_count` and filters on `last_transcript_attempt_at`) was never executed. Thus, line `1161` was the very first PostgREST call in the entire run to reference a column from `20261219233000_transcript_pipeline_hardening.sql`.
   - None of the other common 400 causes (`22P02` invalid type, `23502` NOT NULL violation, `23514` CHECK violation, or `22P05` `\u0000` NUL byte) are possible from those three exact values if the schema matches git migrations.

2. **Secondary (Confidence: Low — ~5%)**: **Migration `20261219233000` was applied, but PostgREST's schema cache was stale** (producing the same `PGRST204`), or a live-only trigger/constraint exists on `public.creator_videos` outside versioned migrations.

### Read-Only Live DB Verification Query (Supabase SQL Editor)

Run this read-only query in Supabase SQL Editor to confirm whether `20261219233000_transcript_pipeline_hardening.sql` (and `20261219150000_supadata_fallback_telemetry.sql`) are applied and check the state of row `71621e8f-630b-4e48-9e70-e252caac9492`:

```sql
-- 1. Check applied Supabase migrations
SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version >= '20261218000000'
ORDER BY version;

-- 2. Verify hardening columns on public.creator_videos and public.pipeline_runs
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'creator_videos' AND column_name IN ('status', 'last_error', 'transcript_retry_count', 'last_transcript_attempt_at'))
    OR (table_name = 'pipeline_runs' AND column_name IN ('supadata_ok', 'supadata_capped', 'retried_count'))
  )
ORDER BY table_name, column_name;

-- 3. Verify video_transcripts provider CHECK constraint
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN ('public.creator_videos'::regclass, 'public.video_transcripts'::regclass)
  AND contype = 'c';

-- 4. Inspect the failing video row and whether its transcript was already upserted
SELECT cv.id, cv.external_video_id, cv.status, cv.last_error, cv.updated_at,
       (vt.video_id IS NOT NULL) AS has_cached_transcript, vt.provider
FROM public.creator_videos cv
LEFT JOIN public.video_transcripts vt ON vt.video_id = cv.id
WHERE cv.id = '71621e8f-630b-4e48-9e70-e252caac9492';
```

## Schema & Spec Drift Summary

| Table / Field / Behavior | Code Sends (`pipeline/ingest_apify.py`) | Migration Allows (`supabase/migrations/`) | Spec Defines (`specs/016-*` & `specs/015-*`) | Drift / Risk |
|---|---|---|---|---|
| `creator_videos.status` (line 1161) | `"transcribed"` (`str`) | `CHECK (status IN ('discovered','skipped_short','skipped_irrelevant','no_transcript','transcript_failed','transcribed','pending','approved','rejected'))` (`20261218162712`) | `transcribed` valid (`016/data-model.md`) | None |
| `creator_videos.last_error` (line 1161) | `None` (JSON `null`) | `text NULL` (`20261218162712`) | `last_error=NULL` on success (`016/data-model.md`) | None at `:1161`; `:1133`/`:1148` pass external error strings `[:500]` without stripping `\x00` |
| `creator_videos.last_transcript_attempt_at` (lines 1133, 1148, 1161) | UTC ISO-8601 string (`attempt_at`) | `timestamptz NULL` — **added only in `20261219233000`** | Required (`016/data-model.md`, `016/tasks.md` T003/T011) | **Live DB drift** if `20261219233000` is unapplied (`PGRST204`) |
| `creator_videos.transcript_retry_count` (line 1148 & `fetch_retryable_failed_videos`) | `int >= 0` (`0` or `prev + 1`) | `integer NOT NULL DEFAULT 0 CHECK (>= 0)` — **added only in `20261219233000`** | Required (`016/data-model.md`, `016/contracts`) | **Live DB drift** if `20261219233000` is unapplied |
| `pipeline_runs.supadata_capped`, `retried_count` (line 1317) | `int >= 0` via `PipelineRunSummary` | `integer NOT NULL DEFAULT 0 CHECK (>= 0)` — **added only in `20261219233000`** | Required (`016/contracts` §4) | **Live DB drift** if `20261219233000` is unapplied |
| `video_transcripts.provider` (line 1160) | `"supreme_coder"` or `"supadata"` | `'seemuapps','supreme_coder'` (`20261218162712`); `'supadata'` added in `20261219150000` | `016` uses `supreme_coder` + `supadata`; `015/contracts` still lists legacy `seemuapps` + `supreme_coder` | Minor doc drift in legacy `015` (already noted in `016/plan.md`) |
| PostgREST 4xx error logging (`_request` line 386) | Calls `resp.raise_for_status()` directly; drops `resp.text` | N/A | Not specified in `015` or `016` | **Observability gap** — hides PostgREST error code/message |
| Per-row DB write error isolation (Step 2 `:1130-1169`, Step 3 `:1173-1298`) | Uncaught `HTTPError` aborts entire 100-video run | N/A | Not specified in `015` or `016` | **Resilience gap** — single-row 4xx aborts whole batch after Apify/Supadata spend |

## Blast Radius & Partial-Run Impact

- **Which rows are affected**: If `20261219233000_transcript_pipeline_hardening.sql` is unapplied, **100% of videos** processed in Step 2 hit HTTP 400 on their first `update_creator_video()` call regardless of branch (`no_transcript` at `:1133`, `transcript_failed` at `:1148`, or `transcribed` at `:1161`), because all three branches send `last_transcript_attempt_at`.
- **State of the aborted 100-video run**:
  1. **Step 1 (`transcribed` drain)**: Any pre-existing `transcribed` videos were loaded into `extraction_queue` in memory only; their DB rows remain `status = 'transcribed'` (untouched).
  2. **Step 2 (Transcript Waterfall)**: `fetch_transcripts_waterfall()` **already completed** for all `candidate_videos` (spending Apify Tier 1 runs and up to `SUPADATA_MAX_PER_RUN` Tier 2 calls) before the DB-update loop began.
  3. **Failing row (`71621e8f-630b-4e48-9e70-e252caac9492`)**: Likely the **first** item in `candidate_videos`. Its transcript **was already upserted** into `public.video_transcripts` at line `1160`, while its `public.creator_videos` row remained `status = 'discovered'` because line `1161` failed.
  4. **Remaining ~99 videos in `candidate_videos`**: Never reached `upsert_video_transcript` or `update_creator_video`; their in-memory transcripts were lost on exit, and their `public.creator_videos` rows remain `status = 'discovered'`.
  5. **Step 3 & Step 4**: Zero Gemini API calls were made, zero `studies`/`guideline_diffs` rows were written, and no `pipeline_runs` row or Discord summary was emitted.
  6. **Recovery safety**: Re-running after applying the migration is idempotent — `upsert_video_transcript` uses `on_conflict=video_id` (`resolution=merge-duplicates`), so the already-cached transcript for `71621e8f-630b-4e48-9e70-e252caac9492` will be overwritten cleanly without duplicate rows or corruption.

## Proposed Remediation

**Preferred**:
1. **Apply pending migrations to live Supabase** (operational fix, no new migration SQL needed if `20261219233000_transcript_pipeline_hardening.sql` is simply unapplied): push `20261219233000_transcript_pipeline_hardening.sql` (and verify `20261219150000_supadata_fallback_telemetry.sql` is applied) and confirm PostgREST schema cache sees the new columns (`NOTIFY pgrst, 'reload schema'` if needed).
2. **Close the PostgREST observability gap in `pipeline/ingest_apify.py` (`PostgrestClient._request`, ~line 386)**: Before calling `resp.raise_for_status()` on non-2xx responses (both exhausted retries and non-transient 4xx), log `logger.error("PostgREST %s %s failed with HTTP %s: %s", method.upper(), path, resp.status_code, _truncate_body(resp.text))` (truncating to e.g. 500 chars and **never** logging request headers, `apikey`, or `Authorization`). Optionally include the truncated body in a custom/augmented `HTTPError` message.
3. **Add targeted defensive hardening & row isolation in `pipeline/ingest_apify.py`**:
   - Strip NUL bytes (`\x00`) from external error strings before writing `last_error` (`:1133`, `:1148`).
   - In Step 2 (`:1130-1169`), distinguish **schema/contract errors** (e.g., `PGRST204` / `42703` in `resp.text`, which will fail every row and should fail fast immediately) from **row-specific 4xx errors** (log error + `video.id`, skip that row instead of aborting the other 99 already-fetched transcripts).
   - Consider the same row-level isolation for non-quota exceptions in Step 3 (`:1173-1298`) so one malformed row does not discard the rest of the batch or prevent `pipeline_runs` telemetry from recording.

**Alternatives**:
- *Spec amendment vs. direct bug fix*: Because `20261219233000_transcript_pipeline_hardening.sql` and `pipeline/ingest_apify.py` already match `specs/016-transcript-pipeline-hardening/` verbatim, **no amendment to `spec.md`/`plan.md`/`tasks.md` is required** for this fix. Proceed directly via `/speckit-bug-fix slug=postgrest400-error` (after confirming live DB migration state with the SQL query above). If you later want to formalize row-isolation semantics or CI migration-preflight checks as a product requirement, that can be a small follow-up spec note.

**Files likely to change**:
- `pipeline/ingest_apify.py` (`PostgrestClient._request` 4xx body logging, NUL-byte sanitization for `last_error`, row-level vs. schema-level error handling in Step 2/Step 3)
- `pipeline/tests/test_ingest_extraction.py` (new regression unit tests)
- `supabase/migrations/` — **no new migration expected** unless live SQL inspection reveals an unexpected schema mismatch.

**Tests to add or update**:
- Unit test verifying `PostgrestClient._request()` logs `resp.status_code` and `resp.text` (e.g., `PGRST204` payload) on HTTP `400`, while never logging `apikey` or `Authorization` headers/secrets.
- Regression test verifying `PGRST204` on `update_creator_video()` fails fast with the PostgREST error code visible in logs (not silently retrying 100 times).
- Regression test verifying a single row's non-schema 400 error in Step 2 does not abort persistence of the remaining transcripts in `candidate_videos`.
- Regression test verifying NUL bytes (`\x00`) in `waterfall.no_transcript` / `waterfall.transcript_failed` error messages are stripped before `PATCH`.

## Verification Plan

1. **Live DB Schema Check (Read-Only)**: Run the 4-statement read-only SQL query in Supabase SQL Editor. If `20261219233000_transcript_pipeline_hardening.sql` is missing, apply it (`supabase db push` or SQL Editor) and re-run query #2 to confirm `last_transcript_attempt_at`, `transcript_retry_count`, `supadata_capped`, and `retried_count` exist.
2. **Unit Tests**: Run:
   ```powershell
   .\pipeline\.venv\Scripts\python.exe -m pytest pipeline/tests/test_ingest_extraction.py pipeline/tests/test_apify_waterfall.py -v
   ```
   Confirm all existing and newly added PostgREST 400 logging + row-isolation regression tests pass.
3. **Safe Smoke Test (Before Full Backlog Run)**:
   - Run `python pipeline/ingest_apify.py --max-videos 2` (or via GitHub Actions `workflow_dispatch` with `max_videos=2`) and verify:
     - Exit code `0`
     - `creator_videos` rows transition cleanly with `last_transcript_attempt_at` populated
     - `pipeline_runs` row inserts cleanly with `supadata_capped` and `retried_count`
     - Discord summary posts cleanly
   - Once `max_videos=2` succeeds, resume `MAX_VIDEOS="100"`.

## Risks & Considerations

- **Re-spending Apify/Supadata credits**: The aborted 100-video run already called `fetch_transcripts_waterfall()` before failing on the first DB PATCH; do not re-run `MAX_VIDEOS="100"` until the live DB schema is confirmed and `max_videos=2` smoke test passes.
- **Secret leakage in logs**: `_request()` must strictly log only `method`, `path`, `resp.status_code`, and truncated `resp.text` — never `headers`, `service_role_key`, or full URLs if any query parameter could contain sensitive data.
- **Silent failure risk**: Overly broad `except HTTPError` in Step 2 would mask schema drift (`PGRST204`) and spam 100 failed PATCHes; schema errors must still fail fast.

## Open Questions

- [NEEDS CLARIFICATION: Confirm from Supabase SQL Editor whether `20261219233000_transcript_pipeline_hardening.sql` (and `20261219150000_supadata_fallback_telemetry.sql`) are present in `supabase_migrations.schema_migrations` and `information_schema.columns`.]
