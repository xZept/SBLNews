# Implementation Plan: Future-Proofing Video Coverage & Creator-Specific Search

**Branch**: `018-future-proofing-coverage` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/018-future-proofing-coverage/spec.md`

## Summary

Implement Option A ("Minimal Operational Patch") across three coordinated workstreams within the existing `$0/month` SBL News monorepo:
1. **On-Demand Bounded Re-Analysis (`/pipeline`)**: Add a `--reanalyze` mode to `pipeline/ingest_apify.py` (and wire it into `.github/workflows/ingest-youtube.yml` `workflow_dispatch`) that re-extracts takeaways, claims, searchable text, 768-dim embeddings, and canonical guideline variable mappings from cached `public.video_transcripts` with **0** external caption credits, preserves `public.studies.publication_status = 'published'` via column-scoped `PATCH`, skips videos lacking cached transcripts cleanly, routes new guideline diffs strictly to pending HITL review without overwriting resolved alerts, and optionally triggers targeted AI search cache invalidation.
2. **Deterministic Single-Creator Search Routing (`/web`)**: Add a zero-LLM deterministic creator/alias/handle detector (`web/src/lib/ai-search/creator-detection.ts`) integrated into `searchStudiesHybrid` and `getAiCitationStudies` that strictly scopes retrieval when a single curated creator is unambiguously named with no explicit manual channel filter, automatically falls back to unfiltered hybrid search (reusing the query embedding) on 0 matches, leaves multi-creator comparison and general queries unfiltered, and preserves consistent `normalizeAiQueryKey` caching.
3. **Controllable AI Search Cache Freshness (`supabase` + `/web` + `/pipeline`)**: Add a `service_role`-only `public.invalidate_ai_search_cache` PostgreSQL RPC (supporting full clear and targeted invalidation by `channel_id`, `study_ids`, or creator tokens) plus an admin-only `"AI SEARCH CACHE"` control card with `"CLEAR AI CACHE"` in `/admin/review`.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`, Next.js 15.2.4 App Router, React 19) in `/web`; Python 3.12+ (Pydantic v2, `requests`) in `/pipeline`; PostgreSQL 15+ (`pgvector`) in `supabase/migrations/`.  
**Primary Dependencies**: `/web` — `next`, `react`, `@supabase/ssr`, `@supabase/supabase-js`, `zod`, `tailwindcss` v4, shadcn/ui primitives (zero new dependencies). `/pipeline` — `requests`, `pydantic` (zero new dependencies).  
**Storage**: Supabase PostgreSQL (`public.studies`, `public.creator_videos`, `public.video_transcripts`, `public.creators`, `public.curated_channels`, `public.guidelines`, `public.guideline_diffs`, `public.consensus_drift_alerts`, `public.ai_search_cache`, `public.pipeline_runs`).  
**Testing**: `/web` — `tsc --noEmit`, ESLint (`npm run lint`), Vitest (`npm test`), plus Playwright MCP live browser verification on `/admin/review` and `/search` (dark & light themes). `/pipeline` — `pytest`.  
**Target Platform**: Vercel Hobby (`/web`), GitHub Actions Ubuntu runner (`/pipeline`), Supabase Free (PostgreSQL).  
**Project Type**: Monorepo web application (`/web`) + batch ingestion CLI worker (`/pipeline`) + SQL migrations (`supabase/migrations`).  
**Performance Goals**: Zero extra LLM calls in search preprocessing (`< 5ms` deterministic creator matching); single query embedding call even on 0-result fallback; paced 6–8s Gemini calls during re-analysis to respect free-tier RPM/RPD limits.  
**Constraints**: `$0/month` recurring cost; 0 Apify/Supadata credits in `--reanalyze`; `< 2,000` token AI search prompt cap; 0 public raw transcripts; 0 new pages or Route Handlers (strictly within 8 approved pages + 2 approved Route Handlers); explicit column projections only (no `SELECT *`).  
**Scale/Scope**: Curated allowlist of SBL creators (6–25 channels), hundreds of indexed creator videos, 25+ dynamic canonical guideline variables, bounded re-analysis batches (e.g., 10–50 videos/run).

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design against SBL News Constitution v2.2.1.*

| Principle | Status | Verification |
|-----------|--------|--------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | Zero new paid services, orchestrators, Redis, ORMs, or SDKs. Reuses GitHub Actions `workflow_dispatch`, Supabase PostgreSQL, Vercel Hobby, and native `fetch` / `requests`. Preserves ISR on `/` and `/guidelines`. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | Re-analysis consumes 0 caption credits (reuses private `service_role`-only `public.video_transcripts`), never exposes raw transcripts publicly, never mutates `public.guidelines`, and routes all new diffs to `/admin/review` HITL queue. Creator detection is 100% deterministic (non-LLM). |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | New `"AI SEARCH CACHE"` control card in `/admin/review` uses existing Neo-Brutalist Sky Blue tokens (`#070A12`/`#0F172A` dark, `#F8FAFC`/`#FFFFFF` light, `#38BDF8` accent, `Silkscreen` heading, `JetBrains Mono` badge, sharp `rounded-sm` corners, arcade press state, zero purple/violet/indigo). |
| **IV. Performance, Egress & Security Guardrails** | PASS | All queries use explicit column projections (no `SELECT *`). `invalidate_ai_search_cache` RPC is `SECURITY DEFINER`, `SET search_path = ''`, and restricted strictly to `service_role`. `clearAiSearchCacheAction` enforces `assertAdmin()`. AI prompt context cap (`< 2,000` tokens) and per-user daily quota remain untouched. |
| **V. Scoped Route Discipline** | PASS | Zero new page routes and zero new Route Handlers. Admin cache control lives inside existing `/admin/review` using a Next.js Server Action (`web/src/lib/actions/moderation.ts`). |
| **VI. Verification & Deterministic Code Quality** | PASS | Plan includes `pytest` unit tests for `/pipeline`, `tsc --noEmit` + ESLint + Vitest unit tests for `/web`, and explicit Playwright MCP browser verification on `/admin/review` and `/search` across both Deep-Void Dark and opt-in Light themes. |

**Post-Design Re-Evaluation**: All Phase 1 artifacts (`data-model.md`, `contracts/pipeline-reanalyze-cli.md`, `contracts/web-search-and-cache.md`, `quickstart.md`) pass Principles I–VI with **zero violations**.

## Project Structure

### Documentation (this feature)

```text
specs/018-future-proofing-coverage/
├── plan.md                                  # This file
├── research.md                              # Phase 0 research decisions
├── data-model.md                            # Phase 1 entity & migration model
├── quickstart.md                            # Phase 1 end-to-end validation guide
├── contracts/
│   ├── pipeline-reanalyze-cli.md            # CLI, GHA dispatch, and RPC contract
│   └── web-search-and-cache.md              # Creator detection, fallback, and admin action contract
└── tasks.md                                 # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── 20261222000000_ai_cache_invalidation_and_reanalysis.sql  # New RPC + pipeline_runs columns

pipeline/
├── ingest_apify.py                          # Add --reanalyze, --status, --invalidate-cache, PATCH preservation
└── tests/
    └── test_reanalyze_mode.py               # Unit tests for bounded re-analysis, preservation & cache invalidation

.github/
└── workflows/
    └── ingest-youtube.yml                   # Extend workflow_dispatch with reanalyze mode inputs

web/
├── src/
│   ├── app/
│   │   ├── admin/review/page.tsx            # Render AiCacheControlPanel + cache entry stats
│   │   └── search/page.tsx                  # Surfaces hybrid search (auto-routed via searchStudiesHybrid)
│   ├── components/
│   │   └── admin/
│   │       └── ai-cache-control-panel.tsx   # Neo-Brutalist Sky Blue "Clear AI Cache" control
│   └── lib/
│       ├── actions/
│       │   └── moderation.ts                # Add clearAiSearchCacheAction (assertAdmin -> service_role RPC)
│       ├── ai-search/
│       │   └── creator-detection.ts         # Pure deterministic single-creator alias/handle detector
│       └── queries/
│           ├── admin.ts                     # Add getAiSearchCacheStats() (explicit count projection)
│           └── studies.ts                   # Integrate creator detection + 0-result fallback in searchStudiesHybrid
└── tests/
    ├── creator-detection.test.ts            # Unit tests for alias matching, comparisons, fallback & cache keys
    └── ai-cache-invalidation.test.ts        # Unit tests for clearAiSearchCacheAction RBAC & RPC behavior
```

**Structure Decision**: Extends the existing `/web` + `/pipeline` + `supabase/migrations` + `.github/workflows` monorepo layout cleanly with zero new packages, routes, or services.

## Playwright MCP Verification Plan (Constitution Principle VI)

Because this feature adds an interactive UI control on `/admin/review` (`AiCacheControlPanel`) and modifies search retrieval behavior visible on `/search`, implementation verification MUST include Playwright MCP checks against a local `/web` instance:
1. **`/admin/review`**: Navigate with an authenticated admin session, capture `browser_snapshot` and `browser_take_screenshot` in both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes, verify `"AI SEARCH CACHE"` section styling (Neo-Brutalist Sky Blue, zero purple/violet/indigo hues), click `"CLEAR AI CACHE"`, confirm updated counter and status message, and verify zero console/network errors (`browser_console_messages`, `browser_network_requests`).
2. **`/search`**: Verify single-creator query (`"What does keenan do for chest?"`) and multi-creator comparison query (`"Keenan vs TNF"`) render cleanly with zero console/network errors.

## Complexity Tracking

No Constitution violations were introduced; no complexity justifications required.
