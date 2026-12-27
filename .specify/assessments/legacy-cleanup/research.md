# Idea Research: Legacy Feature Cleanup

- **Slug**: legacy-cleanup
- **Created**: 2026-12-27
- **Evidence confidence (overall)**: high

## Users & Demand

- Admin/owner explicitly reported two concrete UI/UX pain points in the current build: the obsolete `MONTHLY CAPTION CREDIT METER (2026-12)` in the Admin Review Queue and the `daily`/`weekly`/`top` feed filtering described as inefficient and returning wrong results — [source: `.specify/assessments/legacy-cleanup/intake.md`] (confidence: high)
- No quantitative end-user analytics (click-through rates on `daily`/`weekly`/`top` tabs, filter usage, or admin page dwell time) exist in the repository — ASSUMPTION that end-user usage of these tabs is low or frustrated (confidence: low)

## Prior Art

- **Monthly Caption Credit Meter (`013-creator-video-guidelines`)**: Introduced when Supadata HTTP (`mode=native`, `< 100` credits/month) was the primary transcript fetcher. The meter is rendered in `web/src/app/admin/review/page.tsx:127-160` via `fetchMonthlyCaptionCreditUsage()` in `web/src/lib/queries/admin.ts:329-352` backed by `public.video_ingestion_ledger` (`supabase/migrations/0015_creator_video_guidelines_pivot.sql:501`). — [source: `web/src/app/admin/review/page.tsx`, `specs/013-creator-video-guidelines/spec.md`, `specs/013-creator-video-guidelines/tasks.md`] (confidence: high)
- **Superseded ingestion workflow**: `.github/workflows/daily-ingestion.yml:4` explicitly carries the comment `# Legacy schedule disabled; superseded by .github/workflows/ingest-youtube.yml`. The newer pipeline (`pipeline/ingest_apify.py`) uses Apify API v2 as Tier 1 primary scraper and Supadata only as an optional Tier 2 fallback (`SUPADATA_MAX_PER_RUN`), while re-analysis (`--reanalyze`, `specs/018-future-proofing-coverage`) consumes 0 caption credits. — [source: `.github/workflows/daily-ingestion.yml`, `.github/workflows/ingest-youtube.yml`, `pipeline/ingest_apify.py`, `specs/018-future-proofing-coverage/plan.md`] (confidence: high)
- **Feed `daily`/`weekly`/`top` filtering**:
  - Client-side filter/sort logic exists in `web/src/components/feed/feed-client.tsx:177-200` and filter UI controls live in `web/src/components/feed/filter-bar.tsx`.
  - Server-side paginated query in `web/src/lib/queries/studies.ts:189-307` (`getFeedStudiesPage`) runs two separate Supabase queries (a `head: true, count: "exact"` query followed by a data query) and implements the tabs as:
    - `daily`: **no date filter** — simply orders by `published_at DESC, upvote_count DESC, id DESC` (identical to "Latest", despite being labeled `daily`).
    - `weekly`: applies a rolling 7-day `published_at >= now - 7d` filter and orders by `upvote_count DESC, published_at DESC, id DESC`.
    - `top`: orders all-time by `upvote_count DESC, comment_count DESC, published_at DESC, id DESC`.
  - [source: `web/src/lib/queries/studies.ts:189-307`, `web/src/components/feed/feed-client.tsx:177-200`, `web/src/components/feed/filter-bar.tsx`] (confidence: high)

## Market & Context

- SBL News pivoted from academic literature ingestion (PubMed/OpenAlex/RSS) to curated science-based lifting YouTube creator videos (`specs/013-creator-video-guidelines`), then moved primary transcript ingestion to Apify (`specs/015-youtube-creator-ingestion`) and hardened it with fallback telemetry and cached re-analysis (`specs/016-transcript-pipeline-hardening`, `specs/018-future-proofing-coverage`). Each transition left behind UI labels, workflows, and legacy terminology (e.g., `studies`, `daily-ingestion.yml`, `trainedOnly` filters, Supadata-era credit meter) that no longer match the live architecture. — [source: `specs/` directory listing, `specs/013-creator-video-guidelines/plan.md`, `specs/018-future-proofing-coverage/plan.md`] (confidence: high)
- Cost of doing nothing: misleading admin metrics (showing a Supadata monthly cap that does not govern Apify Tier 1 runs), confusing `daily` tab semantics (returning all-time posts instead of daily posts), and ongoing maintenance drag from disabled workflows and dual-purpose legacy modules. — ASSUMPTION (confidence: medium)

## Data & Constraints

- `web/src/lib/ingestion/manual-youtube-ingest.ts:456,568` still calls the monthly credit reservation RPC and references `"Monthly Caption Credits"`, so removing the UI meter must be checked against whether manual YouTube submission still relies on `reserve_supadata_credit` / `video_ingestion_ledger`. — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts:456,568`] (confidence: high)
- Database table `public.video_ingestion_ledger` is created by migration `0015_creator_video_guidelines_pivot.sql` and may still be referenced by `pipeline/src/storage/supabase_store.py:143` and `pipeline/src/notifications/discord.py:72`. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `pipeline/src/storage/supabase_store.py`, `pipeline/src/notifications/discord.py`] (confidence: high)
- Candidate legacy items identified so far for deeper audit:
  1. `MONTHLY CAPTION CREDIT METER` section in `web/src/app/admin/review/page.tsx` and `fetchMonthlyCaptionCreditUsage()` in `web/src/lib/queries/admin.ts`.
  2. `daily` / `weekly` / `top` feed tabs in `web/src/components/feed/filter-bar.tsx`, `web/src/components/feed/feed-client.tsx`, and `web/src/lib/queries/studies.ts`.
  3. Disabled legacy workflow `.github/workflows/daily-ingestion.yml` and legacy `pipeline/src/` modules (`cli.py`, `fetchers/supadata_transcripts.py`, `fetchers/youtube_rss.py`, `notifications/discord.py`, `storage/supabase_store.py`) vs. active `pipeline/ingest_apify.py`.
  4. Academic-paper-era `is_trained_population` / `trainedOnly` filter across feed and search UI.
  - [source: repository file listing and `git grep` output] (confidence: medium)

## Evidence Against the Idea

- **Partial active dependencies**: `manual-youtube-ingest.ts` still reserves a monthly caption credit via RPC, and `pipeline/ingest_apify.py` still accepts `SUPADATA_API_KEY` as a Tier 2 fallback. Blindly deleting backend ledger tables/RPCs or `SUPADATA_API_KEY` paths could break manual admin submissions or Tier 2 fallback handling. — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts`, `pipeline/ingest_apify.py:1359,1448`] (confidence: high)
- **Risk of over-scoping**: A broad "remove everything legacy" sweep across UI, server actions, GitHub Actions, Python pipeline, and Supabase migrations carries regression risk compared to targeted UI/UX cleanup (hiding/removing obsolete UI controls and fixing/replacing broken filter tabs first). — ASSUMPTION (confidence: medium)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Should `daily` / `weekly` / `top` tabs be removed entirely, or replaced with simpler/accurate sort modes (e.g., "Latest" and "Most Upvoted")?]
- [NEEDS CLARIFICATION: Is `manual-youtube-ingest.ts` still actively used for ad-hoc submissions, and does it still require the Supadata credit ledger or should it move to the Apify pipeline?]
- [NEEDS CLARIFICATION: Should the `is_trained_population` / `trainedOnly` filter and disabled `.github/workflows/daily-ingestion.yml` be included in this cleanup scope?]
- [NEEDS CLARIFICATION: Are database migrations/table drops in scope, or should this effort be UI/UX and dead-code cleanup only (leaving historical Postgres tables untouched)?]

## Sources

- Local repository inspection: `c:\Users\allen\Documents\SBLNews` (read-only `git grep`, file reads of `web/src/app/admin/review/page.tsx`, `web/src/components/feed/filter-bar.tsx`, `web/src/components/feed/feed-client.tsx`, `web/src/lib/queries/studies.ts`, `specs/` directory listing).
