# Phase 1 Data Model: Transcript Chunk RAG & Timestamp Grounding

**Feature**: `031-transcript-chunk-rag`  
**Date**: 2026-12-31

## Database Schema (`supabase/migrations/20261231020000_video_transcript_chunks.sql`)

### 1. `public.video_transcript_chunks` (Strictly `service_role`-only)

| Column | Type | Constraints / Notes |
|--------|------|---------------------|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `study_id` | `uuid` | `NOT NULL REFERENCES public.studies(id) ON DELETE CASCADE` |
| `video_id` | `uuid` | `NOT NULL REFERENCES public.creator_videos(id) ON DELETE CASCADE` |
| `youtube_video_id` | `text` | `NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$')` |
| `chunk_index` | `int` | `NOT NULL CHECK (chunk_index >= 0)` |
| `start_seconds` | `int` | `NOT NULL CHECK (start_seconds >= 0)` |
| `end_seconds` | `int` | `NOT NULL CHECK (end_seconds >= start_seconds)` |
| `chunk_text` | `text` | `NOT NULL CHECK (char_length(btrim(chunk_text)) BETWEEN 20 AND 3000)` |
| `embedding` | `public.halfvec(768)` | `NOT NULL` |
| `chunk_tsv` | `tsvector` | `GENERATED ALWAYS AS (to_tsvector('english', coalesce(chunk_text, ''))) STORED` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- **Unique Constraint**: `UNIQUE (video_id, chunk_index)`
- **Indexes**:
  - `idx_video_transcript_chunks_study_id` on `(study_id, chunk_index)`
  - `idx_video_transcript_chunks_tsv` `USING GIN (chunk_tsv)`
  - `idx_video_transcript_chunks_embedding` `USING hnsw (embedding public.halfvec_cosine_ops) WITH (m = 16, ef_construction = 64)`
- **Security**: `RLS ENABLED`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL PRIVILEGES TO service_role`, zero client policies.

### 2. `public.match_video_transcript_chunks(...)` RPC (`service_role`-only)

- **Security**: `SECURITY DEFINER SET search_path = public, extensions`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE TO service_role`.
- **Logic**: Joins `public.video_transcript_chunks c` with `public.studies s ON s.id = c.study_id WHERE s.publication_status = 'published'`, applies `filter_study_ids`, `filter_hub`, `filter_channel_id`, `filter_trained_only`, fuses `chunk_tsv` FTS + `halfvec` cosine RRF (`k = 60.0`), clamps `match_limit` `1..12`.

## TypeScript Interface Extensions (`web/src/lib/queries/projections.ts`)

- **`TranscriptChunkMatch`** (server-only): `chunk_id`, `study_id`, `youtube_video_id`, `chunk_index`, `start_seconds`, `end_seconds`, `chunk_text`, `hybrid_score`.
- **`AiCitationStudy`**: adds optional `relevant_timestamps?: number[]` (sanitized integer seconds clamped to `0 <= t <= duration_seconds`; NEVER includes `chunk_text`).
