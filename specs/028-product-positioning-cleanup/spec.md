# Feature Specification: Product Positioning Cleanup

**Feature Branch**: `028-product-positioning-cleanup`

**Created**: 2026-12-31

**Status**: Complete

**Input**: Master Specification (`SPEC.md` Section 3 R2) and Constitution `v2.5.0`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clear, Non-RPG Product Copy Across All Surfaces (Priority: P1)

A first-time lifter, creator, or evaluator visits SBL News and encounters crisp, plain-English, fitness-domain labels (`CREATOR FEED • FILTER & SEARCH DECK`, `NO VIDEOS FOUND`, `ACCOUNT • PROFILE`, `COMMUNITY • LIFTER PROFILE`, `EDITORIAL MODERATION • HITL QUEUE`) inside the 16-bit Pixel HUD aesthetic—without distracting tabletop RPG jargon (`CHARACTER SHEET`, `GUILD MODERATION`, `QUEST BOARD`, `QUEST LOG EMPTY`).

**Why this priority**: Removes confusing RPG terminology from user-facing headers and empty states so product positioning is immediately clear to gym-floor lifters and creators while preserving the Neo-Brutalist Sky Blue pixel visual identity.

**Independent Test**: Render or inspect `FilterBar`, `FeedClient`, `ProfilePage`, `PublicProfilePage`, and `AdminReviewPage`, plus scan all `web/src/**` source files; confirm zero user-visible RPG jargon strings appear anywhere in UI copy while internal CSS tokens (`.rpg-dialog-frame`, `--shadow-rpg-dialog`) and negative validation tests remain intact.

**Acceptance Scenarios**:

1. **Given** a visitor views the feed filter deck (`FilterBar`), **When** the deck header renders, **Then** it displays `CREATOR FEED • FILTER & SEARCH DECK` rather than `QUEST BOARD • FILTER & SEARCH DECK`.
2. **Given** a visitor applies filters with zero matching creator videos (`FeedClient`), **When** the empty state renders, **Then** it displays `NO VIDEOS FOUND` rather than `QUEST LOG EMPTY`.
3. **Given** a signed-in user visits `/profile` or a visitor views `/profile/[id]`, **When** the header renders, **Then** `/profile` displays `ACCOUNT • PROFILE` and `/profile/[id]` displays `COMMUNITY • LIFTER PROFILE` rather than `CHARACTER SHEET`.
4. **Given** an administrator opens `/admin/review`, **When** the moderation queue header renders, **Then** it displays `EDITORIAL MODERATION • HITL QUEUE` rather than `GUILD MODERATION • HITL QUEUE`.
5. **Given** all source files in `web/src/**` are scanned, **When** excluding internal CSS identifiers (`.rpg-dialog-frame`, `--shadow-rpg-dialog`), **Then** zero user-visible RPG jargon (`CHARACTER SHEET`, `GUILD MODERATION`, `QUEST BOARD`, `QUEST LOG EMPTY`, `LOOT`, `DUNGEON`) exists in UI copy.

---

### User Story 2 - Focused User Navigation Without Internal Engineering/Telemetry Links (Priority: P1)

A typical lifter navigating the site footer (`SiteFooter`) or user onboarding page (`/guide`) sees only lifter-relevant links (`Guide`, `Training Playbook`, `Routine Checkup`, `Methodology`, and the global non-affiliation notice), while `/status` and `/architecture` remain live and accessible via direct URL for recruiters, maintainers, and cross-links between `/status` and `/architecture`.

**Why this priority**: Keeps primary and secondary user navigation focused on actionable lifter tools without cluttering the footer or user guide with internal ops telemetry or recruiter architecture tours.

**Independent Test**: Render `SiteFooter` and `GuidePage`; verify neither contains `<Link href="/status">` or `<Link href="/architecture">`, while `StatusPage` and `ArchitecturePage` remain live routes with valid exports and direct-URL accessibility.

**Acceptance Scenarios**:

1. **Given** a visitor scrolls to `SiteFooter` on any page, **When** they inspect `<nav aria-label="Footer navigation">`, **Then** it includes `Guide` (`/guide`), `Training Playbook` (`/guidelines`), `Routine Checkup` (`/routine-checkup`), and `Methodology` (`/methodology`), plus the global non-affiliation notice linking to `/guide#disclaimer`, and omits links to `/status` and `/architecture`.
2. **Given** a visitor reads the "Go Deeper" section of `/guide`, **When** they inspect `GO_DEEPER_LINKS`, **Then** it links to `/methodology` (`Methodology & Standards`) and omits `/architecture`.
3. **Given** an evaluator or maintainer visits `/status` or `/architecture` directly by URL, **When** the route is requested, **Then** both pages remain live (`revalidate = 300` on `/status`, `force-static` on `/architecture`) and preserve their internal cross-links.

---

### User Story 3 - Accurate Root Metadata & Link Previews (Priority: P1)

When SBL News is shared on social platforms, search engines, or browser tabs, the root metadata (`title`, `description`, `openGraph`, and `twitter`) accurately describes the curated science-based lifting creator feed, 25-variable Training Playbook, and evidence-grounded Routine Checkup rather than legacy peer-reviewed journal phrasing.

**Why this priority**: Aligns browser titles and OpenGraph/Twitter share cards with SBL News's actual creator-video + Playbook + Routine Checkup product positioning.

**Independent Test**: Inspect `metadata` exported by `web/src/app/layout.tsx`; verify `title`, `description`, `openGraph`, and `twitter` fields match the updated positioning copy while preserving `metadataBase`, `icons`, `openGraph.siteName`, `openGraph.type`, `openGraph.images`, `twitter.card`, and `twitter.images`.

**Acceptance Scenarios**:

1. **Given** root metadata is inspected in `web/src/app/layout.tsx`, **When** checking `title`, `openGraph.title`, and `twitter.title`, **Then** all three equal `"SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup"`.
2. **Given** root metadata is inspected in `web/src/app/layout.tsx`, **When** checking `description`, `openGraph.description`, and `twitter.description`, **Then** all three describe plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup.

---

### Edge Cases

- **Internal CSS token compatibility**: `.rpg-dialog-frame` and `--shadow-rpg-dialog` in `web/src/app/globals.css` and `web/src/components/ui/card.tsx` MUST remain untouched so `web/tests/ui-refactorization.test.ts` stays green.
- **Negative validation tests**: `affiliationRole: "Wizard"` negative schema test in `web/tests/profile.test.ts` MUST remain untouched.
- **Preserved `buggy-buttons` fixes**: `web/src/app/guide/page.tsx` MUST retain `launchHref: "/profile"` and `"Open Profile"`, and `web/src/components/layout/top-nav.tsx` MUST NOT be modified in this milestone.
- **Direct URL access for unlisted routes**: Unlisting `/status` and `/architecture` from `SiteFooter` and `/guide` MUST NOT delete or break those page routes or their internal `/status` ↔ `/architecture` cross-links.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `web/src/app/admin/review/page.tsx` MUST replace `GUILD MODERATION • HITL QUEUE` with `EDITORIAL MODERATION • HITL QUEUE`.
- **FR-002**: `web/src/app/profile/page.tsx` MUST replace `CHARACTER SHEET • PROFILE` with `ACCOUNT • PROFILE`.
- **FR-003**: `web/src/app/profile/[id]/page.tsx` MUST replace `CHARACTER SHEET • LIFTER PROFILE` with `COMMUNITY • LIFTER PROFILE`.
- **FR-004**: `web/src/components/feed/feed-client.tsx` MUST replace `QUEST LOG EMPTY` with `NO VIDEOS FOUND`.
- **FR-005**: `web/src/components/feed/filter-bar.tsx` MUST replace `QUEST BOARD • FILTER &amp; SEARCH DECK` with `CREATOR FEED • FILTER &amp; SEARCH DECK`.
- **FR-006**: No other user-visible RPG jargon (`CHARACTER SHEET`, `GUILD MODERATION`, `QUEST LOG`, `QUEST BOARD`, `RPG`, `LOOT`, `DUNGEON`) may remain in `web/src/**` copy (internal CSS identifiers `.rpg-dialog-frame` and `--shadow-rpg-dialog` are intentionally preserved).
- **FR-007**: `web/src/components/layout/site-footer.tsx` MUST remove `<Link href="/status">` and `<Link href="/architecture">` from `<nav aria-label="Footer navigation">` while preserving `Guide` (`/guide`), `Training Playbook` (`/guidelines`), `Routine Checkup` (`/routine-checkup`), `Methodology` (`/methodology`), and the global non-affiliation notice linking to `/guide#disclaimer`.
- **FR-008**: `web/src/app/guide/page.tsx` MUST remove `/architecture` from `GO_DEEPER_LINKS` while keeping `/methodology` (`Methodology & Standards`) and preserving `launchHref: "/profile"` (`"Open Profile"`).
- **FR-009**: `/status` and `/architecture` MUST remain live, accessible by direct URL, and retain their existing `revalidate = 300` / `force-static` exports and internal cross-links.
- **FR-010**: `web/src/app/layout.tsx` MUST update `metadata.title`, `metadata.description`, `openGraph`, and `twitter` metadata to reflect curated SBL creators, the 25-variable Training Playbook, and the Routine Checkup while preserving `metadataBase`, `icons`, `openGraph.siteName`, `openGraph.type`, `openGraph.images`, `twitter.card`, and `twitter.images`.
- **FR-011**: Automated tests (`filter-bar.test.ts`, `guide-and-footer.test.ts`, and new `positioning-cleanup.test.ts`) MUST verify all copy replacements, metadata updates, unlisted footer/guide links, live `/status` & `/architecture` routes, and zero regression to `ui-refactorization.test.ts` and `top-nav.test.ts`.

### Key Entities

No new database tables, migrations, or runtime entities are introduced. This milestone updates static copy, navigation links, metadata, and unit tests.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of user-visible RPG jargon occurrences across `web/src/**` are removed (0 matches outside internal CSS tokens `.rpg-dialog-frame` / `--shadow-rpg-dialog`).
- **SC-002**: `SiteFooter` and `/guide` contain 0 links to `/status` and `/architecture`, while `/status` and `/architecture` remain live routes accessible by direct URL.
- **SC-003**: `web/src/app/layout.tsx` exports accurate `title`, `description`, `openGraph`, and `twitter` metadata reflecting curated SBL creators, 25-variable Training Playbook, and Routine Checkup.
- **SC-004**: `tsc --noEmit` and all targeted Vitest suites (`filter-bar.test.ts`, `guide-and-footer.test.ts`, `positioning-cleanup.test.ts`, `status-and-architecture.test.ts`, `ui-refactorization.test.ts`, `top-nav.test.ts`) pass with exit code `0`.

## Assumptions

- Constitution `v2.5.0` (M1) is already ratified and amends Principle III and Principle V to mandate RPG terminology cleanup and unlisted direct-URL status for `/architecture` and `/status`.
- `top-nav.tsx` and the `/` home pivot are owned by Milestone M5 (`030-routine-checkup-home-pivot`) and are intentionally untouched here.
