# Feature Specification: Admin-Managed Indexed Variables in Guidelines

**Feature Branch**: `011-admin-indexed-variables`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "Keep the three Core Evidence Hubs (Hypertrophy, Maximal Strength, Recovery & Nutrition) intact on /guidelines and add a client-gated admin workflow in the Indexed Variables section so administrators can add new training variables, select which of the three core hubs each variable belongs to, and publish them with strict admin RBAC/RLS, preserved ISR caching on /guidelines, and dynamic guideline slug support in /pipeline."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Administrator Adds and Publishes a New Indexed Variable (Priority: P1)

An authenticated site administrator visits the Living Evidence Matrix (`/guidelines`), sees the three intact Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) and the `INDEXED VARIABLES` section, opens the administrator-only variable creation control inside `INDEXED VARIABLES`, fills out the new training variable details (variable name, target core hub selection, evidence strength grade, practical prescription, consensus summary, and optional anchor study or initial changelog note), and publishes it directly. Upon publishing, the new variable appears immediately under its selected Core Evidence Hub card and in the `INDEXED VARIABLES` directory.

**Why this priority**: This is the core value of the feature—removing the need for manual database scripts or developer deployments whenever editorial staff want to expand the training guidelines matrix.

**Independent Test**: Sign in as an administrator, open `/guidelines`, submit a new variable assigned to one of the three core hubs, and verify it appears in both the selected Core Evidence Hub summary and the `INDEXED VARIABLES` directory without requiring a code or database deployment.

**Acceptance Scenarios**:

1. **Given** an authenticated administrator is viewing `/guidelines`, **When** the page finishes loading its user session state, **Then** an administrator-only "Add Variable" trigger is visible within the `INDEXED VARIABLES` section while the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) remain intact and unchanged.
2. **Given** the administrator opens the "Add Variable" workflow, **When** they enter a variable name (e.g., "Range of Motion"), choose one of the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, or *Recovery & Nutrition*), select an evidence grade (`A`–`D`), enter a practical prescription and consensus summary, and submit, **Then** the system generates a unique URL-safe identifier and display order, creates an initial changelog entry, publishes the variable, and refreshes `/guidelines` so the new variable appears in both the chosen Core Hub and the `INDEXED VARIABLES` directory.
3. **Given** the administrator submits the creation form with missing required fields or an invalid hub/grade selection, **When** validation runs, **Then** the submission is rejected with clear inline error feedback and no partial or empty variable is published.

---

### User Story 2 - Public & Non-Admin Isolation with Cached Public Delivery (Priority: P2)

Unauthenticated visitors and standard signed-in members browse `/guidelines` and receive the fast, statically cached public view of the three Core Evidence Hubs and all published indexed variables without seeing any administrator creation controls, and any unauthorized attempt to invoke the variable-creation action is rejected.

**Why this priority**: Preserving fast public read performance and strict administrator-only write access is non-negotiable for both operational cost/speed and scientific integrity.

**Independent Test**: Visit `/guidelines` while logged out and while signed in as a non-admin member to confirm no admin controls are shown and public reads remain cached; additionally attempt to invoke the creation action as a non-admin and unauthenticated caller to confirm rejection.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor or a standard non-admin member loads `/guidelines`, **When** the page renders, **Then** no "Add Variable" button or creation form is displayed, and the page continues to be served from the public static cache without per-request user-session rendering.
2. **Given** an unauthenticated caller or a non-admin member attempts to submit a new indexed variable directly to the server action or data layer, **When** authorization is checked, **Then** the request is rejected at both the application authorization boundary and the data-access policy layer, and no variable is created.

---

### User Story 3 - Dynamic Recognition of New Guideline Variables in Literature Ingestion (Priority: P3)

When the automated literature ingestion workflow evaluates newly discovered systematic reviews and meta-analyses, it dynamically recognizes all active published guideline variables—including newly added ones—rather than only the initial five seeded variables, so relevant studies can trigger `Consensus Drift` alerts in `/admin/review`.

**Why this priority**: Newly added training variables would otherwise never receive automated `Consensus Drift` monitoring as new peer-reviewed studies are published.

**Independent Test**: Publish a new indexed variable, run the literature extraction/matching logic against a mock systematic review matching that new variable's topic, and verify the new variable's identifier is accepted and routed to a `Consensus Drift` alert.

**Acceptance Scenarios**:

1. **Given** a new indexed variable has been published in the guidelines directory, **When** the automated ingestion workflow processes a newly ingested systematic review or meta-analysis that pertains to that variable's topic, **Then** the workflow recognizes the new variable's unique identifier as a valid match target.
2. **Given** a study matches a newly added guideline variable, **When** ingestion completes, **Then** a `Consensus Drift` alert referencing that guideline variable is queued in `/admin/review` for human administrator review without automatically altering the published guideline.

---

### Edge Cases

- What happens when an administrator enters a variable name whose auto-generated URL-safe identifier collides with an existing variable (e.g., submitting "Weekly Volume" again or a name that normalizes to the same identifier)? The system MUST either disambiguate cleanly or reject the duplicate with a clear validation message rather than failing silently or overwriting the existing variable.
- What happens when an administrator's session expires or their role is revoked while the creation form is open? Submitting the form MUST fail safely on the server with an authorization error and preserve the user's entered form values so work is not lost.
- What happens when no anchor study is selected during variable creation? The variable MUST still publish cleanly without an anchor study link, and optional fields MUST degrade gracefully in the card display.
- What happens when `/guidelines` has not yet had any new variables added beyond the initial five, or when a Core Evidence Hub has many variables? The 3-column Core Evidence Hubs layout and 4-column `INDEXED VARIABLES` directory MUST remain visually balanced and aligned with the existing 16-bit retro-RPG gallery aesthetic in both dark and light themes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The `/guidelines` page MUST preserve the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) intact and MUST NOT allow adding, renaming, reordering, or removing those three hubs.
- **FR-002**: The `INDEXED VARIABLES` section on `/guidelines` MUST display an administrator-only trigger to add a new training variable, gated on the user's authenticated administrator status on the client so that `/guidelines` continues to serve statically cached public responses for all visitors.
- **FR-003**: The variable creation workflow MUST allow an administrator to specify:
  - Variable name (required)
  - Core Evidence Hub assignment: strictly one of *Hypertrophy*, *Maximal Strength*, or *Recovery & Nutrition* (required)
  - Evidence strength grade: strictly one of `A`, `B`, `C`, or `D` (required)
  - Practical prescription text (required)
  - Consensus summary text (required)
  - Optional initial changelog note and optional anchor study reference
- **FR-004**: Upon valid submission by an administrator, the system MUST automatically generate a unique URL-safe identifier and assign the next sequential display order for the new variable, record an initial changelog entry, persist the published variable, and refresh `/guidelines` (and `/admin/review` if applicable) so the new variable is immediately visible in both its assigned Core Evidence Hub and the `INDEXED VARIABLES` directory.
- **FR-005**: Every variable creation request MUST be verified server-side for administrator privileges, validated for schema and field constraints before persistence, and enforced by row-level data-access policies so that 100% of unauthenticated or non-admin write attempts are rejected.
- **FR-006**: The creation UI and published variable cards on `/guidelines` MUST adhere to the existing 16-bit retro-RPG gallery design system (sharp `0px`–`4px` corners, high-contrast sky-blue accent and surface tokens, `Silkscreen` / `Space Grotesk` / `Inter` / `JetBrains Mono` typography, no purple/violet/indigo hues or blurry shadows) across both default dark and opt-in light themes.
- **FR-007**: The automated literature ingestion workflow MUST dynamically recognize all active guideline variable identifiers—rather than a hardcoded initial list of five—when matching newly ingested systematic reviews and meta-analyses for `Consensus Drift` alerts.
- **FR-008**: Automated literature ingestion MUST continue to route any matches for newly added variables exclusively to `/admin/review` as `Consensus Drift` alerts for human administrator approval and MUST NEVER directly modify published guidelines.

### Key Entities

- **Core Evidence Hub**: One of the three fixed training domains (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) that group and summarize indexed variables on `/guidelines`.
- **Indexed Variable (Guideline)**: A published training or nutrition variable (e.g., Weekly Volume, Protein Intake, Range of Motion) belonging to exactly one Core Evidence Hub, characterized by a unique URL-safe identifier, display name, display order, evidence strength grade (`A`–`D`), practical prescription, consensus summary, optional anchor study reference, and last-updated timestamp.
- **Guideline Changelog Entry**: A timestamped record associated with an Indexed Variable documenting its initial publication or subsequent evidence updates.
- **Consensus Drift Alert**: A moderation queue item generated during literature ingestion when a newly ingested systematic review or meta-analysis matches an active Indexed Variable, awaiting administrator review in `/admin/review`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An authenticated administrator can create and publish a new indexed training variable assigned to any of the three Core Evidence Hubs directly from `/guidelines` in under 2 minutes without authoring or deploying database scripts.
- **SC-002**: Newly published variables appear in both the selected Core Evidence Hub card and the `INDEXED VARIABLES` directory on `/guidelines` immediately after submission completes.
- **SC-003**: 100% of variable creation attempts by unauthenticated visitors or non-admin members are rejected by server-side authorization and data-access policies.
- **SC-004**: Public visitors continue to receive statically cached `/guidelines` responses with zero per-request user-session rendering overhead.
- **SC-005**: 100% of newly published indexed variable identifiers are recognized by the automated literature ingestion pipeline when evaluating studies for `Consensus Drift` alerts.

## Assumptions

- Existing user authentication and administrator role assignment are already in place and accessible via the client-side account profile context and server-side authorization helpers.
- Editing or deleting existing indexed variables directly from `/guidelines` is deferred out of scope for this initial release to keep scope tightly focused on adding and publishing new variables; existing administrative review workflows in `/admin/review` remain unchanged.
- No new top-level page routes are introduced; all UI interactions take place within `/guidelines` using the existing approved route structure.
- Standard existing pixel emblem styling can be reused or deterministically mapped for newly created variable cards without requiring administrators to upload custom artwork.
