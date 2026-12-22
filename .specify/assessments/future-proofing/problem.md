# Problem Definition: Future-Proofing Video Coverage & Creator-Specific Search

- **Slug**: future-proofing
- **Created**: 2026-12-22
- **Inputs used**: intake.md | research.md

## Problem Statement

As SBL News adds new training guideline variables over time, previously ingested creator videos are left untagged and un-indexed against those new variables, leaving variable views incomplete. Meanwhile, readers asking natural-language, creator-specific questions in AI search can miss relevant videos from that creator when they do not manually select a channel filter, or receive stale answers after new videos are published or updated.

## Affected Users & Stakeholders

- **Users — Readers / Lifters using guidelines & AI search**: See incomplete historical video coverage on newly added guideline variables, miss relevant videos when phrasing creator-specific questions naturally (e.g., `"What does keenan do for chest?"`), and may see outdated synthesized answers until cached entries expire.
- **Users — Site administrators / moderators**: Have no safe, repeatable way to backfill or re-tag previously ingested videos for new variables without risking unpublishing live videos or spending scarce transcript credits.
- **Stakeholders — Repository owner**: Controls API budget (Gemini free-tier pacing/quota, Supadata `< 100/month` caption cap), moderation workload, and roadmap priorities.

## Goals

- Keep historical creator-video coverage aligned with the evolving set of guideline variables without forcing admins to manually unpublish/re-approve live videos or re-fetch transcripts unnecessarily.
- Ensure natural-language questions that name a specific creator reliably surface that creator's relevant published videos, even without manual channel filtering.
- Keep AI search answers reasonably fresh after newly published or updated content changes the underlying evidence.
- Maintain low operational and quota overhead compatible with free-tier LLM and monthly caption limits.

## Non-Goals

- Indexing or exposing raw video transcripts to public search or end users.
- Changing the human-in-the-loop (HITL) governance principle for guideline consensus updates.
- Guaranteeing full re-extraction coverage for legacy/manual videos that have no retained transcript when caption credits are constrained.
- Building full analytics dashboards or a general-purpose user personalization system.

## Success Metrics

- **New-variable historical coverage**: Percentage of eligible previously ingested videos evaluated and tagged against a newly added guideline variable without manual SQL edits (baseline: `0%` automated — only future ingestions receive new variables).
- **Published-status preservation**: Number of already-published videos unintentionally reverted to `pending` during a re-tagging/backfill run (baseline: unknown / manual workaround currently risks reverting all re-processed rows).
- **Creator-specific query recall**: For a test set of natural-language creator + topic questions (e.g., `"What does keenan do for chest?"`), share of queries where at least one relevant published video from the named creator appears in the top 5 AI search citations without setting a manual channel filter (baseline: unknown).
- **Answer freshness**: Time between publishing/re-tagging a video and affected cached queries reflecting the updated evidence (baseline: up to `7` or `30` days depending on cache TTL).
- **Caption credit waste**: Extra paid/capped transcript credits consumed during re-tagging of videos that were already processed through the Apify pipeline (baseline: `0` target; not currently tracked as a dedicated workflow).

## Cost of Inaction

If nothing is done:
- Every newly added guideline variable (such as the 6 variables added in Round 2) starts empty of historical videos and only slowly fills in with future uploads.
- Readers who phrase questions naturally with a creator's name risk missing that creator's videos unless they know to use the channel filter dropdown.
- Cached AI search answers can remain stale for 7–30 days after new videos are published or existing videos are updated.
- Admins remain reliant on ad-hoc manual SQL workarounds that risk unpublishing live videos and losing operational visibility.

## Open Questions

- [NEEDS CLARIFICATION: How many total rows currently exist in `public.studies`, `public.creator_videos`, and `public.video_transcripts`?]
- [NEEDS CLARIFICATION: Should re-tagging older videos perform full claim/embedding regeneration or a lighter variable-only pass, and should already-published videos remain live during the process?]
- [NEEDS CLARIFICATION: Should manually submitted videos also retain transcripts for future re-extraction, subject to storage/policy constraints?]
- [NEEDS CLARIFICATION: For creator-specific questions that mention multiple creators or ambiguous short names, should AI search avoid hard exclusion and fall back to broader retrieval?]
- [NEEDS CLARIFICATION: Is automated cache invalidation required on publish/re-tag, or is a manual admin cache-clear / shorter TTL sufficient?]
- [NEEDS CLARIFICATION: Should legacy ingestion paths (`pipeline/src/cli.py` and `.github/workflows/daily-ingestion.yml`) be retired or kept?]
