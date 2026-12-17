---

description: "Task list for Restore Home Page Hero UI"
---

# Tasks: Restore Home Page Hero UI

**Input**: Design documents from `/specs/014-restore-home-hero/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/home-hero-ui.md`, `quickstart.md`

**Tests**: Deterministic Vitest contract tests and Playwright MCP live browser verification are included per `plan.md` and Constitution Principle VI.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `US1`, `US2`)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm baseline asset compliance and test runner readiness before making edits.

- [X] T001 Verify `web/public/img/space.webp` exists and is `<= 150 KB` (`144,920` bytes) per Constitution Principle III

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented.

*No blocking foundational tasks required — this feature makes zero database, API, auth, or `/pipeline` changes.*

**Checkpoint**: Foundation ready — user story implementation can begin immediately.

---

## Phase 3: User Story 1 - Home Page Hero Visual Identity & Tagline (Priority: P1) 🎯 MVP

**Goal**: Restore the `/` hero accessible `alt` text (`"SBL News pixel-art space research backdrop"`) and subtitle (`"DAILY RESISTANCE-TRAINING RESEARCH"`) while preserving `/img/space.webp` and the `h-24 bg-gradient-to-b from-transparent to-canvas` bottom-edge fade.

**Independent Test**: Load `/` as an unauthenticated visitor and verify the hero `<img>` uses `/img/space.webp` with `alt="SBL News pixel-art space research backdrop"`, displays `"DAILY RESISTANCE-TRAINING RESEARCH"` below `"SBL NEWS"`, and fades smoothly into the canvas without a hard stepped divider.

### Tests for User Story 1

- [X] T002 [P] [US1] Update stale `hero-lab.webp` comment to `space.webp` in `web/tests/ui-refactorization.test.ts`
- [X] T003 [P] [US1] Create hero UI contract tests in `web/tests/home-hero.test.ts` verifying `/img/space.webp`, `alt="SBL News pixel-art space research backdrop"`, subtitle `"DAILY RESISTANCE-TRAINING RESEARCH"`, `h-24 bg-gradient-to-b from-transparent to-canvas`, absence of `h-2 border-t-2 border-border bg-canvas`, and zero `/img/space.webp` or `bg-gradient-b` usage on secondary routes

### Implementation for User Story 1

- [X] T004 [US1] Update hero `<img>` `alt` attribute to `"SBL News pixel-art space research backdrop"` and subtitle `<p>` copy to `"DAILY RESISTANCE-TRAINING RESEARCH"` in `web/src/app/page.tsx`

**Checkpoint**: User Story 1 is complete and testable independently via `web/tests/home-hero.test.ts` and `web/tests/ui-refactorization.test.ts`.

---

## Phase 4: User Story 2 - Preservation of Existing Home Page Feed & Discovery Features (Priority: P2)

**Goal**: Ensure `013-creator-video-guidelines` feed, filter, `BrandLogo`, `TopUsersRail`, and hourly ISR (`revalidate = 3600`) behavior remain intact with zero regressions.

**Independent Test**: Verify `web/src/app/page.tsx` exports `revalidate = 3600`, renders `BrandLogo`, `FilterBar`, `TopUsersRail`, `FeedClient`, and `FeedFilterProvider`, and passes all `/web` static and unit gates.

### Tests for User Story 2

- [X] T005 [US2] Add preservation assertions in `web/tests/home-hero.test.ts` verifying `export const revalidate = 3600;`, `BrandLogo`, `FilterBar`, `TopUsersRail`, `FeedClient`, and `FeedFilterProvider` remain present in `web/src/app/page.tsx`

### Verification for User Story 2

- [X] T006 [US2] Run `npm run typecheck`, `npm run lint`, and `npm test` in `web/` and confirm all checks pass with zero errors

**Checkpoint**: Both User Stories 1 and 2 are verified at the static analysis and unit-test level.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Live browser verification across themes and viewports per `quickstart.md` and Constitution Principle VI.

- [X] T007 Run Playwright MCP (`playwright`) verification against `http://localhost:3000/` in default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes at desktop (`1440x900`) and mobile (`390x844`) viewports, confirming `browser_snapshot`, `browser_take_screenshot`, interactive search/filter update, zero console errors (`browser_console_messages`), and HTTP `200` for `/img/space.webp` (`browser_network_requests`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately (`T001`).
- **Foundational (Phase 2)**: Empty — no blocking prerequisites.
- **User Story 1 (Phase 3)**: `T002` and `T003` can run in parallel; `T004` completes US1 implementation.
- **User Story 2 (Phase 4)**: `T005` depends on `T003`/`T004`; `T006` validates all `/web` static and unit gates.
- **Polish (Phase 5)**: `T007` depends on `T006` passing.

### Parallel Opportunities

- `T002` (`web/tests/ui-refactorization.test.ts`) and `T003` (`web/tests/home-hero.test.ts`) modify different files and can run in parallel.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete `T001` (asset check).
2. Complete `T002`–`T004` (US1 hero `alt` text, subtitle copy, and contract tests).
3. **STOP and VALIDATE**: Run `npm test` in `web/` to confirm US1 passes independently.

### Incremental Delivery

1. Complete US1 (`T002`–`T004`) → Hero visual identity & tagline restored.
2. Complete US2 (`T005`–`T006`) → Preservation & full `/web` static/unit suite verified.
3. Complete Polish (`T007`) → Live Playwright MCP dark/light & desktop/mobile verification.


---

## Phase 6: Convergence

- [X] T008 CRITICAL: Complete live browser verification of `http://localhost:3000/` using the Playwright MCP server (`playwright` tools: `browser_navigate`, `browser_resize`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`, and interactive search/filter input) across default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes at desktop (`1440x900`) and mobile (`390x844`) viewports, confirming HTTP `200` for `/img/space.webp` and zero console/network errors per Constitution VI (missing)
- [X] T009 Fix secondary-route gradient assertion in `web/tests/home-hero.test.ts` to assert `.not.toContain("bg-gradient-to-b")` instead of `"bg-gradient-b"` so it enforces the exact Tailwind class specified by the route isolation contract per FR-005 / contracts/home-hero-ui.md §4 (partial)
