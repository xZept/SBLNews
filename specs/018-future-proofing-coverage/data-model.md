# Phase 1 Data Model: Future-Proofing Video Coverage & Creator-Specific Search

**Feature**: `018-future-proofing-coverage`  
**Date**: 2026-12-22

## Overview

This feature reuses existing Supabase PostgreSQL tables (`public.studies`, `public.creator_videos`, `public.video_transcripts`, `public.creators`, `public.curated_channels`, `public.guidelines`, `public.guideline_diffs`, `public.consensus_drift_alerts`, `public.ai_search_cache`, `public.pipeline_runs`) and introduces **one additive SQL migration** (`supabase/migrations/20261222000000_ai_cache_invalidation_and_reanalysis.sql`) with:
1. A `service_role`-only `SECURITY DEFINER` RPC `public.invalidate_ai_search_cache(...)` for full or targeted cache invalidation.
2. Three additive, backwards-compatible telemetry columns on `public.pipeline_runs` (`run_mode`, `reanalyzed_count`, `skipped_no_transcript`).

No new tables are created and no existing RLS policies on `public.video_transcripts` (strictly `service_role` only) are weakened.

---

## Entities & Field Touchpoints

### 1. Indexed Creator Video (`public.studies`)

- **Role**: Publicly queryable indexed creator video record surfaced on `/`, `/search`, `/study/[id]`, `/guidelines`, and `/api/ai-search`.
- **Fields Read During Re-Analysis Selection** (explicit projection, never `SELECT *`):
  - `id` (`uuid`, PK)
  - `youtube_video_id` (`text`, unique, 11-char ID — join key to `creator_videos.external_video_id`)
  - `channel_id` (`text | null`)
  - `creator_name` (`text`)
  - `publication_status` (`pending | published | rejected`)
  - `published_at` (`date`)
  - `duration_seconds` (`int | null`)
- **Fields Updated During Re-Analysis (`PATCH` by `id`)**:
  - `primary_hub` (`guideline_hub_type`)
  - `matched_guideline_slugs` (`text[]`) — filtered to active `public.guidelines.slug` values
  - `summary_takeaway` (`text`, 20–650 chars, non-verbatim)
  - `extracted_claims` (`jsonb`, 1–8 `ExtractedClaim` objects)
  - `limitations` (`text[]`)
  - `research_anchors` (`jsonb`, normalized DOI/PubMed anchors)
  - `cites_meta_analysis` (`boolean`)
  - `cites_human_rct` (`boolean`)
  - `is_trained_population` (`boolean`)
  - `claims_search_text` (`text`, concatenated non-verbatim claim + evidence context for FTS)
  - `embedding` (`vector(768)`, generated from non-verbatim title + creator + takeaway + claims)
  - `updated_at` (`timestamptz`)
- **Immutable During Re-Analysis (Preservation Invariants)**:
  - `publication_status` MUST NOT be modified (published videos remain `published`).
  - `upvote_count`, `comment_count`, `ingestion_source`, `youtube_video_id` MUST NOT be modified.

### 2. Internal Video Transcript (`public.video_transcripts`)

- **Role**: Private, `service_role`-only normalized caption segments staged from earlier ingestion.
- **Fields**:
  - `video_id` (`uuid`, PK, FK -> `public.creator_videos(id)`)
  - `provider` (`'seemuapps' | 'supreme_coder' | 'supadata'`)
  - `is_auto_generated` (`boolean`)
  - `segments` (`jsonb` array of `{ start: number, duration: number, text: string }`)
- **Security Invariants**:
  - RLS enabled with zero `anon`/`authenticated` policies; `REVOKE ALL` from `PUBLIC, anon, authenticated`.
  - Read solely by `/pipeline/ingest_apify.py` via `service_role`; joined in memory for Gemini synthesis only and never written to public columns or API responses.

### 3. Curated Creator Entry (`public.creators` & `public.curated_channels`)

- **Role**: Canonical allowlist of curated SBL creators used for both pipeline filtering (`--creator <creator_slug>`) and deterministic search creator detection.
- **Fields Projected for Web Creator Detection** (public read-only, `is_active = true`):
  - From `public.creators`: `youtube_channel_id`, `creator_slug`, `display_name`, `handle`, `is_active`
  - From `public.curated_channels`: `channel_id`, `display_name`, `is_active`
- **Derived Runtime Model (`CreatorMatchCandidate`)**:
  - `channelId`: `string` (`UC...`)
  - `displayName`: `string`
  - `creatorSlug`: `string | null`
  - `handle`: `string | null`
  - `aliases`: `readonly string[]` (normalized lowercase whole-word/phrase aliases; excludes stopwords and cross-creator ambiguous tokens)

### 4. Guideline Variable & Drift Proposals (`public.guidelines`, `public.guideline_diffs`, `public.consensus_drift_alerts`)

- **Role**: Canonical training variables (currently 25 across 3 hubs) and HITL review proposals.
- **State Transitions During Re-Analysis**:
  - `public.guidelines`: **Read-only** during re-analysis (never mutated by pipeline).
  - `public.guideline_diffs` & `public.consensus_drift_alerts`: New `(guideline_id, trigger_study_id)` proposals are inserted with `status = 'pending'` using `ignore-duplicates` so already-`approved` or `dismissed` alerts are never overwritten or reopened.

### 5. Cached AI Search Answer (`public.ai_search_cache`)

- **Role**: Shared 7- or 30-day TTL cache of synthesized AI answers keyed by deterministic SHA-256 `cache_key`.
- **Fields**:
  - `cache_key` (`text`, PK, 64-char hex SHA-256 of `${normalizedQuery}::${filterSignature}`)
  - `normalized_query` (`text`)
  - `filter_signature` (`text`, e.g., `hub=all|guideline=all|channel=all|research_anchored=false|trained=false`)
  - `answer_markdown` (`text`)
  - `citations` (`jsonb` array of 1–5 `AiCitationStudy` objects containing `id`, `youtube_video_id`, `creator_name`, etc.)
  - `tier_used` (`'groq' | 'openrouter' | 'gemini'`)
  - `created_at` (`timestamptz`)
  - `expires_at` (`timestamptz`)
- **Invalidation Rules (`public.invalidate_ai_search_cache`)**:
  - Full clear (`p_clear_all = true`): Deletes all rows from `public.ai_search_cache`.
  - Targeted invalidation (`p_clear_all = false`): Deletes rows matching any of:
    1. `p_channel_id IS NOT NULL` AND `filter_signature LIKE '%channel=' || p_channel_id || '%'`
    2. `p_study_ids IS NOT NULL` AND `EXISTS (SELECT 1 FROM jsonb_array_elements(citations) elem WHERE (elem->>'id')::uuid = ANY(p_study_ids))`
    3. `p_creator_tokens IS NOT NULL` AND `EXISTS (SELECT 1 FROM unnest(p_creator_tokens) tok WHERE tok <> '' AND normalized_query ~* ('(^|[^a-z0-9])' || regexp_replace(tok, '([.^$*+?()\[\]{}\\|])', '\\\1', 'g') || '($|[^a-z0-9])'))`
  - Returns integer count of deleted rows.

### 6. Pipeline Run Telemetry (`public.pipeline_runs`)

- **Additive Columns**:
  - `run_mode text NOT NULL DEFAULT 'ingest' CHECK (run_mode IN ('ingest', 'reanalyze'))`
  - `reanalyzed_count integer NOT NULL DEFAULT 0 CHECK (reanalyzed_count >= 0)`
  - `skipped_no_transcript integer NOT NULL DEFAULT 0 CHECK (skipped_no_transcript >= 0)`
- **Validation**: All existing columns default to `0` during `reanalyze` runs (`supreme_coder_ok = 0`, `supadata_ok = 0`, etc.), making zero-credit compliance directly auditable in `public.pipeline_runs`.
