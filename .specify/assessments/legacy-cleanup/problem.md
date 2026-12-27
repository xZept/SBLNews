# Problem Definition: Legacy Feature Cleanup

- **Slug**: legacy-cleanup
- **Created**: 2026-12-27
- **Inputs used**: intake.md | research.md

## Problem Statement

Admins and readers of the current SBL News build encounter obsolete, misleading, or broken UI/UX elements left behind by earlier architectural pivots—such as a Supadata-era Monthly Caption Credit Meter in the Admin Review Queue and `daily`/`weekly`/`top` feed filters whose behavior does not match their labels or expectations—creating confusion and visual clutter while adding maintenance drag.

## Affected Users & Stakeholders

- **Users (Readers / Site Visitors)**: Experience confusing feed tab semantics on the main feed (e.g., `daily` returning all-time posts sorted by date rather than daily posts) and potentially irrelevant legacy filter options.
- **Users (Admins / Moderators)**: See misleading quota telemetry (`MONTHLY CAPTION CREDIT METER (2026-12)`) in `/admin/review` that reflects a superseded ingestion path rather than the current primary pipeline.
- **Stakeholders (Product Owner / Maintainer)**: Bears ongoing cognitive load and maintenance overhead from obsolete workflows, dead or legacy UI surfaces, and mismatched terminology across the build.

## Goals

- Eliminate misleading, obsolete, or unused UI/UX elements from the current build so the interface accurately reflects how SBL News works today.
- Ensure every remaining feed filter or sort control returns accurate, predictable results aligned with its label.
- Reduce ongoing confusion and maintenance overhead caused by leftover artifacts from superseded pivots (e.g., academic literature era and Supadata-primary era).

## Non-Goals

- Changing the core content domain (curated science-based lifting creator videos and living guidelines).
- Performing speculative feature expansion or redesigning unrelated parts of the application.
- Dropping historical database tables or breaking active backend dependencies without an explicit decision to include database cleanup.

## Success Metrics

- Zero obsolete or non-functional UI controls/meters displayed in `/admin/review` and the primary feed (baseline: at least 2 reported—Monthly Caption Credit Meter and misleading `daily`/`weekly`/`top` filter behavior).
- 100% of remaining feed filter/sort controls match their label semantics and return expected results (baseline: `daily` tab currently applies no date filter).
- Qualitative: Cleaner, clearer UI/UX in `/admin/review` and the main feed as confirmed by the product owner (baseline: reported cluttered/confusing).

## Cost of Inaction

Leaving legacy UI controls and broken/misleading filters in place continues to erode trust in admin telemetry and feed results, clutters the user experience for both admins and readers, and increases the maintenance burden and risk of confusion during future changes.

## Open Questions

- [NEEDS CLARIFICATION: Should `daily` / `weekly` / `top` tabs be removed entirely, or replaced with accurate sort modes (e.g., "Latest" and "Most Upvoted")?]
- [NEEDS CLARIFICATION: Is `manual-youtube-ingest.ts` still actively used for ad-hoc submissions, and does it still require the Supadata credit ledger?]
- [NEEDS CLARIFICATION: Should the `is_trained_population` / `trainedOnly` filter and disabled `.github/workflows/daily-ingestion.yml` be included in this cleanup scope?]
- [NEEDS CLARIFICATION: Are database migrations/table drops in scope, or should this effort remain focused on UI/UX and dead-code cleanup?]
