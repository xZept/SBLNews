# Problem Definition: Guidelines Management, Pagination, & Study Selection Friction

- **Slug**: ux-improvement
- **Created**: 2026-12-01T17:42:15+08:00
- **Inputs used**: intake.md, research.md

## Problem Statement

Site administrators and readers experience avoidable operational and navigation friction: admins cannot update or remove existing guideline variables from the UI, cannot paginate through pending studies in the moderation queue, and must scan unsearchable 50-item dropdowns when linking studies, while all users on paginated views are limited to single-step next/previous navigation.

## Affected Users & Stakeholders

- **Users (Site Administrators / Moderators)**: Cannot edit or delete existing indexed variables on `/guidelines` without direct database access, cannot paginate the Pending Studies Queue on `/admin/review`, and struggle to locate specific published studies in long, unsearchable dropdowns when attaching secondary commentary or linking anchor studies.
- **Users (General Readers / Members)**: On paginated views (main feed and search results), must click sequentially one page at a time because direct page selection, first/last jumps, and custom page entry are unavailable.
- **Stakeholders (Editorial / Product Owner)**: Responsible for maintaining accurate Living Evidence Matrix guidelines, timely study moderation, and a cohesive retro-RPG UI/UX.

## Goals

- Enable administrators to maintain (update and remove) existing guideline variables directly through the web interface without risking accidental data loss or unauthorized access.
- Make multi-page navigation fast and predictable across both reader-facing lists and the admin moderation queue by supporting direct page selection, boundary jumps, and custom page entry.
- Reduce time and error when administrators select a target published study for secondary commentary or an anchor study for a guideline variable.

## Non-Goals

- Adding, renaming, reordering, or removing the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*).
- Changing the underlying literature ingestion / Consensus Drift matching pipeline.
- Redesigning non-paginated pages or unrelated admin/social workflows.

## Success Metrics

- **Guideline maintenance**: Admins can update or delete any existing indexed variable from `/guidelines` without SQL/dashboard intervention (baseline: 0% UI-supported, requires direct DB access).
- **Pagination efficiency**: Users can reach any target page in 1 interaction (via 5-page window, first/last jump, or custom page number) instead of $N$ sequential clicks (baseline: 1 page per click).
- **Admin queue scalability**: Pending studies in `/admin/review` are cleanly paginated using the upgraded pagination experience (baseline: unpaginated list).
- **Study selection usability**: Qualitative — admins can locate and select a specific published study for commentary attachment or variable anchoring without manually scanning a raw, truncated dropdown (baseline: unsearchable `<select>` capped at 50 items).

## Cost of Inaction

If nothing is built, administrators will continue to rely on manual database edits to correct or retire guideline variables, moderation queues will grow unwieldy as pending submissions accumulate, study selection will remain error-prone and unable to reach older studies beyond the 50-item cap, and readers will remain stuck with slow one-page-at-a-time navigation.

## Open Questions

- [NEEDS CLARIFICATION: Should deleting a guideline variable be a hard delete (cascading to `consensus_drift_alerts`) with a confirmation step, or should linked alerts be preserved/warned about?]
- [NEEDS CLARIFICATION: When updating an existing guideline variable, should `slug` remain immutable to preserve `#var-<slug>` links and pipeline matching, and should updates automatically append a changelog entry?]
- [NEEDS CLARIFICATION: For the admin review queue pagination, what page size is expected, and should Consensus Drift alerts also be paginated or only the Pending Studies Queue?]
- [NEEDS CLARIFICATION: For the improved study selectors (Attach Commentary and Anchor Study), should search/filtering operate over the existing 50-item list or query all published studies from the database?]
