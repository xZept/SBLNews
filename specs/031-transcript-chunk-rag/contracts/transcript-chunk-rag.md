# Contract: Transcript Chunk RAG & Timestamp Grounding

**Feature**: `031-transcript-chunk-rag`

## 1. PostgreSQL RPC: `public.match_video_transcript_chunks`

- **Access**: `service_role` ONLY (`REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT EXECUTE TO service_role;`).
- **Parameters**:
  - `query_text text DEFAULT ''`
  - `query_embedding public.halfvec(768) DEFAULT NULL`
  - `filter_study_ids uuid[] DEFAULT NULL`
  - `filter_hub public.guideline_hub_type DEFAULT NULL`
  - `filter_channel_id text DEFAULT NULL`
  - `filter_trained_only boolean DEFAULT NULL`
  - `match_limit int DEFAULT 6` (clamped `1..12`)
- **Returns**: `chunk_id`, `study_id`, `youtube_video_id`, `chunk_index`, `start_seconds`, `end_seconds`, `chunk_text`, `hybrid_score`.

## 2. `/api/ai-search` Response & Cache Contract

- **Embedding**: `generateQueryEmbedding(q)` runs at most once per uncached request.
- **Scoping**: `matchVideoTranscriptChunks` is called only when `citedStudies.length > 0` with `studyIds = citedStudies.map(s => s.id)`.
- **Sanitization**:
  - `chunk_text` MUST NEVER appear in `meta`, `done`, `cached` JSON, or `ai_search_cache.citations`.
  - `AiCitationStudy.relevant_timestamps` contains deduplicated, sorted integers `0 <= t <= duration_seconds`.
- **Context Cap**: `estimateTokenCount(contextText) <= 1999`.

## 3. UI Citation Card Contract (`AiSynthesisPanel`)

- Renders clickable `<Link href="/study/${study.id}?t=${sec}">` pills from sanitized `relevant_timestamps` and `extracted_claims`, and anchors outbound YouTube `&t=${sec}s` to the earliest sanitized timestamp when present.
