# Feature Specification: Guide Section and Creator Attribution Disclaimer

**Feature Branch**: `027-guide-disclaimer`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Based on .specify/assessments/guide-disclaimer/decision.md"

## Clarifications

### Session 2026-12-31

- Q: Should `Guide` replace `Methodology` in the top navigation bar (keeping 5 links total) or sit alongside `Methodology` (making 6 links total)? (FR-003) → A: Replace `Methodology` in `TopNav` with `Guide` (5 links: `Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`); keep `Methodology` linked in `SiteFooter` and inside `/guide`.
- Q: What contact channel should `/guide#disclaimer` display for creator removal, opt-out, or attribution correction requests? (FR-010) → A: GitHub repository Issues link (public, zero email exposure, no extra env config).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Learn How to Use SBL News in Plain English (Priority: P1)

A first-time or returning lifter opens the `Guide` page from the top navigation bar (or footer) to quickly understand what SBL News does, which active features are available, and when to use each one—with direct links to launch each feature right away.

**Why this priority**: Gives visitors immediate, plain-English onboarding without forcing them to guess from short navigation labels or wade through dense technical pipeline documentation.

**Independent Test**: Navigate to `/guide` on desktop, tablet, and mobile viewports; verify that every active core feature has a plain-English explanation, practical use case, and working link directly into that feature, and that no disabled social features are presented as active.

**Acceptance Scenarios**:

1. **Given** a visitor is on any page of SBL News, **When** they click the `Guide` link in the top navigation bar (or footer), **Then** they land on `/guide` with a compact pixel-display page heading and clear section overview.
2. **Given** a visitor is reading `/guide`, **When** they review the feature walkthroughs, **Then** they see plain-English explanations, practical "when to use this" guidance, and direct launch links for all 6 active core capabilities:
   - Feed & Gym-Floor vs. Nerd Mode (`/`)
   - Ask AI & Hybrid Search including starter chips (`/search` and `/` hero)
   - Training Playbook & Creator Consensus Meter (`/guidelines`)
   - Routine Checkup (`/routine-checkup`)
   - Video Breakdowns & Timestamped Proof (`?t=`) (explaining how to open breakdowns from the feed)
   - Guest & Synced Saved Library (`/profile?tab=saved`)
3. **Given** social features remain disabled by default, **When** a visitor reads `/guide`, **Then** disabled social features (Friends, Direct Messages, Leaderboard, Aura) are NOT documented as active user features.
4. **Given** a visitor wants deeper technical details, **When** they reach the cross-links on `/guide`, **Then** they can navigate directly to `/methodology` (evidence and pipeline standards) and `/architecture` (read-only engineering tour).

---

### User Story 2 - Verify Creator Attribution & Non-Affiliation Globally and in Detail (Priority: P1)

An indexed YouTube creator or curious visitor visits any page on SBL News and immediately sees a concise non-affiliation notice in the global footer. Clicking it takes them directly to the full **Creator Attribution & Non-Affiliation Disclaimer** section at `/guide#disclaimer`, where they can confirm how SBL News credits creators, drives traffic back to YouTube, protects raw transcripts, and handles opt-out or correction requests.

**Why this priority**: Prevents avoidable trust, ownership, and attribution friction with indexed science-based lifting creators across every page of the site.

**Independent Test**: Inspect the global footer on `/` and at least two secondary routes; click the attribution link to verify it jumps directly to `/guide#disclaimer` and displays every required non-affiliation, ownership, YouTube-direct traffic, transcript privacy, and contact/opt-out statement.

**Acceptance Scenarios**:

1. **Given** a visitor or creator is on any public page, **When** they scroll to the site footer, **Then** they see a concise one-line non-affiliation notice stating SBL News is independent and not affiliated with featured creators, with a direct link to `/guide#disclaimer`.
2. **Given** a visitor or creator navigates to `/guide#disclaimer`, **When** the page loads, **Then** the browser scrolls directly to the prominent **Creator Attribution & Non-Affiliation Disclaimer** section.
3. **Given** a visitor or creator reads `/guide#disclaimer`, **When** they check the policy statements, **Then** the section explicitly confirms all of the following in plain English:
   - SBL News is an independent aggregator and index.
   - SBL News is not affiliated with, sponsored by, or endorsed by any featured YouTube creator.
   - SBL News claims zero ownership over creators' videos, likenesses, or original research summaries.
   - SBL News embeds official YouTube players and links directly to YouTube so views and watch credit go to the original creators.
   - SBL News never publishes, exposes, or redistributes raw video transcripts.
   - SBL News provides a clear contact/opt-out path for creator removal, takedown, or attribution correction requests.

---

### User Story 3 - Navigate Cleanly Across Viewports and Themes (Priority: P2)

A mobile, tablet, or desktop visitor navigates the updated top bar, `/guide`, and global footer in both Deep-Void Dark Mode (default) and Light Mode without layout crowding, horizontal overflow, or visual regressions.

**Why this priority**: Keeps the primary navigation usable and preserves the Neo-Brutalist Sky Blue design system across every supported viewport and theme.

**Independent Test**: Open `/`, `/guide`, and `/guidelines` across `390×844` (mobile), `768×1024` (tablet), and `1440×900` (desktop) viewports in both Dark and Light themes; verify zero horizontal overflow, legible contrast, active nav highlighting, and clean console logs.

**Acceptance Scenarios**:

1. **Given** a visitor loads `/guide` in Deep-Void Dark Mode or Light Mode, **When** they view the page at `390×844`, `768×1024`, and `1440×900`, **Then** there is zero horizontal overflow, readable text contrast, and consistent Neo-Brutalist Sky Blue styling (sharp corners, pixel heading, clean reading column without box-inside-a-box clutter).
2. **Given** a visitor is on `/guide`, **When** they look at the desktop or mobile navigation bar, **Then** the `Guide` link displays the active visual state.
3. **Given** a visitor scrolls through `/guide` on mobile (`390×844`), **When** they tap any feature launch link or the footer disclaimer link, **Then** they navigate smoothly to the target route or `#disclaimer` anchor without obstruction.

---

### Edge Cases

- **Deep-linking directly to `/guide#disclaimer`**: Direct navigation from an external link or the footer must land cleanly at the disclaimer section with the sticky top navigation bar not obscuring the section heading.
- **No active runtime dependencies**: `/guide` must render completely without requiring database availability, user authentication, or AI quota.
- **Guest vs. signed-in visitors**: All `/guide` content and links must work identically for unauthenticated guests and signed-in users (with `/profile?tab=saved` explanation noting how guest vs. synced saving behaves).
- **Disabled social features**: While social features are turned off by default, `/guide` must not display dead links or present social workflows (Friends, DMs, Leaderboard, Aura) as active features.
- **Navigation crowding at tablet (`768px`) and mobile (`390px`)**: Adding `Guide` must not cause overlapping controls or page-level horizontal overflow alongside the brand logo, display-mode toggle, and sign-in controls.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a dedicated static `/guide` page that loads with zero runtime database queries and zero AI quota usage.
- **FR-002**: System MUST expose a `Guide` navigation link in both desktop and mobile top navigation bars, highlighting it as active when visiting `/guide`.
- **FR-003**: Top navigation (`TopNav`) MUST keep a compact 5-link structure (`Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`), replacing `Methodology` in the top bar while keeping `Methodology` linked in `SiteFooter` and inside `/guide`.
- **FR-004**: `/guide` MUST present a compact pixel-display page heading and organize content inside a centered, breathable reading column styled with the existing Neo-Brutalist Sky Blue design tokens across both Dark (default) and Light themes.
- **FR-005**: `/guide` MUST include plain-English walkthroughs—each stating what it does, a practical use case ("when to use it"), and a direct link to try it—for all 6 active core capabilities:
  1. Feed & Gym-Floor vs. Nerd Mode
  2. Ask AI & Hybrid Search (including starter chips and plain-language note about free cached answers vs. daily/24-hour limits)
  3. Training Playbook & Creator Consensus Meter
  4. Routine Checkup
  5. Video Breakdowns & Timestamped Proof (`?t=`)
  6. Guest & Synced Saved Library
- **FR-006**: `/guide` MUST omit disabled feature-flagged social features (Friends, Direct Messages, Leaderboard, Aura) from the active features list while social features remain disabled by default.
- **FR-007**: `/guide` MUST include cross-links to `/methodology` and `/architecture` so visitors seeking technical pipeline standards or engineering details know where to go without duplicating those pages.
- **FR-008**: `/guide` MUST include a prominent **Creator Attribution & Non-Affiliation Disclaimer** section addressable via the `#disclaimer` anchor (with scroll margin so the sticky header does not cover its heading).
- **FR-009**: The `#disclaimer` section MUST clearly state in plain English that SBL News: (a) is an independent aggregator and index, (b) is not affiliated with, sponsored by, or endorsed by featured creators, (c) claims zero ownership of creator videos, (d) embeds and links directly to YouTube so views go to creators, (e) never publicly exposes raw video transcripts, and (f) honors creator removal, opt-out, or attribution correction requests.
- **FR-010**: The `#disclaimer` section MUST display a direct link to the project's GitHub repository Issues page so creators can submit removal, opt-out, or attribution correction requests without requiring email exposure or extra environment configuration.
- **FR-011**: The global site footer (`SiteFooter`) MUST include a `Guide` navigation link AND a concise one-line non-affiliation notice linking directly to `/guide#disclaimer` on every page.
- **FR-012**: Navigation unit tests covering `TopNav` and any new footer/guide assertions MUST reflect the approved navigation structure and pass.

### Key Entities *(include if feature involves data)*

No new database tables or persistent runtime entities are required. `/guide` is composed of static informational sections:
- **Feature Walkthrough Entry**: Plain-English title, brief explanation of what it does, practical use case, and direct launch link to the active feature route.
- **Attribution & Disclaimer Statement**: Plain-English policy point covering non-affiliation, ownership, YouTube-direct attribution, transcript privacy, or creator contact/opt-out procedure.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: First-time visitors can locate all 6 active core SBL News capabilities, read a plain-English use case for each, and launch each feature in 1 click directly from `/guide`.
- **SC-002**: Visitors and indexed creators can see the non-affiliation notice in the global footer on 100% of public pages and reach the complete Creator Attribution & Non-Affiliation Disclaimer in 1 click via `/guide#disclaimer`.
- **SC-003**: `/guide` incurs zero database reads and zero AI inference calls per page visit.
- **SC-004**: Across `390×844`, `768×1024`, and `1440×900` viewports in both Deep-Void Dark and Light themes, `/guide`, the updated top navigation bar, and the updated footer exhibit zero horizontal overflow, zero console/hydration errors, and zero sticky-header overlap when jumping to `#disclaimer`.
- **SC-005**: 100% of automated type checks, linting, unit tests, and production build checks pass with the new route and navigation changes.

## Assumptions

- Constitution Principle V (`2.4.0`) already authorizes `/guide` as the 12th approved user-facing page route, so no further constitution amendment is required for this feature.
- `/guide` intentionally avoids legal boilerplate (Terms of Service, Privacy Policy, formal DMCA counsel) and focuses on clear, plain-English attribution and non-affiliation transparency.
- `/guide` does not query live creator rosters or telemetry from the database; it stays purely static alongside `/methodology` and `/architecture`.
- Interactive tooltip overlays, first-visit onboarding modals, and tutorial progress tracking are out of scope.
- Existing copy and structure of `/methodology` and `/architecture` remain unchanged aside from being linked from `/guide` (and footer).
