# Feature Specification: Legacy Feature Cleanup

**Feature Branch**: `019-legacy-cleanup`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Use the handoff summary in .specify/assessments/legacy-cleanup/decision.md (Option A — Targeted UI/UX Cleanup)"

## Clarifications

### Session 2026-12-27

- Q: How should the `Daily`, `Weekly`, and `Top` tabs on the main feed (`/`) be handled in this cleanup? → A: Replace with Reddit-style 2-layer filtering: a sort control (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`) paired with a time range control (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`).
- Q: Should the academic-era `Trained Focus` filter toggle be removed from both `/` and `/search`, and what should happen to the `Trained Population` card badge? → A: Keep both the `Trained Focus` filter toggle and the `Trained Population` card badge as-is.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clean Admin Review Header & Remove Obsolete Quota Meter (Priority: P1)

Administrators visiting `/admin/review` should see an accurate, uncluttered moderation workspace without obsolete transcript-provider quota meters or outdated copy referencing monthly transcript credits.

**Why this priority**: The Supadata-era `MONTHLY CAPTION CREDIT METER` displays stale/irrelevant quota information that actively misleads administrators and wastes a page-level data query on every `/admin/review` load.

**Independent Test**: Load `/admin/review` as an authenticated administrator and verify that no monthly caption credit meter or credit-limit copy is rendered, while manual URL submission, pending item review, and `Consensus Drift` alerts continue to function identically.

**Acceptance Scenarios**:

1. **Given** an authenticated administrator opens `/admin/review`, **When** the page finishes loading, **Then** zero monthly caption credit meters or references to monthly transcript credits appear in the UI.
2. **Given** an authenticated administrator opens `/admin/review`, **When** they inspect the moderation workspace, **Then** the manual video submission form, pending review queue, and `Consensus Drift` alert sections remain intact and usable.
3. **Given** a non-admin or unauthenticated visitor opens `/admin/review`, **When** access control runs, **Then** existing redirect/denial behavior is preserved unchanged.

---

### User Story 2 - Accurate Feed Ordering & Timeframe Controls (Priority: P1)

Readers browsing the main feed (`/`) need ordering and timeframe controls whose visible labels accurately match the results returned, without misleading tabs or redundant query overhead.

**Why this priority**: Currently the `Daily` feed tab performs no date filtering while duplicating count and data queries, eroding reader trust and adding unnecessary backend read load.

**Independent Test**: Navigate to `/`, switch between the available feed ordering controls, paginate through results, and verify that each control's displayed order/filtering matches its label deterministically and returns consistent pagination counts.

**Acceptance Scenarios**:

1. **Given** a reader loads `/`, **When** they view the main feed command deck, **Then** they see Reddit-style 2-layer ordering controls: a sort selector (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`) and a time range selector (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`).
2. **Given** a reader selects any sort and time range combination on `/`, **When** the feed updates, **Then** every returned item satisfies that sort order and date window deterministically with accurate pagination totals.
3. **Given** a reader navigates between pages on `/`, **When** subsequent pages load, **Then** items remain consistently ordered with zero duplicates or missing records and public initial load caching remains fast and unaffected.

---

### User Story 3 - Prune Academic-Era UI Filter Remnants (Priority: P2)

Readers filtering on `/` and `/search` should only see filter controls and badges relevant to curated science-based lifting creator videos, rather than legacy academic-paper filter toggles left over from earlier pivots.

**Why this priority**: Leftover academic-era toggles like `Trained Focus` add visual clutter and imply metadata classification that no longer matches the primary creator-video feed model.

**Independent Test**: Open `/` and `/search`, inspect all visible filter controls and feed card badges, and verify that obsolete academic-era filter toggles are removed while active creator-video search, filtering, and pagination remain fully functional.

**Acceptance Scenarios**:

1. **Given** a reader opens `/` or `/search`, **When** they inspect the filter controls and feed cards, **Then** both the `Trained Focus` (`trainedOnly`) filter toggle and the `Trained Population` card badge remain present and functional.
2. **Given** a reader uses remaining search and filter controls on `/` or `/search`, **When** results refresh, **Then** keyword search, semantic search, active filters, and `"Ask AI"` continue working without errors or broken state.
3. **Given** a reader views `/` or `/search` in either Deep-Void Dark (`#070A12`) or Light (`[data-theme="light"]`) mode, **When** inspecting the cleaned HUD and cards, **Then** layout spacing, contrast, and typography remain aligned with the Neo-Brutalist Sky Blue design system.

---

### Edge Cases

- What happens if a bookmarked URL or client query string still contains a removed filter or tab parameter (e.g., `?tab=daily` or `?trainedOnly=true`)? The page MUST ignore unknown/deprecated parameters gracefully and fall back to the default feed view without throwing errors.
- What happens when a filtered or sorted feed returns zero matching items? The feed MUST display a clear empty state with a way to reset filters.
- What happens on `/admin/review` when backend ledger data still exists in the database? The UI MUST simply omit the obsolete meter without failing or altering historical database records.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `/admin/review` MUST NOT render the obsolete `MONTHLY CAPTION CREDIT METER` section or issue the page-level credit-usage query used solely to populate it.
- **FR-002**: `/admin/review` header and explanatory copy referencing monthly transcript credits MUST be updated to reflect the current curation and manual ingestion workflow.
- **FR-003**: The main feed (`/`) MUST replace the legacy `Daily` / `Weekly` / `Top` tabs with Reddit-style 2-layer controls: a sort selector (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`) and a time range selector (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`). Each combination MUST execute deterministic, non-redundant queries without duplicate count/data requests for the same view.
- **FR-004**: Deprecated or invalid feed tab/filter query parameters passed via URL MUST be ignored gracefully by falling back to the default feed ordering and filters.
- **FR-005**: The `Trained Focus` (`trainedOnly`) filter toggle and `Trained Population` card badge MUST be preserved on `/` and `/search`; only confirmed obsolete/dead UI props or legacy credit-meter elements are pruned in this cleanup.
- **FR-006**: Existing backend database tables, columns, RPCs, manual ingestion internals, and `/pipeline` modules MUST remain untouched by this cleanup.
- **FR-007**: Static public rendering behavior and fast cached reads on `/` MUST be preserved.
- **FR-008**: All modified `/web` UI surfaces MUST preserve full visual compliance across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes.

### Key Entities *(include if feature involves data)*

- **Feed Filter State**: The reader's active ordering/timeframe selection, search query, active category/evidence filters, and current page index used on `/` and `/search`.
- **Moderation Queue View**: The admin-facing summary displayed on `/admin/review` containing pending creator videos, manual submission controls, and `Consensus Drift` alerts (excluding obsolete caption credit meter telemetry).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `0` obsolete monthly caption credit meters or transcript-credit copy blocks are rendered on `/admin/review`.
- **SC-002**: `100%` of remaining feed ordering and filter controls on `/` and `/search` return deterministic results that strictly match their visible labels.
- **SC-003**: `0` unhandled errors or broken views occur when visiting `/` or `/search` with legacy/deprecated URL parameters.
- **SC-004**: `100%` of affected `/web` pages pass automated type checking, linting, unit tests, and live visual verification across both dark and light themes with zero console or network errors.

## Assumptions

- Scope is strictly limited to Option A (`Targeted UI/UX Cleanup`) in `/web`; database schema drops, RPC refactors, and `/pipeline` cleanup are explicitly out of scope.
- Minor stale copy on `/admin/review` directly tied to monthly transcript credits will be updated as part of this pass; broader `/methodology` rewrites are out of scope unless flagged during clarification.
- Existing authentication, RBAC protection on `/admin/review`, and `"Ask AI"` behavior remain unchanged.
