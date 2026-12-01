# Research & Technical Decisions: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Feature Branch**: `012-ux-improvement`  
**Date**: 2026-12-01  
**Spec**: [spec.md](./spec.md)

## 1. Database Delete Permissions & Cascade Safety on `public.guidelines`

- **Decision**: Add sequential migration `supabase/migrations/0014_grant_guidelines_delete_authenticated.sql` containing `GRANT DELETE ON TABLE public.guidelines TO authenticated;`.
- **Rationale**:
  - `0003_rls_policies_and_triggers.sql` already defines the `guidelines_delete_admin` RLS policy (`USING (public.is_admin())`), and `0006_grant_role_privileges.sql` + `0013_grant_guidelines_insert_authenticated.sql` already granted `SELECT`, `UPDATE`, and `INSERT` on `public.guidelines` to `authenticated`.
  - Without table-level `DELETE` privilege, PostgreSQL rejects `DELETE` from `authenticated` before RLS runs.
  - `public.consensus_drift_alerts.guideline_id` is defined in `0002_tables_and_indexes.sql` with `REFERENCES public.guidelines(id) ON DELETE CASCADE`. In PostgreSQL, referential integrity cascades execute with the table owner's privileges, so granting `DELETE` on `public.guidelines` to `authenticated` allows admin deletes to cascade cleanly to linked `consensus_drift_alerts` without granting direct `DELETE` on `consensus_drift_alerts`.
- **Alternatives considered**:
  - *Soft-delete (`archived_at` column)*: Explicitly out of scope per `decision.md`; requires schema changes, query filter updates across `/web` and `/pipeline`, and slug-reuse handling.
  - *Using `service_role` client in the Server Action*: Unnecessary and bypasses defense-in-depth RLS (`guidelines_delete_admin`); using the authenticated admin's Supabase client enforces both server-side `assertAdmin()` and PostgreSQL RLS.

## 2. Preserving `/guidelines` ISR While Supporting Admin Edit & Delete

- **Decision**: Keep `web/src/app/guidelines/page.tsx` (`export const revalidate = 3600`) and `VariableDirectory` as Server Components using `createPublicClient()`, and render a client-gated island (`AdminVariableCardActions`) inside each variable card that checks `useAccountProfile()` (`!loading && profile?.role === "admin"`). Extract a shared `GuidelineVariableForm` client component reused by both `AdminAddVariablePanel` (create mode) and `AdminVariableCardActions` (edit mode).
- **Rationale**:
  - Constitution Principle I mandates that `/guidelines` MUST remain ISR-cached and NEVER read session cookies during SSR.
  - `AdminAddVariablePanel` already establishes the proven pattern: render `null` for unauthenticated/non-admin visitors, gate mutations server-side via `assertAdmin()` + Zod + RLS, call `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")` in the Server Action, and call `router.refresh()` on the client.
  - Sharing `GuidelineVariableForm` between create and edit avoids duplicating ~200 lines of form fields, validation hints, and Neo-Brutalist styling while cleanly distinguishing immutable `slug` display in edit mode vs. live `slugifyGuidelineVariableName` preview in create mode.
- **Alternatives considered**:
  - *Checking admin status on the server in `GuidelinesPage`*: Violates Principle I by forcing dynamic per-request rendering (`cookies()` opts out of ISR).
  - *Dedicated `/admin/guidelines` route*: Violates Principle V (strict 8-page-route discipline).

## 3. Immutable `slug` & Multi-Anchor Preservation on Variable Update

- **Decision**: Keep `slug` and `display_order` immutable during `updateGuidelineVariableAction`, prepend a changelog entry on every update, and merge the selected primary `anchorStudyId` with existing `anchor_study_ids` via a pure helper `mergePrimaryAnchorStudy(existingAnchorIds, nextPrimaryId)`.
- **Rationale**:
  - Preserving `slug` keeps `#var-<slug>` deep links and `/pipeline` automated Consensus Drift slug matching intact even if an admin fixes a typo or renames `variable_name`.
  - Variables may accumulate multiple `anchor_study_ids` when Consensus Drift alerts are approved (`resolveConsensusDriftAction` appends `trigger_study_id`).
  - `mergePrimaryAnchorStudy(existingAnchorIds, nextPrimaryId)`:
    - Treats `existingAnchorIds[0]` as the primary anchor and `existingAnchorIds.slice(1)` as additional linked anchors.
    - If `nextPrimaryId` is non-empty: returns `[nextPrimaryId, ...existingAnchorIds.slice(1).filter((id) => id !== nextPrimaryId)]`.
    - If `nextPrimaryId` is empty (`""`): returns `existingAnchorIds.slice(1)` (clears the primary slot without silently discarding additional Consensus Drift anchors).
    - If `existingAnchorIds` was empty and `nextPrimaryId` is non-empty: returns `[nextPrimaryId]`.
- **Alternatives considered**:
  - *Overwriting `anchor_study_ids` with `anchorStudyId ? [anchorStudyId] : []`*: Violates spec edge case by silently wiping anchors linked via Consensus Drift approvals.
  - *Building a multi-select chip manager for all anchor studies*: Adds unnecessary UI complexity beyond the single-selector requirement in Option A.

## 4. RSC-Safe Upgraded `ArcadePagination` Across `/`, `/search`, and `/admin/review`

- **Decision**: Upgrade `ArcadePagination` to accept a serializable `hrefConfig?: PaginationHrefConfig` (`{ pathname: string; query?: Record<string, string | undefined>; pageParam?: string }`) for URL-based Server Component callers (`/search`), alongside `onPageChange?: (page: number) => void` for client-state callers (`/` and `/admin/review`). Add pure helpers `getPaginationWindow`, `parsePageJumpInput`, and `buildPageHrefFromConfig` in `web/src/lib/pagination.ts`.
- **Rationale**:
  - `SearchPage` (`web/src/app/search/page.tsx`) is a React Server Component, and `web/tests/pagination.test.ts` explicitly enforces that `SearchPage` NEVER passes a non-serializable function prop (`buildHref`) to client component `ArcadePagination`.
  - Passing a plain JSON-serializable `hrefConfig` object lets `ArcadePagination` render Next.js `<Link>` elements for First (`<<`), Previous (`< PREV`), all 5 window page numbers, Next (`NEXT >`), and Last (`>>`) AND navigate on custom page jump submit via `useRouter().push(buildPageHrefFromConfig(hrefConfig, targetPage))` while preserving `q`, `study_design`, `min_duration_weeks`, and `trained_only`.
  - On `/` (`FeedClient`) and `/admin/review` (`PendingStudiesTable`), `ArcadePagination` uses `onPageChange` to update client state directly.
  - `PendingStudiesTable` paginates its preloaded pending studies array (`FEED_PAGE_SIZE = 12`) using `paginateItems(items, currentPage, FEED_PAGE_SIZE)`, which automatically clamps `currentPage` if approving/rejecting the last item on the final page reduces `totalPages`.
- **Alternatives considered**:
  - *Passing `buildHref` function prop from `SearchPage`*: Fails Next.js App Router RSC serialization boundary and breaks existing `pagination.test.ts` guard.
  - *Server-side URL pagination on `/admin/review`*: Unnecessary round-trip for a 50-item preloaded admin queue and risks resetting in-flight Consensus Drift card draft state on the same page.

## 5. Shared Keyboard-Accessible `StudySearchSelector` Without Extra Libraries

- **Decision**: Build a zero-dependency, WAI-ARIA combobox component `web/src/components/ui/study-search-selector.tsx` backed by a pure filter utility `web/src/lib/study-selector.ts` (`filterStudyOptions`), consuming the unified `StudySelectorOption` interface (`{ id, title, journal, publication_year }`).
- **Rationale**:
  - Constitution Principle I prohibits adding extra UI component libraries (e.g., `cmdk`, `@radix-ui/react-popover`, `downshift`) outside the defined stack.
  - Both `AnchorStudyOption` (`web/src/lib/queries/guidelines.ts`) and `StudyOptionItem` (`web/src/lib/queries/admin.ts`) already share the exact `{ id, title, journal, publication_year }` projection (up to 50 preloaded published studies, egress-safe).
  - Implementing a focused combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `role="listbox"`, `role="option"`, `ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Escape`, outside-click close, optional `allowClear` button) gives full keyboard accessibility, multi-token filtering across title/journal/year, full untruncated wrapped titles (`whitespace-normal break-words`), and strict Neo-Brutalist Sky Blue token compliance.
- **Alternatives considered**:
  - *Native `<datalist>`*: Inconsistent browser rendering, truncates long titles, lacks styling control and explicit selected-ID binding.
  - *Adding a third-party combobox library*: Violates Constitution Principle I stack discipline.
