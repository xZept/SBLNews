# Feature Specification: Transcript Chunk RAG & Timestamp Grounding

**Feature Branch**: `031-transcript-chunk-rag`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Master Specification Section 3 R4 & Section 4 M4 (`specs/031-transcript-chunk-rag`)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Grounded AI Answers with Exact Video Timestamp Jumps (Priority: P1)

A lifter uses Ask AI to ask a specific training question (e.g., *"How long should I rest between compound sets vs. isolation sets?"*). Behind the scenes, SBL News retrieves both the most relevant creator video breakdowns and the most relevant timestamped transcript chunks for those cited videos, injects bounded excerpts into the server-side synthesis prompt, and returns a cited answer plus clickable `?t=` jump links on each cited video card so the lifter can jump straight to the exact minute in the video where the creator explains the point.

**Why this priority**: Video-level summaries and 1-sentence claims often miss nuanced answers buried 8–15 minutes into a creator's video. Grounding Ask AI in timestamped transcript chunks makes answers noticeably more accurate and immediately verifiable on YouTube and `/study/[id]`.

**Independent Test**: Submit an Ask AI query via `POST /api/ai-search`; verify a single 768-dim query embedding is generated once, `match_video_transcript_chunks` is scoped strictly to the retrieved `citedStudies` IDs, the assembled LLM prompt stays under 2,000 tokens with `[S1 @ MM:SS]` chunk excerpts, the API response contains zero `chunk_text` and valid `relevant_timestamps`, and `AiSynthesisPanel` renders clickable `/study/[id]?t=<seconds>` jump links.

**Acceptance Scenarios**:

1. **Given** a visitor submits an uncached Ask AI question that matches 1–5 published creator videos (`citedStudies`), **When** `/api/ai-search` builds the synthesis context, **Then** it generates the 768-dim query embedding once, retrieves up to 6 relevant transcript chunks scoped strictly to those `citedStudies` IDs, and injects bounded `[Sx @ MM:SS]` excerpts into `<retrieved_studies>` while keeping total estimated prompt context at or below 1,999 tokens.
2. **Given** matching transcript chunks are found for a cited video `[S1]`, **When** `/api/ai-search` returns the `meta` SSE event (and caches the response), **Then** `citations[0].relevant_timestamps` contains deduplicated, sorted, duration-clamped integer seconds (`0 <= t <= duration_seconds`) and `AiSynthesisPanel` renders clickable `?t=` timestamp jump links to `/study/${study.id}?t=${sec}` (and outbound YouTube `&t=${sec}s`).
3. **Given** zero published creator videos match the query and filters, **When** `/api/ai-search` runs `getAiCitationStudies`, **Then** it does not query chunks, refunds the caller's quota, and returns `mode: "no_matching_studies"`.

---

### User Story 2 - Zero Public Raw Transcript Exposure & Strict Privacy (Priority: P1)

An external scraper, anonymous visitor, or signed-in user attempts to read `public.video_transcript_chunks`, invoke `public.match_video_transcript_chunks`, or inspect `/api/ai-search` network payloads to extract raw video transcripts. Every direct client database call is denied (`42501` / zero rows), and every API JSON / SSE / cache payload omits raw `chunk_text` entirely.

**Why this priority**: Constitution Principle II strictly prohibits exposing raw creator transcripts or verbatim chunk dumps publicly, protecting creator IP while keeping chunks strictly internal to server-side RAG grounding.

**Independent Test**: Verify via migration inspection and unit tests that `public.video_transcript_chunks` has RLS enabled, `REVOKE ALL FROM PUBLIC, anon, authenticated`, zero `anon`/`authenticated` policies, `match_video_transcript_chunks` is `SECURITY DEFINER` executable solely by `service_role`, and `/api/ai-search` responses/cache payloads contain zero `chunk_text` fields or raw chunk strings.

**Acceptance Scenarios**:

1. **Given** the `20261231020000_video_transcript_chunks.sql` migration is applied, **When** an `anon` or `authenticated` client queries `public.video_transcript_chunks` or calls `public.match_video_transcript_chunks`, **Then** PostgreSQL rejects access (`42501`) with zero rows returned.
2. **Given** `/api/ai-search` uses matched chunks to build the server-side prompt, **When** the `meta` SSE event, `done` SSE event, `cached` JSON response, or `ai_search_cache` record is written, **Then** none of those payloads contain `chunk_text` or verbatim chunk text.

---

### User Story 3 - Free-Tier Safe Top-200 Chunking & `halfvec(768)` Backfill CLI (Priority: P2)

An administrator runs `pipeline/chunk_transcripts.py` to segment, clean, and embed transcripts for up to the top 200 highest-signal published creator videos into `public.video_transcript_chunks` using `halfvec(768)` to stay well within Supabase Free's 500 MB storage ceiling (~15–25 MB incremental footprint).

**Why this priority**: Storing full `float32` `vector(768)` chunks for all videos would bloat Supabase Free storage, and ranking `studies` before checking transcript availability would waste top-200 slots on untranscribed videos.

**Independent Test**: Run `pytest tests/test_chunk_transcripts.py` verifying pre-ranking transcript filtering, batched `in.(...)` queries (`<= 40–50` IDs/request), HTML entity decoding, 1,800-char target / 2,400-char hard-cap segment chunking with 1–2 segment overlap, `< 20`-char trailing chunk merging, `start_seconds`/`end_seconds` clamping, Gemini `429`/`5xx` retry backoff, skip-already-chunked behavior, and `--force` orphan deletion before upsert.

**Acceptance Scenarios**:

1. **Given** `studies` contains both transcribed videos and manual/untranscribed videos, **When** `chunk_transcripts.py` selects candidates, **Then** it joins `studies` (`published`) -> `creator_videos` -> `video_transcripts` (non-empty `segments`) **before** slicing the top 200 by deterministic signal score.
2. **Given** a transcript contains HTML entities (`&#39;`), irregular whitespace, or a trailing `< 20`-char segment, **When** `chunk_transcript_segments` processes it, **Then** it decodes entities, normalizes whitespace, targets ~1,800 chars (hard cap 2,400 chars) with 1–2 segment overlap, merges trailing `< 20`-char fragments into the prior chunk (or skips `< 20`-char videos), and clamps `start_seconds` before `end_seconds` so `end_seconds >= start_seconds`.
3. **Given** `--force` is passed for a video whose new segmentation produces fewer chunks than before, **When** `chunk_transcripts.py` updates `video_transcript_chunks`, **Then** it deletes existing chunks for that `video_id` before upserting so no orphan higher-index chunks remain.

---

### Edge Cases

- **No matching chunks for cited studies**: If `match_video_transcript_chunks` returns `[]` or errors transiently, `/api/ai-search` gracefully proceeds using study-level metadata (`summary_takeaway`, `extracted_claims`, `research_anchors`, `limitations`).
- **Large PostgREST `in.(...)` filter lists**: `chunk_transcripts.py` batches all `in.(...)` queries to `<= 40` IDs per request to avoid HTTP `414 URI Too Long`.
- **Token budget pressure**: When 5 studies have long metadata plus matched chunks, `buildAiStudyContext` trims or drops chunk excerpts before ever dropping top-3 study metadata, guaranteeing `estimateTokenCount(contextText) <= 1999`.
- **Duration clamping**: Chunks or timestamps exceeding `study.duration_seconds` (or negative values) are clamped or discarded before rendering `?t=` pills.
- **Backward compatibility**: 1-arg calls to `buildAiStudyContext(citedStudies)` and 2-arg calls to `getAiCitationStudies(params, limit)` continue to work identically without requiring chunk data.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Migration `supabase/migrations/20261231020000_video_transcript_chunks.sql` MUST verify `pgvector >= 0.7.0`, create `public.video_transcript_chunks` with `embedding public.halfvec(768) NOT NULL`, generated `chunk_tsv`, `CHECK (char_length(btrim(chunk_text)) BETWEEN 20 AND 3000)`, `CHECK (end_seconds >= start_seconds)`, `UNIQUE (video_id, chunk_index)`, HNSW (`halfvec_cosine_ops`, `m = 16, ef_construction = 64`), GIN (`chunk_tsv`), and btree `(study_id, chunk_index)` indexes.
- **FR-002**: `public.video_transcript_chunks` MUST have RLS enabled, `REVOKE ALL` from `PUBLIC, anon, authenticated`, `GRANT ALL` to `service_role`, and zero `anon`/`authenticated` policies.
- **FR-003**: RPC `public.match_video_transcript_chunks(...)` MUST use `SECURITY DEFINER SET search_path = public, extensions`, join `public.studies` (`publication_status = 'published'`), fuse `chunk_tsv` FTS and `halfvec` cosine RRF (`k = 60.0`), clamp `match_limit` `1..12`, and grant `EXECUTE` solely to `service_role`.
- **FR-004**: `pipeline/chunk_transcripts.py` MUST filter to published studies with non-empty cached `video_transcripts.segments` prior to deterministic top-200 ranking, batch `in.(...)` queries to `<= 40–50` IDs, decode HTML entities, chunk with ~1,800-char target / 2,400-char hard cap / 1–2 segment overlap, merge `< 20`-char trailing chunks, clamp `start_seconds` before `end_seconds`, embed via `gemini-embedding-001` (`768` dims) with `429`/`5xx` retry backoff, skip already-chunked videos unless `--force` (deleting old chunks on `--force` before upserting), and support `--limit`, `--batch-size`, `--dry-run`, `--force`.
- **FR-005**: `/api/ai-search` MUST generate the 768-dim query embedding once per uncached request and reuse it across `getAiCitationStudies` and `matchVideoTranscriptChunks`, scoping chunk retrieval strictly to retrieved `citedStudies` IDs.
- **FR-006**: `buildAiStudyContext(citedStudies, matchedChunks = [])` MUST remain backward-compatible with 1-arg calls, inject `[Sx @ MM:SS]` chunk excerpts (`<= 260` chars), and enforce `estimateTokenCount(contextText) <= 1999`.
- **FR-007**: `/api/ai-search` MUST NEVER return `chunk_text` in JSON, SSE, or cache payloads; instead it MUST attach sanitized `relevant_timestamps: number[]` (`0 <= t <= duration_seconds`) to `AiCitationStudy` so `AiSynthesisPanel` renders clickable `/study/${study.id}?t=${sec}` jump links.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `pipeline\.venv\Scripts\python.exe -m pytest tests/test_chunk_transcripts.py` passes 100% covering ranking, batching, chunking, clamping, retry backoff, and `--force` orphan cleanup.
- **SC-002**: `npx tsc --noEmit` and `npx vitest run tests/ai-search.test.ts tests/transcript-chunk-rag.test.ts tests/projections.test.ts` pass 100% with zero TypeScript or runtime errors.
- **SC-003**: Prompt context token estimate remains strictly `<= 1999` tokens even with 5 studies and 6 matched chunks, and zero `chunk_text` appears in any client-facing `/api/ai-search` payload.
- **SC-004**: SQL migration passes static security & `pgvector` schema checks (`halfvec(768)`, strict `service_role`-only RLS, `SECURITY DEFINER SET search_path = public, extensions`).
