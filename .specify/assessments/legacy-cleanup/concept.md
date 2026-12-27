# Concept: Legacy Feature Cleanup

- **Slug**: legacy-cleanup
- **Created**: 2026-12-27
- **Recommended option**: Option A — Targeted UI/UX Cleanup

## Options

### Option A — Targeted UI/UX Cleanup
- **Sketch**: Remove obsolete and misleading UI controls from the current build without disturbing active backend dependencies. Specifically: remove the `MONTHLY CAPTION CREDIT METER` section from `/admin/review` (and its unused page-level fetch), replace the misleading `Daily` / `Weekly` / `Top` feed tabs with accurate, predictable sort controls (such as `Latest` and `Most Upvoted`, or removing time-bucketed tabs that misrepresent results), and audit/prune academic-era UI filter controls (such as `Trained Focus`) that no longer fit the creator-video domain.
- **Appetite**: small (1–3 days)
- **Trade-offs**: Wins immediate UI/UX clarity for both admins and readers with very low regression risk; leaves underlying Postgres tables (`video_ingestion_ledger`), `manual-youtube-ingest.ts` RPC calls, and disabled CI workflows intact so active ingestion paths cannot break. Sacrifices deeper repository/backend tidiness for now.
- **Rabbit holes**: Attempting to rewrite `manual-youtube-ingest.ts` or drop `video_ingestion_ledger` while touching `/admin/review`; redesigning the entire feed filter bar or search experience instead of fixing/removing broken legacy controls.

### Option B — Full UI + Dead Pipeline & Workflow Retirement
- **Sketch**: Perform everything in Option A, plus retire superseded non-UI artifacts left over from the `013` Supadata-primary era: delete the disabled `.github/workflows/daily-ingestion.yml`, remove unused `pipeline/src/` modules not referenced by `pipeline/ingest_apify.py`, and decouple `manual-youtube-ingest.ts` from the Supadata monthly credit cap so manual admin submissions align with the current Apify-primary architecture.
- **Appetite**: medium (1–2 weeks)
- **Trade-offs**: Wins end-to-end architectural cleanliness across web, CI, and Python pipeline, reducing long-term maintenance drag. Sacrifices speed and introduces higher regression risk across manual ingestion, Discord notifications, and test suites that still exercise legacy `pipeline/src/` modules.
- **Rabbit holes**: Discovering subtle shared utilities between `pipeline/src/` and `pipeline/ingest_apify.py` or `pipeline/tests/`; migrating manual admin YouTube ingestion to a new provider; writing destructive database migrations to drop legacy tables/columns.

### Option C — Do Nothing / Opportunistic Cleanup Only
- **Sketch**: Leave the Monthly Caption Credit Meter, `Daily`/`Weekly`/`Top` tabs, and other legacy controls in place and only remove them incrementally when unrelated features happen to touch those files.
- **Appetite**: small (0 days up front; ongoing cognitive/maintenance drag)
- **Trade-offs**: Wins zero engineering time spent now and zero short-term regression risk. Sacrifices all stated goals: admins continue seeing misleading quota telemetry and readers continue encountering inaccurate `Daily` tab results.
- **Rabbit holes**: None immediately, though accumulating legacy UI controls increases confusion during future feature work.

## Recommendation

**Option A — Targeted UI/UX Cleanup.** It directly achieves all three goals in `problem.md` (removing misleading/obsolete UI elements, ensuring remaining feed controls match their labels, and reducing user/admin confusion) within a `small` appetite and without risking breakage to `manual-youtube-ingest.ts`, Tier 2 Supadata fallback, or production database tables. If the owner also wants dead CI workflows and unused Python modules retired, that can be handled cleanly as a separate follow-up or by selecting Option B at the decision gate.

## Out of Scope (for the recommended option)

- Dropping or altering historical Postgres tables, columns, or RPCs (e.g., `public.video_ingestion_ledger`, `reserve_supadata_credit`).
- Re-architecting `manual-youtube-ingest.ts` or changing Tier 1/Tier 2 transcript providers in `pipeline/ingest_apify.py`.
- Deleting or refactoring `pipeline/src/` modules and their existing unit tests.
- Redesigning the visual theme, hub taxonomy, or unrelated pages outside the identified legacy UI surfaces.

## Assumptions to Validate

- Removing the Monthly Caption Credit Meter from `/admin/review` does not blind admins to any quota limit they still actively monitor for manual submissions.
- Readers prefer simple, accurate sort modes (e.g., `Latest` / `Most Upvoted`) over time-windowed `Daily` / `Weekly` tabs, or want `Daily` fixed to a true time window.
- The `Trained Focus` (`is_trained_population`) filter and any other academic-era UI remnants found during specification are confirmed safe to remove or rename by the product owner.
- Keeping `.github/workflows/daily-ingestion.yml` and legacy `pipeline/src/` files out of scope for this pass is acceptable (or the owner explicitly chooses Option B instead).
