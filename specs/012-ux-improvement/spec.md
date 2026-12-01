# Feature Specification: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Feature Branch**: `012-ux-improvement`  
**Created**: 2026-12-01  
**Status**: Draft  
**Input**: User description: "Implement Option A from .specify/assessments/ux-improvement/decision.md: allow admins to update and delete existing indexed variables on /guidelines (with ISR preserved, GRANT DELETE migration, and cascade confirmation), upgrade ArcadePagination across /, /search, and /admin/review Pending Studies Queue with a 5-page window, first/last page buttons, and custom page jump input, and replace the native study dropdowns in Attach Commentary and Add/Update Variable with a shared searchable study selector."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin Update and Delete of Indexed Variables (Priority: P1)

Site administrators managing the `/guidelines` page need to edit existing indexed variable definitions (such as display name, category, consensus summary, or linked anchor study) and delete obsolete or duplicate variables directly from the interface, without requiring manual database edits. Non-admin visitors and unauthenticated users must continue to see the fast, publicly cached `/guidelines` page without any admin controls exposed.

**Why this priority**: Currently, admins can only create new indexed variables on `/guidelines` and have no UI way to correct typos, update consensus summaries, or remove mistakes, forcing manual database intervention.

**Independent Test**: Can be fully tested by signing in as an admin, navigating to `/guidelines`, editing an existing variable's fields and saving, and deleting a test variable after confirming the cascade warning—while verifying that non-admin users cannot see or invoke these actions.

**Acceptance Scenarios**:

1. **Given** an authenticated admin viewing `/guidelines`, **When** they trigger the edit action on an existing indexed variable card, **Then** an edit form pre-populated with the variable's current details (name, category, summary, and anchor study) is displayed, and saving valid changes updates the variable and refreshes the displayed list.
2. **Given** an authenticated admin editing an existing variable, **When** they change the variable's display name, **Then** the variable's permanent identifier/anchor remains unchanged so existing deep links and automated matching continue to work.
3. **Given** an authenticated admin viewing `/guidelines`, **When** they trigger the delete action on an existing indexed variable card, **Then** a confirmation prompt is shown warning that deleting the variable will also remove any linked Consensus Drift alerts, and confirming permanently removes the variable and updates the view.
4. **Given** an unauthenticated visitor or non-admin user viewing `/guidelines`, **When** the page loads, **Then** no edit or delete controls are visible, and any direct unauthorized attempt to update or delete a variable is rejected.

---

### User Story 2 - Multi-Page Jump Navigation Across Paginated Views (Priority: P2)

Users browsing paginated lists on the main feed (`/`), search results (`/search`), and the admin pending studies queue (`/admin/review`) need to jump directly to nearby pages, the first or last page, or any specific page number in a single interaction, rather than clicking Next/Previous one page at a time.

**Why this priority**: Sequential-only `< PREV` / `NEXT >` navigation makes browsing multi-page feeds, search results, and growing admin queues tedious.

**Independent Test**: Can be fully tested on `/`, `/search`, and `/admin/review` by navigating across multi-page datasets using the 5-page window buttons, first/last page buttons, and custom page jump input, verifying that out-of-range inputs are safely clamped.

**Acceptance Scenarios**:

1. **Given** a user on any paginated view (`/`, `/search`, or `/admin/review` Pending Studies Queue) with multiple pages, **When** the pagination bar renders, **Then** it displays up to 5 page number buttons centered around the current page, alongside first-page, previous, next, and last-page controls.
2. **Given** a user on a paginated view, **When** they enter a valid page number into the custom page jump input and submit, **Then** the view navigates directly to that page.
3. **Given** a user on a paginated view, **When** they enter a page number below 1 or above the total page count into the custom page jump input and submit, **Then** the system clamps the target to the valid range (1 to total pages) and navigates cleanly without errors.
4. **Given** an admin on `/admin/review` with more pending studies than fit on one page, **When** they use the pagination controls on the Pending Studies Queue, **Then** the queue displays the corresponding slice of pending studies while preserving other page sections.

---

### User Story 3 - Searchable Study Selector in Admin Forms (Priority: P3)

Site administrators attaching secondary commentary on `/admin/review` ("Target Published Study") or linking an anchor study when adding/updating an indexed variable on `/guidelines` ("Anchor Study") need a searchable study selector that lets them filter published studies by title, journal, or publication year and view full study details without truncation.

**Why this priority**: Native dropdowns truncate long study titles and force admins to manually scan up to 50 unsearchable items.

**Independent Test**: Can be fully tested in both the Attach Commentary form on `/admin/review` and the Add/Update Variable form on `/guidelines` by typing a partial title, journal name, or year into the selector, navigating results with keyboard or pointer, and selecting a study.

**Acceptance Scenarios**:

1. **Given** an admin in the Attach Commentary form or the Add/Update Variable form, **When** they open or type into the study selector, **Then** the list filters the available published studies in real time by matching title, journal, or publication year.
2. **Given** an admin viewing filtered results in the study selector, **When** they inspect an option, **Then** the full study title, journal, and publication year are readable without awkward truncation, and they can select an option using either mouse/pointer or keyboard navigation.
3. **Given** an admin in the Add/Update Variable form where an anchor study is optional, **When** they clear the selected study, **Then** the form allows saving with no anchor study selected.

---

### Edge Cases

- What happens when an admin cancels the delete confirmation dialog on `/guidelines`? The variable and its linked Consensus Drift alerts remain untouched.
- What happens when a user submits an empty, non-numeric, or out-of-bounds value in the custom page jump input? Non-numeric or empty submissions are ignored or reset, and out-of-bounds numbers are clamped to `1` or `totalPages`.
- What happens when a paginated view has only 1 page of results? Pagination controls are hidden or disabled so users are not presented with non-functional navigation.
- What happens when a search query in the searchable study selector matches zero published studies? A clear empty state message (e.g., "No matching studies found") is displayed without breaking form state.
- What happens when an admin edits a variable that has multiple linked anchor studies (e.g., added via Consensus Drift approvals)? Updating the primary anchor study in the form does not silently discard other existing linked anchor studies.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow authenticated administrators to edit existing indexed variables on `/guidelines` (including display name, category, consensus summary, and anchor study) via a validated server-side update action.
- **FR-002**: System MUST preserve each indexed variable's permanent slug/identifier when its display name is updated so existing links and pipeline matching remain intact.
- **FR-003**: System MUST allow authenticated administrators to delete existing indexed variables on `/guidelines` via a validated server-side delete action, supported by appropriate database delete permissions for authenticated admins.
- **FR-004**: System MUST require explicit administrator confirmation before deleting an indexed variable, clearly warning that linked Consensus Drift alerts will also be permanently removed.
- **FR-005**: System MUST restrict variable update and delete actions to authenticated administrators only, rejecting all unauthenticated or non-admin write attempts while keeping `/guidelines` publicly readable and cached.
- **FR-006**: System MUST upgrade the shared pagination control used on `/`, `/search`, and `/admin/review` to display a 5-page window around the current page, first-page and last-page jump buttons, previous/next buttons, and a custom page-number jump input.
- **FR-007**: System MUST clamp custom page jump inputs to valid page bounds (`1` to `totalPages`) and preserve existing URL query parameters (such as search queries and filters on `/search`).
- **FR-008**: System MUST paginate the Pending Studies Queue on `/admin/review` using the upgraded shared pagination control.
- **FR-009**: System MUST replace the native study dropdowns in the Attach Commentary form (`/admin/review`) and the Add/Update Variable form (`/guidelines`) with a shared, keyboard-accessible, searchable study selector.
- **FR-010**: The searchable study selector MUST filter preloaded published studies by title, journal, and publication year and display full study metadata without awkward truncation.

### Key Entities *(include if feature involves data)*

- **Indexed Variable (Guideline)**: A clinical/scientific variable displayed on `/guidelines` with an immutable slug, display name, category, consensus summary, optional linked anchor studies, and optional linked Consensus Drift alerts.
- **Consensus Drift Alert**: A review alert linked to an indexed variable that is automatically removed (cascaded) when its parent indexed variable is deleted.
- **Published Study**: A preloaded published research study with title, journal, and publication year, selectable as an anchor study or commentary target.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of existing indexed variables on `/guidelines` can be updated or deleted (with cascade confirmation) by authenticated admins via the UI, while 100% of non-admin/unauthenticated write attempts are rejected and public page caching remains intact.
- **SC-002**: Users on `/`, `/search`, and `/admin/review` Pending Studies Queue can navigate directly to any valid page in 1 interaction using the 5-page window, first/last buttons, or custom page jump input.
- **SC-003**: Admins can filter and select published studies by title, journal, or publication year in both the Attach Commentary and Add/Update Variable forms without native dropdown truncation.

## Assumptions

- **Immutable Slug**: Editing an existing variable's name does not alter its permanent `slug` identifier, preserving `#var-<slug>` deep links and automated pipeline matching.
- **Queue Page Size**: The Pending Studies Queue on `/admin/review` uses a default page size of 12 items per page (consistent with the main feed), while Consensus Drift alerts remain unpaginated.
- **Preloaded Study Lists**: Existing 50-item preloaded published study lists are sufficient for the searchable study selector without introducing new backend search endpoints.
- **Multi-Anchor Preservation**: Updating a variable's primary anchor study in the edit form preserves any additional anchor studies previously linked via Consensus Drift approvals.
