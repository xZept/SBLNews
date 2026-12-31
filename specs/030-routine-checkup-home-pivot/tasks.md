# Tasks: `030-routine-checkup-home-pivot`

## Phase 1: Specification & Contracts
- [X] T001 Create Spec Kit artifacts under `specs/030-routine-checkup-home-pivot/` (`spec.md`, `research.md`, `data-model.md`, `contracts/home-pivot-navigation.md`, `plan.md`, `quickstart.md`, `tasks.md`, `checklists/requirements.md`)

## Phase 2: Flagship `/` & Dedicated `/feed`
- [X] T002 Refactor `web/src/app/page.tsx` to render `<RoutineCheckupClient />` as primary section below hero + 5-item `Latest Creator Breakdowns` preview + `BROWSE ALL CREATOR VIDEOS →` link while preserving ISR (`revalidate = 3600`)
- [X] T003 Create `web/src/app/feed/page.tsx` with `revalidate = 3600`, compact `<h1>CREATOR FEED</h1>` header (no `space.webp`/`bg-gradient-b`), `FeedFilterProvider`, `FilterBar mode="search-only"`, `FeedClient`, and conditional `TopUsersRail`

## Phase 3: Navigation, Footer, Guide & Study Back-Link
- [X] T004 Update `web/src/components/layout/top-nav.tsx` (`Checkup` `/`, `Feed` `/feed`, `Playbook` `/guidelines`, `Guide` `/guide` + active states for `/routine-checkup` and `/study/*`)
- [X] T005 Update `web/src/components/layout/site-footer.tsx` (`Checkup` `/`, `Feed` `/feed`, `Training Playbook` `/guidelines`, `Guide` `/guide`, `Methodology` `/methodology`, `#disclaimer`)
- [X] T006 Update `web/src/app/guide/page.tsx` launch links (`/feed` for `feed-modes`/`video-breakdowns`, `/` for `routine-checkup`)
- [X] T007 Update `web/src/app/study/[id]/page.tsx` back link (`href="/feed"`, `"Back to Creator Feed"`)

## Phase 4: Test Suites & Verification
- [X] T008 Update `web/tests/home-hero.test.ts`, `web/tests/top-nav.test.ts`, `web/tests/guide-and-footer.test.ts`
- [X] T009 Update Principle V 13-route assertions in `web/tests/ai-search.test.ts` and `web/tests/social.test.ts`
- [X] T010 Create `web/tests/home-pivot.test.ts`
- [X] T011 Run `npm --prefix web run typecheck` and `npm --prefix web test`
