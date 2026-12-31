---
description: "Task list for Transcript Chunk RAG & Timestamp Grounding (M4)"
---

# Tasks: Transcript Chunk RAG & Timestamp Grounding

## Phase 1: Migration & Data Layer

- [x] T001 Author `supabase/migrations/20261231020000_video_transcript_chunks.sql` (`pgvector >= 0.7.0`, `public.video_transcript_chunks` with `halfvec(768)`, `chunk_tsv`, `CHECK` & `UNIQUE` constraints, HNSW/GIN/btree indexes, strict `service_role`-only RLS, and `match_video_transcript_chunks` RPC).

## Phase 2: Python Chunking & Embedding CLI

- [x] T002 Implement `pipeline/chunk_transcripts.py` (pre-rank published+transcribed join, batched `in.(...)` `<= 40` IDs, deterministic top-200 scoring, HTML entity decoding & segment overlap chunking with `< 20`-char merge and timestamp clamping, `gemini-embedding-001` `768`-dim embeddings with `429`/`5xx` retry backoff, `--force` orphan deletion, `--limit`, `--batch-size`, `--dry-run`, `--force`).
- [x] T003 Author comprehensive unit tests in `pipeline/tests/test_chunk_transcripts.py` and run `pytest tests/test_chunk_transcripts.py`.

## Phase 3: `/api/ai-search` Chunk Retrieval, Prompt Grounding & UI

- [x] T004 Extend `web/src/lib/queries/projections.ts` (`TranscriptChunkMatch`, `AiCitationStudy.relevant_timestamps`).
- [x] T005 Create `web/src/lib/queries/chunks.ts` (`matchVideoTranscriptChunks` scoped to `studyIds` via `service_role` RPC).
- [x] T006 Update `web/src/lib/queries/studies.ts` (`searchStudiesHybrid` and `getAiCitationStudies` accept optional `precomputedEmbedding`).
- [x] T007 Update `web/src/lib/ai-search/context-builder.ts` (`buildAiStudyContext(studies, matchedChunks = [])` injecting `[Sx @ MM:SS]` excerpts while staying `<= 1999` tokens).
- [x] T008 Update `web/src/app/api/ai-search/route.ts` (single `generateQueryEmbedding`, scoped `matchVideoTranscriptChunks`, sanitized `relevant_timestamps`, zero `chunk_text` in JSON/SSE/cache).
- [x] T009 Update `web/src/components/search/ai-synthesis-panel.tsx` to render clickable `?t=` jump links (`/study/${study.id}?t=${sec}`) from `relevant_timestamps` and `extracted_claims`.

## Phase 4: Web Unit Tests & Verification

- [x] T010 Update `web/tests/ai-search.test.ts` and author `web/tests/transcript-chunk-rag.test.ts`.
- [x] T011 Run `npx tsc --noEmit` and `npx vitest run tests/ai-search.test.ts tests/transcript-chunk-rag.test.ts tests/projections.test.ts`.
