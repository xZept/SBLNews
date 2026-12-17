# Idea Research: Pivot Ingestion to Curated Creator Videos for Guideline Diffs

- **Slug**: creator-video-guidelines
- **Created**: 2026-12-17
- **Evidence confidence (overall)**: medium

## Users & Demand

- The project owner explicitly requested pivoting primary ingestion from PubMed literature to curated science-based lifting creator videos (YouTube first, manual TikTok/IG URL submission second, automated social polling third) to map claims to canonical training variables and draft HITL guideline diffs for `/admin/review` — [source: `.specify/assessments/creator-video-guidelines/intake.md`] (confidence: high)
- No end-user usage analytics, support tickets, or reader demand surveys exist in the repository to show whether SBLNews readers prefer creator-video-driven guideline diffs over peer-reviewed literature summaries — `ASSUMPTION` (confidence: low)

## Prior Art

- **Existing Literature Ingestion Pipeline**: `/pipeline` currently ingests primary peer-reviewed literature from PubMed, OpenAlex, and journal RSS feeds via Python + Pydantic on a daily GitHub Actions cron (`0 6 * * *`), extracts structured metadata using Gemini, computes deterministic quality scores, and writes `consensus_drift_alerts` — [source: `.github/workflows/daily-ingestion.yml`, `pipeline/src/cli.py`] (confidence: high)
- **Existing Secondary Commentary & Guidelines Schema**: `supabase/migrations/0002_tables_and_indexes.sql` already includes `public.secondary_commentaries` (with `platform` enum `'YouTube' | 'Podcast' | 'Article' | 'Social'`), `public.guidelines` (seeded with 3 hubs and 5 canonical training variables: `weekly-volume`, `rir-failure`, `frequency`, `rest-intervals`, `protein-intake`), and `public.consensus_drift_alerts` (referencing `guideline_id` and `trigger_study_id`) — [source: `supabase/migrations/0002_tables_and_indexes.sql`, `supabase/migrations/0005_seed_guidelines.sql`] (confidence: high)
- **Existing `/admin/review` HITL Queue**: `web/src/app/admin/review/page.tsx` already implements an RBAC-protected HITL moderation queue with `Consensus Drift Alerts`, `Pending Studies Queue`, and an `Attach Commentary` form (`SecondaryCommentaryForm`) — [source: `web/src/app/admin/review/page.tsx`] (confidence: high)
- **Constitutional Conflict in Prior Governance**: `.specify/memory/constitution.md` (v1.5.0, Principle II: *Scientific Integrity & Deterministic AI Pipeline*) explicitly mandates that `/pipeline` ingest primary peer-reviewed literature exclusively and states: *"Social media posts and YouTube creator videos MUST be stored and rendered strictly as secondary commentary attached to existing study threads and MUST NEVER serve as primary feed sources."* — [source: `.specify/memory/constitution.md`] (confidence: high)

## Market & Context

- Science-based lifting creators on YouTube, Instagram, and TikTok frequently synthesize new studies and propose practical training adjustments faster than formal systematic reviews/meta-analyses are published — `ASSUMPTION` (confidence: medium)
- Doing nothing keeps SBLNews anchored to PubMed/OpenAlex/RSS primary literature, which already runs on `$0/month` and complies with Principle II, but requires manual admin effort (`SecondaryCommentaryForm` in `/admin/review`) to attach creator commentary to study threads — [source: `web/src/app/admin/review/page.tsx`, `pipeline/src/cli.py`] (confidence: high)

## Data & Constraints

- **Budget & Compute Constitution**: `.specify/memory/constitution.md` (Principle I) mandates `$0/month` recurring cost, zero always-on compute, Vercel Hobby (`/web`), Supabase Free (`/web` + `/pipeline`), GitHub Actions cron (`/pipeline`), Gemini Free Tier (`gemini-3.5-flash-lite`, `gemini-embedding-001`), and no external orchestrators or unapproved paid services — [source: `.specify/memory/constitution.md`] (confidence: high)
- **YouTube Channel RSS Constraints**: YouTube's `feeds/videos.xml?channel_id=...` returns only the 15 most recent uploads and mixes standard videos with Shorts; swapping `UC` for `UULF` in `playlist_id=UULF...` is a common community workaround to filter long-form videos, though it relies on undocumented playlist behavior. YouTube RSS feeds also intermittently return HTTP 404/500 errors or rate-limit automated/datacenter requests — [source: `search_web` ("YouTube channel RSS feed feeds/videos.xml 15 videos shorts 404 500")] (confidence: medium)
- **Supadata Transcript API Limits**: Supadata's Free tier provides **100 free credits/month** (no rollover). Fetching an existing native YouTube transcript costs **1 credit/video**, whereas AI-generated fallback transcripts cost **2 credits/minute** of video (meaning a single 15-minute video without native captions consumes 30 credits, or 30% of the monthly free budget) — [source: `search_web` ("Supadata API pricing free tier credits transcript youtube")] (confidence: high)
- **Apify Free Plan Limits**: Apify Free provides **$5/month** in hard-capped monthly platform credits (no rollover, no overage charges). However, third-party Instagram/TikTok actors often restrict free-tier runs to "Demo Mode" or small item caps (e.g., 10 items/run), and proxy/compute costs count against the $5 pool — [source: `search_web` ("Apify free plan $5 monthly credits Instagram TikTok scraper")] (confidence: high)
- **GitHub Actions & Supabase Edge Functions Limits**: GitHub Actions provides unlimited minutes on public repositories and **2,000 free minutes/month** on private repositories (standard Linux runners). Supabase Free provides **500,000 Edge Function invocations/month** (150s wall-clock max, 2s CPU max, 256 MB memory; free projects pause after 1 week of inactivity) — [source: `search_web` ("Supabase free tier edge functions invocations limit GitHub Actions free minutes")] (confidence: high)
- **Schema Coupling to `studies`**: `public.consensus_drift_alerts` currently requires `trigger_study_id uuid NOT NULL REFERENCES public.studies(id)` and `public.studies` enforces `studies_canonical_id_check` (`doi IS NOT NULL OR pubmed_id IS NOT NULL OR openalex_id IS NOT NULL`), meaning creator videos cannot trigger drift alerts or be stored as primary records without schema migrations — [source: `supabase/migrations/0002_tables_and_indexes.sql`] (confidence: high)

## Evidence Against the Idea

- **Direct Violation of Non-Negotiable Constitution Principle II**: Pivoting primary ingestion away from PubMed/peer-reviewed literature to creator videos directly violates Principle II ("Primary Sources First") of `.specify/memory/constitution.md` v1.5.0 and requires a formal constitution amendment before implementation — [source: `.specify/memory/constitution.md`] (confidence: high)
- **Tight Free-Tier Transcript & Scraping Ceilings**: With 100 Supadata credits/month, just 3–4 long videos lacking native captions (e.g., 15 min × 2 credits/min = 30 credits each) can exhaust the entire monthly transcript quota; similarly, Apify Free's $5/month cap and actor demo-mode limits make automated IG/TikTok polling fragile at `$0/month` — [source: `search_web` (Supadata, Apify)] (confidence: high)
- **Scientific Credibility & Epistemic Drift Risk**: Creator videos are secondary interpretations that may overstate preliminary findings, omit methodological limitations, or lack peer-reviewed metadata (`sample_size_n`, `duration_weeks`, `study_design`), risking guideline drift toward creator opinion rather than primary evidence — `ASSUMPTION` (confidence: medium)
- **Datacenter IP Reliability**: YouTube Channel RSS intermittent 404/500s from GitHub Actions datacenter IPs and undocumented `UULF` playlist filtering create operational fragility without paid proxies — [source: `search_web` (YouTube RSS), `.specify/assessments/creator-video-guidelines/intake.md`] (confidence: medium)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Will `.specify/memory/constitution.md` Principle II be amended to allow creator videos as primary ingestion / drift triggers, or will creator videos remain secondary commentary that drafts candidate guideline diffs alongside primary literature?]
- [NEEDS CLARIFICATION: How many curated YouTube channels and videos per month are targeted for Phase 1, and what fallback (if any) is acceptable if Supadata's 100 credits/month are exhausted?]
- [NEEDS CLARIFICATION: Should canonical training variables remain limited to the 5 seeded rows in `public.guidelines` (`weekly-volume`, `rir-failure`, `frequency`, `rest-intervals`, `protein-intake`), or expand?]
- [NEEDS CLARIFICATION: Which specific Apify actors for IG/TikTok work without paid-only restrictions under the $5/month free tier, and what is the expected monthly URL volume for Phase 2/3?]
- [NEEDS CLARIFICATION: Is the optional Telegram-to-Supabase Edge Function mobile drop needed for Phase 2, or can manual URL submission live inside `/admin/review` to avoid extra external bot surface?]

## Sources

- Local repository: `.specify/memory/constitution.md` (v1.5.0)
- Local repository: `.specify/assessments/creator-video-guidelines/intake.md`
- Local repository: `supabase/migrations/0002_tables_and_indexes.sql`
- Local repository: `supabase/migrations/0005_seed_guidelines.sql`
- Local repository: `.github/workflows/daily-ingestion.yml`
- Local repository: `pipeline/src/cli.py`
- Local repository: `web/src/app/admin/review/page.tsx`
- Web search (`search_web`): Supadata API pricing & free tier (`100 free credits/month`, `1 credit` native / `2 credits/minute` AI fallback)
- Web search (`search_web`): Apify Free plan (`$5/month` hard-capped credits, actor demo-mode/item limits)
- Web search (`search_web`): YouTube Channel RSS (`15` most recent videos, Shorts mixed in, `UULF` workaround, intermittent 404/500s)
- Web search (`search_web`): Supabase Free Edge Functions (`500,000 invocations/month`) and GitHub Actions (`2,000 free minutes/month` private / unlimited public)
