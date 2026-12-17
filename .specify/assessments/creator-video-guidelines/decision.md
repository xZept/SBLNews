# Decision: Creator-Video-Driven Guideline Updates

- **Slug**: creator-video-guidelines
- **Decided**: 2026-12-17
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | adequate | Owner-driven pivot to retire PubMed ingestion, power `/` and `/api/ai-search` with curated creator videos, and draft HITL guideline diffs in `/admin/review` across 19 canonical training variables (though end-user demand over primary literature remains unverified). |
| Evidence strength | adequate | Repository schema/workflow constraints and external free-tier limits (Supadata 100 credits/month at 1 credit native vs. 2 credits/min AI fallback, YouTube RSS 15-video cap & datacenter 404/500s, Apify Free $5/month limits) are well-cited (`medium` confidence). |
| Value vs. inaction | adequate | Option A automates translating timely creator syntheses into `/` feed items and reviewable `/admin/review` guideline diffs at `$0/month`, whereas inaction leaves creator insights manual and disconnected from `/guidelines`. |
| Feasibility / appetite | adequate | Option A (YouTube-first, Option 2A native-only transcripts, manual URL submission in `/admin/review`, Discord webhook alerts, Apify/Telegram deferred to Phase 2/3) fits a `medium` (2–3 week) appetite at `$0/month` with zero always-on compute. |
| Strategic fit | adequate | Owner explicitly confirmed retiring PubMed ingestion, replacing the `/` and `/api/ai-search` corpus (keeping 3-tier AI failover), and amending `.specify/memory/constitution.md` Principles I & II via `/speckit-constitution` prior to specification. |
| Risk posture | adequate | Option 2A eliminates 2-credit/min Supadata quota exhaustion, deferring Apify/Telegram eliminates fragile social scraping and webhook surface in v1, and mandatory HITL approval in `/admin/review` prevents unreviewed guideline mutations. |

## Verdict & Rationale

**Verdict: `go`** (conditioned on running `/speckit-constitution` first to amend `.specify/memory/constitution.md` Principles I & II before `/speckit-specify`).

All six scorecard criteria rate `adequate`. By confirming **Option A** with **Option 2A (native-only Supadata transcripts)**, **deferring Apify IG/TikTok scraping and Telegram mobile drop to Phase 2/3**, and **amending the constitution** to replace PubMed primary ingestion with curated YouTube creator videos (while retaining the 3-tier AI failover and HITL `/admin/review` governance), the concept is bounded, `$0/month`-viable, and ready for specification.

## If needs-clarification

Not applicable — verdict is `go`.

## If go — Handoff to `/speckit-specify`

- **Problem**: Retire PubMed/OpenAlex/journal RSS ingestion and replace SBLNews's `/` feed and `/api/ai-search` corpus with curated science-based lifting YouTube creator videos that map claims to 19 canonical training variables (3 hubs) and draft HITL guideline diffs for `/admin/review` at `$0/month` with zero always-on compute.
- **Chosen approach**: **Option A** — YouTube-first ingestion via GitHub Actions cron (YouTube RSS `UULF` long-form filter + retry handling) + Supadata native-only transcripts (`1 credit/video`, Option 2A) + Gemini extraction & `768`-dim embeddings + 3-tier AI failover for `/api/ai-search` + HITL `/admin/review` (with manual URL submission) + Discord webhook alerts.
- **In scope / out of scope**:
  - *In scope*: Curated YouTube channel ingestion, native-only Supadata transcripts, retiring PubMed pipeline, replacing `/` and `/api/ai-search` corpus, expanding `public.guidelines` to the 19 canonical variables across 3 hubs, drafting HITL guideline diffs in `/admin/review`, manual URL submission in `/admin/review`, Discord webhook alerts.
  - *Out of scope*: Automated IG/TikTok polling and Apify Free (`$5/mo`) scraping (Phase 2/3), Telegram-to-Supabase Edge Function mobile drop (Phase 2/3), Supadata 2-credit/min AI fallback transcription, auto-publishing guidelines without HITL approval, paid services/always-on compute/external orchestrators.
- **Success metrics**: `%` of new captioned long-form videos from curated channels transcribed, mapped to the 19 variables, and surfaced in `/` and `/admin/review` (baseline `0%`); `$0/month` recurring spend within `< 100` Supadata native credits/month; admin review turnaround in `/admin/review`.
- **Carried-forward open questions**:
  - `[NEEDS CLARIFICATION: Exact Phase 1 curated YouTube channel roster and confirmation that combined monthly long-form output is < 100 videos/month.]`
  - `[NEEDS CLARIFICATION: Target admin review turnaround time and acceptable false-positive diff rate in /admin/review.]`
