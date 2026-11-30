# Decision: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

- **Slug**: ui-remediation
- **Decided**: 2026-11-30T19:40:19+08:00
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Verified directly in `web/src/app/page.tsx` and `web/src/app/layout.tsx`: the hero backdrop is boxed to `max-w-5xl`, the logo is small (`32x32` in `TopNav` only), the search row sits at the bottom of `FilterBar` below two filter rows, and `TopUsersRail` (`260px` wide) is stacked beneath the entire feed inside a cramped `max-w-4xl` wrapper. |
| Evidence strength | strong | Grounded in direct source inspection (`page.tsx`, `layout.tsx`, `filter-bar.tsx`, `top-users-rail.tsx`, `brand-logo.tsx`), git history (`7fc9da8340836e55565edb0e346455e234c9fb31`), asset measurements (`web/public/img/space.png` `3840x2160`), and existing test suites. |
| Value vs. inaction | strong | Remediates an active layout regression on the primary landing page (`/`), restores above-the-fold visibility for both the search bar and the Top Users Aura leaderboard, and utilizes the owner-provided `space.png` backdrop across the full viewport width. |
| Feasibility / appetite | strong | Option A has a `small` appetite confined to `/web` presentation and layout components plus unit test updates, requiring zero database, API, or ingestion changes. |
| Strategic fit | strong | Aligns with Constitution Principle I ($0/month free-tier, ISR preserved on `/`), Principle III (Wizardshock-inspired 16-Bit Retro-RPG Gallery aesthetic on Deep-Void `#070A12` canvas), and Principle V (8-route scope discipline). |
| Risk posture | strong | Key risks—filter/search query parameter synchronization, global `<main>` width coupling with secondary routes, `space.png` asset optimization/Constitution sync, and `brand-logo.test.ts` / `filter-bar.test.ts` assertions—are all identified upfront and straightforward to mitigate in specification and planning. |

## Verdict & Rationale

**Verdict: `go` (Option A — Full-Bleed Space Hero Banner with Title-Adjacent Search & Wide Two-Column Layout).**
Every scorecard criterion rates `strong`, and the project owner explicitly confirmed proceeding with Option A. The problem is directly observable in the current working tree, the scope is well-bounded within `/web`, and Option A cleanly addresses all five layout requirements (full-screen-width `space.png` hero backdrop, larger brand logo, search bar positioned directly below the title and subtitle, left-hand Top Users card beside a majority-width research feed, and full website width with balanced outer whitespace) without disturbing study-card contents, ISR caching, or backend contracts.

## If needs-clarification

- **Blocking questions**: None (`go` verdict reached).
- **Revisit stage**: N/A

## If go — Handoff to `/speckit-specify`

- **Problem**: On desktop and wide viewports, the `/` landing page constrains the hero backdrop inside a narrow container instead of spanning the full screen width with `web/public/img/space.png`, lacks prominent brand logo sizing and immediate search placement below the title and subtitle, and orphans the `260px` Top Users card beneath the entire study feed inside a cramped `max-w-4xl` column instead of placing it on the left beside a majority-width research feed across the full website width.
- **Chosen approach**: **Option A — Full-Bleed Space Hero Banner with Title-Adjacent Search & Wide Two-Column Layout**:
  1. Render `web/public/img/space.png` as a full-screen-width (`100vw` / edge-to-edge) hero backdrop on `/` that blends cleanly into the `#070A12` deep-void canvas at its bottom edge.
  2. Enlarge the brand logo (`BrandLogo` / `/img/logo.png`) in the header/hero focal area so brand identity is prominent.
  3. Position the search bar (`#feed-search-q` input + `SEARCH` and `ASK AI` buttons, preserving active study-design and `Trained Lifters Only` query serialization and logged-out OAuth prompt behavior) directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle.
  4. Expand the `/` main content container to span the full website width with balanced outer whitespace (e.g., wide max-width container with comfortable horizontal padding), placing the Top Users card (`TopUsersRail`) in a left column (`260px`–`300px` on desktop `lg+`, collapsible strip on `< lg`) and the research feed (`FeedClient`, including filter controls and 12-per-page paginated study items) on the right taking the majority (`>= 70%`) of the width.
- **In scope / out of scope**:
  - **In scope**: `/` hero backdrop (`web/public/img/space.png` full-bleed width), enlarged `BrandLogo` display, positioning the search bar below the title and subtitle, restoring and widening the two-column desktop layout (`TopUsersRail` left + `FeedClient` right across the full website width with ample whitespace), keeping secondary route widths intact, and updating corresponding `/web` unit tests and Constitution/spec references if needed.
  - **Out of scope**: Database schema/RPC changes, `/api/ai-search` backend logic, ISR revalidation changes, internal study-card content redesign, secondary page redesigns, or new external dependencies.
- **Success metrics**:
  - Hero backdrop using `space.png` spans `100%` of the viewport width on `/` without horizontal scrollbar overflow.
  - Enlarged brand logo and search bar (`SEARCH` / `ASK AI`) render directly below the title and subtitle in the upper/hero region.
  - On desktop (`lg+`), `TopUsersRail` sits on the left beside `FeedClient`, with `FeedClient` occupying the majority (`>= 70%`) of the main content width and balanced outer whitespace across the website width.
  - `100%` of `/web` TypeScript typechecks (`tsc --noEmit`), lint checks, and unit tests pass with zero functional regressions.
- **Carried-forward open questions**:
  - Confirm exact logo placement and pixel dimensions (e.g., larger logo in `TopNav`, prominent emblem inside the hero above/beside `SBL NEWS`, or both).
  - Confirm whether the standalone search bar sits inside the hero directly below the title/subtitle while the timeframe tabs and study-design pills remain at the top of the research feed column, or whether the entire `FilterBar` sits below the title/subtitle with the search row moved to the top of `FilterBar`.
  - Confirm whether `web/public/img/space.png` should be served directly as `/img/space.png` or also accompanied by an optimized WebP asset, and whether `.specify/memory/constitution.md` Principle III should be amended to reference `space.png` and the wider two-column `/` layout container.
