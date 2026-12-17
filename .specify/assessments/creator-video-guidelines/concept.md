# Concept: Creator-Video-Driven Guideline Updates

- **Slug**: creator-video-guidelines
- **Created**: 2026-12-17
- **Recommended option**: Option A — YouTube-First Creator Feed & Guideline Diffs (Native-Only Transcripts + Manual URL Submission in `/admin/review`)

## Options

### Option A — YouTube-First Creator Feed & Guideline Diffs (Native-Only Transcripts + Manual URL Submission in `/admin/review`)
- **Sketch**: Retire PubMed/OpenAlex/journal RSS ingestion and replace the public `/` feed and `/api/ai-search` corpus (retaining the 3-tier AI failover) with curated science-based lifting YouTube videos, plus a lightweight manual URL submission entry point inside `/admin/review`. GitHub Actions cron polls the curated YouTube channel RSS feeds (filtering out Shorts via `UULF` and retrying transient 404/500s), fetches native transcripts only via Supadata (Option 2A: `1 credit/video`, skipping `2 credits/min` AI fallback), extracts claims + `768`-dim embeddings via Gemini, maps claims to the 19 canonical training variables grouped into 3 hubs, and queues HITL guideline diffs in `/admin/review` with Discord webhook alerts. Requires a formal `/speckit-constitution` amendment to Principles I & II prior to `/speckit-specify`.
- **Appetite**: medium (2–3 weeks, including constitution amendment, schema migration for creator videos + 19 variables, pipeline pivot, and `/web` feed/admin updates)
- **Trade-offs**:
  - *Wins*: Replaces the corpus end-to-end while staying cleanly inside `$0/month` (`100` native transcripts/month on Supadata Free); eliminates `2-credit/min` quota blowouts; avoids fragile IG/TikTok Apify scraping and extra Telegram webhook surface area in v1.
  - *Sacrifices*: Videos without native/auto-generated captions are deferred/skipped; no automated IG/TikTok polling or mobile Telegram drop until Phase 2/3; relies on YouTube RSS (subject to intermittent datacenter 404/500s).
  - *Risks*: Expanding from 5 to 19 canonical variables increases LLM claim-mapping surface area and potential false-positive diffs in `/admin/review`; existing `studies` references in `/web` and `/api/ai-search` require clean migration to creator videos.
- **Rabbit holes**: Building anti-bot/proxy workarounds for YouTube RSS datacenter 404/500s; enabling AI fallback transcription for uncaptioned videos; pulling Apify IG/TikTok or Telegram mobile drop into Phase 1.

### Option B — Full Multi-Platform Creator Pivot (YouTube + Telegram/Apify IG & TikTok + Automated Social Polling)
- **Sketch**: Execute all three phases as a single end-to-end pivot off PubMed: automated YouTube channel ingestion, mobile Telegram-to-Supabase Edge Function URL drop for TikTok/Instagram backed by Apify Free (`$5/month`), and scheduled automated polling of IG/TikTok creators—all mapping claims to the 19 canonical variables and drafting HITL guideline diffs in `/admin/review` with Discord webhook notifications.
- **Appetite**: large (1–2+ months, plus ongoing maintenance overhead)
- **Trade-offs**:
  - *Wins*: Complete multi-platform creator coverage and mobile URL capture from day one.
  - *Sacrifices*: High fragility at `$0/month`—Apify Free's `$5/month` cap and third-party IG/TikTok actor demo-mode/item restrictions make automated social polling unreliable; multiplies external failure modes and security surface area.
- **Rabbit holes**: Chasing broken or paywalled Apify IG/TikTok actors; cross-platform deduplication; hardening a public Telegram webhook against spam and Supabase Free 1-week inactivity pauses.

### Option C — Keep Primary Literature & Status Quo (Do Nothing)
- **Sketch**: Retain PubMed/OpenAlex/RSS as the exclusive primary ingestion pipeline and keep creator videos strictly as manually attached secondary commentary via the existing `/admin/review` form, leaving `.specify/memory/constitution.md` Principle II unchanged.
- **Appetite**: small (0 days)
- **Trade-offs**:
  - *Wins*: Zero engineering cost, zero constitutional conflict, and no exposure to third-party scraping or transcript API quotas.
  - *Sacrifices*: Fails to address the problem—creator-synthesized training insights remain disconnected from `/guidelines` and the public feed.
- **Rabbit holes**: None (purely opportunity cost).

## Recommendation

Recommend **Option A — YouTube-First Creator Feed & Guideline Diffs (Native-Only Transcripts + Manual URL Submission in `/admin/review`)**, conditioned on amending `.specify/memory/constitution.md` Principles I & II via `/speckit-constitution` first.

Option A delivers the full pivot of `/` and `/api/ai-search` to curated creator videos and expands `/guidelines` to the 19 canonical training variables across 3 hubs, while keeping `$0/month` predictable via Option 2A (native-only Supadata transcripts) and deferring Apify IG/TikTok scraping and the Telegram mobile drop to Phase 2/3.

## Out of Scope (for the recommended option)

- Automated Instagram and TikTok creator polling and Apify Free (`$5/month`) scraping (deferred to Phase 2/3).
- Telegram-to-Supabase Edge Function mobile URL drop (deferred to Phase 2/3; `/admin/review` manual URL entry covers ad-hoc drops).
- AI speech-to-text fallback transcription (`2 credits/minute`) when native YouTube captions are unavailable (Option 2A: native-only).
- Auto-publishing guideline changes without human-in-the-loop approval in `/admin/review`.
- Paid recurring services, always-on servers, or external orchestrators (n8n/Zapier).
- Ingesting uncurated fitness influencers outside the curated creator allowlist.

## Canonical Variable Grouping (19 Variables across 3 Hubs)

1. **Program Design & Volume**
   - How Many Days Per Week Should You Train
   - Best Training Split For Your Schedule
   - Optimal Training Frequency
   - Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency
   - Sets per Session
   - Training Volume and Experience
   - Exercise Order and Muscle Prioritisation
2. **Execution, Selection & Intensity**
   - Maximalist vs Minimalist Exercise Selection
   - Principles of Exercise Selection
   - Optimal Rep Ranges for Hypertrophy
   - Training Intensity and Reps in Reserve
   - Training to Failure and Long-Term Progress
   - Managing Fatigue Within a Session
   - Optimal Session Length
3. **Recovery, Nutrition & Progress**
   - Managing Training Fatigue
   - Pain, Injury and Recovery
   - Expected Rates of Progress
   - Nutrition, Sleep and Stress Management
   - Supplementation

## Assumptions to Validate

- The curated Phase 1 YouTube channel list produces `< 100` new long-form videos per month (fitting Supadata's `100` free native-transcript credits/month).
- Curated science-based lifting YouTube channels reliably provide native/auto-generated captions so Option 2A (skipping AI fallback) does not miss most target videos.
- Intermittent YouTube Channel RSS 404/500 errors from GitHub Actions datacenter IPs are transient enough that simple scheduled retries/next-run catch-up is acceptable (given the 15-video RSS window).
