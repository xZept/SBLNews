# Idea Intake: Pivot Ingestion to Curated Creator Videos for Guideline Diffs

- **Slug**: creator-video-guidelines
- **Created**: 2026-12-17
- **Source**: pasted text
- **Type**: new-capability

## Idea (as captured)

> Pivot SBLNews primary ingestion from PubMed literature to curated science-based lifting creator videos (YouTube first, manual TikTok/IG URL submission second, automated social polling third) that map claims to canonical training variables and draft HITL guideline diffs for /admin/review. Hard constraints from .specify/memory/constitution.md: $0/month free tier, zero always-on compute (GitHub Actions cron + Supabase Free + Vercel Hobby), no external orchestrators (n8n/Zapier). Known external constraints to evaluate: YouTube Channel RSS (~15 recent videos, mixes Shorts, intermittent 404/500s from datacenter IPs since Dec 2025), Supadata transcript API (100 free credits/mo, 1 credit native / 2 credits per minute AI fallback), Apify Free ($5/mo hard-capped credit for IG/TikTok), Discord webhook alerts, and optional Telegram-to-Supabase Edge Function mobile drop.

## Restated

Shift SBLNews's primary content ingestion from PubMed literature to curated science-based lifting creator videos—phased across YouTube, manual TikTok/Instagram URL submissions, and automated social polling—to map extracted claims to canonical training variables and draft human-in-the-loop (HITL) guideline diffs for `/admin/review`. The system must operate within a $0/month free-tier budget with zero always-on compute and no external orchestrators, while accounting for known external API and scraping constraints.

## Origin & Context

- **Raised by**: User (via `/speckit-assess-intake`)
- **Trigger**: Strategic shift in SBLNews primary ingestion source from PubMed literature to creator videos, constrained by `.specify/memory/constitution.md` (`$0/month` free tier, zero always-on compute, no external orchestrators).

## First-Glance Unknowns

- [NEEDS CLARIFICATION: Which curated science-based lifting creators/channels are in scope for Phase 1 (YouTube), and how many videos per week/month are expected?]
- [NEEDS CLARIFICATION: What is the exact set of canonical training variables and the target format/schema for HITL guideline diffs in `/admin/review`?]
- [NEEDS CLARIFICATION: How does the 100 free credits/month Supadata limit constrain video volume and length, and what happens when credits are exhausted?]
- [NEEDS CLARIFICATION: How should intermittent YouTube Channel RSS 404/500s from datacenter IPs and Shorts filtering be handled within GitHub Actions cron?]
- [NEEDS CLARIFICATION: How will Apify Free ($5/mo hard-capped credit) be budgeted for IG/TikTok, and is the optional Telegram-to-Supabase Edge Function mobile drop in scope for initial delivery or deferred?]
