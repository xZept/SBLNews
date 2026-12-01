# Idea Research: Guidelines & Admin Review Queue UX Improvements

- **Slug**: ux-improvement
- **Created**: 2026-12-01T17:40:10+08:00
- **Evidence confidence (overall)**: high

## Users & Demand

- **Admin variable management gap**: Admins can currently add new indexed variables on `/guidelines` via `AdminAddVariablePanel`, but there is no UI or server action to edit or delete existing variables in the `INDEXED VARIABLES` directory — [source: `web/src/components/guidelines/variable-directory.tsx`#L59-L235, `web/src/components/guidelines/admin-add-variable-panel.tsx`#L1-L161] (confidence: high)
- **Pagination navigation friction**: The shared `ArcadePagination` component only renders `< PREV`, `PAGE X / Y`, and `NEXT >` controls, forcing users on multi-page feeds or search results to click sequentially one page at a time — [source: `web/src/components/ui/arcade-pagination.tsx`#L97-L130] (confidence: high)
- **Unpaginated admin review queue**: `PendingStudiesTable` on `/admin/review` renders all fetched pending studies in a single vertical list without pagination controls — [source: `web/src/components/admin/pending-studies-table.tsx`#L70-L167, `web/src/app/admin/review/page.tsx`#L67-L81] (confidence: high)
- **Study selector usability**: Both `SecondaryCommentaryForm` ("Target Published Study") and `AdminAddVariablePanel` ("Anchor Study (Optional)") use plain native `<select>` dropdowns populated with up to 50 studies, with no search/filter capability and title truncation (`s.title.slice(0, 75)`) in the commentary form — [source: `web/src/components/admin/secondary-commentary-form.tsx`#L66-L79, `web/src/components/guidelines/admin-add-variable-panel.tsx`#L349-L364] (confidence: high)
- **Observed usage volume / pain frequency**: No production analytics or user telemetry is present in the repository to quantify how many pending studies, published studies, or guideline edits admins perform weekly — ASSUMPTION (confidence: low)

## Prior Art

- **Deferred edit/delete in `011-admin-indexed-variables`**: Editing and deleting existing indexed variables directly from `/guidelines` was explicitly deferred out of scope in the initial feature spec to keep scope focused on adding new variables — [source: `specs/011-admin-indexed-variables/spec.md`#L102] (confidence: high)
- **Existing pagination architecture**: `ArcadePagination` is already a shared UI primitive used in both client-state mode (`onPageChange` in `FeedClient`) and server-link mode (`prevHref`/`nextHref` in `SearchPage`, even though `ArcadePaginationProps` already defines an optional `buildHref?: (page: number) => string` prop) — [source: `web/src/components/ui/arcade-pagination.tsx`#L6-L14, `web/src/components/feed/feed-client.tsx`#L163-L168, `web/src/app/search/page.tsx`#L229-L234] (confidence: high)
- **Pagination clamping helper**: `clampPageNumber` and `paginateItems` already handle out-of-range, non-numeric, and `<= 0` page inputs safely — [source: `web/src/lib/pagination.ts`#L12-L70] (confidence: high)

## Market & Context

- **Cost of doing nothing on guidelines**: Without edit/delete UI on `/guidelines`, admins must either use direct SQL/Supabase dashboard access to fix typos, update prescriptions outside Consensus Drift alerts, or remove mistaken variables — [source: `web/src/components/guidelines/variable-directory.tsx`#L59-L235] (confidence: high)
- **Cost of doing nothing on study selectors**: As the published study corpus grows beyond 50 studies, a `.limit(50)` native `<select>` cannot reach older published studies at all, and scanning up to 50 long academic titles in a native dropdown is slow — [source: `web/src/lib/queries/admin.ts`#L106-L111, `web/src/lib/queries/guidelines.ts`#L144-L150] (confidence: high)

## Data & Constraints

- **Database RLS vs. PostgreSQL `GRANT` privileges on `guidelines`**:
  - RLS policies `guidelines_select_public`, `guidelines_insert_admin`, `guidelines_update_admin`, and `guidelines_delete_admin` already exist on `public.guidelines` — [source: `supabase/migrations/0003_rls_policies_and_triggers.sql`#L106-L121] (confidence: high)
  - However, `authenticated` currently has `SELECT`, `UPDATE` (`0006`), and `INSERT` (`0013`) privileges on `public.guidelines`, **but `DELETE` is not granted to `authenticated`** — [source: `supabase/migrations/0006_grant_role_privileges.sql`#L11, `supabase/migrations/0006_grant_role_privileges.sql`#L25, `supabase/migrations/0013_grant_guidelines_insert_authenticated.sql`#L6] (confidence: high)
- **Cascade delete constraint**: `public.consensus_drift_alerts.guideline_id` references `public.guidelines(id) ON DELETE CASCADE`, meaning deleting a guideline variable will also delete all linked Consensus Drift alerts (pending or resolved) — [source: `supabase/migrations/0002_tables_and_indexes.sql`#L97-L100] (confidence: high)
- **Public ISR caching on `/guidelines`**: `/guidelines` uses `export const revalidate = 3600` and cookie-free `createPublicClient()` queries, with admin controls gated client-side via `useAccountProfile()` — [source: `web/src/app/guidelines/page.tsx`#L11-L23, `web/src/lib/queries/guidelines.ts`#L55-L65, `web/src/components/guidelines/admin-add-variable-panel.tsx`#L39-L66] (confidence: high)
- **Admin review queue fetch limits**: `getPendingReviewQueue()` currently fetches `.limit(50)` pending studies and `.limit(50)` recent published studies; `getPublishedAnchorStudyOptions()` also fetches `.limit(50)` published studies — [source: `web/src/lib/queries/admin.ts`#L60-L112, `web/src/lib/queries/guidelines.ts`#L144-L150] (confidence: high)
- **Search page pagination link prop**: `web/src/app/search/page.tsx` currently passes `prevHref` and `nextHref` (not `buildHref`) to `ArcadePagination`; supporting numbered pages, first/last jumps, and custom page jumps in server-rendered routes requires `buildHref` or client navigation — [source: `web/src/app/search/page.tsx`#L229-L234, `web/src/components/ui/arcade-pagination.tsx`#L6-L14] (confidence: high)

## Evidence Against the Idea

- **Scope bundling risk**: This single intake combines four distinct UX/CRUD workstreams (guideline update/delete + DB migration, shared pagination redesign, admin queue pagination, and searchable study selector UX across two forms), which increases implementation and QA surface area compared to shipping them incrementally — ASSUMPTION (confidence: medium)
- **Current data volume may be small**: All three study/queue queries are capped at 50 items (`limit(50)`), and if the active pending queue or published study count is currently small, pagination and jump-to-page on `/admin/review` may see limited immediate use — [source: `web/src/lib/queries/admin.ts`#L68, `web/src/lib/queries/admin.ts`#L111] (confidence: medium)
- **Destructive delete hazard**: Allowing admins to delete existing guideline variables triggers `ON DELETE CASCADE` on `consensus_drift_alerts`, which could unintentionally erase historical drift-resolution audit records if triggered accidentally — [source: `supabase/migrations/0002_tables_and_indexes.sql`#L99] (confidence: high)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Should deleting a guideline variable be a hard delete (cascading to `consensus_drift_alerts`) with a confirmation dialog, or is there any need to block/warn when linked alerts exist?]
- [NEEDS CLARIFICATION: When updating an existing guideline variable, should `slug` remain immutable (to preserve `#var-<slug>` links and pipeline matching) and should an update automatically append a changelog entry?]
- [NEEDS CLARIFICATION: For the admin review queue pagination, what page size is expected, and should Consensus Drift alerts also be paginated or only the Pending Studies Queue?]
- [NEEDS CLARIFICATION: For the improved study selectors (Attach Commentary and Anchor Study), should search/filtering operate over the existing 50-item list or query all published studies from the database?]

## Sources

- Local repository files cited inline above (no external URLs fetched).
