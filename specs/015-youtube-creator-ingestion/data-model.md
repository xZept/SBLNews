# Data Model: Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall

**Feature**: `015-youtube-creator-ingestion`  
**Date**: 2026-12-19  
**Migration Target**: `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` (created via `npx supabase migration new youtube_ingestion_pipeline`)

---

## Entity Relationship Overview

```mermaid
erDiagram
    creators ||--o{ creator_videos : "publishes (creator_id)"
    creator_videos ||--o| video_transcripts : "stores private segments (video_id)"
    creator_videos ||--o{ guideline_diffs : "proposes updates (creator_video_id)"
    guidelines ||--o{ guideline_diffs : "target variable (guideline_id)"
    studies ||--o{ consensus_drift_alerts : "HITL /admin/review bridge"
    pipeline_runs {
        uuid id PK
        int seemuapps_ok
        int supreme_coder_ok
        int no_transcript
        int transcript_failed
        int pending
        int skipped_irrelevant
        int remaining_discovered
        timestamptz started_at
        timestamptz finished_at
    }
```

---

## 1. `public.creators`

Stores the curated allowlist of science-based lifting YouTube creator channels.

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `creator_slug` | `text` | `NOT NULL` | — | `UNIQUE`, `CHECK (creator_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` |
| `display_name` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120)` |
| `platform` | `text` | `NOT NULL` | `'youtube'` | `CHECK (platform = 'youtube')` |
| `handle` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(handle)) BETWEEN 1 AND 120)`; composite `UNIQUE (platform, handle)` |
| `youtube_channel_id` | `text` | `NOT NULL` | — | `UNIQUE`, `CHECK (youtube_channel_id ~ '^UC[A-Za-z0-9_-]{22}$')` |
| `uploads_playlist_id` | `text` | `NULL` | `NULL` | `CHECK (uploads_playlist_id IS NULL OR uploads_playlist_id ~ '^UU[A-Za-z0-9_-]{22}$')` |
| `is_active` | `boolean` | `NOT NULL` | `false` | Controls scheduled discovery eligibility |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | Updated on metadata resolution or activation |

### Indexes
- `idx_creators_is_active`: Partial index on `(is_active, creator_slug) WHERE is_active = true` for fast active-channel polling.

### Seed Data (`FR-003` — Idempotent `ON CONFLICT (youtube_channel_id) DO UPDATE`)

| `creator_slug` | `display_name` | `platform` | `handle` | `youtube_channel_id` | `uploads_playlist_id` | `is_active` |
|----------------|----------------|------------|----------|----------------------|-----------------------|-------------|
| `hypertrophy-academy` | `Hypertrophy Academy` | `youtube` | `Pending Resolve 1` | `UCSoSg7Zhjsjl1-Vo7coevDA` | `NULL` | `true` |
| `keenan-malloy` | `Keenan Malloy` | `youtube` | `Pending Resolve 2` | `UCZMLNVZW6RVGzyYOfos4TYg` | `NULL` | `false` |
| `elijah-mundy` | `Elijah Mundy` | `youtube` | `Pending Resolve 3` | `UCPGKTqWgO_XtDOL1ECRRmKg` | `NULL` | `false` |
| `tnf` | `TNF` | `youtube` | `Pending Resolve 4` | `UCnZH_HMJwxseGWN1qyG4Y1g` | `NULL` | `false` |
| `creator-5` | `Pending Resolve 5` | `youtube` | `Pending Resolve 5` | `UC2vtoPWPQ9monjgRl_yZR5w` | `NULL` | `false` |
| `creator-6` | `Pending Resolve 6` | `youtube` | `Pending Resolve 6` | `UCGlWEW-B0qyCGaq0FUgWLEw` | `NULL` | `false` |

> **Idempotency Rule**: On conflict (`youtube_channel_id`), preserve any already-resolved non-placeholder `display_name`, `handle`, `uploads_playlist_id`, and `is_active` values so re-running migrations or seed queries does not overwrite resolved YouTube metadata or operator-activated flags.

---

## 2. `public.creator_videos`

Tracks every discovered video from curated channels through pre-filtering, two-tier transcription, Gemini structured extraction, and HITL moderation.

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `creator_id` | `uuid` | `NOT NULL` | — | `REFERENCES public.creators(id) ON DELETE CASCADE` |
| `external_video_id` | `text` | `NOT NULL` | — | `UNIQUE`, `CHECK (external_video_id ~ '^[A-Za-z0-9_-]{11}$')` |
| `title` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(title)) BETWEEN 1 AND 500)` |
| `description` | `text` | `NOT NULL` | `''` | Video description snippet (`<= 5000` chars) used for DOI/PubMed anchor detection |
| `published_at` | `timestamptz` | `NOT NULL` | — | Canonical YouTube upload timestamp |
| `duration_seconds` | `integer` | `NOT NULL` | — | `CHECK (duration_seconds >= 0)` |
| `status` | `text` | `NOT NULL` | `'discovered'` | `CHECK (status IN ('discovered', 'skipped_short', 'skipped_irrelevant', 'no_transcript', 'transcript_failed', 'transcribed', 'pending', 'approved', 'rejected'))` |
| `is_actionable_training_advice` | `boolean` | `NULL` | `NULL` | Populated by Gemini extraction (`true` or `false`) |
| `references_visual_context` | `boolean` | `NULL` | `NULL` | Populated by Gemini extraction (`true` when claims rely on on-screen charts/form demos) |
| `summary_json` | `jsonb` | `NULL` | `NULL` | `CHECK (summary_json IS NULL OR jsonb_typeof(summary_json) = 'object')` — Non-verbatim structured synthesis (`primary_hub`, `summary_takeaway`, `extracted_claims`, `limitations`, `matched_guideline_slugs`, `research_anchors`, evidence flags) |
| `last_error` | `text` | `NULL` | `NULL` | Populated on `no_transcript` or `transcript_failed` / transient diagnostics |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

### Indexes
- `idx_creator_videos_creator_id`: `(creator_id, published_at DESC)` — covers foreign key (`creator_id`) for joins/cascades and incremental latest-video lookups.
- `idx_creator_videos_discovered_queue`: Partial index on `(published_at DESC, id) WHERE status = 'discovered'` — accelerates `FR-007` batch selection (`ORDER BY published_at DESC LIMIT :max_videos`) and `remaining_discovered` count queries.
- `idx_creator_videos_status`: `(status, published_at DESC)` — supports admin queue filtering and draining pre-existing `status = 'transcribed'` videos before dequeuing `status = 'discovered'`.

### Lifecycle & State Transitions

```mermaid
stateDiagram-v2
    [*] --> skipped_short : duration_seconds <= 180
    [*] --> skipped_irrelevant : Title matches non-training keyword blocklist
    [*] --> discovered : Passes deterministic pre-filter
    discovered --> no_transcript : Permanent caption failure (disabled or no 'en' track)
    discovered --> transcript_failed : Tier 1 + Tier 2 transient failure (last_error set)
    discovered --> transcribed : Tier 1 or Tier 2 normalized segments saved
    transcribed --> skipped_irrelevant : Gemini is_actionable_training_advice == false
    transcribed --> pending : Gemini is_actionable_training_advice == true (+ guideline_diffs)
    pending --> approved : Admin HITL approval (/admin/review)
    pending --> rejected : Admin HITL rejection (/admin/review)
```

> **Conflict Preservation Rule**: Re-discovering an existing `external_video_id` MUST NOT overwrite or reset rows already in `skipped_short`, `skipped_irrelevant`, `no_transcript`, `transcript_failed`, `transcribed`, `pending`, `approved`, or `rejected`. `transcript_failed` remains terminal (with `last_error` recorded) until manually reset to `discovered`.

---

## 3. `public.video_transcripts` (Service-Role Only)

Private, non-public storage for normalized caption segments (`FR-002`, Constitution Principle II).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `video_id` | `uuid` | `NOT NULL` | — | `PRIMARY KEY`, `REFERENCES public.creator_videos(id) ON DELETE CASCADE` |
| `provider` | `text` | `NOT NULL` | — | `CHECK (provider IN ('seemuapps', 'supreme_coder'))` |
| `is_auto_generated` | `boolean` | `NOT NULL` | `false` | `true` for YouTube ASR captions; `false` for manual captions |
| `segments` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(segments) = 'array')` — Normalized array of `{"text": str, "start": float, "duration": float}` |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

---

## 4. `public.guideline_diffs` & Existing `/admin/review` Bridge

Stores proposed updates or conflict alerts mapped to the 19 canonical training variables (`public.guidelines`) for actionable `pending` creator videos (`FR-009`).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `creator_video_id` | `uuid` | `NOT NULL` | — | `REFERENCES public.creator_videos(id) ON DELETE CASCADE` |
| `guideline_id` | `uuid` | `NOT NULL` | — | `REFERENCES public.guidelines(id) ON DELETE CASCADE` |
| `guideline_slug` | `text` | `NOT NULL` | — | Canonical 19-variable slug |
| `drift_type` | `text` | `NOT NULL` | `'update_proposal'` | `CHECK (drift_type IN ('update_proposal', 'conflict_detected'))` |
| `drift_rationale` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(drift_rationale)) BETWEEN 15 AND 600)` |
| `supporting_claims` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(supporting_claims) = 'array')` |
| `proposed_consensus_summary` | `text` | `NULL` | `NULL` | — |
| `proposed_practical_prescription` | `text` | `NULL` | `NULL` | — |
| `proposed_evidence_grade` | `public.evidence_grade_type` | `NULL` | `NULL` | `'A' | 'B' | 'C' | 'D'` |
| `status` | `public.drift_alert_status_type` | `NOT NULL` | `'pending'` | `'pending' | 'approved' | 'dismissed'` |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

- **Unique Constraint**: `UNIQUE (creator_video_id, guideline_id)` for idempotent upserts.
- **Indexes**:
  - `idx_guideline_diffs_creator_video_id` on `(creator_video_id)`
  - `idx_guideline_diffs_guideline_id` on `(guideline_id)`
  - `idx_guideline_diffs_status` on `(status, created_at DESC)`
- **Seamless `/admin/review` Sync**: When `ingest_apify.py` marks a video `pending` (`is_actionable_training_advice == true`), it writes to `public.guideline_diffs` **and** mirrors the non-verbatim synthesis + `768`-dim `gemini-embedding-001` vector into `public.studies` (`publication_status = 'pending'`, `youtube_video_id = external_video_id`) and `public.consensus_drift_alerts` (`status = 'pending'`). This allows `/admin/review` (`web/src/lib/queries/admin.ts`) to review and publish items immediately with zero `/web` modifications and zero direct mutations to `public.guidelines`.

---

## 5. `public.pipeline_runs`

Per-run observability and telemetry ledger (`FR-010`).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `seemuapps_ok` | `integer` | `NOT NULL` | `0` | `CHECK (seemuapps_ok >= 0)` |
| `supreme_coder_ok` | `integer` | `NOT NULL` | `0` | `CHECK (supreme_coder_ok >= 0)` |
| `no_transcript` | `integer` | `NOT NULL` | `0` | `CHECK (no_transcript >= 0)` |
| `transcript_failed` | `integer` | `NOT NULL` | `0` | `CHECK (transcript_failed >= 0)` |
| `pending` | `integer` | `NOT NULL` | `0` | `CHECK (pending >= 0)` |
| `skipped_irrelevant` | `integer` | `NOT NULL` | `0` | `CHECK (skipped_irrelevant >= 0)` |
| `remaining_discovered` | `integer` | `NOT NULL` | `0` | `CHECK (remaining_discovered >= 0)` |
| `started_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `finished_at` | `timestamptz` | `NOT NULL` | `now()` | — |

- **Index**: `idx_pipeline_runs_started_at` on `(started_at DESC)`.

---

## 6. Row-Level Security (RLS) & Privilege Matrix

All 5 tables MUST execute `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` and apply optimized `(select public.is_admin())` predicates:

| Table | `anon` | `authenticated` (non-admin) | `authenticated` (`is_admin()`) | `service_role` |
|-------|--------|-----------------------------|--------------------------------|----------------|
| `public.creators` | `SELECT` (`is_active = true`) | `SELECT` (`is_active = true`) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `ALL` (bypasses RLS) |
| `public.creator_videos` | `SELECT` (`status = 'approved'`) | `SELECT` (`status = 'approved'`) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `ALL` (bypasses RLS) |
| `public.video_transcripts` | **NONE (`REVOKE ALL`)** | **NONE (`REVOKE ALL`)** | **NONE (`REVOKE ALL`)** | **`ALL` ONLY** |
| `public.guideline_diffs` | **NONE (`REVOKE ALL`)** | **NONE (`REVOKE ALL`)** | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `ALL` (bypasses RLS) |
| `public.pipeline_runs` | **NONE (`REVOKE ALL`)** | **NONE (`REVOKE ALL`)** | `SELECT` | `ALL` (bypasses RLS) |

> **Critical Security Rule (`FR-002`)**: `public.video_transcripts` defines **zero** RLS policies for `anon` or `authenticated` and explicitly revokes table privileges (`REVOKE ALL ON TABLE public.video_transcripts FROM PUBLIC, anon, authenticated; GRANT ALL PRIVILEGES ON TABLE public.video_transcripts TO service_role;`). Even an authenticated client token cannot read raw `segments` JSONB via the Supabase Data API.
