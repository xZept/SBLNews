# Problem Definition: Creator-Video-Driven Guideline Updates

- **Slug**: creator-video-guidelines
- **Created**: 2026-12-17
- **Inputs used**: intake.md | research.md | owner decisions (2026-12-17)

## Problem Statement

SBLNews administrators and evidence-based lifters lack an automated, zero-cost way to capture practical training claims from curated science-based lifting creator videos, power the public feed and AI search corpus with those videos, and translate extracted claims into reviewable guideline updates. Today, primary ingestion is limited to academic literature, leaving creator-synthesized training insights disconnected from the Living Evidence Matrix and requiring manual admin attachment.

## Affected Users & Stakeholders

- **Users**: SBLNews Administrators / Moderators — must manually attach creator commentary and cannot leverage curated creator videos to draft guideline diffs in `/admin/review` across the expanded training-variable matrix.
- **Users**: Evidence-Based Lifters (SBLNews Readers) — miss timely, practical training-variable takeaways synthesized by curated science-based lifting creators on `/` and `/api/ai-search`. `[NEEDS CLARIFICATION: End-user demand for creator-video-driven guideline diffs vs. peer-reviewed literature summaries is unverified.]`
- **Stakeholders**: SBLNews Project Owner — confirmed retiring PubMed ingestion in favor of curated creator videos (amending `.specify/memory/constitution.md` Principles I & II) and enforces `$0/month` free-tier, zero always-on compute constraints.

## Goals

- Retire PubMed/OpenAlex/journal RSS primary ingestion and replace the public `/` feed and `/api/ai-search` corpus with curated science-based lifting creator videos (retaining the 3-tier AI failover system).
- Map extracted creator claims to the expanded 19 canonical training variables (grouped under 3 core hubs) and draft human-in-the-loop (HITL) guideline diffs in `/admin/review` without mutating published guidelines automatically.
- Operate strictly within `$0/month` recurring cost, zero always-on compute, and no external orchestrators (Phased: YouTube first with native-only transcripts; Apify IG/TikTok + Telegram mobile drop deferred to Phase 2/3).

## Non-Goals

- Bypassing human-in-the-loop (HITL) approval or auto-publishing guideline changes.
- Introducing paid recurring services, always-on servers, or external orchestrators (e.g., n8n, Zapier).
- Ingesting uncurated/arbitrary fitness influencers outside the curated creator list.
- Automated IG/TikTok polling, Apify scraping, or Telegram mobile drop in initial Phase 1 delivery (deferred to Phase 2/3).
- Using Supadata's 2-credit/minute AI fallback transcription when native captions are missing (Option 2A: native-only).

## Success Metrics

- Percentage of new long-form YouTube videos (with native captions) from curated creators that are successfully transcribed, mapped to the 19 canonical training variables, and surfaced in `/` and `/admin/review` (baseline: `0%`).
- Monthly recurring infrastructure and API cost remains `$0/month` within free-tier quotas, including `< 100` Supadata native-caption credits/month (baseline: `$0/month`).
- Admin time required to review and resolve a creator-video-sourced guideline diff in `/admin/review` (baseline: unknown — `[NEEDS CLARIFICATION: Target review turnaround time and acceptable false-positive diff rate.]`).

## Cost of Inaction

SBLNews remains exclusively anchored to PubMed/OpenAlex/RSS primary literature. While this preserves `$0/month` operation, creator commentary remains a manual admin-entry workflow, and practical insights from curated science-based lifting creators are not systematically mapped to the 19 canonical training variables or surfaced for guideline updates.

## Open Questions

- `[NEEDS CLARIFICATION: Which specific curated YouTube channels are in the initial Phase 1 allowlist, and what is their expected combined monthly long-form video count (< 100/month)?]`
- `[NEEDS CLARIFICATION: Target review turnaround time and acceptable false-positive diff rate in /admin/review.]`
