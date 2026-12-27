# Decision: Legacy Feature Cleanup

- **Slug**: legacy-cleanup
- **Decided**: 2026-12-27
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Owner-reported UI pain points are confirmed in source code: `/admin/review` renders a Supadata-era `MONTHLY CAPTION CREDIT METER` and the `Daily` feed tab executes no date filter while running duplicate count+data queries. |
| Evidence strength | strong | Claims are directly cited from `web/src/app/admin/review/page.tsx`, `web/src/lib/queries/studies.ts`, `web/src/components/feed/filter-bar.tsx`, and `.specify/memory/constitution.md`; only external click-telemetry is unmeasured (acknowledged in `research.md` and non-blocking). |
| Value vs. inaction | strong | Removing obsolete telemetry and fixing/replacing misleading feed filters immediately restores admin and reader trust for minimal effort, whereas inaction preserves daily UX friction and cognitive drag. |
| Feasibility / appetite | strong | Option A (`Targeted UI/UX Cleanup`) is tightly bounded to `/web` presentation and feed query/filter logic within a `small` (1–3 day) appetite. |
| Strategic fit | strong | Directly supports Constitution v2.2.1 Principle II (creator-video + Apify pipeline reality), Principle III (clean gallery-paced HUD without clutter), and Principle IV (lean Supabase queries); note that removing/renaming `Daily \| Weekly \| Top` tabs (vs. fixing them) will warrant a minor wording sync in Principles III & V. |
| Risk posture | strong | Choosing Option A explicitly preserves `public.video_ingestion_ledger`, `reserve_supadata_credit`, `manual-youtube-ingest.ts`, and `/pipeline` modules, mitigating backend and ingestion regression risks. |

## Verdict & Rationale

**Verdict: `go` (Option A — Targeted UI/UX Cleanup).** Across all six scorecard dimensions (`strong` ratings across validity, evidence, value, feasibility, strategic fit, and risk posture), the problem is verified directly in the current build and the product owner explicitly confirmed proceeding with Option A. Constraining the effort to targeted `/web` UI/UX cleanup captures the full user- and admin-facing benefit in days without jeopardizing active manual ingestion RPCs, Tier 2 fallback paths, or historical database tables. While quantitative end-user tab analytics remain unmeasured (`research.md`), the deterministic bugs and architectural obsolescence in the current UI provide sufficient evidence to proceed directly into specification.

## If needs-clarification

Not applicable — verdict is `go`.

## If go — Handoff to `/speckit-specify`

- **Problem**: Admins and readers encounter obsolete, misleading, or broken legacy UI/UX controls left over from earlier pivots—specifically the Supadata-era `MONTHLY CAPTION CREDIT METER` in `/admin/review`, inaccurate/inefficient `Daily` / `Weekly` / `Top` feed filtering, and academic-paper-era filter remnants such as `Trained Focus`.
- **Chosen approach**: **Option A — Targeted UI/UX Cleanup** (`small` appetite, 1–3 days). Clean up obsolete and misleading `/web` UI controls and feed filter/sort behavior while leaving backend ledger tables/RPCs, manual ingestion internals, and `/pipeline` untouched.
- **In scope / out of scope**:
  - **In scope**:
    - Remove the `MONTHLY CAPTION CREDIT METER` UI section and its page-level credit-usage query call from `/admin/review` (and update header copy mentioning monthly transcript credits).
    - Resolve the misleading/inefficient `Daily` / `Weekly` / `Top` feed tabs across `FilterBar`, `FeedClient`, `FeedFilterContext`, and `getFeedStudiesPage` (either replacing them with accurate sort modes such as `Latest` / `Top` or fixing/removing broken timeframe tabs) while preserving ISR on `/`.
    - Audit and prune/update remaining academic-era or unused `/web` UI filter controls surfaced across `/` and `/search` (including `Trained Focus` / `is_trained_population` UI toggles and any dead UI props/badges).
  - **Out of scope**:
    - Dropping or altering PostgreSQL tables, columns, or RPCs (`public.video_ingestion_ledger`, `reserve_supadata_credit`, `is_trained_population` column).
    - Refactoring `manual-youtube-ingest.ts` provider logic or changing `pipeline/ingest_apify.py` Tier 1/Tier 2 scrapers.
    - Deleting `.github/workflows/daily-ingestion.yml` or legacy `pipeline/src/` Python modules and their unit tests (deferred to a separate backend/repo hygiene pass if desired).
- **Success metrics**:
  - `0` obsolete quota meters rendered on `/admin/review`.
  - `100%` of remaining feed sort/filter controls on `/` and `/search` match their label semantics and return deterministic, accurate results with clean pagination and ISR preserved on `/`.
  - All `/web` TypeScript strict checks (`tsc --noEmit`), linter checks, unit tests, and Playwright MCP verification across Dark (`#070A12`) and Light (`[data-theme="light"]`) themes pass per Constitution Principle VI.
- **Carried-forward open questions** (to resolve during `/speckit-specify` / `/speckit-clarify`):
  - Should `Daily` / `Weekly` / `Top` tabs be replaced with simpler sort controls (e.g., `Latest` and `Top` / `Most Upvoted`), removed completely in favor of default chronological ordering, or kept with corrected timeframe/query logic? *(Note: if removed or renamed, include a constitution patch via `/speckit-constitution` for Principles III & V phrasing referencing `Daily | Weekly | Top`.)*
  - Confirm removal of the academic-era `Trained Focus` (`trainedOnly`) UI filter toggle across `/` and `/search` (and whether any study-card badge tied to `is_trained_population` should also be hidden in the UI).
  - Confirm whether any other minor legacy copy/UI badges on `/admin/review`, `/methodology`, `/`, or `/search` found during spec authoring should be cleaned up in the same `/web` pass.
