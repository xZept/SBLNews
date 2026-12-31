# Implementation Plan: Transcript Chunk RAG & Timestamp Grounding

**Branch**: `031-transcript-chunk-rag` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Add private, `service_role`-only transcript chunk hybrid RAG (`halfvec(768)` + `tsvector` RRF) for the top 200 highest-signal published creator videos and wire it into `/api/ai-search` so synthesis prompts receive bounded `[Sx @ MM:SS]` transcript excerpts while returning only sanitized `?t=<seconds>` jump links (`relevant_timestamps`) and zero raw `chunk_text` to clients.

## Technical Context

**Database**: PostgreSQL 15+ on Supabase Free ($0/month) with `pgvector` `0.8.2` (`halfvec(768)` + HNSW `m = 16, ef_construction = 64` + GIN `tsvector`). Migration `supabase/migrations/20261231020000_video_transcript_chunks.sql` is authored here and applied in M6 after RLS audit.  
**Pipeline CLI**: Python 3.12 (`requests`, `pydantic`, stdlib) in `pipeline/chunk_transcripts.py` + `pipeline/tests/test_chunk_transcripts.py`.  
**Web Runtime**: Next.js 15 App Router, TypeScript `strict: true`, native `fetch`, Vitest (`web/tests/ai-search.test.ts`, `web/tests/transcript-chunk-rag.test.ts`).  
**Constraints**: `$0/month` free tier, Supabase 500 MB DB ceiling (~15–25 MB chunk footprint via `halfvec(768)` and top-200 cap), `< 2,000`-token LLM context cap, single `generateQueryEmbedding` call per uncached `/api/ai-search` request, zero public raw transcripts or `chunk_text` exposure, and zero GitHub Actions `--reanalyze` calls.

## Constitution Check

*Evaluated against SBL News Constitution v2.5.0.*

| Principle | Status | Compliance Evidence |
|-----------|--------|---------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | Uses Supabase Free `pgvector` `halfvec(768)` + Gemini Free Tier `gemini-embedding-001` (`768` dims) + native `fetch`; zero paid services or new dependencies. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | `public.video_transcript_chunks` and `public.match_video_transcript_chunks` are strictly `service_role`-only (`REVOKE ALL FROM PUBLIC, anon, authenticated`; RLS enabled; zero client policies). Zero raw `chunk_text` ever returned to browsers; `/api/ai-search` injects bounded `< 2,000`-token excerpts strictly server-side and returns sanitized `?t=` offsets. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | `AiSynthesisPanel` renders crisp `rounded-sm border-[1.5px] border-border` `JetBrains Mono` `?t=` jump pills matching existing Neo-Brutalist tokens. |
| **IV. Performance, Egress & Security Guardrails** | PASS | Single embedding call reused across study + chunk retrieval; strict `filter_study_ids` scoping; explicit column projections (`projections.ts`); `SECURITY DEFINER SET search_path = public, extensions` on RPC; `estimateTokenCount <= 1999`. |
| **V. Scoped Route Discipline** | PASS | Zero new page routes or Route Handlers; extends existing `/api/ai-search` only. |
| **VI. Verification & Deterministic Code Quality** | PASS | Covered by `pytest tests/test_chunk_transcripts.py`, `tsc --noEmit`, `vitest run tests/ai-search.test.ts tests/transcript-chunk-rag.test.ts tests/projections.test.ts`. |

**Gate Result**: ALL GATES PASS.

## Project Structure

```text
specs/031-transcript-chunk-rag/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── checklists/
│   └── requirements.md
└── contracts/
    └── transcript-chunk-rag.md

supabase/migrations/
└── 20261231020000_video_transcript_chunks.sql

pipeline/
├── chunk_transcripts.py
└── tests/
    └── test_chunk_transcripts.py

web/
├── src/
│   ├── lib/
│   │   ├── queries/
│   │   │   ├── projections.ts
│   │   │   ├── chunks.ts
│   │   │   └── studies.ts
│   │   └── ai-search/
│   │       └── context-builder.ts
│   ├── app/api/ai-search/
│   │   └── route.ts
│   └── components/search/
│       └── ai-synthesis-panel.tsx
└── tests/
    ├── ai-search.test.ts
    └── transcript-chunk-rag.test.ts
```

## Complexity Tracking

No Constitution Check violations; no complexity exceptions required.
