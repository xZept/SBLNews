---

description: "Task list for Product Positioning Cleanup (028-product-positioning-cleanup)"
---

# Tasks: Product Positioning Cleanup

**Input**: Design documents from `/specs/028-product-positioning-cleanup/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/cleanup-contract.md`, `quickstart.md`

**Tests**: Required by `FR-011`, `SC-001`–`SC-004`, and Constitution Principle VI.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`)

## Phase 1: Setup & Pre-Flight

- [X] T001 Confirm RPG jargon scan across `web/src/**` and preserve internal `.rpg-dialog-frame` / `--shadow-rpg-dialog` tokens and `buggy-buttons` `/profile` link fix.

## Phase 2: User Story 1 — Remove User-Visible RPG Jargon (Priority: P1)

- [X] T002 [P] [US1] Replace `GUILD MODERATION • HITL QUEUE` with `EDITORIAL MODERATION • HITL QUEUE` in `web/src/app/admin/review/page.tsx`.
- [X] T003 [P] [US1] Replace `CHARACTER SHEET • PROFILE` with `ACCOUNT • PROFILE` in `web/src/app/profile/page.tsx`.
- [X] T004 [P] [US1] Replace `CHARACTER SHEET • LIFTER PROFILE` with `COMMUNITY • LIFTER PROFILE` in `web/src/app/profile/[id]/page.tsx`.
- [X] T005 [P] [US1] Replace `QUEST LOG EMPTY` with `NO VIDEOS FOUND` in `web/src/components/feed/feed-client.tsx`.
- [X] T006 [P] [US1] Replace `QUEST BOARD • FILTER &amp; SEARCH DECK` with `CREATOR FEED • FILTER &amp; SEARCH DECK` in `web/src/components/feed/filter-bar.tsx`.

## Phase 3: User Story 2 — Unlist `/architecture` & `/status` (Priority: P1)

- [X] T007 [P] [US2] Remove `<Link href="/status">` and `<Link href="/architecture">` from `SiteFooter` while preserving `Guide`, `Training Playbook`, `Routine Checkup`, `Methodology`, and the global non-affiliation notice linking to `/guide#disclaimer` in `web/src/components/layout/site-footer.tsx`.
- [X] T008 [P] [US2] Remove `/architecture` from `GO_DEEPER_LINKS` (keeping `/methodology`) while preserving `launchHref: "/profile"` (`"Open Profile"`) in `web/src/app/guide/page.tsx`.

## Phase 4: User Story 3 — Update Root Metadata (Priority: P1)

- [X] T009 [P] [US3] Update `title`, `description`, `openGraph`, and `twitter` metadata in `web/src/app/layout.tsx` to reflect curated SBL creators, 25-variable Training Playbook, and Routine Checkup.

## Phase 5: Tests & Verification

- [X] T010 [P] Update `FilterBar` assertions from `QUEST BOARD` to `CREATOR FEED` in `web/tests/filter-bar.test.ts`.
- [X] T011 [P] Update `GuidePage` and `SiteFooter` assertions to confirm `/status` and `/architecture` are omitted from footer & `/guide` while `/methodology` and `/guide#disclaimer` remain in `web/tests/guide-and-footer.test.ts`.
- [X] T012 Create `web/tests/positioning-cleanup.test.ts` verifying zero user-visible RPG jargon across `web/src/**`, accurate `layout.tsx` metadata, unlisted `/status` & `/architecture` in footer/guide, and live `/status` & `/architecture` routes.
- [X] T013 Run `npx tsc --noEmit` and `npx vitest run tests/filter-bar.test.ts tests/guide-and-footer.test.ts tests/positioning-cleanup.test.ts tests/status-and-architecture.test.ts tests/ui-refactorization.test.ts tests/top-nav.test.ts` inside `web/`.
