# Quickstart & Validation Guide: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Feature Branch**: `009-retro-rpg-gallery-ui`  
**Date**: 2026-11-30  
**Spec**: [spec.md](./spec.md) | **Contract**: [contracts/ui-gallery-contract.md](./contracts/ui-gallery-contract.md)

## Prerequisites

- Node.js 20+ and npm installed
- Python 3.11+ (optional, if running the hero WebP conversion utility or pipeline tests)
- Working directory: `web/` (`cd web`)

## 1. Install & Verify Static Gates

```bash
cd web
npm run typecheck
npm run lint
npm test
```

**Expected Outcome**:
- `tsc --noEmit` exits with `0` errors under TypeScript strict mode.
- `next lint` passes with zero warnings/errors.
- `vitest run` passes all existing and new unit test suites (including theme defaults, 12-per-page pagination clamping, pixel emblem tier resolution, and `/api/ai-search` guardrails).

## 2. Verify Hero Backdrop Asset Budget

Check that `/web/public/img/hero-lab.webp` exists and complies with the Constitution v1.4.0 `<= 150 KB` asset cap:

```powershell
Get-Item web/public/img/hero-lab.webp | Select-Object Name, Length
```

**Expected Outcome**:
- `hero-lab.webp` exists and `Length <= 153600` bytes (`150 KB`).

## 3. End-to-End Visual & Functional Verification Scenarios

Start the local development server:

```bash
cd web
npm run dev
```

1. **US1 — Home Hero Backdrop, Overlaid Search HUD & Paginated Deep-Void Feed (`/`)**:
   - Open `http://localhost:3000/` in a fresh incognito window.
   - Verify the page defaults to Deep-Void Dark Mode (`#070A12` canvas, `#0F172A` surface, `#38BDF8` accent).
   - Verify the pixel-art Research Lab backdrop (`/img/hero-lab.webp`) renders at the top of `/`, blends seamlessly into `#070A12` at its bottom edge, displays the stacked `SBL NEWS` pixel wordmark (`Silkscreen` font with `6px 6px 0px #000000` shadow), and frames the 3-tier Search & Filter HUD in a `2px solid #38BDF8` container in the lower-hero slot.
   - Scroll down and verify the Search & Filter HUD transitions cleanly to a sticky bar and study items render in a centered `max-w-4xl` (`896px`) reading column with `1px solid #1E293B` bottom dividers, zero bright white box outlines, left-anchored `56x56` flat-colored pixel emblem tiles + upvote buttons, and the `< PREV | PAGE X / Y | NEXT >` pagination bar (12 studies/page).
2. **US2 — Double-Framed "Ask AI" RPG Dialogue & Hybrid Search (`/search`)**:
   - Click `ASK AI` while logged out on `/` or `/search` and verify the Google/GitHub OAuth prompt renders inside a `2px solid #38BDF8` double-frame RPG dialog (`#0F172A` surface).
   - Visit `http://localhost:3000/search?q=hypertrophy` and verify `/search` opens with a compact `Silkscreen` `h1` header (no tall hero backdrop), borderless study items, and 12-per-page pagination.
3. **US3 — Guidelines & Methodology Gallery Restyle (`/guidelines`, `/methodology`)**:
   - Open `http://localhost:3000/guidelines` and verify compact `Silkscreen` `h1` (`TRAINING GUIDELINES`), 3 Core Evidence Hubs, and 4-column Indexed Training Variables topped by `112px–120px` flat-colored pixel emblem blocks without heavy `2px` white card borders.
   - Open `http://localhost:3000/methodology` and verify compact `Silkscreen` `h1` and `PILLAR 01`–`PILLAR 05` sections separated by `1px solid #1E293B` dividers with `32x32` colored pixel icon tiles and `#1E293B`-divided monospace tables.
4. **US4 — Study Detail, Profiles, Light Mode Toggle & Admin Review (`/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`)**:
   - Open any study detail page (`/study/[id]`) and verify the double-framed RPG header, stat grid, `#FED7AA` Limitations callout, subordinate creator video shelf, and nested discussion thread.
   - Toggle between `Dark` and `Light` themes via the top-right account menu or `/profile` and confirm immediate application, persistence, and WCAG AA contrast (`#0F172A` dark ink on all pastel semantic badges in both themes).
