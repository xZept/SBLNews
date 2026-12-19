# Feature Specification: User & Admin UX Improvements (Round 2)

**Feature Branch**: `017-ux-improvement-2`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "using the handoff summary in decision.md" (`.specify/assessments/ux-improvement-2/decision.md` — Option B: Full Round-2 UX Suite with Synchronized Channel Onboarding)

## Clarifications

### Session 2026-12-20

- Q: Should bulk moderation in `/admin/review` support both "Approve Selected" and "Reject Selected" while scoping "Select All" to the current page only? (FR-003) → A: Both **Approve Selected** and **Reject Selected**; Select All targets the **current page only**.
- Q: Which fields should be required when an administrator adds a curated YouTube channel, and should newly added channels default to active or inactive? (FR-009) → A: Require **YouTube Channel ID (`UC...`)**, **Display Name**, and **Handle (`@...`)**; default **Active = On** (with toggle).
- Q: Which new SBL-principle variables should be added in this round, and should `Nutrition, Sleep and Stress Management` be split or kept intact? (FR-014) → A: Add the 5 SBL variables (*Range of Motion & Lengthened Partials*, *Tempo & Eccentric Control*, *Progressive Overload Methods*, *Warm-Up & Ramp-Up Sets*, *Periodization & Training Blocks*) and split *Nutrition, Sleep and Stress Management* into **Nutrition & Energy Balance** and **Sleep & Stress Management** (25 total).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bulk Moderation of Pending Creator Videos (Priority: P1)

Site administrators reviewing the moderation queue in `/admin/review` can select multiple pending creator videos at once and approve them (and optionally reject them, pending clarification) in a single confirmed batch instead of clicking and waiting on each row individually. Before changes are applied, the administrator sees a clear confirmation summary stating how many videos will be affected. After completion, the administrator receives a clear per-item outcome summary indicating which videos succeeded and which failed, allowing failed items to remain visible for retry.

**Why this priority**: As more curated channels are activated, moderating one video at a time creates a bottleneck in the human-in-the-loop (HITL) review workflow while increasing administrative friction.

**Independent Test**: Can be fully tested by navigating to `/admin/review` with multiple pending videos queued, selecting several rows, triggering bulk moderation, confirming the prompt, and verifying that selected videos transition as confirmed with accurate per-item success/failure reporting.

**Acceptance Scenarios**:

1. **Given** an administrator is viewing `/admin/review` with multiple pending videos in the queue, **When** they select two or more videos using row checkboxes (or a select-all control) and trigger the bulk action, **Then** a confirmation prompt displays the action type and exact count of selected videos before any status change occurs.
2. **Given** the administrator confirms the bulk action, **When** all selected videos process successfully, **Then** each video is updated, removed from the pending queue, and a summary confirms the total number updated.
3. **Given** the administrator confirms a bulk action on multiple videos and one or more items fail to update, **When** the batch finishes, **Then** the successful videos are updated, the failed videos remain in the pending queue, and the outcome summary identifies which specific items succeeded and which failed along with an error message.
4. **Given** an administrator cancels the confirmation prompt, **When** the prompt closes, **Then** no video statuses are modified and the administrator's current selection is preserved.
5. **Given** no pending videos are selected, **When** viewing the queue toolbar, **Then** bulk action controls are disabled or unavailable so accidental empty submissions cannot occur.

---

### User Story 2 - Synchronized Curated Channel Onboarding & Management (Priority: P1)

Site administrators can add new curated science-based lifting YouTube channels, update placeholder or outdated display names, and activate or deactivate channels directly inside `/admin/review` without performing manual database edits. Any channel added, renamed, or toggled in `/admin/review` stays synchronized across both the public web filter list and the automated discovery pipeline's active channel allowlist so newly activated channels are immediately filterable on the site and picked up on the next scheduled discovery run.

**Why this priority**: Manual database edits across separate web and pipeline channel records are error-prone and currently block administrators from resolving placeholder channel names or onboarding new science-based lifting creators safely.

**Independent Test**: Can be fully tested by opening the Curated Channels panel in `/admin/review`, adding a new channel with valid details, renaming an existing placeholder channel, and toggling a channel's active state—then verifying the changes persist after reload and are reflected in both the public feed channel filter and the discovery pipeline's active allowlist.

**Acceptance Scenarios**:

1. **Given** an administrator is on `/admin/review`, **When** they submit the Add Channel form with valid required channel details, **Then** the new channel appears in the Curated Channels list, is available in the public feed channel filter (when active), and is recorded in the discovery pipeline's channel allowlist without manual database intervention.
2. **Given** an administrator enters a duplicate channel identifier or malformed input, **When** they submit the form, **Then** the system rejects the submission with a clear, field-level validation message and leaves existing channel records unchanged.
3. **Given** an existing channel has a placeholder or outdated display name, **When** the administrator edits and saves the display name, **Then** the updated name is reflected consistently in `/admin/review`, public feed filters, and the discovery pipeline allowlist.
4. **Given** an existing channel is toggled between active and inactive, **When** the toggle succeeds, **Then** its active state updates consistently for both public site filtering and scheduled discovery polling.
5. **Given** an administrator adds a channel, **When** the save completes, **Then** no live external scraping or immediate backfill is triggered; the channel is simply queued for the next scheduled discovery run.

---

### User Story 3 - Standardized Variable Naming & SBL-Only Matrix Expansion (Priority: P2)

Both end users and administrators see a clean, consistent set of training variables in the Living Evidence Matrix (`/guidelines`), where every variable name uses one concise American-English noun-phrase style (fitting comfortably within form validation limits so every existing variable can be edited and re-saved) and new non-overlapping variables grounded strictly in Science-Based Lifting (SBL) principles are added. Existing variable identifiers remain unchanged so bookmarked section links and historical video associations continue to work seamlessly.

**Why this priority**: Current variable names mix questions, slashes, British/American spellings, and clickbait-style titles—including an 87-character name that exceeds the edit form's character limit and cannot be re-saved as-is.

**Independent Test**: Can be fully tested by opening `/guidelines`, inspecting all variable names against the standardized naming rule, editing and saving the previously oversized variable without shortening it manually, and verifying all new approved SBL variables render with valid anchor links and consistent formatting.

**Acceptance Scenarios**:

1. **Given** the standardized variable set is published, **When** an administrator opens any existing variable in the Edit Variable form (including the variable previously exceeding the length limit), **Then** the form loads and saves cleanly without validation errors.
2. **Given** a variable is renamed during standardization, **When** a user visits an existing anchor link or views a previously published video linked to that variable, **Then** the link still resolves correctly because the underlying variable identifier remains unchanged.
3. **Given** new owner-approved SBL-principle variables are added, **When** users browse `/guidelines`, **Then** each new variable appears under its assigned hub with concise, non-overlapping scope, evidence grade metadata, and consistent visual styling.

---

### User Story 4 - Dynamic Variable Counts, Canonical Labels & Dynamic Pipeline Mapping (Priority: P2)

Across the feed, `/guidelines`, and `/admin/review`, all variable counts update dynamically to match the live matrix rather than displaying a hardcoded `"19"`. Feed cards and pending review claims display each variable's canonical display name rather than a mechanically reformatted slug. In addition, the automated discovery pipeline loads the live set of published variables when mapping newly ingested videos so custom or newly added variables are eligible for automatic mapping without code changes.

**Why this priority**: Without dynamic counts, canonical label lookups, and dynamic pipeline mapping, adding or renaming variables immediately causes misleading UI counts, outdated badge labels, and silently dropped mappings for newly ingested videos.

**Independent Test**: Can be fully tested by adding or renaming a variable, verifying that feed filter dropdowns and page headers reflect the updated total count and canonical name, and verifying that the ingestion pipeline's mapping validation accepts newly added variable identifiers for newly ingested videos.

**Acceptance Scenarios**:

1. **Given** the Living Evidence Matrix contains N active variables (where N differs from 19), **When** users visit `/`, `/guidelines`, or `/admin/review`, **Then** all variable count labels accurately display N instead of `"19"`.
2. **Given** a variable's display name is standardized while its underlying identifier remains unchanged, **When** a user views a feed card or an administrator views a pending review claim linked to that variable, **Then** the badge or claim displays the canonical display name rather than a title-cased version of the identifier.
3. **Given** an administrator adds a new custom variable to the Living Evidence Matrix, **When** the automated pipeline processes a newly ingested creator video whose extracted claims match that variable, **Then** the pipeline accepts and records the mapping rather than dropping it against a hardcoded 19-item allowlist.
4. **Given** an administrator views `/admin/review` header text, submission forms, and pending-queue source badges, **When** inspecting pipeline terminology, **Then** outdated labels referencing retired services or transport mechanisms (such as `Supadata`, `Native Captions Only`, or `Scheduled RSS`) are replaced with accurate copy reflecting the active YouTube Data API v3 and Apify transcript waterfall pipeline.

---

### User Story 5 - End-User Feed Reset & Guidelines Quick Filtering (Priority: P3)

End users exploring the main feed can reset all active filters in a single click via a clear "Clear filters" control in the filter bar whenever one or more filters are applied. End users browsing `/guidelines` can quickly locate relevant training variables using a lightweight client-side search input and hub filter without forcing full-page server re-renders or losing static page caching benefits.

**Why this priority**: Combining multiple feed filters currently requires undoing each control individually, and scanning `/guidelines` becomes progressively harder as the number of SBL variables grows beyond 19.

**Independent Test**: Can be fully tested by applying multiple feed filters on `/` and clicking "Clear filters" to restore the default view in one action, and by typing keywords or selecting a hub filter on `/guidelines` to immediately narrow the visible variable cards.

**Acceptance Scenarios**:

1. **Given** a user on `/` has one or more active filters applied (such as a hub pill, channel selection, variable selection, search text, or evidence toggle), **When** they click the "Clear filters" control, **Then** all active filters reset to their default state in one step and the default feed list is displayed.
2. **Given** a user on `/` has no active filters applied, **When** they view the filter bar, **Then** the "Clear filters" control is hidden or disabled to avoid unnecessary visual clutter.
3. **Given** a user is viewing `/guidelines`, **When** they type a query into the quick search input or select a hub filter, **Then** only matching variable cards remain visible immediately on the client without triggering a full page reload.
4. **Given** a user's search query on `/guidelines` matches no variables, **When** viewing the variable directory, **Then** a clear empty state message is shown along with a quick way to clear the search filter.
5. **Given** both dark (default) and light themes are supported, **When** users interact with any new control across `/`, `/guidelines`, and `/admin/review`, **Then** all components follow the Neo-Brutalist Sky Blue design system (sharp corners, high-contrast borders, approved typography, and zero prohibited purple/violet/indigo hues or blurry shadows).

---

### Edge Cases

- What happens if an administrator toggles or adds a channel and synchronization succeeds for one channel record (e.g., web filters) but fails for the other (e.g., pipeline allowlist)? The system must avoid silent divergence by performing the operation safely or reporting the partial failure clearly so the admin can retry/reconcile immediately.
- What happens if a video in the pending queue is removed or already moderated by another admin between page load and bulk confirmation? The bulk operation handles that row gracefully as a per-item failure without aborting the remaining valid selections.
- What happens if a newly added variable has no mapped videos yet when a user filters `/` by that variable or views it on `/guidelines`? Both views display a clean empty state rather than an error or broken placeholder.
- What happens if a video references a legacy or deleted variable identifier when rendering a feed card or review claim? The UI falls back gracefully to a readable formatted label instead of crashing or displaying an empty badge.
- What happens when the automated pipeline encounters a video mapped to an unrecognized identifier not present in the live published variables list? That unrecognized mapping is still rejected/dropped cleanly while valid live variable mappings are preserved.
- What happens if an administrator enters a channel identifier that already exists in either the web channel list or the pipeline allowlist? Duplicate detection prevents creating conflicting records and informs the admin clearly.
- What happens when the variable count is zero (e.g., empty database edge state)? Dynamic count labels render `0` cleanly without grammatical errors or hardcoded fallback to `19`.
- What happens when the user's filter query on `/guidelines` contains leading/trailing spaces or mixed casing? Client-side matching trims whitespace and compares case-insensitively across variable name, hub, and concise description.

## Requirements *(mandatory)*

### Functional Requirements

#### Bulk Moderation (`/admin/review`)
- **FR-001**: System MUST provide multi-select controls for pending creator videos in `/admin/review`, including per-row selection checkboxes and a select-all control.
- **FR-002**: Bulk moderation MUST require an explicit confirmation step displaying the action name and exact count of selected videos before applying any status change (preserving human-in-the-loop governance).
- **FR-003**: System MUST support both **Approve Selected** and **Reject Selected** bulk actions in `/admin/review`, and the select-all control MUST scope to the **current page only** (not off-page pending items).
- **FR-004**: After a confirmed bulk moderation run completes, the system MUST display a per-item outcome summary detailing how many items succeeded, how many failed, and which specific items failed (keeping failed items in the pending queue for retry).
- **FR-005**: Bulk moderation MUST respect existing administrator-only access controls and reject unauthorized attempts.

#### Synchronized Curated Channel Management (`/admin/review`)
- **FR-006**: System MUST provide an in-page Curated Channels management panel inside `/admin/review` (without introducing any new page route or server endpoint outside approved route discipline).
- **FR-007**: Administrators MUST be able to add a new curated YouTube channel, edit/resolve a channel's display name (including replacing existing placeholder names), and toggle a channel's active status directly in `/admin/review`.
- **FR-008**: Creating, renaming, or toggling a channel MUST keep both the web filter channel list and the automated discovery pipeline's active channel allowlist synchronized so newly added active channels are recognized by both systems without manual database edits.
- **FR-009**: Channel onboarding input MUST require **YouTube Channel ID** (`UC...`), **Display Name**, and **Handle** (`@...`), and newly added channels MUST default to **Active = On** (with an explicit toggle allowing the admin to save as inactive).
- **FR-010**: System MUST prevent duplicate channel entries and surface clear inline validation errors without modifying existing records on invalid input.
- **FR-011**: Adding or activating a channel in `/admin/review` MUST NOT trigger live external scraping or immediate historical backfill; discovery remains on the scheduled ingestion run.

#### Variable Standardization & SBL-Only Additions
- **FR-012**: System MUST standardize all existing training variable display names into one consistent, concise American-English noun-phrase convention (no questions, no slashes, well within form edit length limits) so every variable can be edited and re-saved without validation failure.
- **FR-013**: Variable standardization and future edits MUST keep existing variable identifiers immutable so section anchor links and historical video associations remain intact.
- **FR-014**: System MUST add 5 new Science-Based Lifting (SBL) training variables (*Range of Motion & Lengthened Partials*, *Tempo & Eccentric Control*, *Progressive Overload Methods*, *Warm-Up & Ramp-Up Sets*, and *Periodization & Training Blocks*) and split *Nutrition, Sleep and Stress Management* into **Nutrition & Energy Balance** and **Sleep & Stress Management** (bringing the Living Evidence Matrix to 25 active variables total).

#### Dynamic Counts, Canonical Labels & Dynamic Pipeline Mapping
- **FR-015**: System MUST replace all hardcoded `"19"` variable count labels across `/`, `/guidelines`, and `/admin/review` with dynamic counts reflecting the actual number of active variables.
- **FR-016**: Feed cards and pending review claims MUST display each variable's canonical display name (looked up by its identifier) rather than a mechanically title-cased identifier, with a safe fallback if an identifier is missing from the live set.
- **FR-017**: The automated discovery pipeline MUST validate extracted video-to-variable mappings against the live published variables list rather than a hardcoded 19-variable allowlist, so newly added custom variables are eligible for automatic mapping on newly ingested videos.
- **FR-018**: Previously ingested older videos MUST NOT be automatically re-tagged when new variables are added; administrators continue to link older published videos manually via the existing Anchor Study selector.
- **FR-019**: System MUST update outdated pipeline copy on `/admin/review` (removing references to `Supadata`, `Native Captions Only`, and `Scheduled RSS`) to accurately reflect the active YouTube Data API v3 discovery and Apify transcript waterfall pipeline.

#### End-User UX Polish & Design Compliance
- **FR-020**: The feed filter bar on `/` MUST provide a one-click "Clear filters" control that resets all active filters back to their default state when at least one filter is active.
- **FR-021**: The Living Evidence Matrix page (`/guidelines`) MUST provide a lightweight client-side quick search input and hub filter controls allowing users to narrow displayed variable cards without forcing full-page server re-renders or breaking static page caching.
- **FR-022**: When client-side filtering on `/guidelines` returns zero matches, the system MUST display a clear empty state with a quick reset control.
- **FR-023**: All new and modified UI components MUST adhere to the Neo-Brutalist Sky Blue Design System across both the default Deep-Void Dark theme and the opt-in Light theme (sharp corners, approved typography, high-contrast borders, zero purple/violet/indigo hues, and zero blurry shadows).
- **FR-024**: All modified list/query views MUST continue to protect free-tier egress and performance by fetching only required summary fields and preserving static caching on `/` and `/guidelines`.

### Key Entities

- **Pending Creator Video**: A staged, curated SBL creator video awaiting administrator approval or rejection in `/admin/review`, carrying creator attribution, publication date, concise summary, extracted claims, linked variable identifiers, and moderation status.
- **Curated YouTube Channel**: A vetted SBL creator channel managed by administrators, carrying a unique YouTube channel identifier, optional handle, display name, and active flag. Synchronized across both the public web filter directory and the scheduled discovery pipeline allowlist.
- **Training Variable (Guideline)**: A canonical SBL-principle training topic grouped under one of the three core evidence hubs (*Program Design & Volume*, *Execution, Selection & Intensity*, *Recovery, Nutrition & Progress*), carrying an immutable identifier (slug), standardized display name, hub assignment, concise prescription/consensus summary, evidence grade, and optional anchor studies.
- **Bulk Moderation Result**: Transient outcome summary produced after a confirmed batch moderation pass, tracking per-item status (succeeded or failed) and optional failure reason.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Administrators can approve (or moderate) 10 selected pending videos in a single confirmed batch instead of 10 separate row-by-row interactions, with 100% of items accounted for in the outcome summary.
- **SC-002**: Administrators can add a new curated YouTube channel, rename an existing placeholder channel, and toggle active status in `/admin/review` with zero manual database edits, and 100% of updates stay consistent between web filters and the discovery pipeline allowlist.
- **SC-003**: 100% of active training variables follow the standardized concise American-English noun-phrase convention and can be opened, edited, and re-saved without triggering character-length validation errors.
- **SC-004**: 100% of newly added active variables are automatically eligible for claim mapping on newly ingested videos in both manual submission and scheduled pipeline runs without code modifications.
- **SC-005**: Zero hardcoded `"19"` variable count labels and zero stale `Supadata`, `Native Captions Only`, or `Scheduled RSS` references remain on `/`, `/guidelines`, or `/admin/review`.
- **SC-006**: End users can clear any combination of active feed filters on `/` in 1 click and filter `/guidelines` variables instantaneously on the client with zero additional server round-trips.
- **SC-007**: All affected routes pass accessibility, console-error, and visual theme checks across both Dark (default) and Light modes with zero unexpected runtime or console errors.

## Assumptions

- **Naming Convention Default**: Standardized variable names follow concise American-English noun phrases targeting `<= 45` characters (and strictly under the existing form edit limit), without question marks or slashes, while keeping existing `slug` identifiers immutable.
- **Constitution Wording Alignment**: A minor patch update to `.specify/memory/constitution.md` replacing `"19 canonical training variables"` with dynamic phrasing will be made in alignment with this feature once the exact new variable list is approved.
- **Route & Architecture Discipline**: All admin additions (bulk moderation and Curated Channels panel) remain strictly inside `/admin/review`, keeping the application within its 8 approved page routes and 2 internal handlers and maintaining the `$0/month` free-tier architecture.
- **Existing Table Split Preserved**: Unifying the separate legacy web data records with the newer discovery pipeline data records across the entire web application is explicitly out of scope for this round; only curated channel metadata is kept synchronized at the admin boundary.
- **No Retroactive Re-Tagging**: Adding new variables applies automatically to newly ingested videos only; existing published videos are linked manually through the existing Anchor Study selector if desired.
- **Live Verification Scope**: Changes to `/`, `/guidelines`, and `/admin/review` will undergo automated type/lint/unit checks plus live browser verification across both dark and light themes.
- **Dependencies**: Existing administrator authentication, role-based access control, moderation actions, and the active YouTube Data API v3 + Apify transcript waterfall pipeline are already in place and reused.
