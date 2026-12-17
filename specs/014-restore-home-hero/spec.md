# Feature Specification: Restore Home Page Hero UI

**Feature Branch**: `014-restore-home-hero`  
**Created**: 2026-12-17  
**Status**: Draft  
**Input**: User description: "Restore the home page (`/`) hero backdrop, bottom transition, and tagline in `web/src/app/page.tsx` to match the previous `ux-improvement` UI: 1. Replace the hero background image `/img/hero-lab.webp` with `/img/space.png` (alt: `"SBL News pixel-art space research backdrop"`). 2. Replace the solid pixel-stepped bottom divider (`h-2 border-t-2 border-border bg-canvas`) with the `h-24 bg-gradient-to-b from-transparent to-canvas` bottom fade into the feed canvas. 3. Update the hero subtitle text from `"CURATED CREATOR EVIDENCE & TRAINING GUIDELINES"` back to `"DAILY RESISTANCE-TRAINING RESEARCH"`. 4. Preserve all existing `013-creator-video-guidelines` feed, filter, `BrandLogo`, `TopUsersRail`, and ISR (`revalidate = 3600`) behavior."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Home Page Hero Visual Identity & Tagline (Priority: P1)

A visitor lands on the SBL News home page and sees the retro pixel-art space research hero backdrop, the SBL News brand mark and wordmark, and the concise `"DAILY RESISTANCE-TRAINING RESEARCH"` tagline, with the hero image fading smoothly at its bottom edge into the dark feed canvas below.

**Why this priority**: The home page hero is the first visual impression of SBL News. Restoring the intended space-research backdrop, smooth bottom fade, and concise tagline re-establishes the site's visual identity and messaging.

**Independent Test**: Can be tested independently by loading the home page as an unauthenticated visitor and verifying the hero image, accessible alternative text, subtitle text, and smooth bottom-edge transition into the feed background.

**Acceptance Scenarios**:

1. **Given** a visitor loads the home page, **When** the hero banner renders, **Then** the pixel-art space backdrop is displayed with the accessible description `"SBL News pixel-art space research backdrop"`.
2. **Given** a visitor views the hero banner, **When** reading the hero text, **Then** the brand mark, `"SBL NEWS"` title, and subtitle `"DAILY RESISTANCE-TRAINING RESEARCH"` are clearly legible above the search bar.
3. **Given** a visitor scrolls from the hero banner toward the feed, **When** inspecting the lower edge of the hero banner, **Then** the backdrop fades smoothly into the page canvas rather than ending at a hard stepped divider.

---

### User Story 2 - Preservation of Existing Home Page Feed & Discovery Features (Priority: P2)

A visitor or signed-in member uses the home page to search, filter, view top contributors, and browse the creator evidence feed without any regression to existing functionality or page load caching.

**Why this priority**: Visual restoration of the hero must not disrupt the core research discovery, filtering, community leaderboard, or fast static page caching introduced in prior releases.

**Independent Test**: Can be tested independently by interacting with the search and filter controls, inspecting the top users rail and study feed items, and confirming static page caching behavior remains intact.

**Acceptance Scenarios**:

1. **Given** a visitor loads the home page, **When** the page finishes rendering, **Then** the brand logo, search/filter bar, top users rail, and paginated evidence feed all render and function as before.
2. **Given** a visitor filters or searches from the hero search bar, **When** filter criteria are applied, **Then** the feed updates accurately without losing hero layout integrity.

---

### Edge Cases

- What happens when the hero backdrop image is slow to load or unavailable? The hero container background matches the page canvas so the wordmark, tagline, and search bar remain readable with high contrast.
- What happens across mobile and desktop viewport widths? The hero backdrop covers the full-bleed hero area cleanly without horizontal overflow, and the tagline and search bar remain centered and legible.
- What happens when a user switches between the default dark theme and opt-in light theme? The bottom fade transitions into the active page canvas color seamlessly, and hero text remains legible over the backdrop.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The home page hero banner MUST display the existing optimized pixel-art space backdrop image (`/img/space.webp`, compliant with Constitution Principle III) with accessible alternative text `"SBL News pixel-art space research backdrop"`.
- **FR-002**: The bottom edge of the home page hero banner MUST transition into the feed canvas via a smooth vertical fade from transparent to the canvas background rather than a solid stepped border divider.
- **FR-003**: The home page hero subtitle MUST display `"DAILY RESISTANCE-TRAINING RESEARCH"` in place of `"CURATED CREATOR EVIDENCE & TRAINING GUIDELINES"`.
- **FR-004**: The home page MUST preserve all existing brand logo, search and filter controls, top users rail, creator video evidence feed, and static revalidation caching behavior.
- **FR-005**: The hero backdrop and smooth bottom-edge fade MUST remain scoped strictly to the home page and MUST NOT be added to secondary routes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of home page visitors see the `"DAILY RESISTANCE-TRAINING RESEARCH"` subtitle and the pixel-art space backdrop with `"SBL News pixel-art space research backdrop"` alternative text on initial load.
- **SC-002**: Zero hard pixel-stepped horizontal dividers appear between the hero banner and the main feed on the home page; the bottom edge blends smoothly into the canvas across both mobile and desktop viewports.
- **SC-003**: 100% of existing home page interactive flows (search, filtering, top users rail, and feed browsing) continue to operate with zero regressions and zero new console or network errors.

## Assumptions

- The hero backdrop uses the existing optimized `/img/space.webp` asset (rather than adding `/img/space.png`) to comply with Constitution Principle III (`<= 150 KB` WebP).
- The current home page already includes the smooth bottom-edge fade and `/img/space.webp` backdrop; this specification ensures the final state matches all requested criteria (accessible alt text, bottom fade, `"DAILY RESISTANCE-TRAINING RESEARCH"` tagline, and feature preservation).
- No database, API, or ingestion pipeline changes are required for this home page UI restoration.
- Static page caching (hourly revalidation) remains unchanged.
