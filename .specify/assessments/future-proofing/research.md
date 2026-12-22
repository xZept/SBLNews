# Idea Research: Future-Proofing Improvements for Video Retagging & AI Search

- **Slug**: future-proofing
- **Created**: 2026-12-22
- **Evidence confidence (overall)**: medium

## Users & Demand

- **Site owner / admin explicitly requested re-tagging older videos and creator-name detection in AI search** after adding new guideline variables (from 19 to 25) and testing creator-specific questions (`"What does keenan do for chest?"`). — [source: conversation intake `.specify/assessments/future-proofing/intake.md`] (confidence: high)
- **End-user search demand for creator-specific queries** (e.g., asking what a specific creator says about a muscle group or lift) is expected in a creator-video aggregator, but no analytics/query log data is stored in the repo to quantify frequency. — [ASSUMPTION] (confidence: low)
- **No user telemetry or search-miss logs exist** in `public.ai_search_cache` or `/api/ai-search`; only successful cached syntheses are persisted (`put_cached_ai_synthesis`), while `no_matching_studies` outcomes are returned without logging. — [source: `web/src/app/api/ai-search/route.ts` L145-L162; `supabase/migrations/0011_ai_search_cache_and_quota.sql`] (confidence: high)

## Prior Art

- **Dynamic guideline loading already exists in ingestion**:
  - `pipeline/ingest_apify.py` (`pg.fetch_guidelines()`, L1079-L1081) and `web/src/lib/ingestion/manual-youtube-ingest.ts` (L597-L611) both load active guideline slugs from `public.guidelines` at runtime rather than hardcoding the 19 canonical slugs (hardcoded `CANONICAL_19_GUIDELINE_SLUGS` is only a fallback). — [source: `pipeline/ingest_apify.py` L70-L90, L725-L728, L1079-L1081; `pipeline/src/extraction/gemini_extractor.py` L60-L68] (confidence: high)
  - However, **no re-extraction / re-tagging command exists**: `discover_youtube.py` supports `--mode backfill` for discovering older YouTube uploads (`discover_youtube.py` L513-L515), while `ingest_apify.py` only drains `status = 'transcribed'`, `status = 'discovered'`, and retryable `status = 'transcript_failed'` rows. — [source: `pipeline/discover_youtube.py` L399, L513-L515; `pipeline/ingest_apify.py` L1084-L1107] (confidence: high)
- **Cached transcripts already exist for Apify pipeline videos**:
  - `public.video_transcripts` (service-role only) stores normalized caption segments keyed by `video_id`. Step 1 of `ingest_apify.py` reads these cached rows without re-calling Apify or Supadata. — [source: `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql` L65-L73; `pipeline/ingest_apify.py` L468-L492, L1084-L1093] (confidence: high)
  - Manual admin URL ingestions (`web/src/lib/ingestion/manual-youtube-ingest.ts` L622-L624) and the legacy RSS CLI (`pipeline/src/cli.py`) discard transcripts in memory and do **not** write to `public.video_transcripts`. — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts` L622-L624; `pipeline/src/cli.py`] (confidence: high)
- **Dual-table creator model already has atomic sync RPCs**:
  - Migration `20261220000000_ux_improvement_round2.sql` introduced `create_curated_channel_sync` and `update_curated_channel_sync` to keep `public.curated_channels` and `public.creators` synchronized, and expanded `public.guidelines` from 19 to 25 variables. — [source: `supabase/migrations/20261220000000_ux_improvement_round2.sql` L11-L263, L265-L439] (confidence: high)
  - When those 6 variables were added in `20261220000000_ux_improvement_round2.sql`, no backfill ran on existing `studies` or `creator_videos`. — [source: `supabase/migrations/20261220000000_ux_improvement_round2.sql`] (confidence: high)
- **Hybrid search already combines FTS + pgvector RRF with optional `filter_channel_id`**:
  - `search_studies_hybrid` already accepts `filter_channel_id text DEFAULT NULL` and uses `search_tsv` (title A, creator_name A, summary_takeaway B, claims_search_text B) plus 768-dim `gemini-embedding-001` cosine distance. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql` L180-L186, L698-L824] (confidence: high)
  - `web/src/app/api/ai-search/route.ts` and `web/src/lib/queries/studies.ts` pass `channelId` only when explicitly provided in the request payload; they do not detect creator names in `q`. — [source: `web/src/lib/queries/studies.ts` L483-L520; `web/src/lib/validations/ai-search.ts` L12-L35] (confidence: high)
- **Previous specs in `specs/` show steady incremental hardening**:
  - `005-ai-literature-search`, `007-search-improvement`, `011-admin-indexed-variables`, `013-creator-video-guidelines`, `015-youtube-creator-ingestion`, `016-transcript-pipeline-hardening`, `017-ux-improvement-2`. — [source: `specs/` directory listing] (confidence: high)

## Market & Context

- **Current workaround for re-tagging older videos**: manually flipping `creator_videos.status` back to `'transcribed'` in SQL and running `python pipeline/ingest_apify.py --max-videos N`. However, `upsert_study_for_review` unconditionally writes `"publication_status": "pending"` (`pipeline/ingest_apify.py` L1296-L1301), which would unpublish already-live videos until an admin re-approves them in `/admin/review`. — [source: `pipeline/ingest_apify.py` L1084-L1093, L1296-L1301] (confidence: high)
- **Current workaround for creator-specific AI search**: users must manually pick a creator from the channel filter dropdown rather than typing `"What does keenan do for chest?"`. Without the filter, only the top 5 videos across all creators enter the LLM context (`context-builder.ts` L168), so creators with paraphrases (`"pecs"` vs `"chest"`) can be crowded out. — [source: `web/src/lib/ai-search/context-builder.ts` L168; `web/src/app/api/ai-search/route.ts` L145] (confidence: high)
- **Cost of doing nothing**:
  - Every time a new guideline variable is added (via `/guidelines` admin UI or SQL migration), the new variable page starts with 0 older videos attached, and only future ingestions populate it. — [source: `web/src/lib/actions/moderation.ts` L341-L469] (confidence: high)
  - `ai_search_cache` serves cached answers for 7 or 30 days (`AI_CACHE_TTL_DAYS`) with no invalidation hook when new videos are published, existing videos are re-extracted, or guidelines change. — [source: `web/src/lib/ai-search/config.ts` L53-L57; `supabase/migrations/0011_ai_search_cache_and_quota.sql` L267-L320] (confidence: high)
  - In `ingest_apify.py`, `summary_json` and `studies.matched_guideline_slugs` are not indexed in `search_tsv` or `embedding`, so pure tag updates do not improve free-text AI search unless claims/embeddings are also regenerated. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql` L180-L186; `pipeline/ingest_apify.py` L868-L881] (confidence: high)

## Data & Constraints

- **Re-extraction API pacing & quotas**:
  - `ingest_apify.py` paces every Gemini call by 6–8 seconds (`PACE_MIN_SECONDS = 6.0`, `PACE_MAX_SECONDS = 8.0`) and makes 2 Gemini calls per actionable video (extraction + 768-dim embedding). Re-extracting 100 videos therefore takes ~20–25+ minutes (pacing alone) plus 200 Gemini requests, and triggers `GeminiDailyQuotaExhausted` stop-on-429 logic. — [source: `pipeline/ingest_apify.py` L56-L58, L1182-L1242] (confidence: high)
- **Supadata / Apify transcript constraints**:
  - Re-extraction from `public.video_transcripts` costs **0** Apify/Supadata credits, but only works for videos ingested through `ingest_apify.py`. — [source: `pipeline/ingest_apify.py` L1084-L1093] (confidence: high)
  - Manual admin URL ingestions use `mode=native` Supadata credits capped at `< 100/month` (`DEFAULT_MONTHLY_CAPTION_CAP = 95`, `MAX_MONTHLY_CAPTION_CAP = 99`). — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts` L16-L17] (confidence: high)
- **Prompt/context budget in AI search**:
  - `buildAiStudyContext` caps context at `< 2,000` tokens (`MAX_AI_CONTEXT_TOKENS = 1999`) across 3–5 retrieved items, with zero raw transcripts. — [source: `web/src/lib/ai-search/context-builder.ts` L3, L168] (confidence: high)
- **Inference failover & timeouts**:
  - `/api/ai-search` uses a 3-tier streaming failover (`Groq` 6s → `OpenRouter :free` 7s → `Gemini` 8s) and `generateQueryEmbedding` has a 4s timeout falling back to keyword-only search. — [source: `web/src/lib/ai-search/config.ts` L37-L39; `web/src/lib/queries/embeddings.ts` L31] (confidence: high)
- **Cache key structure**:
  - `cache_key` is SHA-256 of `normalizedQuery::filterSignature`, where `filterSignature` includes `hub`, `guideline`, `channel`, `research_anchored`, and `trained`. If creator-name detection modifies `channelId` before computing the cache key, `"keenan chest"` and `"chest" + filter=keenan` will share or cleanly isolate keys; if applied after, cache hits could collide across modes. — [source: `web/src/lib/ai-search/cache-key.ts` L23-L66; `web/src/app/api/ai-search/route.ts` L110-L125] (confidence: high)
- **Dual-table drift & legacy code paths**:
  - Both `public.curated_channels` (read by `web` and legacy `src/cli.py`) and `public.creators` (read by `discover_youtube.py` and `ingest_apify.py`) still exist. Legacy `pipeline/src/cli.py` and `.github/workflows/daily-ingestion.yml` (schedule disabled) remain in the repo alongside active `.github/workflows/ingest-youtube.yml`. — [source: `web/src/lib/queries/admin.ts` L350-L422; `.github/workflows/daily-ingestion.yml` L4-L6; `.github/workflows/ingest-youtube.yml`] (confidence: high)
- **Channel display names / aliases**:
  - In `0016_update_curated_channels.sql`, one channel has a parenthetical alias (`Hypertrophy Academy (Dxklan)`), others are short/multi-word (`Keenan Malloy`, `Elijah Mundy`, `TNF`), and 2 are placeholders (`Pending Resolve 5`, `Pending Resolve 6`). Naive substring matching could false-match short names like `TNF` or fail on first-name/handle variants (`dxklan`, `keenan`). — [source: `supabase/migrations/0016_update_curated_channels.sql` L10-L16] (confidence: high)
- **Guideline slugs & FTS**:
  - `createGuidelineVariableAction` derives slugs automatically from `variableName`, prevents duplicates, and inserts into `public.guidelines`, but does not notify any pipeline or re-tagger. — [source: `web/src/lib/actions/moderation.ts` L341-L469] (confidence: high)
- **Search query `is_actionable_training_advice` / `publication_status`**:
  - `search_studies_hybrid` only searches `publication_status = 'published'`; `pending` rows (e.g., awaiting HITL approval) are invisible to AI search. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql` L759] (confidence: high)
- **Admin UI & RLS security**:
  - `public.video_transcripts` is strictly `service_role` only; no client or `authenticated` admin session can read transcripts directly. Any re-extraction trigger must run via server/GitHub Actions (`service_role`). — [source: `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql` L164-L166] (confidence: high)

## Evidence Against the Idea

- **Re-extracting all older videos on every variable addition is slow and quota-heavy** under free-tier Gemini pacing (6–8s/call × 2 calls/video). Adding a niche variable may only justify re-tagging a targeted subset or doing a cheap slug-only tag pass rather than full re-extraction. — [source: `pipeline/ingest_apify.py` L56-L58, L1182-L1242] (confidence: high)
- **Manual/legacy videos lack cached transcripts**, so re-extraction cannot guarantee 100% coverage of older videos without spending scarce Supadata credits (`< 100/month`). — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts` L16-L17, L622-L624] (confidence: high)
- **Automatic hard-filtering by detected creator name can hurt recall** on comparison questions (e.g., `"How does Keenan differ from TNF on volume?"`) or ambiguous/common words matching a future creator's name or short handle (e.g., `"TNF"`). — [ASSUMPTION based on `0016_update_curated_channels.sql` L10-L16] (confidence: medium)
- **Automatic cache invalidation on every publish could raise inference spend/rate-limit hits** on Tier 1–3 free providers if videos are published in batches, reducing cache hit rate for unrelated queries (unless invalidation is scoped to affected creators/topics or deferred). — [source: `web/src/app/api/ai-search/route.ts` L114-L125; `web/src/lib/ai-search/config.ts` L26-L39] (confidence: medium)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: How many total rows currently exist in `public.studies`, `public.creator_videos`, and `public.video_transcripts` (live DB counts are not checked in this repo scan)?]
- [NEEDS CLARIFICATION: Should re-tagging older videos be a full Gemini re-extraction (updating claims, embeddings, and drift alerts) or a lightweight variable-matching pass, and should it preserve `publication_status = 'published'`?]
- [NEEDS CLARIFICATION: Should `web/src/lib/ingestion/manual-youtube-ingest.ts` also cache transcripts in `public.video_transcripts` going forward (subject to copyright/storage policy)?]
- [NEEDS CLARIFICATION: For creator-name detection, should multi-creator questions (`"Keenan vs TNF"`) or ambiguous matches fall back to unfiltered hybrid search, or boost matching creators rather than hard-filtering?]
- [NEEDS CLARIFICATION: Is `ai_search_cache` invalidation needed per-publish/per-reextract, or is a shorter TTL / admin "clear cache" button sufficient?]
- [NEEDS CLARIFICATION: Should legacy `pipeline/src/cli.py` and `.github/workflows/daily-ingestion.yml` be archived/removed, or retained for emergency manual runs?]

## Sources

- Repository files inspected read-only (no external URLs fetched).
- `.specify/assessments/future-proofing/intake.md`
- `pipeline/ingest_apify.py`
- `pipeline/discover_youtube.py`
- `pipeline/src/cli.py`
- `pipeline/src/extraction/gemini_extractor.py`
- `web/src/app/api/ai-search/route.ts`
- `web/src/app/admin/review/page.tsx`
- `web/src/lib/ai-search/cache-key.ts`
- `web/src/lib/ai-search/config.ts`
- `web/src/lib/ai-search/context-builder.ts`
- `web/src/lib/ai-search/failover-client.ts`
- `web/src/lib/ai-search/quota-and-cache.ts`
- `web/src/lib/ingestion/manual-youtube-ingest.ts`
- `web/src/lib/actions/moderation.ts`
- `web/src/lib/queries/admin.ts`
- `web/src/lib/queries/embeddings.ts`
- `web/src/lib/queries/studies.ts`
- `web/src/lib/validations/ai-search.ts`
- `supabase/migrations/0011_ai_search_cache_and_quota.sql`
- `supabase/migrations/0015_creator_video_guidelines_pivot.sql`
- `supabase/migrations/0016_update_curated_channels.sql`
- `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`
- `supabase/migrations/20261220000000_ux_improvement_round2.sql`
- `.github/workflows/daily-ingestion.yml`
- `.github/workflows/ingest-youtube.yml`
