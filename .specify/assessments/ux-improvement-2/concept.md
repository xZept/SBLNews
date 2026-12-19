# Concept: User & Admin UX Improvements (Round 2)

- **Slug**: ux-improvement-2
- **Created**: 2026-12-20T00:03:14+08:00
- **Recommended option**: Option B — Full Round-2 UX Suite with Synchronized Channel Onboarding

## Options

### Option A — Targeted UX & Matrix Polish Only (Defer Channel Management)
- **Sketch**: Deliver all non-channel improvements in place: add multi-select bulk approve (and optionally bulk reject) with a confirmation step and per-item outcome summary in `/admin/review`; standardize existing variable names into one consistent American-English noun-phrase style (resolving the 87-character edit-form validation blocker); add a curated set of owner-approved SBL-principle variables; **replace `/pipeline`'s hardcoded 19-slug allowlist with dynamic loading from `public.guidelines`** so AI automatically maps newly ingested videos to custom/new variables (matching `/web`'s manual ingestion); replace hardcoded `"19"` counts and raw slug-formatted badges with dynamic counts and canonical variable names; update stale `Supadata`/`Scheduled RSS` copy in `/admin/review`; and add lightweight end-user UX improvements (`FilterBar` one-click "Clear filters" reset and a client-side quick search/hub filter on `/guidelines`). Leave channel onboarding as manual SQL until `/web` and `/pipeline` unify on a single channel table.
- **Appetite**: small (days)
- **Trade-offs**:
  - *Wins*: Fastest path to value; zero risk of split-brain channel data between `/web` and `/pipeline`; immediately resolves variable naming/editability bugs, bulk moderation friction, stale copy, and end-user filtering/scanning gaps.
  - *Sacrifices*: Leaves out the stakeholder's explicit request to let admins add new channels in the web app, so channel onboarding and placeholder-name cleanup (`Pending Resolve 5/6`) still require manual SQL edits.
- **Rabbit holes**:
  - Letting the SBL variable additions expand indefinitely instead of agreeing on a tight, non-overlapping list.
  - Drifting into redesigning `/guidelines` layout or `/admin/review` ingestion telemetry.

### Option B — Full Round-2 UX Suite with Synchronized Channel Onboarding
- **Sketch**: Deliver everything in Option A—bulk moderation with HITL confirmation and per-item feedback in `/admin/review`, standardized variable naming + owner-approved SBL-principle variable additions, dynamic variable counts and canonical variable-name display on cards/claims, stale copy cleanup, `FilterBar` reset control, and `/guidelines` quick search/hub filter—**plus** an in-page Curated Channels management panel inside `/admin/review`. From that panel, admins can add a new YouTube channel, update placeholder display names, and toggle active status, with writes kept consistent across both the web filter channel list and the active discovery pipeline allowlist so newly added active channels are both filterable in `/web` and discovered by `/pipeline` without manual SQL edits.
- **Appetite**: small–medium (1–2 weeks; *uncertain* on exact effort until the owner confirms the SBL variable list and channel-sync boundary)
- **Trade-offs**:
  - *Wins*: Delivers every explicitly requested improvement (bulk approve, add channel, SBL variables, standardized names, end-user UX recommendations) inside the existing 8-route constitution and `$0/month` free-tier constraints; eliminates manual SQL channel onboarding immediately.
  - *Sacrifices*: Introduces a narrow dual-write/sync boundary for channel metadata until a future unification retires the legacy table; slightly larger scope than Option A.
- **Rabbit holes**:
  - Allowing "keep channels aligned" to snowball into unifying `studies` vs. `creator_videos` or `consensus_drift_alerts` vs. `guideline_diffs`.
  - Adding live YouTube Data API channel-handle resolution or on-demand channel backfill triggers inside the web app instead of keeping channel creation simple and letting the scheduled pipeline resolve/poll on its next run.
  - Over-fragmenting the Living Evidence Matrix with overlapping variables that dilute LLM claim classification accuracy.

### Option C — Full Web/Pipeline Table Unification First, Then UX Overhaul
- **Sketch**: Defer user- and admin-facing UX work until `/web` is migrated off the legacy `curated_channels` / `studies` / `consensus_drift_alerts` / `video_ingestion_ledger` tables onto the newer `creators` / `creator_videos` / `guideline_diffs` / `pipeline_runs` tables. Once unified, build channel management, bulk moderation, live pipeline-run visibility, variable standardization, and end-user UX improvements directly on the single canonical model.
- **Appetite**: medium (weeks)
- **Trade-offs**:
  - *Wins*: Cleanest long-term architecture with zero dual-table sync logic; unlocks richer `/admin/review` pipeline-run telemetry in the same sweep.
  - *Sacrifices*: Delays high-value, low-risk UX fixes (bulk approve, variable naming/validation fix, SBL variable additions, `FilterBar` reset, `/guidelines` search) behind a risky cross-cutting migration touching `/`, `/search`, `/study/[id]`, `/api/ai-search`, and `/profile`.
- **Rabbit holes**:
  - Breaking ISR caching, hybrid `pgvector` search, RLS policies, or existing user upvotes/comments during a broad table cutover.
  - Turning a focused UX round into an open-ended backend refactor.

## Recommendation

Recommend **Option B — Full Round-2 UX Suite with Synchronized Channel Onboarding**.

It directly satisfies all five goals in `problem.md`—bulk admin moderation, SQL-free channel onboarding that actually works with the active discovery pipeline, standardized and expanded SBL-only variables, removal of hardcoded `"19"` / stale pipeline labels, and lower-friction end-user filtering/scanning—while staying inside the Constitution's 8-route discipline, HITL review standards, and `$0/month` budget. Unlike Option A, it removes the manual SQL channel workaround today; unlike Option C, it avoids holding straightforward UX wins hostage to a risky full-app table migration.

*(Fallback note: If the project owner wants to keep this cycle strictly `small` and plans a dedicated web/pipeline table unification immediately next, Option A is a clean, self-contained fallback.)*

## Out of Scope (for the recommended option)

- Unifying `public.studies` with `public.creator_videos` or `public.consensus_drift_alerts` with `public.guideline_diffs` across `/web`.
- Triggering immediate YouTube channel backfills or live YouTube Data API scraping from the web app when an admin adds a channel (discovery remains on the scheduled `/pipeline` job).
- Adding new user-facing page routes or Next.js Route Handlers outside the 8 approved pages and 2 internal handlers.
- Re-implementing Round 1 UX features already shipped (`ux-improvement` 2026-12-01).
- Expanding guidelines beyond Science-Based Lifting (SBL) principles or removing HITL review requirements.
- Retroactively re-tagging already-ingested older videos whenever a new variable is added (admins can link existing published videos via the Anchor Study selector; AI automatically maps newly ingested videos going forward).
- Changing the `$0/month` free-tier stack or adding paid services / external orchestrators.

## Assumptions to Validate

- **Channel sync strategy**: Keeping channel creation/updates aligned between the web channel list and the pipeline's `creators` allowlist is acceptable as a bridge until a dedicated table unification occurs (and admins can supply the required channel identifier/handle/name fields).
- **Bulk moderation scope**: Bulk actions in `/admin/review` will support multi-select on the current page (and/or all loaded pending items up to the 50-item cap) with a clear confirmation step and per-item outcome reporting; whether bulk-reject is included alongside bulk-approve needs owner confirmation.
- **SBL variable additions**: The project owner will approve a bounded, non-overlapping set of new SBL-principle variables (and confirm whether any broad existing variable, such as `Nutrition, Sleep and Stress Management`, should be split) so matrix size remains scannable and classifier-friendly.
- **Variable naming standard & immutable slugs**: Standardizing variable names to concise American-English noun phrases (well under the 80-char form limit, with no questions or slashes) while keeping `slug` immutable will preserve `#var-<slug>` links and historical mappings once cards/claims render canonical `variable_name` by slug lookup.
- **Constitution alignment**: Updating Constitution v2.2.0's `"19 canonical training variables"` phrasing to reflect a dynamic/updated variable count is acceptable to the project owner.
- **End-user UX bundle**: The project owner wants the codebase-evidenced UX polish items (`FilterBar` clear-filters reset, `/guidelines` quick search/hub filter, dynamic variable counts, canonical variable names on badges/claims, and stale `Supadata`/`Scheduled RSS` copy cleanup) bundled into this round.
- **Dynamic AI mapping for new videos only**: Confirm that updating `/pipeline` (`ingest_apify.py` and `gemini_extractor.py`) to load live `public.guidelines` rows for *newly ingested* videos—while using the existing Anchor Study selector for older published videos—is sufficient without automatic retroactive re-tagging.
