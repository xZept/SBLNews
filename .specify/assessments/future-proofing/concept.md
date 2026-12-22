# Concept: Future-Proofing Video Coverage & Creator-Specific Search

- **Slug**: future-proofing
- **Created**: 2026-12-22
- **Recommended option**: Option A — Minimal Operational Patch

## Options

### Option A — Minimal Operational Patch
- **Sketch**: Deliver the smallest set of targeted improvements that directly close the gaps surfaced in research: (1) an on-demand re-tagging/re-extraction run for previously ingested videos that reuses cached transcripts, consumes zero extra caption credits, and preserves `published` status so live videos are never unpublished; (2) lightweight, deterministic creator-name detection in AI search that narrows or prioritizes retrieval when a single curated creator is unambiguously named (e.g., `"What does keenan do for chest?"`) while falling back to standard hybrid search for multi-creator or ambiguous queries; and (3) a simple cache-freshness control (scoped invalidation on publish/re-tag or a manual admin cache-clear action) so new or updated videos are reflected without waiting 7–30 days.
- **Appetite**: small
- **Trade-offs**: Wins immediate, practical value across all three user pain points (new-variable historical coverage, creator-specific search recall, and answer freshness) while staying well within free-tier LLM and monthly caption limits. Sacrifices automatic background backfill when a variable is created in the UI, leaves legacy/manual videos without cached transcripts uncovered unless manually tagged, and does not add search-miss analytics.
- **Rabbit holes**: Trying to make creator-name detection handle arbitrary nicknames, typos, or complex multi-creator comparisons via an extra LLM call (adds latency and quota cost); over-building a full job scheduler in the web app instead of running bounded on-demand batches; invalidating the entire AI search cache on every single video approval during bulk moderation.

### Option B — Full Continuous Backfill & Smart Search Lifecycle
- **Sketch**: Build a comprehensive future-proofing layer: everything in Option A, plus automatic backfill queuing whenever an admin adds a new guideline variable, transcript caching for manually submitted admin videos so future re-tags cover 100% of new ingestions, automatic scoped cache invalidation on every publish/re-tag, lightweight logging of zero-result AI search queries to measure real demand, and retirement/cleanup of legacy ingestion workflows.
- **Appetite**: medium
- **Trade-offs**: Wins hands-off operational maturity, broader transcript coverage over time, and real telemetry to guide future search work. Sacrifices delivery speed and introduces higher coordination risk across the web app, pipeline, and database; also requires revisiting the storage policy for manually submitted transcripts and handling long-running quota-exhausted backfill queues cleanly.
- **Rabbit holes**: Queue state management and progress UI in `/admin/review` for multi-day free-tier Gemini backfills; reconciling legacy manual videos that were already ingested without transcripts; privacy/storage review for retaining manual-submission transcripts.

### Option C — Status Quo / Manual Workarounds Only
- **Sketch**: Build nothing new. Admins continue tagging older videos for new variables manually in SQL when needed, users rely on the existing channel filter dropdown for creator-specific queries, and cached AI answers refresh naturally when their 7- or 30-day TTL expires.
- **Appetite**: small (zero engineering effort)
- **Trade-offs**: Zero engineering or quota risk. Sacrifices historical coverage on newly added guideline variables (including the 6 Round 2 variables), leaves natural-language creator queries prone to being crowded out of the top-5 LLM context, and retains the risk of accidental unpublishing if the current pipeline workaround is used.
- **Rabbit holes**: Ad-hoc SQL edits drifting out of sync with `extracted_claims`, `claims_search_text`, and `embedding`.

## Recommendation

Recommend **Option A — Minimal Operational Patch**.

It directly addresses every goal in `problem.md`—historical variable coverage without unpublishing live videos or spending caption credits, higher recall on natural-language creator queries like `"What does keenan do for chest?"`, and controllable AI cache freshness—within a `small` appetite that respects SBL News's free-tier Gemini pacing and `< 100/month` Supadata cap. Because live DB volumes and real user query logs are not yet measured (`research.md` evidence confidence: `medium`), Option A delivers the core value quickly without over-investing in Option B's orchestration and lifecycle machinery before demand is proven.

## Out of Scope (for the recommended option)

- Automatic background backfill triggered directly from the `/guidelines` admin UI.
- Retaining or backfilling raw transcripts for manually submitted admin videos or legacy CLI videos.
- Exposing raw video transcripts to public search or end users.
- LLM-based query rewriting or multi-creator comparison routing in AI search.
- Search-miss analytics dashboards or retiring legacy pipeline workflows in the same effort.
- Changing human-in-the-loop (HITL) approval requirements for guideline consensus drift updates.

## Assumptions to Validate

- The majority of active historical videos were ingested through the Apify pipeline and therefore have cached transcripts available for zero-credit re-extraction.
- A bounded, paced on-demand batch (rather than an automated full-catalog sweep) fits comfortably within the owner's daily Gemini free-tier quota for the current catalog size.
- Curated creator names, aliases (e.g., `Hypertrophy Academy (Dxklan)`), and handles can be matched deterministically with high precision and safe fallback when multiple or ambiguous names appear.
- Preserving `publication_status = 'published'` during re-tagging (while still routing any newly proposed guideline diffs to HITL review) matches the owner's moderation expectations.
- Either a manual admin cache-clear control or simple cache invalidation after a batch publish/re-tag satisfies freshness needs without spiking free-tier inference usage.
