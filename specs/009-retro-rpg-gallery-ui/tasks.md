---

description: "Task list for Wizardshock 16-Bit Retro-RPG Gallery UI Redesign"
---

# Tasks: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Input**: Design documents from `/specs/009-retro-rpg-gallery-ui/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/ui-gallery-contract.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure & Assets)

**Purpose**: Optimize the static pixel-art Research Lab hero backdrop to comply with the Constitution v1.4.0 `<= 150 KB` asset budget.

- [X] T001 Convert and optimize `web/public/img/hero-lab.jpg` into `web/public/img/hero-lab.webp` (`<= 150 KB`, crisp pixel-art preservation, `#070A12` bottom-edge compatibility)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core design tokens, Deep-Void Dark Mode default, pixel emblem/pagination primitives, and minimal top navigation required before ANY user story can be implemented.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 Update Tailwind v4 `@theme` and CSS custom properties in `web/src/app/globals.css` to make Deep-Void Dark Mode (`#070A12` canvas, `#0F172A` surface, `#1E293B` divider, `#F8FAFC` ink, `#CBD5E1` body, `#94A3B8` muted, `#38BDF8` accent, `#0F172A` accent-ink, `#38BDF8` focal border, `#020617` shadow) the `:root` default and `:root[data-theme="light"]` (`#F8FAFC` canvas, `#FFFFFF` surface, `#0F172A` ink/border, `#475569` muted) the opt-in override
- [X] T003 [P] Update `web/src/app/layout.tsx` pre-paint `<script>` and `<meta name="color-scheme">` to default to `"dark"` unless `localStorage.getItem("sbl_theme") === "light"`
- [X] T004 [P] Update `web/src/lib/theme.ts` (`clearStoredThemeAndResetToDefault` resetting to `"dark"`) and `web/src/components/layout/account-profile-provider.tsx` to default unauthenticated/signed-out theme state to `"dark"`
- [X] T005 [P] Expand `web/src/components/ui/pixel-icons.tsx` with `< 2 KB` inline `shape-rendering="crispEdges"` pixel SVGs (`Scroll`, `Flask`, `Barbell`, `Document`, `Lightning`, `Recovery`, `TerminalCrystal`, and 5 Methodology Pillar icons)
- [X] T006 [P] Create `web/src/components/ui/pixel-emblem-tile.tsx` supporting `"feed"` (`56x56`–`64x64`), `"guideline"` (`112px–120px` tall), and `"methodology"` (`32x32`) flat-colored pixel emblem tiles with `#0F172A` ink/border
- [X] T007 [P] Add deterministic study-tier-to-emblem mapping (`getStudyEmblemConfig`) in `web/src/lib/queries/study-badges.ts` (`#A7F3D0` Meta-Analysis scroll, `#BAE6FD` RCT flask, `#FDE68A` Trained barbell, `#E2E8F0` other document)
- [X] T008 [P] Create `web/src/lib/pagination.ts` (`FEED_PAGE_SIZE = 12`, `paginateItems`, `clampPageNumber`) and `web/src/components/ui/arcade-pagination.tsx` (`< PREV`, `PAGE X / Y`, `NEXT >` with `Silkscreen`/`JetBrains Mono` typography and arcade press states)
- [X] T009 [P] Update primitive components `web/src/components/ui/card.tsx`, `web/src/components/ui/button.tsx`, `web/src/components/ui/badge.tsx`, `web/src/components/ui/input.tsx`, and `web/src/components/ui/tabs.tsx` to enforce sharp `rounded-none`/`rounded-sm` corners, `1.5px solid #0F172A` pastel badges, and clean surface vs. focal `rpg-dialog-frame` variants
- [X] T010 Update `web/src/components/layout/top-nav.tsx` and `web/src/components/layout/account-bubble.tsx` for minimal Deep-Void navigation (`Feed`, `Guidelines`, `Methodology`, `32x32` square account/avatar control, and `Dark`/`Light` theme toggle)

**Checkpoint**: Foundation ready — user story implementation can now begin in parallel.

---

## Phase 3: User Story 1 - Home Hero Backdrop, Overlaid Search HUD & Paginated Deep-Void Feed (Priority: P1) 🎯 MVP

**Goal**: Deliver the `/` Research Lab hero backdrop (`/img/hero-lab.webp`), stacked `SBL NEWS` pixel wordmark, lower-hero 3-tier Search & Filter HUD (`2px solid #38BDF8`, sticky on scroll), borderless `max-w-4xl` Deep-Void study feed with `56x56` pixel emblem tiles, and 12-studies-per-page arcade pagination while preserving ISR (`revalidate = 3600`).

**Independent Test**: Load `/` as an unauthenticated visitor in default dark mode, verify the hero backdrop seamlessly meets `#070A12`, interact with `Daily | Weekly | Top` tabs, `Trained Lifters Only` toggle, 6 study-design pills, search input, upvote triggers, and `< PREV | PAGE X / Y | NEXT >` pagination, and confirm zero bright white card borders on feed items.

### Implementation for User Story 1

- [X] T011 [US1] Redesign `web/src/app/page.tsx` to render the static `/img/hero-lab.webp` Research Lab hero backdrop (zero parallax, `image-rendering: pixelated`, seamless `#070A12` bottom-edge blend), stacked `SBL NEWS` `Silkscreen` wordmark (`6px 6px 0px #000000` shadow), 1-line uppercase pixel subtitle, and centered `max-w-4xl` (`896px`) reading column while preserving `export const revalidate = 3600`
- [X] T012 [US1] Refactor `web/src/components/feed/filter-bar.tsx` into the lower-hero 3-tier Search & Filter HUD framed in `2px solid #38BDF8` (`bg-surface`, `shadow-card`) that transitions cleanly to `sticky` on scroll without horizontal overflow on `375px` mobile viewports
- [X] T013 [P] [US1] Refactor `web/src/components/feed/study-card.tsx` and `web/src/components/feed/upvote-button.tsx` into borderless Deep-Void rows (`border-b border-divider`, subtle `hover:bg-surface/60`, zero bright `2px` box outlines) with left-anchored `56x56` `PixelEmblemTile` + `UpvoteButton`, `JetBrains Mono` metrics, `Space Grotesk` (`700`) title, solid pastel + `Full-Text`/`Abstract-Only` badges, `Inter` 2-sentence takeaway (`65ch–70ch`), and flat rectangular arcade action buttons (`DISCUSSION (N)`, `PUBMED / DOI ↗`)
- [X] T014 [US1] Update `web/src/components/feed/feed-client.tsx` to paginate `filteredAndSorted` at 12 studies per page via `paginateItems` + `ArcadePagination`, reset to page `1` on filter/tab change, and render a borderless Deep-Void empty state with a single-click reset button when 0 studies match

**Checkpoint**: User Story 1 is fully functional and independently testable on `/`.

---

## Phase 4: User Story 2 - Double-Framed "Ask AI" RPG Dialogue & Hybrid Search Experience (Priority: P2)

**Goal**: Frame `"Ask AI"` (`AskAiOAuthPrompt` and `AiSynthesisPanel`) as a focal `2px solid #38BDF8` double-frame RPG dialogue box with a Sky Blue header strip, monospace quota readout, and `#BAE6FD` inline citations (`[1]`), and restyle `/search` with a compact `Silkscreen` `h1` header, `max-w-4xl` borderless results, and 12-per-page pagination.

**Independent Test**: Trigger `"Ask AI"` while logged out on `/` or `/search` (verify OAuth prompt inside double-frame RPG dialog) and while logged in (verify `#38BDF8` header strip, quota counter, clickable `[1]` citations, supporting study cards), and test `/search?q=...` with filters and `?page=2` / `?page=999` clamping.

### Implementation for User Story 2

- [X] T015 [P] [US2] Update `web/src/components/search/ask-ai-oauth-prompt.tsx` to render inside a `2px solid #38BDF8` double-frame RPG dialog (`#0F172A` surface) with `Silkscreen` header strip and Google/GitHub OAuth buttons
- [X] T016 [P] [US2] Update `web/src/components/search/ai-synthesis-panel.tsx` to render a `2px solid #38BDF8` double-frame RPG dialog with a `#38BDF8` header strip, `Silkscreen` title, monospace quota readout, `Inter` synthesis prose with clickable `#BAE6FD` inline citations (`[1]`), supporting study items, and grounded/cached status footer
- [X] T017 [P] [US2] Update `web/src/lib/validations/search.ts` (`HybridSearchSchema`) to support optional `page` parameter with graceful clamping and default `limit` of `48` for multi-page hybrid results
- [X] T018 [US2] Refactor `web/src/app/search/page.tsx` and `web/src/components/search/ai-search-workspace.tsx` to open with a compact `Silkscreen` `h1` header (no tall hero backdrop), center results in `max-w-4xl` using borderless `StudyCard` rows, and render `ArcadePagination` at 12 studies per page

**Checkpoint**: User Stories 1 AND 2 both work independently.

---

## Phase 5: User Story 3 - Wizardshock Gallery Restyle for Guidelines & Methodology (Priority: P3)

**Goal**: Restyle `/guidelines` into borderless Wizardshock-style gallery tiles topped by `112px–120px` flat-colored pixel emblem blocks, and restyle `/methodology` into spacious `PILLAR 01–05` sections separated by `1px solid #1E293B` dividers with `32x32` colored pixel icon tiles.

**Independent Test**: Visit `/guidelines` and `/methodology` in both Dark and Light themes, verifying compact `Silkscreen` `h1` headers, `112px–120px` pixel emblem blocks, `GRADE A/B/C` stamps, anchor citations, changelog, and `PILLAR 01–05` sections with `32x32` pixel tiles and `#1E293B`-divided monospace tables.

### Implementation for User Story 3

- [X] T019 [P] [US3] Refactor `web/src/app/guidelines/page.tsx`, `web/src/components/guidelines/hub-grid.tsx`, and `web/src/components/guidelines/variable-directory.tsx` to open with a compact `Silkscreen` `TRAINING GUIDELINES` `h1` header and render the 3 Core Evidence Hubs and 4-column Indexed Training Variables as borderless gallery tiles topped by `112px–120px` flat-colored `PixelEmblemTile` blocks, `GRADE A/B/C` stamps, anchor citations, and changelog while preserving `export const revalidate = 3600`
- [X] T020 [P] [US3] Refactor `web/src/app/methodology/page.tsx` to open with a compact `Silkscreen` `h1` header inside `max-w-4xl` and render `PILLAR 01`–`PILLAR 05` as spacious sections separated by `1px solid` `border-divider` dividers, each paired with a `32x32` colored `PixelEmblemTile` and `#1E293B`-divided monospace scoring tables

**Checkpoint**: User Stories 1, 2, AND 3 all work independently.

---

## Phase 6: User Story 4 - Deep-Void Restyle for Study Detail, Profiles, Light Mode Toggle & Admin Review (Priority: P4)

**Goal**: Apply the low-clutter Deep-Void aesthetic across `/study/[id]`, `/profile`, `/profile/[id]`, and `/admin/review`, reserving double-frame RPG borders for the Study Detail header, Profile character cards, `#FED7AA` Limitations callout, and `CONSENSUS DRIFT` alerts.

**Independent Test**: Navigate to `/study/[id]`, `/profile`, `/profile/[id]`, and `/admin/review` (as admin) in both Dark and Light themes, verifying all interactive controls (upvotes, nested discussions, profile editing, avatar upload, Dark/Light toggle, study approval, drift alert resolution) work with WCAG AA contrast.

### Implementation for User Story 4

- [X] T021 [P] [US4] Refactor `web/src/app/study/[id]/page.tsx` and `web/src/components/study/metadata-breakdown.tsx` to use `max-w-4xl` layout, double-framed Study Detail header with RPG stat grid, `Full-Text`/`Abstract-Only` badge, `#FED7AA` Limitations callout, subordinate creator video shelf, and nested discussion thread
- [X] T022 [P] [US4] Refactor `web/src/app/profile/page.tsx`, `web/src/app/profile/[id]/page.tsx`, `web/src/components/profile/profile-settings-form.tsx`, and `web/src/components/profile/profile-activity-lists.tsx` to use compact `Silkscreen` `h1` headers, double-frame RPG character sheet cards, Dark/Light theme toggle, and borderless activity history lists
- [X] T023 [P] [US4] Refactor `web/src/app/admin/review/page.tsx`, `web/src/components/admin/consensus-drift-card.tsx`, and `web/src/components/admin/pending-studies-table.tsx` to use compact `Silkscreen` `h1` header, double-frame RPG `CONSENSUS DRIFT` diff alert cards, and clean borderless Deep-Void pending study rows

**Checkpoint**: All 4 user stories (all 8 approved routes) are complete and independently functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Automated unit tests for new deterministic logic and full static/runtime verification across `/web`.

- [X] T024 [P] Add unit tests in `web/src/lib/__tests__/pagination.test.ts` covering `FEED_PAGE_SIZE = 12`, `paginateItems`, and out-of-bounds page clamping (`0`, negative, non-numeric, `> totalPages`)
- [X] T025 [P] Add unit tests in `web/src/lib/__tests__/study-badges.test.ts` (or extend existing test file) verifying deterministic `getStudyEmblemConfig` tier-to-color/icon mapping
- [X] T026 Run `npm run typecheck`, `npm run lint`, and `npm test` in `web/` and verify `web/public/img/hero-lab.webp` is `<= 150 KB` per `specs/009-retro-rpg-gallery-ui/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup (`T001`) — BLOCKS all user stories.
- **User Stories (Phases 3–6)**: All depend on Foundational (Phase 2) completion.
  - Can proceed in parallel if staffed, or sequentially in priority order (`US1` -> `US2` -> `US3` -> `US4`).
- **Polish (Phase 7)**: Depends on all desired user stories being complete.

### Parallel Opportunities

- Within **Phase 2**: `T003`, `T004`, `T005`, `T006`, `T007`, `T008`, `T009` touch separate files and can run in parallel after `T002`.
- Within **Phase 3 (US1)**: `T013` can run in parallel with `T011`/`T012`.
- Within **Phase 4 (US2)**: `T015`, `T016`, `T017` can run in parallel before `T018`.
- Within **Phase 5 (US3)**: `T019` and `T020` can run in parallel.
- Within **Phase 6 (US4)**: `T021`, `T022`, and `T023` can run in parallel.
- Within **Phase 7**: `T024` and `T025` can run in parallel before `T026`.

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (`T001` — `hero-lab.webp` `<= 150 KB`).
2. Complete Phase 2: Foundational (`T002`–`T010` — Deep-Void tokens, pixel tiles, pagination, nav).
3. Complete Phase 3: User Story 1 (`T011`–`T014` — `/` hero, Search HUD, borderless feed, 12/page pagination).
4. **STOP and VALIDATE**: Test `/` independently in Dark and Light modes.
5. Proceed incrementally with US2 (`/search` & `"Ask AI"`), US3 (`/guidelines` & `/methodology`), and US4 (`/study/[id]`, `/profile`, `/admin/review`), finishing with Phase 7 verification.
