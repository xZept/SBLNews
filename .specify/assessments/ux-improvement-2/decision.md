# Decision: User & Admin UX Improvements (Round 2)

- **Slug**: ux-improvement-2
- **Decided**: 2026-12-20T00:15:33+08:00
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Every pain point is directly verified in code: single-row-only moderation, no channel CRUD UI (only 1/6 channels active, 2 `Pending Resolve` placeholders), an 87-char variable name breaking the 80-char edit limit, hardcoded `"19"` UI strings and `/pipeline` slug allowlists, and missing filter-reset / guidelines-search controls. |
| Evidence strength | strong | High-confidence citations across `web/src/`, `pipeline/`, `supabase/migrations/`, and `.specify/memory/constitution.md`; only live queue telemetry and the owner's final shortlist of new SBL variables remain unmeasured/owner-selected inputs. |
| Value vs. inaction | strong | Removes error-prone manual SQL edits across two diverging channel tables, prevents moderation bottlenecks as inactive channels are turned on, fixes custom-variable dropping in `/pipeline` plus the 87-char edit bug, and improves daily feed/guidelines usability. |
| Feasibility / appetite | adequate | Option B fits a bounded `small–medium` (1–2 week) appetite using existing admin RLS policies/grants on both channel tables, established server-action patterns, and dynamic `public.guidelines` loading already proven in `manual-youtube-ingest.ts` (with exact effort contingent on the number of new SBL variables). |
| Strategic fit | strong | Preserves `$0/month` Vercel ISR + Supabase egress guardrails (Principles I & IV), HITL review and SBL-only grounding (Principle II), Neo-Brutalist Sky Blue 16-Bit Retro-RPG tokens (Principle III), and strict 8-route / 2-handler discipline (Principle V), needing only a minor wording alignment on `"19 canonical training variables"`. |
| Risk posture | strong | Key risks—dual `curated_channels` vs. `creators` divergence, `/pipeline` hardcoded `CANONICAL_19_GUIDELINE_SLUGS`, immutable-slug vs. `formatGuidelineSlug()` label drift, HITL bulk-approval safety, and variable over-fragmentation—are all identified upfront with clear mitigations. |

## Verdict & Rationale

**Go** — proceeding with **Option B — Full Round-2 UX Suite with Synchronized Channel Onboarding**. Problem validity, evidence strength, value vs. inaction, strategic fit, and risk posture all rate `strong`, while feasibility/appetite rates `adequate` within a `small–medium` (1–2 week) budget. Codebase research surfaced two high-impact hidden constraints—the `curated_channels` vs. `creators` table split and `/pipeline`'s hardcoded `CANONICAL_19_GUIDELINE_SLUGS` filter—that Option B cleanly addresses at the boundary without blocking UX delivery behind a risky full-app `studies`/`creator_videos` table migration (Option C) or dropping the explicit admin channel-onboarding requirement (Option A). Remaining open items (such as selecting the exact new SBL variables and confirming bulk-reject) are straightforward specification choices rather than discovery blockers.

## If go — Handoff to `/speckit-specify`

- **Problem**: Site administrators cannot bulk-moderate pending creator videos or add/manage curated YouTube channels in the web app without manual SQL edits across diverging web/pipeline tables (amid stale pipeline labels), while both end users and admins face inconsistent variable names (including an 87-char name that fails form validation), missing SBL topics, hardcoded `"19"` counts and `/pipeline` slug filters that drop custom variables, raw slug badge labels, and friction resetting feed filters or scanning `/guidelines`.
- **Chosen approach**: **Option B — Full Round-2 UX Suite with Synchronized Channel Onboarding**:
  1. **Bulk Moderation in `/admin/review`**: Add multi-select controls to `PendingStudiesTable` for bulk approval (and optional bulk rejection) with a HITL confirmation prompt and per-item success/failure reporting.
  2. **Synchronized Curated Channel Management in `/admin/review`**: Add an in-page Curated Channels panel allowing admins to add a new YouTube channel, resolve/edit display names, and toggle `is_active`, keeping both the web filter channel list (`curated_channels`) and the active discovery pipeline allowlist (`creators`) aligned without manual SQL edits.
  3. **Standardized Variable Naming & Bounded SBL-Only Additions**: Rephrase existing variable names to a single concise American-English noun-phrase standard (within validation limits while keeping `slug` immutable) and seed an owner-approved set of non-overlapping SBL-principle variables.
  4. **Dynamic Variable Counts, Canonical Labels & Dynamic `/pipeline` AI Mapping**: Replace hardcoded `"19"` UI strings with dynamic counts; display canonical `variable_name` (looked up by slug) instead of `formatGuidelineSlug(slug)` on cards and claims; and replace `/pipeline`'s hardcoded `CANONICAL_19_GUIDELINE_SLUGS` validation (`ingest_apify.py`, `gemini_extractor.py`) with live `public.guidelines` rows so AI automatically maps newly ingested videos to custom/new variables.
  5. **End-User & Admin UX Polish**: Add a one-click "Clear filters" reset control in `FilterBar`, add a lightweight client-side quick search / hub filter on `/guidelines` (preserving ISR), and update stale `Supadata` / `Native Captions Only` / `Scheduled RSS` copy in `/admin/review` to reflect the active YouTube Data API v3 + Apify pipeline.
- **In scope / out of scope**:
  - *In scope*: `/admin/review` bulk moderation + synchronized Curated Channels panel + stale copy cleanup; variable name standardization migration + bounded SBL-only new variables; dynamic `/pipeline` guideline-slug validation for newly ingested videos; dynamic variable counts + canonical `variable_name` badge/claim lookups; `FilterBar` reset button + `/guidelines` client-side search/hub filter; Neo-Brutalist Sky Blue dark/light compliance, unit/pytest coverage, and Playwright MCP verification.
  - *Out of scope*: Full `/web` migration from `studies`/`consensus_drift_alerts` to `creator_videos`/`guideline_diffs`; live YouTube Data API scraping or immediate backfill triggers on channel add; automatic retroactive AI re-tagging of already-ingested older videos (use Anchor Study linking instead); new page routes or Next.js Route Handlers; non-SBL fitness topics; re-implementing Round 1 `ux-improvement` features.
- **Success metrics**:
  - Admins can moderate multiple selected pending videos in one confirmed pass with per-item outcome reporting (down from 1 click/request per video).
  - Admins can add, rename, and activate/deactivate curated YouTube channels in `/admin/review` with zero manual SQL edits, and newly added active channels are recognized by both `/web` filters and `/pipeline` discovery.
  - 100% of active variables follow the standardized SBL naming convention, pass `GuidelineVariableForm` validation, and are automatically eligible for Gemini mapping in both `/web` manual ingestion and `/pipeline` scheduled ingestion.
  - Zero hardcoded `"19"` variable counts or stale `Supadata` / `Scheduled RSS` labels remain on affected surfaces.
  - End users can clear active feed filters in 1 click and filter/locate variables on `/guidelines` client-side without losing ISR caching.
- **Carried-forward open questions** (to resolve during `/speckit-specify` / `/speckit-clarify`):
  - Select the exact bounded list of new SBL-principle variables to add (and decide whether broad existing entries like `Nutrition, Sleep and Stress Management` should be split or kept intact).
  - Confirm the exact variable naming style target (e.g., American-English noun phrases `<= 45` chars, no questions or slashes, `slug` immutable).
  - Confirm whether bulk moderation includes `"Reject Selected"` alongside `"Approve Selected"` and whether selection spans the current page or all preloaded pending items (up to 50).
  - Confirm required admin input fields when adding a channel (e.g., YouTube channel ID `UC...`, handle `@...`, display name, active toggle) so both `curated_channels` and `creators` constraints are satisfied cleanly.
  - Confirm whether to include a minor/patch amendment to `.specify/memory/constitution.md` updating `"19 canonical training variables"` to dynamic phrasing.
