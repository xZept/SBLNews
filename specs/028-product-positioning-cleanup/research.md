# Phase 0 Research: Product Positioning Cleanup

**Feature**: `028-product-positioning-cleanup`  
**Date**: 2026-12-31  
**Status**: Complete

## Research Decisions

### 1. Scope of RPG Jargon Removal Across `web/src`
- **Decision**: Replace the 5 user-visible RPG copy strings in `admin/review/page.tsx`, `profile/page.tsx`, `profile/[id]/page.tsx`, `feed-client.tsx`, and `filter-bar.tsx`, while intentionally preserving internal CSS identifiers (`.rpg-dialog-frame`, `--shadow-rpg-dialog`) in `globals.css`, `card.tsx`, and dialog consumers, as well as `affiliationRole: "Wizard"` negative test data in `web/tests/profile.test.ts`.
- **Rationale**: A full word-boundary scan of `web/src/**` for `CHARACTER SHEET|GUILD MODERATION|QUEST LOG|QUEST BOARD|RPG|LOOT|DUNGEON|GUILD|QUEST|WIZARD|MAGE|PALADIN` confirmed zero other user-visible RPG copy strings exist. Preserving `.rpg-dialog-frame` and `--shadow-rpg-dialog` keeps `web/tests/ui-refactorization.test.ts` green without visual churn.
- **Alternatives considered**: Renaming CSS class `.rpg-dialog-frame` — rejected because it breaks `ui-refactorization.test.ts`, touches non-owned CSS/component files, and provides zero user-facing value.

### 2. Unlisting `/status` and `/architecture` Without Deleting Routes
- **Decision**: Remove `<Link href="/status">` and `<Link href="/architecture">` from `SiteFooter` (`web/src/components/layout/site-footer.tsx`), and remove the `/architecture` entry from `GO_DEEPER_LINKS` in `web/src/app/guide/page.tsx` (adjusting its grid container cleanly to single-column or preserving balanced layout for `Methodology & Standards`). Leave `web/src/app/status/page.tsx` and `web/src/app/architecture/page.tsx` intact, including their internal `/status` ↔ `/architecture` cross-links.
- **Rationale**: Constitution `v2.5.0` Principle III & V explicitly classify `/status` and `/architecture` as live, unlisted direct-URL routes omitted from primary `TopNav` and `SiteFooter`.
- **Alternatives considered**: Deleting `/status` or `/architecture` — rejected because Constitution `v2.5.0` mandates keeping them live by direct URL.

### 3. Root Metadata Alignment (`web/src/app/layout.tsx`)
- **Decision**: Update `metadata.title`, `metadata.description`, `openGraph.title`, `openGraph.description`, `twitter.title`, and `twitter.description` to:
  - `title`: `"SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup"`
  - `description`: `"Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup."`
- **Rationale**: Eliminates stale `"Research Feed & Evidence Matrix"` / `"Daily peer-reviewed..."` copy while retaining `metadataBase`, `icons`, `openGraph.siteName`, `openGraph.type`, `openGraph.images`, `twitter.card`, and `twitter.images`.

### 4. Preserving Uncommitted `buggy-buttons` Fixes & Disjoint Milestone Ownership
- **Decision**: Keep `launchHref: "/profile"` (`"Open Profile"`) in `web/src/app/guide/page.tsx` and do not edit `web/src/components/layout/top-nav.tsx` (owned by M5 `030-routine-checkup-home-pivot`).
- **Rationale**: Ensures clean merge compatibility with `buggy-buttons` and parallel milestones M3/M4/M5.
