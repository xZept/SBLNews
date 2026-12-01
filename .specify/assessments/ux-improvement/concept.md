# Concept: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

- **Slug**: ux-improvement
- **Created**: 2026-12-01T17:43:25+08:00
- **Recommended option**: Option A — Targeted In-Place Upgrades

## Options

### Option A — Targeted In-Place Upgrades
- **Sketch**: Deliver all four improvements within the existing page structures and data flows. On `/guidelines`, add admin-only edit and delete actions (with a clear destructive confirmation warning about linked drift alerts) directly to each indexed variable card while preserving public static caching. Upgrade the shared pagination control across the feed, search results, and the `/admin/review` Pending Studies Queue to show a 5-page window around the current page, first/last page jumps, and a custom page-number jump input. Replace the raw native study dropdowns in both the Attach Commentary form and the Add/Edit Variable form with one reusable, searchable study-picker experience showing full titles, journals, and publication years over the currently loaded published-study list.
- **Appetite**: small (days)
- **Trade-offs**: Wins on speed, cohesion, and low risk—every stated pain point is solved using shared UI primitives and minimal backend changes (just enabling admin delete privilege and update/delete actions). Sacrifices live search beyond the current 50-item published-study fetch cap and true server-side pagination beyond 50 pending studies.
- **Rabbit holes**: Over-engineering the study picker into a full-blown async search/filter engine; introducing soft-delete or undo workflows for deleted variables; changing how guideline slugs or display order interact with the ingestion pipeline.

### Option B — Server-Backed Queue Pagination & Live Full-Corpus Study Search
- **Sketch**: Includes all user-facing improvements from Option A, but removes the 50-item ceiling in both places: the `/admin/review` Pending Studies Queue (and optionally Consensus Drift alerts) paginates directly against the database with total counts, and the shared study picker queries the entire published-studies catalog on demand as the admin types.
- **Appetite**: medium (1–2 weeks)
- **Trade-offs**: Future-proofs admin workflows as the study corpus grows past 50 published or pending items, ensuring older studies are always selectable for commentary or anchoring. Sacrifices simplicity and speed by requiring new query/search paths, debounce/loading/empty states, and careful cache/egress management on `/guidelines` (which is currently ISR-cached).
- **Rabbit holes**: Turning `/guidelines` from ISR into dynamic per-request rendering; building complex ranking/fuzzy-search logic for the admin study picker; paginating multiple independent sections on `/admin/review` with competing URL query parameters.

### Option C — Phased Delivery (Guidelines CRUD First, Defer Pagination & Pickers)
- **Sketch**: Split the intake into separate tracks: ship only admin edit/delete for guideline variables now to eliminate direct database workarounds, and leave the pagination redesign, admin queue pagination, and study-picker upgrades for separate future specs.
- **Appetite**: small (1–2 days for first slice; total effort similar to Option A across multiple cycles)
- **Trade-offs**: Minimizes blast radius per release and unblocks editorial guideline maintenance fastest. Sacrifices addressing the pagination and study-selector friction in this cycle, and means the Add/Edit Variable form would still ship with the awkward native anchor-study dropdown only to be revisited immediately after.
- **Rabbit holes**: Doing rework on the variable form twice (once for edit/delete, again when replacing the anchor-study selector).

## Recommendation

Recommend **Option A — Targeted In-Place Upgrades**.

It directly achieves all three goals in `problem.md` within a small appetite: admins gain full create/update/delete control over indexed variables on `/guidelines`, all paginated views (including `/admin/review`'s Pending Studies Queue) gain 1-interaction page navigation via a single upgraded pagination component, and both Attach Commentary and Add/Edit Variable immediately benefit from a single reusable searchable study picker without rework. If validation during specification shows that the published study corpus already exceeds 50 studies (making older studies unreachable), the study picker portion can be selectively elevated to Option B's live search without changing the rest of the concept.

## Out of Scope (for the recommended option)

- Adding, renaming, reordering, or removing the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*).
- Modifying the automated literature ingestion or Consensus Drift matching pipeline.
- Soft-deleting, archiving, or restoring deleted guideline variables (hard delete with confirmation only).
- Paginating Consensus Drift alerts on `/admin/review` (unless explicitly requested during specification).
- Redesigning unrelated pages, study cards, or social/profile workflows.

## Assumptions to Validate

- Hard-deleting a guideline variable (which cascades to linked `consensus_drift_alerts`) is acceptable when guarded by an explicit confirmation step that warns the admin.
- Editing an existing guideline variable keeps its `slug` immutable (preserving `#var-<slug>` links and pipeline matching) and appends a changelog entry (optional or automatic).
- The 50-item preloaded list for published studies and pending studies is sufficient for current volume (or if not, whether the limit should be raised or backed by live search).
- A single default page size for the `/admin/review` Pending Studies Queue (e.g., 10 or 12 items per page) fits admin moderation workflows.
