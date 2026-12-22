# Decision: Future-Proofing Video Coverage & Creator-Specific Search

- **Slug**: future-proofing
- **Decided**: 2026-12-22
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Codebase evidence confirms new variables (including the 6 added in Round 2) leave historical videos untagged, re-running `ingest_apify.py` demotes live videos to `pending`, and natural-language creator queries lack automatic creator routing or cache freshness controls. |
| Evidence strength | adequate | Codebase behavior, quota/pacing limits, and failure modes are verified with high confidence in `research.md`, and owner demand is explicit, though live database row counts and end-user query-miss telemetry remain unmeasured. |
| Value vs. inaction | strong | Solving these gaps populates historical evidence under new guideline variables, prevents accidental unpublishing during backfills, improves recall for natural creator queries (`"What does keenan do for chest?"`), and avoids 7–30 day stale cached answers. |
| Feasibility / appetite | strong | Option A (`small` appetite) reuses existing `public.video_transcripts` staging, paced Gemini extraction, `search_studies_hybrid` channel filtering, and `public.ai_search_cache` with zero new services or SDKs. |
| Strategic fit | strong | Aligns cleanly with SBL News Constitution v2.2.1 Principles I–VI (`$0/month` free-tier operation, zero public raw transcripts, deterministic non-LLM retrieval routing, HITL `/admin/review` drift governance, and strict 8-page / 2-route-handler scope). |
| Risk posture | strong | Major risks—accidental unpublishing, Gemini daily quota exhaustion, over-aggressive creator filtering on comparison/ambiguous queries, and cache thrashing on bulk moderation—are identified and bounded by Option A's scope. |

## Verdict & Rationale

**Verdict: `go` (Option A — Minimal Operational Patch).**

Problem validity, value over inaction, feasibility, strategic fit with Constitution v2.2.1, and risk posture all rate `strong`, and evidence strength is `adequate` based on verified repository mechanics and explicit owner confirmation (`"Proceed with A"`). While live production row counts and end-user search-miss frequency are currently unmeasured, Option A intentionally avoids speculative orchestration infrastructure (`Option B`) and delivers bounded, zero-extra-credit improvements that directly address the confirmed gaps within free-tier constraints.

## If go — Handoff to `/speckit-specify`

- **Problem**: When new guideline variables are added, previously ingested creator videos remain untagged (and current re-run workarounds risk unpublishing live videos), while natural-language creator-specific questions in AI search can miss that creator's videos without manual channel filtering or return stale cached answers after content updates.
- **Chosen approach**: **Option A — Minimal Operational Patch** (`small` appetite):
  1. An on-demand, bounded re-tagging/re-extraction mode in `/pipeline` (callable via CLI / manual GitHub Actions dispatch) for previously ingested videos that have cached `public.video_transcripts`, consuming zero Apify/Supadata credits, preserving `publication_status = 'published'` on already-live `public.studies` rows, and routing any newly proposed guideline diffs strictly to HITL review (`public.guideline_diffs` / `public.consensus_drift_alerts`).
  2. Lightweight, deterministic (non-LLM) creator-name/handle/alias detection in `/web` AI search (and/or hybrid search preprocessing) that prioritizes or scopes retrieval when a single curated creator is unambiguously referenced in `q`, while falling back safely to unfiltered hybrid search when zero or multiple creators—or ambiguous tokens—are detected, keeping `normalizeAiQueryKey` cache keys consistent.
  3. A lightweight AI search cache freshness mechanism (an admin-only cache invalidation control in `/admin/review` and/or scoped cache invalidation after video publish/re-extraction batches) that avoids runaway free-tier inference churn during bulk moderation.
- **In scope / out of scope**:
  - *In scope*: On-demand cached-transcript re-extraction preserving `published` status; deterministic single-creator detection with safe fallback and cache-key consistency; controllable `public.ai_search_cache` invalidation within existing routes (`/admin/review`, `/api/ai-search`) and pipeline scripts.
  - *Out of scope*: Automatic background backfill triggered from `/guidelines` UI; storing or backfilling raw transcripts for manual-admin or legacy CLI videos; public raw transcript exposure; LLM query rewriting or multi-creator routing; search-miss analytics dashboards; retiring legacy workflow files; adding new routes outside the 8 approved pages and 2 internal Route Handlers.
- **Success metrics**:
  - `100%` of targeted historical videos with cached `public.video_transcripts` can be evaluated and updated for newly added guideline variables without manual SQL edits and with `0` extra Apify/Supadata caption credits spent.
  - `0` already-published videos unintentionally reverted to `pending` during a re-tagging/re-extraction run (while any new consensus drift proposals still land in `pending` HITL review).
  - Unambiguous single-creator natural-language queries (e.g., `"What does keenan do for chest?"`) retrieve relevant published videos from that creator in the top-5 `/api/ai-search` citations without requiring manual channel filter selection, while multi-creator queries (`"Keenan vs TNF"`) do not exclude either creator.
  - Updated or newly published creator evidence can be reflected in `/api/ai-search` immediately after cache invalidation rather than waiting out the 7–30 day TTL.
- **Carried-forward open questions**:
  - Whether on-demand re-tagging should support both full Gemini re-extraction (refreshing `extracted_claims`, `claims_search_text`, `embedding`, and `matched_guideline_slugs`) and/or filtering by creator/video batch size (`--max-videos`, `--creator`, status selection).
  - Whether single-creator detection in `/api/ai-search` should apply `filter_channel_id` with an automatic fallback to unfiltered hybrid search if `0` results match, or blend/boost creator matches within the top-5 citation window.
  - Whether `public.ai_search_cache` freshness should combine an explicit admin "Clear AI Cache" action in `/admin/review` with targeted invalidation on publish/re-extraction, or use one primary mechanism.
