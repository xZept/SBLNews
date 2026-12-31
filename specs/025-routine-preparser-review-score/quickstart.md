# Quickstart Validation Guide: Routine Pre-Parser, Confirmation Step & Readiness Score

**Feature**: `025-routine-preparser-review-score`  
**Date**: 2026-12-31  
**References**: [spec.md](./spec.md) | [data-model.md](./data-model.md) | [contracts/preparser-and-api.md](./contracts/preparser-and-api.md)

## Prerequisites

- Node.js 20+ and npm installed in `/web`
- Dependencies installed (`cd web; npm ci`)
- For live Playwright MCP verification: local Next.js dev server running (`cd web; npm run dev`)

## 1. Automated Static & Unit Verification

Run all deterministic unit tests, type checks, lint, and production build from `web/`:

```powershell
cd c:\Users\allen\Documents\SBLNews\web
npm run typecheck
npm run lint
npm run test
npm run build
```

**Expected outcomes**:
- `tsc --noEmit` exits `0` with zero TypeScript errors.
- `npm run lint` exits `0` with zero ESLint errors.
- `vitest run` passes all existing tests plus new fixtures covering:
  - Strong app export (dates, weights, rest timers, multi-line `Set 1/2/3` aggregation)
  - Hevy app export (warmup stripping, `lbs`, RPE parentheses)
  - CSV and TSV spreadsheet rows (redundant header/weight/notes column removal)
  - Freeform plain-text notes (`3x8-10 @2 RIR`, `3 sets of 10`, `12 reps x 3`, duplicate exercises across days)
  - Unrecognized exercise fallback (`"Other / Unclassified"`)
  - Long `> 1,400`-char paste deterministic compaction (`<= 1,400` chars with `wasCompacted: true`)
  - Empty / non-workout / prompt-injection rejection (`0` quota consumed)
  - Explicit `RIR/RPE: unspecified` serialization when omitted
  - Deterministic `0–100` readiness score (`20` pts per variable) and cache-key equivalence across formats
- `npm run build` succeeds cleanly.

## 2. Live Browser Verification (Playwright MCP)

Verify against `http://localhost:3000/routine-checkup` across **390×844 (mobile)**, **768×1024 (tablet)**, and **1440×900 (desktop)** in both **Deep-Void Dark (`#070A12`)** and **Light (`[data-theme="light"]`)** themes, and in both **Gym-Floor Mode** and **Nerd Mode**:

1. **Clean-Data Disclaimer (US3)**:
   - Open `/routine-checkup` on the Paste tab.
   - Confirm the clean-data disclaimer is visible and explicitly lists Muscle/Exercise, Sets, Reps, RIR/RPE, and Weekly frequency.
2. **Invalid Paste Rejection (US1-AC5)**:
   - Paste `"This is a banana bread recipe with flour and sugar."` and click Parse & Review.
   - Confirm an inline error message appears, no confirmation step opens, and zero network request is sent to `/api/routine-checkup`.
3. **Messy Paste -> Confirmation Step -> Live Score Update (US1, US2, US4)**:
   - Paste a messy Strong/Hevy export missing RIR/RPE and containing an unrecognized exercise name (e.g., `"Zottman Unicorn Press"`).
   - Click Parse & Review; confirm the `"Confirm your parsed split"` view opens with **zero** `/api/routine-checkup` network request.
   - Confirm missing RIR/RPE and `"Other / Unclassified"` muscle group are visually flagged, and the Readiness Score is `< 100`.
   - Hover, keyboard-focus (`Tab`), and click/tap the `?` trigger next to the score; confirm the criteria tooltip opens within viewport bounds without clipping or horizontal overflow, displaying all five 20-point criteria.
   - Fix the flagged muscle group and add RIR/RPE inline; confirm the Readiness Score updates live to `100/100` and the top single-click **`Looks good — Run Checkup`** button appears.
4. **Back to Edit Paste Preservation (US2-AC4)**:
   - Click **`Back to edit paste`** and confirm the original raw pasted text is preserved intact with zero quota consumed.
5. **3-Step Quick Form Regression Check (FR-018)**:
   - Switch to `3-Step Quick Form` tab and confirm all existing goal, days/week, priority muscle, experience level, and notes controls remain unchanged.
6. **Console & Layout Audit**:
   - Confirm zero browser console errors, zero React hydration warnings, zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`), and strict Neo-Brutalist Sky Blue token compliance.
