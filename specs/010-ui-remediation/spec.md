# Feature Specification: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

**Feature Branch**: `010-ui-remediation`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "Use the handoff summary in .specify/assessments/ui-remediation/decision.md to specify the approved ui-remediation concept."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Full-Bleed Space Hero, Prominent Brand Logo & Immediate Search (Priority: P1)

A visitor arrives on the home page and immediately sees a full-screen-width space-themed hero backdrop that blends smoothly at its bottom edge into the dark reading canvas below. Near the top of the hero, a prominent brand logo accompanies the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, and the search bar (`SEARCH` and `ASK AI` actions) sits directly beneath the title and subtitle so the visitor can search literature or ask an AI question without scrolling past filter rows.

**Why this priority**: The hero region defines first-impression brand identity and primary search discoverability above the fold. Fixing the boxed backdrop, undersized logo, and buried search bar resolves the most visible visual and usability regressions on the landing page.

**Independent Test**: Open the home page at desktop and mobile viewport widths and verify that the space-themed hero backdrop spans the entire viewport width without horizontal scrolling, the brand logo is prominently sized, and the search bar with `SEARCH` and `ASK AI` buttons appears directly below the `SBL NEWS` title and subtitle.

**Acceptance Scenarios**:

1. **Given** a visitor loads the home page on any desktop or widescreen viewport, **When** the page finishes rendering, **Then** the space-themed hero backdrop spans 100% of the visible screen width edge-to-edge with no side gaps and transitions smoothly into the dark page canvas below.
2. **Given** a visitor views the upper hero area on the home page, **When** they look at the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, **Then** a prominently scaled brand logo is visible in the header/hero focal area and the search input with `SEARCH` and `ASK AI` buttons sits directly beneath the title and subtitle.
3. **Given** a visitor enters a query in the hero search bar and selects `SEARCH` or `ASK AI`, **When** the action triggers, **Then** any active study-type or trained-lifter filter selections are preserved and logged-out visitors selecting `ASK AI` still receive the standard sign-in prompt.

---

### User Story 2 - Wide Two-Column Desktop Layout with Left Top Users Leaderboard (Priority: P2)

A desktop visitor scrolls or looks below the hero banner and sees the main content area spanning the full website width with balanced outer whitespace on both sides—neither cramped into a narrow center column nor stretched flush against screen edges. On the left sits the Top Users leaderboard card, while the research feed occupies the majority of the horizontal space on the right, displaying filter controls and paginated study entries.

**Why this priority**: Currently the Top Users leaderboard is orphaned below the entire research feed inside a narrow column, wasting horizontal space on desktop screens and hiding community contributors below the fold. Restoring the left-sidebar + wide-feed layout immediately improves scannability and spatial balance.

**Independent Test**: Load the home page on a desktop viewport (`>= 1024px` wide) and verify that the Top Users leaderboard appears in a left-hand column beside a wider right-hand research feed column occupying at least 70% of the content width, with balanced outer margins.

**Acceptance Scenarios**:

1. **Given** a visitor views the home page on a desktop viewport, **When** they inspect the main content area below the hero, **Then** the Top Users leaderboard card is positioned in a dedicated left column beside the research feed on the right.
2. **Given** a visitor views the two-column desktop layout, **When** comparing column proportions and outer spacing, **Then** the research feed occupies at least 70% of the main content width and the overall container uses the full website width with comfortable, balanced outer whitespace.
3. **Given** a visitor views the home page on a tablet or mobile viewport, **When** horizontal space is too narrow for two side-by-side columns, **Then** the Top Users leaderboard collapses cleanly into a compact top strip or stacked block above the research feed without horizontal overflow.

---

### User Story 3 - Preserved Secondary Routes, Filtering, Pagination & Study Cards (Priority: P3)

A visitor browses studies on the home page using timeframe tabs (`Daily`, `Weekly`, `Top`), study-design filters, `Trained Lifters Only` toggle, and pagination (12 studies per page), or navigates to secondary pages such as Guidelines, Methodology, Study Detail, Profile, and Admin Review. All existing study-card details, filtering behavior, theme switching, and secondary page layouts continue working without regression.

**Why this priority**: Layout remediation on the home page must not break existing interactive filtering, pagination, light/dark theme readability, or the established reading widths of secondary pages.

**Independent Test**: Exercise timeframe tabs, study-design filters, pagination controls, light/dark theme toggle, and visit secondary routes to confirm all interactions and layouts remain intact.

**Acceptance Scenarios**:

1. **Given** a visitor toggles timeframe tabs, study-design filters, or the `Trained Lifters Only` filter on the home page, **When** the feed updates, **Then** the matching studies and page counts update accurately and study cards retain all existing badges, metrics, takeaways, and discussion links.
2. **Given** a visitor navigates to secondary pages (such as Guidelines, Methodology, Study Detail, Search, or Profile), **When** those pages render, **Then** their existing compact headers and reading column widths remain unchanged.
3. **Given** a visitor switches between Default Dark Mode and Opt-In Light Mode, **When** viewing the home page, **Then** text, borders, and controls in both the hero and two-column content area remain legible and high-contrast.

---

### Edge Cases

- What happens on ultra-wide desktop monitors (e.g., `1920px` or `2560px` wide)? The hero backdrop continues to span 100% of the screen width cleanly without distortion or horizontal scrollbars, while the two-column content area centers within a generous maximum website width with balanced outer whitespace.
- What happens on narrow mobile viewports (e.g., `320px`–`480px` wide)? The enlarged brand logo, title, subtitle, and search bar stack cleanly without clipping or overlapping, and the `SEARCH` and `ASK AI` buttons remain tappable without horizontal overflow.
- What happens when there are zero Top Users or zero matching studies for a selected filter? The Top Users card displays its empty/fallback state in the left column without collapsing the grid structure, and the research feed displays its empty-state message in the right column.
- What happens when the user's preferred theme is Light Mode? The hero backdrop and lower edge blend cleanly into the page transition without jarring contrast breaks, and all feed/sidebar text meets readability contrast.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The home page hero section MUST display the provided space-themed hero artwork spanning 100% of the viewport width edge-to-edge without introducing horizontal scrollbar overflow.
- **FR-002**: The bottom edge of the home page hero section MUST blend smoothly into the solid dark page canvas below it.
- **FR-003**: The brand logo MUST be rendered at a prominently enlarged size in the header/hero focal area so site branding is immediately recognizable on the home page.
- **FR-004**: The search bar—comprising the search text input along with the `SEARCH` and `ASK AI` action buttons—MUST be positioned directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle on the home page.
- **FR-005**: Moving the search bar directly below the title and subtitle MUST preserve existing search behavior, including serializing active study-design and `Trained Lifters Only` filter selections into search navigation and presenting the sign-in prompt when logged-out visitors trigger `ASK AI`.
- **FR-006**: On desktop viewports, the main content area below the hero on the home page MUST expand to utilize the full website width with balanced outer whitespace rather than being constrained to a narrow single-column reading width.
- **FR-007**: On desktop viewports, the home page main content area MUST arrange the Top Users leaderboard card in a left-hand column alongside the research feed in a right-hand column that occupies at least 70% of the content width.
- **FR-008**: On smaller viewports (mobile and tablet), the two-column home page layout MUST adapt responsively so the Top Users leaderboard and research feed stack cleanly without horizontal overflow.
- **FR-009**: Study card contents, timeframe tabs (`Daily`, `Weekly`, `Top`), study-design filter controls, `Trained Lifters Only` toggle, and pagination (12 studies per page) MUST remain fully functional on the home page.
- **FR-010**: Secondary application routes MUST retain their existing layout widths and compact headers unaffected by the wider home page content container.

### Key Entities

- **Hero Banner**: Full-viewport-width introductory region on the home page containing the space-themed backdrop, enlarged brand logo, `SBL NEWS` title, `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, and title-adjacent search bar.
- **Search & Filter Controls**: Interactive controls allowing visitors to enter search queries, trigger `SEARCH` or `ASK AI`, and filter the research feed by timeframe, study design, and training population.
- **Top Users Leaderboard**: Community ranking panel displaying top contributors by Aura score, positioned on the left side of the desktop home page layout.
- **Research Feed**: Primary paginated list of peer-reviewed resistance-training studies positioned on the right side of the desktop home page layout.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On desktop and mobile viewports, the space-themed hero backdrop spans 100% of the viewport width with `0px` of unintended horizontal page overflow.
- **SC-002**: First-time visitors on desktop viewports see the enlarged brand logo, `SBL NEWS` title, subtitle, search bar (`SEARCH` / `ASK AI`), and the top of both the left-hand Top Users leaderboard and right-hand research feed above or near the initial fold without needing to scroll past filter rows to find search.
- **SC-003**: On desktop viewports (`>= 1024px`), the research feed column occupies at least 70% of the main two-column content width while the Top Users leaderboard occupies the remaining left column, framed by balanced outer whitespace.
- **SC-004**: 100% of existing home page interactive behaviors (filtering, pagination, search/AI navigation, theme switching) and secondary route layouts pass verification with zero functional regressions.
- **SC-005**: 100% of automated frontend typechecks, lint checks, and unit test suites pass after the layout remediation is applied.

## Assumptions

- **Search & Filter Placement**: Placing the search bar directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle places the search input and `SEARCH` / `ASK AI` buttons at the top of the hero command area directly beneath the title/subtitle, while timeframe tabs and study-design pills sit either directly below the search bar or at the top of the research feed column while staying synchronized with search actions.
- **Brand Logo Scaling**: Enlarging the brand logo enhances its visual prominence in the hero/header focal area while keeping the top navigation bar clean and balanced across all routes.
- **Space Hero Artwork**: The owner-provided space-themed artwork is used exclusively for the `/` home page hero backdrop, while secondary routes keep their existing compact headers.
- **Website Width**: A generous wide desktop container (such as `1280px`–`1440px` maximum width with comfortable horizontal padding) provides full-website-width presence with balanced outer whitespace while preventing lines from stretching awkwardly on ultra-wide monitors.
- **Scope Boundary**: Backend data models, API endpoints, caching intervals, internal study-card layouts, and secondary page designs are unchanged.
