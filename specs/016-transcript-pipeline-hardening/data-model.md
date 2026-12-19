# Data Model: Transcript Pipeline Hardening

**Feature**: `016-transcript-pipeline-hardening`  
**Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md)

## Database Schema Changes

A single additive, Git-first SQL migration (`supabase/migrations/20261219233000_transcript_pipeline_hardening.sql`) extends two existing pipeline tables without altering existing RLS policies or breaking backwards compatibility.

### 1. `public.creator_videos` (Modified)

| Column | Type | Nullable | Default | Constraints | Purpose |
|--------|------|----------|---------|-------------|---------|
| `transcript_retry_count` | `integer` | `NOT NULL` | `0` | `CHECK (transcript_retry_count >= 0)` | Number of automatic retry attempts executed after the initial `discovered` failure. |
| `last_transcript_attempt_at` | `timestamptz` | `NULL` | `NULL` | — | UTC timestamp of the most recent transcript retrieval attempt (initial or retry); governs the retry cooldown window. |

**Backfill**:
- Existing rows where `status = 'transcript_failed'` and `last_transcript_attempt_at IS NULL` are backfilled with `last_transcript_attempt_at = updated_at` so recently failed rows respect the 24-hour cooldown while older rows are immediately eligible for Retry #1.

**Index**:
- `idx_creator_videos_transcript_failed_retry` (partial index):
  - Columns: `(last_transcript_attempt_at ASC NULLS FIRST, published_at DESC)`
  - Predicate: `WHERE status = 'transcript_failed'`
  - Supports deterministic, index-backed dequeue of retry-eligible rows in PostgREST.

**Security / RLS**:
- Existing RLS policies (`creator_videos_select_approved` for `anon`/`authenticated`, `creator_videos_admin_all` for admin, full access for `service_role`) remain unchanged. `public.video_transcripts` remains strictly `service_role`-only with zero client policies.

---

### 2. `public.pipeline_runs` (Modified)

| Column | Type | Nullable | Default | Constraints | Purpose |
|--------|------|----------|---------|-------------|---------|
| `supadata_capped` | `integer` | `NOT NULL` | `0` | `CHECK (supadata_capped >= 0)` | Count of fallback-eligible videos skipped from Supadata in this run because `SUPADATA_MAX_PER_RUN` (or Supadata `402`/`429`) was reached. |
| `retried_count` | `integer` | `NOT NULL` | `0` | `CHECK (retried_count >= 0)` | Count of `transcript_failed` videos dequeued and re-attempted during this run. |

**Security / RLS**:
- Existing RLS policy (`pipeline_runs_admin_select` for admin, full access for `service_role`) remains unchanged.

---

## State Transitions (`public.creator_videos.status`)

```text
  [discovered]
       │
       ├── Tier 1 or Tier 2 transcript OK ──────────────────────► [transcribed]
       │     (last_error=NULL, last_transcript_attempt_at=now)         │
       │                                                               ▼ (Gemini extraction)
       ├── Permanent no-caption (Tier 1 or Supadata 206) ───────► [no_transcript]  (terminal; never retried)
       │     (last_error=reason, last_transcript_attempt_at=now)
       │
       └── Transient / batch / capped failure ──────────────────► [transcript_failed]
             (transcript_retry_count=0, last_error=err,             │
              last_transcript_attempt_at=now)                       │
                                                                    │ Eligible when:
                                                                    │  • transcript_retry_count < MAX_TRANSCRIPT_RETRIES (default 3)
                                                                    │  • last_transcript_attempt_at IS NULL
                                                                    │    OR last_transcript_attempt_at <= now - COOLDOWN (default 24h)
                                                                    │
       ┌────────────────────────────────────────────────────────────┘
       ▼ (Retry Attempt)
       ├── Transcript OK ───────────────────────────────────────► [transcribed]
       │     (last_error=NULL, last_transcript_attempt_at=now)
       │
       ├── Permanent no-caption (Tier 1 or Supadata 206) ───────► [no_transcript]  (terminal; never retried)
       │     (last_error=reason, last_transcript_attempt_at=now)
       │
       └── Transient / batch / capped failure ──────────────────► [transcript_failed]
             (transcript_retry_count = transcript_retry_count + 1,
              last_error=err, last_transcript_attempt_at=now)
             └─ When transcript_retry_count >= MAX_TRANSCRIPT_RETRIES:
                excluded from automatic retries; stays flagged for optional manual inspection.
```

---

## Pydantic Domain Models

### `WaterfallResult` (`pipeline/providers/apify_transcripts.py`)

| Field | Type | Default | Constraints |
|-------|------|---------|-------------|
| `transcripts` | `dict[str, TranscriptResult]` | `{}` | Normalized transcripts keyed by `external_video_id`. |
| `no_transcript` | `dict[str, str]` | `{}` | Permanent no-caption reasons keyed by `external_video_id`. |
| `transcript_failed` | `dict[str, str]` | `{}` | Transient, batch-level, or cap-skipped errors keyed by `external_video_id`. |
| `supreme_coder_ok` | `int` | `0` | `>= 0` |
| `supadata_ok` | `int` | `0` | `>= 0` |
| `supadata_capped` | `int` | `0` | `>= 0` (NEW) |

### `CreatorVideoRow` (`pipeline/ingest_apify.py`)

Adds optional/defaulted fields projected from `public.creator_videos`:
- `status: str = "discovered"`
- `transcript_retry_count: int = Field(default=0, ge=0)`

### `PipelineRunSummary` (`pipeline/ingest_apify.py`)

Adds:
- `supadata_capped: int = Field(default=0, ge=0)`
- `retried_count: int = Field(default=0, ge=0)`
