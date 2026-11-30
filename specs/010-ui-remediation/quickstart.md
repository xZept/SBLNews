# Quickstart & Validation Guide: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation (`010-ui-remediation`)

**Date**: 2026-11-30  
**Branch**: `010-ui-remediation`  
**Spec**: [spec.md](./spec.md) | **Contract**: [contracts/ui-remediation-contract.md](./contracts/ui-remediation-contract.md)

## Prerequisites

- Node.js 20+ and npm installed
- Repository dependencies installed in `/web`:
  ```powershell
  cd web
  npm install
  ```
- Static assets present in `web/public/img/`:
  - `web/public/img/space.png` (`3840x2160` space hero backdrop)
  - `web/public/img/logo.png` (`512x512` pixel brand emblem)

---

## Automated Verification Commands

Run all three frontend quality gates from the `web/` directory (**SC-005**):

```powershell
cd web
npm run typecheck
npm run lint
npm test
```

Expected outcome:
- `tsc --noEmit` exits with code `0` (strict TypeScript pass).
- `eslint` exits with code `0` (zero lint errors).
- `vitest run` passes 100% of test suites, including `brand-logo.test.ts`, `filter-bar.test.ts`, `ui-refactorization.test.ts`, `pagination.test.ts`, `top-nav.test.ts`, and `social.test.ts`.

---

## Interactive Validation Scenarios

Start the local development server:

```powershell
cd web
npm run dev
```

Open `http://localhost:3000` and verify the following scenarios:

### Scenario 1: Full-Bleed Space Hero, Enlarged Brand Logo & Title-Adjacent Search (US1 / P1)
1. Load `http://localhost:3000` at desktop width (`1280px`–`1920px`) and mobile width (`375px`).
2. Confirm that the space hero backdrop (`/img/space.png`) spans `100%` of the viewport width edge-to-edge with `0px` horizontal scrollbar overflow and blends smoothly at its bottom edge into the `#070A12` dark canvas (**FR-001**, **FR-002**, **SC-001**).
3. Confirm that `<BrandLogo size="xl" />` (`64px`–`80px`) renders prominently in the hero focal area above the `SBL NEWS` pixel wordmark and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle (**FR-003**).
4. Confirm that the search bar (`#feed-search-q`, `SEARCH`, and `ASK AI` buttons) sits directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle inside the hero banner (**FR-004**, **SC-002**).
5. Select a study-design filter pill (e.g., `RCT`) and toggle `Trained Lifters Only` in the feed filter bar, then enter a query in the hero search bar and click `SEARCH` (or `ASK AI`). Confirm that `/search` receives `study_design=rct` and `trained_only=true` (and that logged-out visitors clicking `ASK AI` see the inline OAuth sign-in prompt directly below the hero search bar) (**FR-005**).

### Scenario 2: Wide Two-Column Desktop Layout with Left Top Users Leaderboard (US2 / P2)
1. View `http://localhost:3000` on a desktop viewport (`>= 1024px`, e.g., `1280px` or `1440px`).
2. Confirm that the main content area below the hero expands across the full website width (`max-w-[1440px]`) with balanced outer whitespace on both sides (**FR-006**).
3. Confirm that the **Top Users** leaderboard (`TopUsersRail`) is positioned in the left column (`260px`–`280px`) alongside the research feed (`FeedClient`) in the right column occupying **>= 70%** of the content width (**FR-007**, **SC-003**).
4. Resize the viewport below `1024px` (tablet/mobile) and confirm that `TopUsersRail` collapses cleanly into its compact collapsible top strip above the research feed without horizontal overflow (**FR-008**).

### Scenario 3: Preserved Secondary Routes, Filtering, Pagination & Theme Switching (US3 / P3)
1. On `/`, toggle `Daily`, `Weekly`, and `Top` timeframe tabs, study-design filter pills, and pagination controls (`< PREV`, `PAGE X / Y`, `NEXT >`) and confirm the study list and counts update accurately (**FR-009**).
2. Switch between Default Dark Mode and Opt-In Light Mode (`[data-theme="light"]`) and verify that the hero title, subtitle, search bar, Top Users card, and research feed remain legible and high-contrast (**US3 Acceptance Scenario 3**).
3. Visit `/guidelines`, `/methodology`, `/search`, and `/study/[id]` and verify that their compact headers and `max-w-6xl` / `max-w-4xl` reading column widths remain unchanged (**FR-010**, **SC-004**).
