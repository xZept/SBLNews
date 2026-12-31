---

description: "Task list for Guide Section and Creator Attribution Disclaimer"
---

# Tasks: Guide Section and Creator Attribution Disclaimer

**Input**: Design documents from `/specs/027-guide-disclaimer/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ui-routes-and-navigation.md`, `quickstart.md`

**Tests**: Included because FR-012 and SC-005 require updated `TopNav` navigation tests, new `/guide` + `SiteFooter` contract tests, and Constitution Principle VI requires automated static/unit gates plus Playwright MCP multi-viewport / dual-theme verification for `/web` UI changes.

**Organization**: Tasks are grouped by user story (`US1`, `US2`, `US3`) to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`)
- All descriptions include exact project-relative file paths

## Path Conventions

- Web application workspace: `web/src/` and `web/tests/`
- Zero `/pipeline` or `/supabase` changes required

---

## Phase 1: Setup & Pre-Flight

**Purpose**: Verify baseline workspace readiness (zero new packages, migrations, or env vars needed).

- [X] T001 Confirm existing `web/` layout and test baseline before editing (`web/src/app/guide/page.tsx` does not yet exist; `web/src/components/layout/top-nav.tsx` and `web/src/components/layout/site-footer.tsx` match contracts).

---

## Phase 2: User Story 1 — Learn How to Use SBL News in Plain English (Priority: P1) 🎯 MVP

**Goal**: Provide a static, plain-English `/guide` page covering all 6 active core capabilities with direct launch links, cross-links to `/methodology` and `/architecture`, and active-feature-only gating (omitting disabled social features).

**Independent Test**: Load `/guide` directly; verify `force-static` rendering, zero DB/AI imports, compact `Silkscreen` `h1` header, all 6 active features with plain-English explanations, practical use cases, and 1-click launch links, cross-links to `/methodology` and `/architecture`, and zero disabled social features presented as active.

- [X] T002 [US1] Create static `/guide` page (`export const dynamic = "force-static"`, static `metadata`, compact `Silkscreen` `h1` header, `max-w-4xl` reading column, `PixelEmblemTile`, `Badge`, zero DB/AI/fetch imports) with all 6 `GuideFeatureEntry` walkthroughs (`feed-modes` → `/`, `ask-ai` → `/search` with starter-chip and free-cached/quota note, `playbook` → `/guidelines`, `routine-checkup` → `/routine-checkup`, `video-breakdowns` → `/` explaining `?t=` timestamp jumps, `saved-library` → `/profile?tab=saved` noting guest vs. signed-in sync), active-feature-only omission of disabled social features (`Friends`, `Direct Messages`, `Leaderboard`, `Aura`), and cross-links to `/methodology` and `/architecture` in `web/src/app/guide/page.tsx`.
- [X] T003 [P] [US1] Replace `{ href: "/methodology", label: "Methodology" }` with `{ href: "/guide", label: "Guide" }` in `NAV_LINKS` (keeping the 5-link structure `Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`) in `web/src/components/layout/top-nav.tsx`.
- [X] T004 [US1] Update `TopNav` navigation link assertions from `Methodology` to `Guide` (verifying both desktop and mobile nav bars render `Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`, omit `/search`, and highlight `Guide` as active when `pathname` starts with `/guide`) in `web/tests/top-nav.test.ts`.

**Checkpoint**: User Story 1 is functional and independently testable at `/guide` and via `TopNav`.

---

## Phase 3: User Story 2 — Verify Creator Attribution & Non-Affiliation Globally and in Detail (Priority: P1)

**Goal**: Surface a concise one-line non-affiliation notice in `SiteFooter` on every public page linking directly to a prominent, sticky-header-safe **Creator Attribution & Non-Affiliation Disclaimer** section at `/guide#disclaimer`.

**Independent Test**: Check `SiteFooter` on `/` and `/guidelines` for the `Guide` link and one-line non-affiliation notice; click it to land on `/guide#disclaimer` and confirm all 6 required policy statements (a–f) and the GitHub Issues opt-out link are displayed with zero sticky-header overlap.

- [X] T005 [US2] Add the prominent `<section id="disclaimer" className="scroll-mt-28 md:scroll-mt-20 ...">` **Creator Attribution & Non-Affiliation Disclaimer** section with all 6 `DisclaimerPolicyPoint` statements (`independent`, `non-affiliated`, `zero-ownership`, `youtube-direct`, `no-transcripts`, `opt-out`) and the outbound GitHub Issues contact link (`https://github.com/xZept/SBLNews/issues`, `target="_blank" rel="noopener noreferrer"`) in `web/src/app/guide/page.tsx`.
- [X] T006 [P] [US2] Add `Guide` (`/guide`) to the footer navigation links and add a concise one-line global non-affiliation notice below the primary footer row (hairline `border-t border-divider`) linking directly to `/guide#disclaimer` in `web/src/components/layout/site-footer.tsx`.
- [X] T007 [US2] Add Vitest unit tests verifying `/guide` exports `dynamic = "force-static"`, contains zero DB/AI/Supabase/`fetch(` imports, renders all 6 active features and launch links, omits disabled social features, cross-links `/methodology` and `/architecture`, renders `#disclaimer` with all 6 required policy statements + `https://github.com/xZept/SBLNews/issues`, and verifies `SiteFooter` renders both `/guide` and `/guide#disclaimer` links in `web/tests/guide-and-footer.test.ts`.

**Checkpoint**: User Stories 1 and 2 are both complete and independently testable.

---

## Phase 4: User Story 3 — Navigate Cleanly Across Viewports and Themes & Final Verification (Priority: P2)

**Goal**: Prove automated type/lint/test/build health and live-browser visual, theme, anchor-scroll, and responsive compliance across mobile, tablet, and desktop viewports.

**Independent Test**: All automated checks in `web/` pass with exit code `0`, and Playwright MCP inspection confirms zero horizontal overflow, zero console/hydration errors, zero sticky-header overlap at `/guide#disclaimer`, and clean Dark & Light theme rendering across `390×844`, `768×1024`, and `1440×900`.

- [X] T008 [US3] Run automated verification gates in `web/`: `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` (confirming `/guide` builds as `○ Static`).
- [X] T009 [US3] Verify `/`, `/guide`, `/guide#disclaimer`, and `/guidelines` via Playwright MCP (`playwright`) across `390×844` (mobile), `768×1024` (tablet), and `1440×900` (desktop) in both Deep-Void Dark Mode (default) and Light Mode (`[data-theme="light"]`), confirming active `Guide` nav state, zero horizontal overflow (`scrollWidth <= innerWidth`), zero sticky-header overlap on `#disclaimer`, and zero console/hydration/network errors.

**Checkpoint**: All user stories, automated gates, and live-browser checks pass.

---

## Dependencies & Execution Order

### Phase Dependencies
- **Setup (Phase 1)**: Starts immediately.
- **User Story 1 (Phase 2 — P1)**: Depends on Phase 1. `T002` and `T003` can run in parallel (different files); `T004` depends on `T003`.
- **User Story 2 (Phase 3 — P1)**: `T005` edits `web/src/app/guide/page.tsx` (after `T002`). `T006` (`site-footer.tsx`) can run in parallel with `T005` and `T002`/`T003`. `T007` depends on `T005` and `T006`.
- **User Story 3 (Phase 4 — P2)**: `T008` depends on `T004` and `T007`. `T009` depends on `T008`.

### Parallel Opportunities
- `T002` (`web/src/app/guide/page.tsx`), `T003` (`web/src/components/layout/top-nav.tsx`), and `T006` (`web/src/components/layout/site-footer.tsx`) touch distinct files and can be implemented in parallel.
- `T004` (`web/tests/top-nav.test.ts`) and `T007` (`web/tests/guide-and-footer.test.ts`) can run in parallel once their target components are updated.

### Implementation Strategy (MVP First)
1. Implement `T002` + `T005` (`web/src/app/guide/page.tsx`), `T003` (`top-nav.tsx`), and `T006` (`site-footer.tsx`) together in one clean pass.
2. Update/add tests (`T004`, `T007`).
3. Run automated checks (`T008`) and Playwright MCP live-browser verification (`T009`).


---

## Phase 5: Convergence

- [X] T010 Refine `#disclaimer` policy statements (`independent` and `youtube-direct`) in `web/src/app/guide/page.tsx` (and matching assertions in `web/tests/guide-and-footer.test.ts`) to explicitly state that SBL News is an independent aggregator and index, embeds official YouTube players, and links directly to YouTube so views and watch credit go directly to creators per FR-009 / US2/AC3 / Constitution II (partial)
- [X] T011 Re-verify `/guide#disclaimer` mobile (`390×844`) sticky-header clearance (`scroll-mt-36`) via Playwright MCP after updating `#disclaimer` copy and re-running `web/` unit tests and build per SC-004 / Constitution VI (partial)
