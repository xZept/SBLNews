# Quickstart Validation Guide: Transcript Chunk RAG

**Feature**: `031-transcript-chunk-rag`

## 1. Python Unit Tests (`/pipeline`)

```powershell
cd pipeline
.\.venv\Scripts\python.exe -m pytest tests/test_chunk_transcripts.py
```

Expected: All tests pass covering pre-rank transcript joins, batched `in.(...)` queries (`<= 40–50`), HTML entity decoding, 1,800-char/2,400-char overlap chunking, `< 20`-char merge, timestamp clamping, Gemini retry backoff, and `--force` orphan deletion.

## 2. Web Typecheck & Unit Tests (`/web`)

```powershell
cd web
npx tsc --noEmit
npx vitest run tests/ai-search.test.ts tests/transcript-chunk-rag.test.ts tests/projections.test.ts
```

Expected: Zero TypeScript errors; 100% Vitest pass verifying single embedding generation, strict `citedStudies` scoping, `< 2,000`-token context assembly, zero `chunk_text` leakage, and `AiSynthesisPanel` `?t=` jump links.

## 3. Deferred Live Execution (Milestone M6)

Do **not** apply `20261231020000_video_transcript_chunks.sql` or run live `chunk_transcripts.py --limit 200` backfill during M4; both execute during M6 after RLS audit.
