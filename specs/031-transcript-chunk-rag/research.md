# Phase 0 Research: Transcript Chunk RAG & Timestamp Grounding

**Feature**: `031-transcript-chunk-rag`  
**Date**: 2026-12-31

## Key Technical Decisions

### 1. `halfvec(768)` Storage & `search_path` inside `SECURITY DEFINER`
- **Decision**: Use `public.halfvec(768)` with `USING hnsw (embedding public.halfvec_cosine_ops) WITH (m = 16, ef_construction = 64)` and enforce `pgvector >= 0.7.0` at the top of the migration. Set `SET search_path = public, extensions` on `public.match_video_transcript_chunks`.
- **Rationale**: Cuts vector + HNSW index footprint roughly in half vs. `float4` `vector(768)`, keeping 200 videos (~2,500–4,000 chunks) around ~15–25 MB well under Supabase Free's 500 MB cap. Including both `public` and `extensions` in `search_path` handles both `public`-schema `pgvector` (`0.8.2` live) and hosted `extensions`-schema setups safely.

### 2. Pre-Ranking Transcript Join & Batched PostgREST Lookups
- **Decision**: Join `studies` (`publication_status = 'published'`) -> `creator_videos` (`external_video_id = youtube_video_id`) -> `video_transcripts` (`video_id = creator_videos.id`, non-empty `segments`) **before** ranking and slicing the top 200 videos. Batch all PostgREST `in.(...)` queries to `<= 40` IDs per GET request.
- **Rationale**: Prevents untranscribed or manually submitted videos from occupying top-200 slots, and keeps URL query strings well below PostgREST/proxy limits (preventing `414 URI Too Long`).

### 3. Segment-Aware Chunking & Trailing Fragment Merging
- **Decision**: Decode HTML entities (`html.unescape`), normalize whitespace, group segments up to ~1,800 chars (hard cap 2,400 chars) with 1–2 segment overlap, merge any trailing `< 20`-char chunk into the previous chunk (or skip `< 20`-char transcripts), and clamp `start_seconds` (`>= 0`, `<= duration_seconds`) before `end_seconds = max(start_seconds, min(raw_end, duration_seconds))`.
- **Rationale**: Prevents PostgreSQL `CHECK (char_length(btrim(chunk_text)) BETWEEN 20 AND 3000)` and `CHECK (end_seconds >= start_seconds)` constraint violations on edge-case captions.

### 4. Single Embedding Generation & Strict `citedStudies` Scoping
- **Decision**: Call `generateQueryEmbedding(parsed.data.q)` once in `/api/ai-search` on cache miss and pass `precomputedEmbedding` to both `getAiCitationStudies` and `matchVideoTranscriptChunks` (which sets `filter_study_ids` to `citedStudies.map(s => s.id)`).
- **Rationale**: Eliminates duplicate Gemini API latency/quota per request, keeps `[S1]..[Sn]` citations 100% aligned with `citations`, and preserves `no_matching_studies` behavior when 0 studies match.

### 5. Zero `chunk_text` Exposure & Sanitized `relevant_timestamps`
- **Decision**: Strip `chunk_text` completely before constructing `AiCitationStudy` or SSE/cache payloads. Extract deduplicated, sorted, duration-clamped `start_seconds` into `relevant_timestamps: number[]` on `AiCitationStudy`, and render clickable `/study/${study.id}?t=${sec}` links in `AiSynthesisPanel`.
- **Rationale**: Enforces Constitution Principle II ("zero public raw transcripts") across network responses, SSE streams, and `ai_search_cache` entries.
