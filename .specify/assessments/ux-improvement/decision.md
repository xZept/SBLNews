# Decision: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

- **Slug**: ux-improvement
- **Decided**: 2026-12-01T17:46:55+08:00
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Verified gaps in codebase: no UI/actions for editing or deleting guidelines, sequential-only pagination, unpaginated `/admin/review` queue, and unsearchable native `<select>` study pickers. |
| Evidence strength | strong | High-confidence citations across `web/src/`, `supabase/migrations/`, and `specs/011-admin-indexed-variables/spec.md` (which explicitly deferred edit/delete); only live usage volume is unmeasured. |
| Value vs. inaction | strong | Eliminates manual SQL workarounds for guideline maintenance, cuts multi-page navigation to a single interaction, and removes truncated dropdown scanning for admins. |
| Feasibility / appetite | strong | Option A fits a `small` (days) budget using existing server-action patterns, client-gated admin islands, shared UI primitives, and a 1-line SQL `GRANT DELETE` migration. |
| Strategic fit | strong | Preserves `$0/month` Vercel ISR + Supabase egress guardrails (Principles I & IV), HITL governance (Principle II), 16-Bit Retro-RPG design tokens (Principle III), and strict 8-route / 2-handler discipline (Principle V). |
| Risk posture | strong | Major risks (`ON DELETE CASCADE` on `consensus_drift_alerts`, missing `DELETE` grant for `authenticated`, `slug` immutability, `/search` `buildHref` support) are identified upfront with clear mitigations. |

## Verdict & Rationale

**Go** — proceeding with **Option A — Targeted In-Place Upgrades**. Every scorecard dimension rates `strong`: the UX and admin-workflow gaps are directly verified in the codebase, Option A solves all four parts of the intake within a small appetite without introducing new routes or breaking `/guidelines` ISR caching, and all database/cascade risks have straightforward, low-complexity mitigations. While production telemetry on exact queue/study volumes is not tracked in-repo, the current 50-item preloaded lists are sufficient for Option A and avoid unnecessary backend sprawl.

## If go — Handoff to `/speckit-specify`

- **Problem**: Site administrators cannot edit or delete existing guideline variables in the UI, cannot paginate pending studies in `/admin/review`, and must scan unsearchable 50-item native dropdowns to link studies, while all users on paginated views are restricted to single-step `< PREV` / `NEXT >` navigation.
- **Chosen approach**: **Option A — Targeted In-Place Upgrades**:
  1. **Guidelines Update & Delete (`/guidelines`)**: Add client-gated admin edit and delete controls on existing indexed variable cards (preserving public ISR caching), backed by Zod-validated admin server actions, RLS, a new SQL migration granting `DELETE` on `public.guidelines` to `authenticated`, and a destructive-action confirmation step warning that linked Consensus Drift alerts will also be removed.
  2. **Upgraded Shared Pagination (`ArcadePagination`)**: Upgrade `ArcadePagination` (used on `/`, `/search` via `buildHref`, and `/admin/review`) to display up to 5 closest page buttons around the current page, first/last page jump controls, and a custom page-number jump input (clamped via `pagination.ts`).
  3. **Admin Review Queue Pagination (`/admin/review`)**: Apply the upgraded `ArcadePagination` component to `PendingStudiesTable` over the preloaded pending studies list.
  4. **Searchable Study Selector UX (`/admin/review` & `/guidelines`)**: Replace the native `<select>` dropdowns in `SecondaryCommentaryForm` ("Target Published Study") and the Add/Update Variable form ("Anchor Study") with a shared, keyboard-accessible, searchable study picker filtering the preloaded published studies and displaying full study titles, journals, and publication years without awkward truncation.
- **In scope / out of scope**:
  - *In scope*: Admin update/delete of indexed variables + `GRANT DELETE` migration; `ArcadePagination` upgrade (5-page window, start/end buttons, custom page jump) across `/`, `/search`, and `/admin/review` Pending Studies Queue; reusable searchable study selector in Attach Commentary and Add/Edit Variable forms; Neo-Brutalist 16-Bit Retro-RPG styling and unit tests.
  - *Out of scope*: Modifying the three Core Evidence Hubs; changing `/pipeline` ingestion logic; soft-delete/archiving for variables; paginating Consensus Drift alerts (unless specified); adding new page routes or Next.js Route Handlers.
- **Success metrics**:
  - 100% of existing indexed variables on `/guidelines` can be updated or deleted (with confirmation) by admins via the UI while 100% of non-admin/unauthenticated write attempts are rejected and public ISR remains intact.
  - Users on `/`, `/search`, and `/admin/review` can jump to any valid page in 1 interaction (via 5-page window, first/last controls, or custom page input).
  - Admins can filter and select published studies by title/journal/year in both Attach Commentary and Add/Edit Variable forms without native `<select>` truncation.
- **Carried-forward open questions** (to finalize defaults or clarify during `/speckit-specify` / `/speckit-clarify`):
  - Confirm that `slug` stays immutable when editing an existing variable's name (preserving `#var-<slug>` anchors and pipeline matching) and whether editing appends a changelog entry.
  - Confirm default page size for `/admin/review` `PendingStudiesTable` (e.g., matching `FEED_PAGE_SIZE = 12` or `10`) and confirm Consensus Drift alerts remain unpaginated.
  - Confirm whether updating a variable allows managing multiple `anchor_study_ids` or a single optional primary anchor study in the form (while preserving any additional anchors added via Consensus Drift approvals).
