# Implementation Plan: Creator-Video-Driven Guideline Updates

**Branch**: `013-creator-video-guidelines` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/013-creator-video-guidelines/spec.md`

## Summary

Retire automated PubMed, OpenAlex, and journal RSS literature ingestion, permanently delete legacy academic paper records (and stale cached AI syntheses) while preserving commenting, sharing, upvoting, and Aura socialization, and pivot SBL News's primary feed (`/`), detail pages (`/study/[id]`), hybrid search (`/search`), and 3-tier AI synthesis (`/api/ai-search`) to curated science-based lifting YouTube creator videos. Scheduled GitHub Actions runs poll the 6 owner-curated Phase 1 YouTube channels via long-form `UULF` Atom RSS feeds with bounded retry isolation, retrieve native-only captions via Supadata HTTP (`mode=native`, `1` credit/video, gated by an atomic `< 100` credits/month Postgres ledger with zero AI speech-to-text fallback), extract non-verbatim takeaways, structured claims, optional `DOI`/`PubMed` research anchor links, `768`-dim embeddings, and high-precision diffs against an expanded 19-variable Living Evidence Matrix (across 3 hubs), while immediately discarding raw transcripts so zero raw transcript text is ever persisted or exposed. `/admin/review` gains RBAC-protected manual YouTube URL submission, a monthly caption-credit meter, pre-drafted 19-variable `Consensus Drift` diff cards requiring explicit HITL approval before `/guidelines` updates, and Discord webhook review notifications—all operating at `$0/month` recurring cost.

## Technical Context

**Language/Version**: Python 3.12+ (`/pipeline`), TypeScript 5.8 (`strict: true`, `/web`), PostgreSQL 15+ SQL (`supabase/migrations`)

**Primary Dependencies**:
- `/web`: Next.js 15.2 (App Router), React 19, Tailwind CSS v4, shadcn/ui primitives, `@supabase/ssr`, `@supabase/supabase-js`, `zod` (all Supadata, YouTube oEmbed, Gemini, Groq, OpenRouter, and Discord HTTP calls execute via native `fetch` — zero extra scraper/LLM SDKs)
- `/pipeline`: `pydantic>=2.0`, `httpx>=0.27`, `feedparser>=6.0.11`, `google-genai>=1.0`, `supabase>=2.10` (zero new runtime dependencies)

**Storage**: Supabase Free PostgreSQL + `pgvector` (`vector(768)` HNSW + GIN `tsvector` + GIN `matched_guideline_slugs`) + Supabase Storage (`avatars` bucket unchanged); zero raw-transcript columns persisted

**Testing**: `pytest` (`/pipeline` unit & schema tests), `vitest` + `tsc --noEmit` + `next lint` (`/web` static & unit gates), Playwright MCP (`playwright`) live-browser verification across affected `/web` routes in dark and light themes

**Target Platform**: Vercel Hobby (`/web` ISR + SSR + `/api/ai-search` Route Handler + RBAC Server Actions), GitHub Actions `ubuntu-latest` daily cron (`/pipeline`), Supabase Free

**Project Type**: Monorepo web application + scheduled batch ingestion worker (`/web` + `/pipeline` + `/supabase`)

**Performance Goals**:
- ISR (`revalidate = 3600`) preserved on `/` and `/guidelines` so public reads never block on cold starts
- Assembled `/api/ai-search` prompt context strictly `< 2,000` tokens across top 3–5 retrieved creator videos
- Synchronous single-URL manual submission in `/admin/review` completing within `< 10s` on Vercel Hobby
- Queued guideline diffs resolved within `< 48h` at `<= 20%` false-positive diff rate (via baseline-aware diff extraction + Discord webhook alerts)

**Constraints**:
- `$0/month` recurring infrastructure, database, AI inference, and transcript spend; zero always-on compute servers; zero external orchestrators (n8n/Zapier) or extra scraper/LLM SDKs
- Native-only captions (`mode=native` immutable) strictly `< 100` Supadata credits/month (default ledger cap `95`, hard ceiling `99`; zero `2-credit/min` AI fallback)
- Zero public or persisted raw video transcripts across DB tables, RPCs, ISR/SSR pages, and `/api/ai-search`
- Strict adherence to the 8 approved page routes, 2 internal Route Handlers, and Principle III Neo-Brutalist Sky Blue tokens

**Scale/Scope**: 6 curated Phase 1 YouTube channels (`< 100` combined long-form videos/month), 19 canonical training variables across 3 hubs, 8 `/web` page routes + 2 Route Handlers, 1 sequential SQL migration (`0015_creator_video_guidelines_pivot.sql`)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked and confirmed after Phase 1 design.*

| Principle / Gate | Pre-Phase 0 Evaluation | Post-Phase 1 Design Verification |
|------------------|------------------------|----------------------------------|
| **I. Architecture & `$0/Month` Free-Tier First** | **PASS** — Retains `/web` (Vercel Hobby, ISR on `/` & `/guidelines`) + `/pipeline` (GitHub Actions cron) + Supabase Free + 3-tier native-`fetch` `/api/ai-search` failover. Zero new paid services, orchestrators, Redis, ORMs, or scraper/LLM SDKs. | **PASS** — `data-model.md` and contracts use direct `httpx` / native `fetch` for Supadata (`mode=native`), YouTube `UULF` RSS/oEmbed, Gemini REST, and Discord webhooks; `0015_creator_video_guidelines_pivot.sql` is Git-first SQL. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | **PASS** — Polls only the 6 curated YouTube channels (`UULF`) + `/admin/review` manual URLs; retires PubMed/OpenAlex/journal RSS; enforces native-only captions (`< 100` credits/mo); treats raw transcripts as ephemeral; requires HITL `/admin/review` approval for all 19-variable diffs. | **PASS** — `public.studies` drops `abstract_text` and adds zero transcript columns; official `youtube-nocookie.com/embed/...` player + attribution + optional `DOI`/`PubMed` `research_anchors` specified; `SupabaseStore` and `/api/ai-search` remain strictly read-only on `public.guidelines`. |
| **III. Neo-Brutalist Sky Blue Design System** | **PASS** — Preserves `#070A12` default dark theme, `[data-theme="light"]` opt-in light theme, `/` static `hero-lab.webp` HUD, `max-w-4xl` borderless reading column, double-frame RPG dialogs for `"Ask AI"` & `Consensus Drift` alerts, `Silkscreen`/`Space Grotesk`/`Inter`/`JetBrains Mono` typography, and zero purple/gradients/blur. | **PASS** — Creator-video badges (`Research Anchored`, `Cites Meta-Analysis`, `Cites Human RCT`, `Trained Focus`) reuse the exact 5 Principle III pastel tokens (`#BBF7D0`, `#A7F3D0`, `#BAE6FD`, `#FDE68A`, `#FED7AA`); `/guidelines` keeps 3-column Core Hubs + 4-column Indexed Variables with pixel emblem tiles. |
| **IV. Performance, Egress & Security Guardrails** | **PASS** — No `SELECT *`; summary projections exclude `embedding` and `claims_search_text`; `/api/ai-search` preserves pre-quota 7/30d TTL cache, `< 2,000`-token context cap, and atomic daily quota RPC; RLS + Zod/Pydantic validation at all boundaries. | **PASS** — `public.curated_channels` and `public.video_ingestion_ledger` enable RLS with `(select public.is_admin())` policies and FK indexes; `reserve_supadata_credit` uses `SECURITY DEFINER` (`SET search_path = ''`, `service_role`-only execute) to prevent credit overruns; legacy `ai_search_cache` is truncated on migration. |
| **V. Scoped Route Discipline** | **PASS** — Zero new page routes or Route Handlers; manual URL submission executes via a Zod-validated Next.js Server Action inside `/admin/review`. | **PASS** — Confirmed in `contracts/web-routes-actions-and-search.md`: exact 8 page routes (`/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, `/profile/[id]`) and 2 Route Handlers (`/auth/callback`, `/api/ai-search`). |
| **VI. Verification & Deterministic Code Quality (incl. Playwright MCP)** | **PASS** — Requires `pytest` in `/pipeline`, `tsc --noEmit` + `eslint` + `vitest` in `/web`, and Playwright MCP live-browser verification because `/web` routes, client islands, and interactive flows are modified. | **PASS** — `quickstart.md` Section 5 defines explicit Playwright MCP verification steps (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across `/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, and `/admin/review` in both dark and light themes. |

## Project Structure

### Documentation (this feature)

```text
specs/013-creator-video-guidelines/
├── plan.md                                      # This file (/speckit-plan command output)
├── research.md                                  # Phase 0 output (/speckit-plan command)
├── data-model.md                                # Phase 1 output (/speckit-plan command)
├── quickstart.md                                # Phase 1 output (/speckit-plan command)
├── contracts/                                   # Phase 1 output (/speckit-plan command)
│   ├── pipeline-cli-and-upstream.md             # /pipeline CLI, UULF RSS, Supadata, Gemini & Discord contracts
│   └── web-routes-actions-and-search.md         # /web routes, hybrid search RPC, /api/ai-search & admin actions
└── tasks.md                                     # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── 0015_creator_video_guidelines_pivot.sql  # Truncate legacy papers/cache, evolve studies, seed 6 channels + 19 guidelines, credit ledger RPCs & updated search_studies_hybrid

pipeline/
├── pyproject.toml
├── src/
│   ├── cli.py                                   # Updated `ingest` (curated UULF channels) & `ingest-url` subcommands; retires PubMed/OpenAlex/journal RSS
│   ├── config.py                                # SUPADATA_API_KEY, SUPADATA_MONTHLY_CREDIT_CAP, DISCORD_WEBHOOK_URL settings
│   ├── models.py                                # RawCreatorVideoRecord, CreatorVideoExtractionSchema, ProposedGuidelineDiff, 19 canonical slugs
│   ├── deduplication.py                         # Deterministic youtube_video_id & recent skipped_no_captions deduplication
│   ├── notifications/
│   │   └── discord.py                           # Non-fatal Discord webhook alert sender for queued videos/diffs
│   ├── fetchers/
│   │   ├── youtube_rss.py                       # Curated UULF long-form RSS fetcher with bounded retry & /shorts/ guard
│   │   └── supadata_transcripts.py              # Native-only (`mode=native`) Supadata HTTP client (ephemeral in-memory return)
│   ├── extraction/
│   │   ├── gemini_extractor.py                  # Baseline-aware 19-variable claim & diff extractor + research_anchors normalizer
│   │   └── embeddings.py                        # 768-dim gemini-embedding-001 over non-verbatim title/creator/takeaway/claims
│   └── storage/
│       └── supabase_store.py                    # Curated channel sync, credit reservation RPCs, creator-video upsert & pending drift alert writer
└── tests/
    ├── test_youtube_rss_fetcher.py              # UULF derivation, Shorts exclusion & per-channel transient retry tests
    ├── test_supadata_transcripts.py             # Mandatory mode=native & monthly <100 credit cap tests
    ├── test_models_and_extraction.py            # 19-variable schema validation, false-positive diff separation & zero raw transcript leakage
    └── test_drift_alerts.py                     # Read-only guidelines invariant & Discord notification trigger tests

web/
├── src/
│   ├── app/
│   │   ├── page.tsx                             # ISR curated creator video main feed
│   │   ├── study/[id]/page.tsx                  # Attribution-first YouTube embed, claims, research anchors & discussion
│   │   ├── guidelines/page.tsx                  # ISR 3-hub, 19-variable Living Evidence Matrix
│   │   ├── search/page.tsx                      # Public hybrid search (Hub/Variable/Channel/Anchor filters) + Ask AI
│   │   ├── methodology/page.tsx                 # Updated Pillar 01-05 creator-video & zero-transcript transparency docs
│   │   ├── admin/review/page.tsx                # Manual URL submission, caption credit meter, 19-variable drift queue & pending videos
│   │   └── api/ai-search/route.ts               # Creator-video-grounded 3-tier synthesis & citations
│   ├── components/
│   │   ├── feed/                                # study-card.tsx, filter-bar.tsx, feed-client.tsx, feed-filter-context.tsx updated for creator videos
│   │   ├── study/                               # video-embed-player.tsx (youtube-nocookie), metadata-breakdown.tsx (claims & research anchors)
│   │   ├── guidelines/                          # hub-grid.tsx & variable-directory.tsx updated for 3 new hubs & 19 variables
│   │   └── admin/                               # manual-video-submission-form.tsx, consensus-drift-card.tsx, pending-studies-table.tsx
│   └── lib/
│       ├── actions/moderation.ts                # submitCreatorVideoUrlAction + updated resolveConsensusDriftAction & moderateStudyAction
│       ├── ingestion/manual-youtube-ingest.ts   # Native-fetch oEmbed + Supadata (mode=native) + Gemini extraction/embedding + Discord helper
│       ├── ai-search/                           # cache-key.ts & context-builder.ts updated for creator-video claims & filters (<2,000 tokens)
│       ├── queries/                             # projections.ts, studies.ts, guidelines.ts, admin.ts, study-badges.ts, profile.ts
│       └── validations/                         # moderation.ts, search.ts, ai-search.ts Zod schemas
└── tests/                                       # Vitest unit suites for AI context truncation, cache keys, manual URL validation & native-only guard

.github/
└── workflows/
    └── daily-ingestion.yml                      # Updated env secrets (SUPADATA_API_KEY, DISCORD_WEBHOOK_URL) & `ingest` CLI args
```

**Structure Decision**: Preserve the existing `/web` + `/pipeline` + `/supabase` monorepo boundary mandated by Constitution Principle I. Legacy academic fetchers (`pubmed.py`, `openalex.py`, `rss.py`) and `secondary-commentary-*` UI components are retired in favor of `youtube_rss.py`, `supadata_transcripts.py`, `manual-video-submission-form.tsx`, and `video-embed-player.tsx`, while evolving `public.studies` in-place via `0015_creator_video_guidelines_pivot.sql` to retain 100% of existing community (`votes`, `comments`, `study_shares`, `recent_study_views`, `direct_messages`, Aura) and `/study/[id]` routing infrastructure.

## Complexity Tracking

No Constitution Check violations require justification.
