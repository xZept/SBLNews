# Implementation Plan: User & Admin UX Improvements (Round 2)

**Branch**: `017-ux-improvement-2` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/017-ux-improvement-2/spec.md`

## Summary

Deliver the full Round-2 User & Admin UX Improvement suite across `/web`, `/pipeline`, and `supabase/migrations` while maintaining the `$0/month` free-tier architecture and 8-page / 2-handler route discipline:
1. **Bulk Moderation in `/admin/review`**: Multi-select checkboxes (per-row + current-page-only Select All), explicit confirmation dialog (`Approve Selected` / `Reject Selected`), and a new admin-only `bulkModerateStudiesAction` returning per-item success/failure outcomes.
2. **Synchronized Curated Channel Management in `/admin/review`**: In-page `CuratedChannelsPanel` backed by two atomic PostgreSQL RPCs (`create_curated_channel_sync` and `update_curated_channel_sync`) and admin Server Actions keeping `public.curated_channels` (web filter list) and `public.creators` (pipeline allowlist) transactionally aligned with zero live external scraping.
3. **Standardized 25-Variable SBL Living Evidence Matrix**: Sequential SQL migration standardizing all 19 existing `public.guidelines` display names into concise American-English noun phrases (`<= 40` chars, fixing the 87-char edit bug) with immutable slugs, splitting `nutrition-sleep-stress-management` with new companion `sleep-stress-management`, and adding 5 SBL-principle variables (25 active total).
4. **Dynamic Counts, Canonical Labels, Updated Copy & Dynamic Pipeline Mapping**: Replace all hardcoded `"19"` counts and stale `Supadata` / `Native Captions Only` / `Scheduled RSS` copy across `/`, `/guidelines`, `/admin/review`, `/search`, and `/methodology`; resolve canonical `variable_name` labels on feed cards and pending claims via `resolveGuidelineLabel`; and update `/pipeline` (`ingest_apify.py` and `src/extraction/gemini_extractor.py`) to validate mappings against the live `public.guidelines` list rather than a hardcoded 19-slug allowlist.
5. **End-User UX Polish**: Add one-click `"Clear filters"` to the `/` `FilterBar` and a lightweight client-side quick search + hub filter island (`GuidelinesDirectoryClient`) on `/guidelines` while preserving ISR (`revalidate = 3600`).

## Technical Context

**Language/Version**: TypeScript 5 (`strict: true`, Next.js `^15.2.4`, React `^19.0.0`) in `/web`; Python `>=3.12` in `/pipeline`; PostgreSQL 15+ SQL migrations in `supabase/migrations/`

**Primary Dependencies**: `/web`: `next`, `react`, `tailwindcss` v4, `zod` (`^3.24.2`), `@supabase/ssr`, `@supabase/supabase-js`, `vitest` (`^3.0.8`); `/pipeline`: `requests` (`>=2.32.0`), `pydantic` (`>=2.0.0`), `pytest` (`>=8.0.0`)

**Storage**: Supabase PostgreSQL (`public.studies`, `public.curated_channels`, `public.creators`, `public.guidelines`, `public.consensus_drift_alerts`) with RLS enabled and Git-first SQL migrations

**Testing**: `/web`: `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`next lint`), `npm test` (`vitest run`); `/pipeline`: `pytest`; live UI/theme verification via Playwright MCP (`playwright`) across Dark and Light themes

**Target Platform**: Vercel Hobby (`/web` Next.js App Router + ISR), Supabase Free (PostgreSQL + Auth + RLS), GitHub Actions scheduled cron (`/pipeline`)

**Project Type**: Full-stack monorepo (`web/` frontend + Server Actions, `pipeline/` scheduled Python worker, `supabase/migrations/` SQL migrations)

**Performance Goals**: Instantaneous (`< 50ms`) client-side filtering on `/` and `/guidelines` with zero extra server round-trips; preserve ISR (`revalidate = 3600`) on `/` and `/guidelines`; single Server Action round-trip for bulk moderation batches (up to 50 items)

**Constraints**: `$0/month` recurring cost; zero new page routes (stay at 8) or Route Handlers (stay at 2); explicit column projections only (zero `SELECT *`); zero raw transcript exposure; no live YouTube API scraping or historical backfill on channel add; no retroactive re-tagging of existing videos

**Scale/Scope**: 25 active training variables across 3 hubs; ~6–50 curated YouTube channels; up to 50 pending creator videos per `/admin/review` queue page

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated after Phase 1 design.*

| Principle | Pre-Research | Post-Design | Notes |
|---|---|---|---|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Zero new paid services, ORMs, or extra dependencies. `/` and `/guidelines` remain ISR (`revalidate = 3600` with cookie-free `createPublicClient()`); `/guidelines` filtering runs inside a lightweight client island. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS* | PASS* | Preserves curated SBL creator videos, zero raw transcript exposure, deterministic filtering, and mandatory HITL confirmation before bulk moderation. *Note: `.specify/memory/constitution.md` (v2.2.0) contains `"19 canonical training variables"` wording in Principles II & V; a minor PATCH wording alignment (`2.2.0 -> 2.2.1`) will update that phrasing to dynamic canonical variables per `spec.md` Assumptions.* |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | All new controls (bulk moderation bar + confirmation modal, Curated Channels panel, `"Clear filters"` button, `/guidelines` quick search & hub pills) use sharp `rounded-none`/`rounded-sm` corners, `#38BDF8` Sky Blue accent, approved fonts (`Silkscreen`, `Space Grotesk`, `Inter`, `JetBrains Mono`), and zero purple/violet/indigo hues or blurry shadows across Dark (default) and Light themes. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Explicit column projections only (zero `SELECT *`). All new mutations use Zod validation, `assertAdmin()` RBAC, and `SECURITY INVOKER` Postgres RPCs checking `public.is_admin()`. |
| **V. Scoped Route Discipline** | PASS | PASS | Zero new page routes (8 total) and zero new Route Handlers (2 total). Bulk moderation and Curated Channels management live strictly inside `/admin/review` via Next.js Server Actions. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Plan includes `tsc --noEmit`, `next lint`, Vitest unit tests, `pytest` pipeline tests, and mandatory Playwright MCP live browser verification across `/`, `/guidelines`, and `/admin/review` in both Dark and Light themes. |

**Gate Result**: **PASS** — zero unjustified violations.

## Project Structure

### Documentation (this feature)

```text
specs/017-ux-improvement-2/
├── plan.md                      # This file (/speckit-plan command output)
├── research.md                  # Phase 0 output
├── data-model.md                # Phase 1 output
├── quickstart.md                # Phase 1 output
├── contracts/
│   └── server-actions.md        # Phase 1 interface & RPC contracts
└── tasks.md                     # Phase 2 output (/speckit-tasks - NOT created here)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── 20261220000000_ux_improvement_round2.sql   # Atomic channel sync RPCs + 25 standardized guidelines

web/
├── src/
│   ├── app/
│   │   ├── page.tsx                               # Pass guidelineNameBySlug / live count to FeedClient
│   │   ├── guidelines/
│   │   │   └── page.tsx                           # Dynamic variable count + ISR preserved
│   │   ├── methodology/
│   │   │   └── page.tsx                           # Replace hardcoded "19" copy
│   │   └── admin/
│   │       └── review/
│   │           └── page.tsx                       # Dynamic count, updated pipeline copy, CuratedChannelsPanel, guidelineNameBySlug
│   ├── components/
│   │   ├── admin/
│   │   │   ├── pending-studies-table.tsx          # Multi-select, confirm dialog, bulk outcome summary, canonical labels, updated source badge
│   │   │   ├── curated-channels-panel.tsx         # New: in-page Add/Edit/Toggle Curated Channels UI
│   │   │   └── manual-video-submission-form.tsx   # Updated pipeline copy (remove stale Supadata/Native Captions phrasing)
│   │   ├── feed/
│   │   │   ├── feed-filter-context.tsx            # Add hasActiveFilters & resetFilters()
│   │   │   ├── filter-bar.tsx                     # Dynamic variable count + one-click "Clear filters"
│   │   │   ├── feed-client.tsx                    # Pass guidelineNameBySlug to StudyCard
│   │   │   └── study-card.tsx                     # Render canonical variable names via resolveGuidelineLabel
│   │   ├── guidelines/
│   │   │   ├── guidelines-directory-client.tsx    # New: client-side quick search, hub filter pills & empty state
│   │   │   └── variable-directory.tsx             # Delegate directory rendering to GuidelinesDirectoryClient
│   │   ├── search/
│   │   │   ├── ai-search-workspace.tsx            # Replace hardcoded "All 19 Variables"
│   │   │   └── ai-synthesis-panel.tsx             # Canonical label lookup fallback
│   │   └── study/
│   │       └── metadata-breakdown.tsx             # Canonical label lookup fallback
│   └── lib/
│       ├── actions/
│       │   └── moderation.ts                      # Add bulkModerateStudiesAction, createCuratedChannelAction, updateCuratedChannelAction
│       ├── queries/
│       │   ├── admin.ts                           # Add getAdminCuratedChannels(), guidelineNameBySlug/count
│       │   ├── projections.ts                     # Add AdminCuratedChannel interface
│       │   └── study-badges.ts                    # Add resolveGuidelineLabel()
│       └── validations/
│           └── moderation.ts                      # Add BulkModerateStudiesSchema, CreateCuratedChannelSchema, UpdateCuratedChannelSchema
└── tests/
    ├── bulk-moderation.test.ts                    # New: bulk moderation schema & action unit tests
    ├── curated-channels.test.ts                   # New: channel sync validation & action unit tests
    ├── filter-bar.test.ts                         # Updated: dynamic count & Clear filters assertions
    ├── guidelines-filter.test.ts                  # New: client-side search, hub filter & empty state tests
    └── study-badges.test.ts                       # Updated: resolveGuidelineLabel canonical + fallback tests

pipeline/
├── ingest_apify.py                                # Dynamic live-guidelines slug validation & prompt formatting
├── src/
│   ├── models.py                                  # Remove hardcoded 19-slug restriction from Pydantic validators
│   └── extraction/
│       └── gemini_extractor.py                    # Validate against live guideline_baselines slugs
└── tests/
    ├── test_ingest_extraction.py                  # Updated: accept live/custom slugs, drop unrecognized slugs
    └── test_models.py                             # Updated: dynamic slug validation assertions

.specify/
└── memory/
    └── constitution.md                            # Minor PATCH (2.2.0 -> 2.2.1): replace "19" wording with dynamic canonical variables
```

**Structure Decision**: Existing monorepo layout (`web/`, `pipeline/`, `supabase/migrations/`) is preserved with zero new workspaces, zero new routes, and strict adherence to existing component/query/action module conventions.

## Complexity Tracking

No Constitution violations require justification.
