# Idea Intake: Future-Proofing Improvements for Video Retagging & AI Search

- **Slug**: future-proofing
- **Created**: 2026-12-22
- **Source**: pasted text + conversation context (referencing `pipeline/ingest_apify.py`, `pipeline/src/cli.py`, `web/src/lib/ingestion/manual-youtube-ingest.ts`, `web/src/lib/actions/moderation.ts`, `web/src/lib/queries/studies.ts`, `web/src/app/api/ai-search/route.ts`, `web/src/lib/ai-search/context-builder.ts`, and `supabase/migrations/0015_creator_video_guidelines_pivot.sql`)
- **Type**: improvement

## Idea (as captured)

> "I want you to assess the whole app for future proofing improvements such as those described in this convesation. To be specific, if it is realistic: 
> 1. I want older videos to be retagged.
> 2. I want to add a lightweight creator-name detector.
> 3. Other improvements decribed in this conversation and you're free to add more."

## Restated

Assess the SBL News application and ingestion/search pipeline for practical future-proofing improvements, specifically covering re-tagging or re-extracting previously ingested videos when new guideline variables are added, adding lightweight creator-name detection to AI search queries, and addressing related gaps surfaced in the conversation (plus any other realistic future-proofing items).

## Origin & Context

- **Raised by**: Repository owner (user) in this conversation
- **Trigger**: Questions about how newly added guideline variables propagate to older ingested videos and whether AI search reliably retrieves creator-specific questions such as `"What does keenan do for chest?"`

## First-Glance Unknowns

- [NEEDS CLARIFICATION: Should re-tagging older videos only update `matched_guideline_slugs`, or also re-run Gemini extraction to regenerate `extracted_claims`, `claims_search_text`, `embedding`, and proposed guideline diffs?]
- [NEEDS CLARIFICATION: How should previously ingested videos without cached rows in `public.video_transcripts` (e.g., manual admin URL ingestions or legacy CLI runs) be handled?]
- [NEEDS CLARIFICATION: For creator-name detection in AI search, should a detected creator act as a hard filter (`filter_channel_id`), a ranking boost, or a fallback when hybrid search returns few creator-specific matches?]
- [NEEDS CLARIFICATION: Should `ai_search_cache` be invalidated automatically when new videos are published or existing videos are re-extracted?]
- [NEEDS CLARIFICATION: What is the acceptable Gemini API cost, runtime, and moderation workload (e.g., keeping `publication_status = 'published'` vs. re-queuing to `/admin/review`) for backfill/re-extraction jobs?]
- [NEEDS CLARIFICATION: Which additional areas of the app (ingestion, schema, search, caching, admin tooling, observability) are highest priority for this assessment?]
