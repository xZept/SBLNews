---

description: "Task list for Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation"
---

# Tasks: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

**Input**: Design documents from `/specs/010-ui-remediation/`
**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/ui-remediation-contract.md, quickstart.md

**Tests**: Unit test updates are included where existing test suites (`web/tests/brand-logo.test.ts`, `web/tests/filter-bar.test.ts`) assert component size variants and `FilterBar` layout order.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Web application**: `web/src/`, `web/public/`, `web/tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify static hero/brand assets and prevent horizontal scrollbar overflow on full-bleed `100vw` sections.

- [X] T001 Verify static assets `web/public/img/space.png` (`3840x2160`) and `web/public/img/logo.png` (`512x512`) exist in `web/public/img/`
- [X] T002 Add `overflow-x-clip` to the `<body>` element in `web/src/app/layout.tsx` while preserving `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">` for all secondary routes

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Create the shared client-side filter state provider so the hero search bar and the right-hand research feed filter controls stay synchronized without breaking ISR on `/`.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 Create `FeedFilterProvider` and `useFeedFilter` hook in `web/src/components/feed/feed-filter-context.tsx` managing `tab` (`"daily" | "weekly" | "top"`, default `"daily"`), `studyDesign` (`StudyDesignType | "all"`, default `"all"`), `trainedOnly` (`boolean`, default `false`), and `totalCount` (`number`, default `0`) with a safe fallback when used outside a provider

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Full-Bleed Space Hero, Prominent Brand Logo & Immediate Search (Priority: P1) 🎯 MVP

**Goal**: Render `web/public/img/space.png` as a full-viewport-width hero backdrop on `/` that blends smoothly into the dark canvas below, display an enlarged `BrandLogo` (`xl`) alongside the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, and place the `SEARCH` / `ASK AI` search bar directly beneath the title and subtitle.

**Independent Test**: Open `/` at desktop and mobile viewport widths and verify that `/img/space.png` spans `100%` of the viewport width with `0px` horizontal overflow, `<BrandLogo size="xl" />` renders prominently in the hero, and the `#feed-search-q` search bar with `SEARCH` and `ASK AI` buttons sits directly below the `SBL NEWS` title and subtitle while preserving `studyDesign` / `trainedOnly` serialization and logged-out `AskAiOAuthPrompt` behavior.

### Implementation for User Story 1

- [X] T004 [P] [US1] Extend `BrandLogo` in `web/src/components/layout/brand-logo.tsx` with `size="xl"` (`h-16 w-16 sm:h-20 sm:w-20`, `width={80} height={80}`) while preserving `sm` (`h-8 w-8`), `md` (`h-10 w-10`), `lg` (`h-12 w-12`), and default `size="sm"`
- [X] T005 [P] [US1] Update `FilterBar` in `web/src/components/feed/filter-bar.tsx` to accept `mode?: "full" | "search-only" | "filters-only"` (default `"full"`), place the `sm:grid-cols-4` search `<form>` (`#feed-search-q`, `SEARCH`, `ASK AI`) at the top in `"full"` mode, and read `studyDesign` / `trainedOnly` from `useFeedFilter` when props are omitted in `"search-only"` mode
- [X] T006 [US1] Update `web/src/app/page.tsx` to wrap `/` in `FeedFilterProvider` and render the full-bleed hero `<section aria-label="SBL News Research Lab">` (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -mt-6 overflow-hidden bg-canvas`) with `src="/img/space.png"`, bottom-edge `bg-gradient-to-b from-transparent to-canvas` fade, `<BrandLogo size="xl" />`, light-pinned `SBL NEWS` `h1` (`text-[#F8FAFC]`) and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle (`text-[#CBD5E1]`), and `<FilterBar mode="search-only" />` directly below the subtitle (depends on T003, T004, T005)
- [X] T007 [P] [US1] Update `web/tests/brand-logo.test.ts` to test `BrandLogo` `xl` size variant (`h-16 w-16 sm:h-20 sm:w-20`) alongside `sm`, `md`, and `lg`
- [X] T008 [P] [US1] Update `web/tests/filter-bar.test.ts` to verify `FilterBar` top-ordered search row in `"full"` mode as well as `"search-only"` and `"filters-only"` modes

**Checkpoint**: User Story 1 is independently functional and testable.

---

## Phase 4: User Story 2 - Wide Two-Column Desktop Layout with Left Top Users Leaderboard (Priority: P2)

**Goal**: Expand the `/` main content area below the hero to span the full website width (`max-w-[1440px]`) with balanced outer whitespace, placing `TopUsersRail` in a dedicated left column beside `FeedClient` on the right occupying `>= 70%` of the content width on desktop (`>= 1024px`) and stacking cleanly on mobile/tablet.

**Independent Test**: Load `/` on a desktop viewport (`>= 1024px`) and verify that `TopUsersRail` sits in the left column (`260px`–`280px`) beside `FeedClient` on the right occupying `>= 70%` of the two-column content width with balanced outer margins, and collapses cleanly into a top strip on `< 1024px` without horizontal overflow.

### Implementation for User Story 2

- [X] T009 [P] [US2] Update `TopUsersRail` in `web/src/components/social/top-users-rail.tsx` to use `lg:w-[260px] xl:w-[280px] lg:shrink-0 lg:sticky lg:top-20` on desktop (`>= 1024px`) while preserving the `lg:hidden` collapsible top strip on mobile/tablet
- [X] T010 [P] [US2] Update `FeedClient` in `web/src/components/feed/feed-client.tsx` to synchronize `tab`, `studyDesign`, `trainedOnly`, and `totalCount` with `useFeedFilter` and render `<FilterBar mode="filters-only" ... />` at the top of the right-hand research feed column
- [X] T011 [US2] Update `web/src/app/page.tsx` below the hero to wrap the main content in a full-website-width container (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]` with inner `mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12`) and two-column grid (`grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)] lg:gap-8`) placing `<TopUsersRail users={topUsers} />` on the left and `<FeedClient initialStudies={studies} />` on the right (depends on T006, T009, T010)

**Checkpoint**: User Stories 1 and 2 are both independently functional and testable.

---

## Phase 5: User Story 3 - Preserved Secondary Routes, Filtering, Pagination & Study Cards (Priority: P3)

**Goal**: Ensure all existing home page filtering (`Daily`, `Weekly`, `Top`, study-design pills, `Trained Lifters Only`), 12-per-page pagination, study-card contents, Dark/Light theme contrast, and secondary route widths (`/guidelines`, `/methodology`, `/study/[id]`, `/search`, `/profile`, `/profile/[id]`, `/admin/review`) remain intact with zero regressions.

**Independent Test**: Exercise timeframe tabs, study-design filters, pagination controls, Light/Dark theme toggle, and visit secondary routes to confirm all interactions and layouts remain intact.

### Implementation for User Story 3

- [X] T012 [US3] Verify `web/src/app/page.tsx` preserves `export const revalidate = 3600;` (ISR) and `web/src/app/layout.tsx` preserves `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">` for all 7 secondary routes without horizontal overflow

**Checkpoint**: All user stories are independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Run automated frontend quality gates and validate quickstart scenarios.

- [X] T013 Run `npm run typecheck`, `npm run lint`, and `npm test` in `web/` and confirm 100% pass rate (including `brand-logo.test.ts`, `filter-bar.test.ts`, and `ui-refactorization.test.ts`)
- [X] T014 Validate interactive scenarios in `specs/010-ui-remediation/quickstart.md` across desktop (`1280px`–`1920px`) and mobile (`375px`) viewports in both Dark and Light themes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories.
- **User Story 1 (Phase 3)**: Depends on Foundational (Phase 2) — MVP.
- **User Story 2 (Phase 4)**: Depends on Foundational (Phase 2) and integrates into `web/src/app/page.tsx` after T006.
- **User Story 3 (Phase 5)**: Depends on User Stories 1 and 2.
- **Polish (Phase 6)**: Depends on all user stories being complete.

### Parallel Opportunities

- **US1**: T004 (`brand-logo.tsx`), T005 (`filter-bar.tsx`), T007 (`brand-logo.test.ts`), and T008 (`filter-bar.test.ts`) can be developed in parallel before T006 (`page.tsx`).
- **US2**: T009 (`top-users-rail.tsx`) and T010 (`feed-client.tsx`) can be developed in parallel before T011 (`page.tsx`).

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (`T001`–`T002`)
2. Complete Phase 2: Foundational (`T003`)
3. Complete Phase 3: User Story 1 (`T004`–`T008`)
4. **STOP and VALIDATE**: Verify full-bleed `/img/space.png` hero, `BrandLogo size="xl"`, and title-adjacent search bar on `/`.

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add User Story 1 → Full-bleed space hero + enlarged logo + title-adjacent search (MVP)
3. Add User Story 2 → Wide `max-w-[1440px]` two-column desktop layout (`TopUsersRail` left + `FeedClient` right)
4. Add User Story 3 & Polish → Verify secondary routes, theme contrast, `typecheck`, `lint`, and `vitest` suite
