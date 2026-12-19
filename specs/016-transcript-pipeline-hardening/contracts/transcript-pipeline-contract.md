# Interface Contracts: Transcript Pipeline Hardening

**Feature**: `016-transcript-pipeline-hardening`  
**Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md)

## 1. Environment Configuration Contract

All new knobs are optional environment variables with safe, free-tier-protective defaults. Invalid values (non-integer or out-of-bounds) MUST fail fast with a `ValueError` / non-zero CLI exit code.

| Variable | Default | Valid Range | Consumer | Behavior |
|----------|---------|-------------|----------|----------|
| `TIER1_BATCH_SIZE` | `25` | `20..25` (inclusive) | `providers/apify_transcripts.py` | Number of YouTube URLs sent per `supreme_coder` Apify actor run. |
| `SUPADATA_MAX_PER_RUN` | `10` | `>= 0` | `providers/apify_transcripts.py` | Maximum Supadata HTTP requests permitted in a single `fetch_transcripts_waterfall()` run. `0` disables Supadata requests cleanly. |
| `MAX_TRANSCRIPT_RETRIES` | `3` | `>= 0` | `ingest_apify.py` | Maximum automatic retry attempts for `status = 'transcript_failed'` rows. `0` disables automatic retries. |
| `TRANSCRIPT_RETRY_COOLDOWN_HOURS` | `24` | `>= 0` | `ingest_apify.py` | Minimum hours elapsed since `last_transcript_attempt_at` before a `transcript_failed` row becomes retry-eligible. |

---

## 2. Provider Contract: `fetch_transcripts_waterfall()`

Module: `pipeline/providers/apify_transcripts.py`

```python
def fetch_transcripts_waterfall(
    video_ids: list[str],
    token: str | None = None,
    supadata_api_key: str | None = None,
    session: requests.Session | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    monotonic_fn: Callable[[], float] = time.monotonic,
    tier1_batch_size: int | None = None,
    supadata_max_per_run: int | None = None,
) -> WaterfallResult: ...
```

### Behavioral Guarantees

1. **Tier 1 Batching (`FR-007`)**:
   - Deduplicates `video_ids` preserving order and partitions into chunks of `resolved_tier1_batch_size` (default `25`, range `20..25`).
   - Sends `Authorization: Bearer <token>` header only (never `?token=` query param).
2. **No Whole-Batch Cascade (`FR-002`)**:
   - When `_post_apify_batch()` returns a batch-level error (`batch_err is not None` or `items is None`), **0** videos from that batch are added to `fallback_queue`.
   - Every video in the failed batch is placed in `result.transcript_failed[vid]` with a diagnostic message noting the batch failure.
3. **Individual Item Classification (`FR-006`)**:
   - Valid transcript item → `result.transcripts[vid]`, `result.supreme_coder_ok += 1`.
   - Permanent no-caption error / non-English-only `availableLanguages` → `result.no_transcript[vid]` (never routed to Tier 2).
   - Individual transient fallback-eligible error (`VideoUnplayable`, bot-check phrases) or dropped URL from a completed/partial batch with returned items → appended to `fallback_queue`.
   - Other non-eligible error item → `result.transcript_failed[vid]`.
4. **Tier 2 Supadata Native-Only & Per-Run Cap (`FR-001`, `FR-003`)**:
   - Every Supadata GET request to `https://api.supadata.ai/v1/youtube/transcript` MUST include query params:
     ```json
     {
       "url": "https://www.youtube.com/watch?v=<video_id>",
       "lang": "en",
       "mode": "native"
     }
     ```
   - Before each Supadata request:
     - If `supadata_calls >= resolved_supadata_cap`: do NOT call Supadata; record `result.transcript_failed[vid]` with cap-reached diagnostic and increment `result.supadata_capped += 1`.
     - If Supadata previously returned HTTP `402` or `429` in this run: do NOT call Supadata; record `result.transcript_failed[vid]` and increment `result.supadata_capped += 1`.
   - Supadata response handling:
     - HTTP `200` with valid segments → `result.transcripts[vid]`, `result.supadata_ok += 1`.
     - HTTP `206` or JSON body `{"error": "transcript-unavailable", ...}` → classify as **permanent** `result.no_transcript[vid]` (never retried).
     - HTTP `402` or `429` → mark Supadata quota exhausted for remainder of run and record `result.transcript_failed[vid]`.
     - Other non-200 / network / parse errors → record `result.transcript_failed[vid]`.

---

## 3. PostgREST Query Contract: Retry Queue (`pipeline/ingest_apify.py`)

Method: `PostgrestClient.fetch_retryable_failed_videos()`

- **Endpoint**: `GET /rest/v1/creator_videos`
- **Explicit Column Projection** (Constitution Principle IV — never `SELECT *`):
  ```text
  select=id,creator_id,external_video_id,title,description,published_at,duration_seconds,status,transcript_retry_count
  ```
- **Query Filters**:
  - `status=eq.transcript_failed`
  - `transcript_retry_count=lt.<max_retries>`
  - `or=(last_transcript_attempt_at.is.null,last_transcript_attempt_at.lte.<cutoff_utc_iso>)`
  - `order=last_transcript_attempt_at.asc.nullsfirst,published_at.desc`
  - `limit=<retry_budget>`
  - Optional: `creator_id=eq.<creator_id>` when `--creator` is provided.
- **Budget Allocation Order** within `--max-videos`:
  1. `status = 'transcribed'` (cached transcript drain — no Apify/Supadata calls)
  2. `status = 'discovered'` (newly discovered creator uploads)
  3. Retry-eligible `status = 'transcript_failed'` (up to `max(0, max_videos - len(transcribed) - len(discovered))`)

---

## 4. Telemetry & Discord Webhook Contract (`FR-008`)

### `POST /rest/v1/pipeline_runs` Payload

```json
{
  "seemuapps_ok": 0,
  "supreme_coder_ok": 22,
  "supadata_ok": 2,
  "supadata_capped": 3,
  "no_transcript": 1,
  "transcript_failed": 4,
  "retried_count": 5,
  "pending": 20,
  "skipped_irrelevant": 4,
  "remaining_discovered": 12,
  "started_at": "2026-12-19T10:00:00+00:00",
  "finished_at": "2026-12-19T10:04:12+00:00"
}
```

### Discord Webhook Embed Fields

`send_discord_summary()` includes:
- `Tier 1 (supreme_coder)`: `<supreme_coder_ok>`
- `Tier 2 (supadata / capped)`: `<supadata_ok> / <supadata_capped>`
- `No Transcript / Failed`: `<no_transcript> / <transcript_failed>`
- `Retried Failed`: `<retried_count>`
- `Pending Review / Skipped Irrelevant`: `<pending> / <skipped_irrelevant>`
- `Remaining Discovered Backlog`: `<remaining_discovered>`
- `Duration`: `<duration_sec>s`
