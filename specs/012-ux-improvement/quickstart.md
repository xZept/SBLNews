# Quickstart Validation Guide: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Feature Branch**: `012-ux-improvement`  
**Spec**: [spec.md](./spec.md) | **Data Model**: [data-model.md](./data-model.md) | **Contracts**: [moderation-actions.md](./contracts/moderation-actions.md), [ui-components.md](./contracts/ui-components.md)

## Prerequisites

1. Node.js 20+ and `npm` installed; `/web` dependencies installed (`npm install` inside `web/`).
2. Supabase project configured in `web/.env.local` with migrations `0001` through `0014_grant_guidelines_delete_authenticated.sql` applied.
3. One authenticated admin account (`profiles.role = 'admin'`) and one non-admin or logged-out browser session for RBAC verification.

## 1. Automated Verification Gates

Run from `web/`:

```bash
npm run typecheck
npm run lint
npm test
```

**Expected outcomes**:
- `tsc --noEmit` exits with `0` errors.
- `next lint` exits with `0` errors.
- `vitest run` passes all existing and new unit tests, including:
  - `UpdateGuidelineVariableSchema` & `DeleteGuidelineVariableSchema` validation and `mergePrimaryAnchorStudy` multi-anchor preservation.
  - `getPaginationWindow`, `parsePageJumpInput`, `buildPageHrefFromConfig`, and `ArcadePagination` RSC-boundary + 5-page window + jump rendering.
  - `filterStudyOptions` title/journal/year matching and `StudySearchSelector` rendering.
  - `0014_grant_guidelines_delete_authenticated.sql` migration assertion.

## 2. End-to-End Manual Validation Scenarios

Start the local dev server from `web/`:

```bash
npm run dev
```

### Scenario A — Admin Update & Delete of Indexed Variables (`/guidelines`)
1. Open `/guidelines` while logged out (or as a standard `member`):
   - Verify no `+ ADD VARIABLE`, `EDIT`, or `DELETE` controls appear on any variable card.
   - Verify page source/network remains publicly cacheable (ISR preserved).
2. Sign in as an admin and reload `/guidelines`:
   - Click `EDIT` on an existing variable card.
   - Confirm the dialog pre-populates `variable_name`, read-only `slug`, `hub`, `evidence_grade`, `practical_prescription`, `consensus_summary`, and primary anchor study.
   - Change the display name and summary, save, and confirm the card updates while its `#var-<slug>` anchor remains unchanged and a new changelog entry appears.
   - If the variable has multiple linked anchor studies, update or clear the primary anchor and verify additional anchor citations remain linked.
3. Create a temporary test variable, then click `DELETE` on its card:
   - Verify the confirmation dialog warns that linked Consensus Drift alerts will also be permanently removed.
   - Click `Cancel` first and verify the variable remains untouched.
   - Click `DELETE` again and confirm: verify the variable is permanently removed from `/guidelines`.

### Scenario B — Upgraded `ArcadePagination` Across `/`, `/search`, and `/admin/review`
1. Visit `/` (with >12 published studies):
   - Verify the pagination bar shows `<<`, `< PREV`, up to 5 page buttons around the current page, `NEXT >`, `>>`, and the custom page jump input.
   - Click a page number button, `>>` (last), and `<<` (first); verify immediate page updates.
   - Enter `999` and submit → verify clamping to `totalPages`; enter `0` or `-2` → verify clamping to `1`; enter `abc` → verify no error/navigation.
2. Visit `/search?q=hypertrophy` (with >12 matching studies):
   - Use the 5-page window, `>>`, and custom page jump input; verify the URL preserves `q=hypertrophy` (and any active `study_design` / `min_duration_weeks` / `trained_only` filters) across jumps.
3. Visit `/admin/review` as an admin (with >12 pending studies):
   - Verify the Pending Studies Queue displays 12 items per page with the upgraded pagination bar while Consensus Drift Alerts remain unpaginated.
   - Navigate to page 2 and verify the slice updates without resetting other page sections.

### Scenario C — Shared Searchable Study Selector (`/admin/review` & `/guidelines`)
1. On `/admin/review` under **Attach Commentary**:
   - Focus the **Target Published Study** selector, type a partial title, journal name, or year (e.g., `2024`), and verify real-time filtering with full wrapped titles (no truncation).
   - Use `ArrowDown` / `ArrowUp` and `Enter` to select a study, then verify form submission attaches commentary cleanly.
2. On `/guidelines` in both **+ ADD VARIABLE** and **EDIT** variable dialogs:
   - Filter **Anchor Study (Optional)** by title, journal, or year; select a study; then click the clear (`X`) button and confirm saving with no anchor study succeeds.
   - Type a nonsense string (e.g., `zzzzzz`) and confirm `"No matching studies found"` displays without breaking form state.
