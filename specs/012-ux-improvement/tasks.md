# Tasks: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Input**: Design documents from `/specs/012-ux-improvement/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/moderation-actions.md`, `contracts/ui-components.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `US1`, `US2`, `US3`)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Database migration and shared pure utilities that have no UI dependencies.

- [X] T001 Create sequential SQL migration granting `DELETE` on `public.guidelines` to `authenticated` (gated by existing `guidelines_delete_admin` RLS policy and `ON DELETE CASCADE` on `consensus_drift_alerts`) in `supabase/migrations/0014_grant_guidelines_delete_authenticated.sql`

---

## Phase 2: User Story 1 - Admin Update and Delete of Indexed Variables (Priority: P1) 🎯 MVP

**Goal**: Allow authenticated administrators to edit existing indexed variables on `/guidelines` (preserving immutable `slug`, `display_order`, and additional Consensus Drift `anchor_study_ids`, while prepending a changelog entry) and delete obsolete/duplicate variables after confirming the cascade warning, while keeping `/guidelines` ISR-cached (`revalidate = 3600`) and hiding all admin controls from non-admin/unauthenticated visitors.

**Independent Test**: Sign in as an admin, navigate to `/guidelines`, edit an existing variable's name, category, summary, and anchor study, verify `#var-<slug>` and additional anchor studies are preserved and a changelog entry is prepended; then delete a test variable after confirming the cascade warning. Verify non-admin/unauthenticated visitors see no edit/delete controls and direct action calls are rejected.

### Implementation for User Story 1

- [X] T002 [P] [US1] Add `UpdateGuidelineVariableSchema` (`guidelineId` UUID, `variableName` trimmed 3–80 chars, `hub` enum, `evidenceGrade` enum `A|B|C|D`, `practicalPrescription` trimmed 3–500 chars, `consensusSummary` trimmed 10–2000 chars, `anchorStudyId` optional UUID or `""`, `changelogNote` optional trimmed 3–500 chars), `DeleteGuidelineVariableSchema` (`guidelineId` UUID), and pure `mergePrimaryAnchorStudy(existingAnchorIds, nextPrimaryId)` helper in `web/src/lib/validations/moderation.ts`
- [X] T003 [US1] Implement `updateGuidelineVariableAction` (verifying `assertAdmin()`, validating `UpdateGuidelineVariableSchema`, checking published `anchorStudyId` if non-empty, merging `anchor_study_ids` via `mergePrimaryAnchorStudy`, prepending changelog entry, updating mutable columns without touching `slug` or `display_order`, and revalidating `/guidelines` and `/admin/review`) and `deleteGuidelineVariableAction` (verifying `assertAdmin()`, validating `DeleteGuidelineVariableSchema`, deleting from `public.guidelines`, and revalidating `/guidelines` and `/admin/review`) in `web/src/lib/actions/moderation.ts`
- [X] T004 [P] [US1] Extract shared create/edit `GuidelineVariableForm` client component (supporting `mode: "create" | "edit"`, read-only immutable `slug` display in edit mode vs. live `slugifyGuidelineVariableName` preview in create mode, Neo-Brutalist Sky Blue tokens, and optional `changelogNote`) in `web/src/components/guidelines/guideline-variable-form.tsx`
- [X] T005 [US1] Refactor `AdminAddVariablePanel` to render `GuidelineVariableForm` in `"create"` mode in `web/src/components/guidelines/admin-add-variable-panel.tsx`
- [X] T006 [US1] Create client-gated `AdminVariableCardActions` component (`useAccountProfile()` check for `profile?.role === "admin"`, `EDIT` button opening double-framed `Card variant="dialog"` with `GuidelineVariableForm` in `"edit"` mode, and `DELETE` button opening double-framed confirmation dialog warning that linked Consensus Drift alerts will also be permanently removed) in `web/src/components/guidelines/admin-variable-card-actions.tsx`
- [X] T007 [US1] Render `AdminVariableCardActions` inside each indexed variable card in `web/src/components/guidelines/variable-directory.tsx` while keeping `VariableDirectory` and `web/src/app/guidelines/page.tsx` ISR-compatible (`createPublicClient()`)
- [X] T008 [P] [US1] Add unit tests for `UpdateGuidelineVariableSchema`, `DeleteGuidelineVariableSchema`, `mergePrimaryAnchorStudy`, and `0014_grant_guidelines_delete_authenticated.sql` in `web/tests/validations.test.ts`

**Checkpoint**: User Story 1 is complete and independently testable on `/guidelines`.

---

## Phase 3: User Story 2 - Multi-Page Jump Navigation Across Paginated Views (Priority: P2)

**Goal**: Upgrade `ArcadePagination` across `/`, `/search`, and `/admin/review` (Pending Studies Queue) to display a 5-page centered window, first-page (`<<`) and last-page (`>>`) buttons, previous/next controls, and a custom page-number jump input clamped to `[1, totalPages]`, while preserving URL query parameters on `/search` without passing non-serializable function props across RSC boundaries.

**Independent Test**: On `/`, `/search`, and `/admin/review` (Pending Studies Queue) with >12 items, navigate using the 5-page window buttons, `<<` / `>>` buttons, and custom page jump input; verify out-of-range inputs clamp to `1` or `totalPages`, non-numeric/empty inputs are ignored, and `/search` preserves active query/filter parameters.

### Implementation for User Story 2

- [X] T009 [P] [US2] Add `PaginationHrefConfig` type, `getPaginationWindow(currentPage, totalPages, windowSize = 5)`, `parsePageJumpInput(rawValue, totalPages)`, and `buildPageHrefFromConfig(config, targetPage)` helpers in `web/src/lib/pagination.ts`
- [X] T010 [US2] Upgrade `ArcadePagination` with `<<` (First), `< PREV`, 5-page window buttons (`aria-current="page"`), `NEXT >`, `>>` (Last), `hrefConfig` serializable URL support (`Link` + `useRouter().push`), and custom page jump form in `web/src/components/ui/arcade-pagination.tsx`
- [X] T011 [P] [US2] Update `SearchPage` to pass serializable `hrefConfig` (preserving `q`, `study_design`, `min_duration_weeks`, `trained_only`) to `ArcadePagination` instead of `prevHref`/`nextHref` only in `web/src/app/search/page.tsx`
- [X] T012 [P] [US2] Paginate `PendingStudiesTable` using `paginateItems(items, currentPage, FEED_PAGE_SIZE)` and render `ArcadePagination` (`onPageChange`) in `web/src/components/admin/pending-studies-table.tsx`
- [X] T013 [P] [US2] Update `web/tests/pagination.test.ts` to test `getPaginationWindow`, `parsePageJumpInput`, `buildPageHrefFromConfig`, upgraded `ArcadePagination` window/jump rendering, and `SearchPage` RSC-safe `hrefConfig` boundary

**Checkpoint**: User Story 2 is complete and independently testable across `/`, `/search`, and `/admin/review`.

---

## Phase 4: User Story 3 - Searchable Study Selector in Admin Forms (Priority: P3)

**Goal**: Replace the native `<select>` study dropdowns in `SecondaryCommentaryForm` (`/admin/review`) and `GuidelineVariableForm` (`/guidelines` Add & Edit Variable) with a shared, keyboard-accessible `StudySearchSelector` combobox that filters preloaded published studies in real time by title, journal, or publication year and displays full untruncated titles.

**Independent Test**: Open `/admin/review` (Attach Commentary) and `/guidelines` (+ ADD VARIABLE and EDIT variable), type partial title, journal, or year into the study selector, navigate options with `ArrowDown`/`ArrowUp`/`Enter`/`Escape`, verify full titles wrap cleanly without truncation, verify empty-match state, and verify clearing an optional anchor study on `/guidelines`.

### Implementation for User Story 3

- [X] T014 [P] [US3] Create `StudySelectorOption` interface and pure multi-token `filterStudyOptions(options, query)` helper (matching `title`, `journal`, and `publication_year`) in `web/src/lib/study-selector.ts`
- [X] T015 [US3] Build zero-dependency WAI-ARIA `StudySearchSelector` combobox component (`role="combobox"`, `role="listbox"`, `role="option"`, `ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Escape`, outside-click close, optional `allowClear` button, full wrapped titles, and Neo-Brutalist Sky Blue tokens) in `web/src/components/ui/study-search-selector.tsx`
- [X] T016 [P] [US3] Replace the native `<select>` in `SecondaryCommentaryForm` ("Target Published Study") with `StudySearchSelector` (`allowClear={false}`) in `web/src/components/admin/secondary-commentary-form.tsx`
- [X] T017 [P] [US3] Replace the native `<select>` in `GuidelineVariableForm` ("Anchor Study (Optional)") with `StudySearchSelector` (`allowClear={true}`) in `web/src/components/guidelines/guideline-variable-form.tsx`
- [X] T018 [P] [US3] Add unit tests for `filterStudyOptions` and `StudySearchSelector` rendering (including `allowClear` and empty state) in `web/tests/study-selector.test.ts`

**Checkpoint**: User Story 3 is complete and independently testable on `/admin/review` and `/guidelines`.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final verification across TypeScript, ESLint, Vitest, and Constitution Principle III visual/token compliance.

- [X] T019 Run `npm run typecheck`, `npm run lint`, and `npm test` inside `web/` and fix any remaining type, lint, or test issues
- [X] T020 Validate end-to-end scenarios in `specs/012-ux-improvement/quickstart.md` across both Default Deep-Void Dark Theme (`#070A12`) and Opt-In Light Theme (`[data-theme="light"]`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: `T001` has no dependencies; can run immediately.
- **Phase 2 (US1)**: `T002`, `T004`, `T008` can start in parallel; `T003` depends on `T002`; `T005` and `T006` depend on `T003` + `T004`; `T007` depends on `T006`.
- **Phase 3 (US2)**: `T009` has no dependencies; `T010` depends on `T009`; `T011`, `T012`, `T013` depend on `T010` and can run in parallel.
- **Phase 4 (US3)**: `T014` has no dependencies; `T015` depends on `T014`; `T016`, `T017`, `T018` depend on `T015` (and `T017` integrates with `T004`) and can run in parallel.
- **Phase 5 (Polish)**: `T019` and `T020` run after all user story phases complete.

### Parallel Opportunities

- `US1`, `US2`, and `US3` touch mostly disjoint files and can be implemented in parallel once `T001` is created (only `T017` touches `guideline-variable-form.tsx` from `US1`).
- Within `US1`: `T002`, `T004`, and `T008` in parallel.
- Within `US2`: `T011`, `T012`, and `T013` in parallel after `T010`.
- Within `US3`: `T016`, `T017`, and `T018` in parallel after `T015`.

### Implementation Strategy

- **MVP First**: Complete Phase 1 (`T001`) + Phase 2 (`T002`–`T008`) to deliver Admin Update & Delete of Indexed Variables on `/guidelines`.
- **Incremental Delivery**: Add Phase 3 (`T009`–`T013`) for upgraded pagination across `/`, `/search`, and `/admin/review`, then Phase 4 (`T014`–`T018`) for searchable study selectors, followed by Phase 5 (`T019`–`T020`) verification.


---

## Phase 6: Convergence

- [X] T021 Guard the `Escape` key handler in `web/src/components/guidelines/admin-variable-card-actions.tsx` (check `event.defaultPrevented`) and stop propagation on open-listbox `Escape` in `web/src/components/ui/study-search-selector.tsx` so pressing `Escape` inside the Edit Variable modal closes only the combobox listbox rather than dismissing the entire dialog per US3/AC2 (partial)
- [X] T022 Merge any existing `guideline.anchorStudies` entries missing from `anchorStudyOptions` before passing options into `GuidelineVariableForm` in `web/src/components/guidelines/admin-variable-card-actions.tsx` so editing a variable whose primary anchor study falls outside the top-50 preloaded list still displays the pre-populated anchor study label per US1/AC1 (partial)
