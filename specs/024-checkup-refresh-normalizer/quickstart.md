# Quickstart Validation Guide: Checkup Formatting Normalization & Quick-Form Refresh

**Feature Branch**: `024-checkup-refresh-normalizer`  
**Date**: 2026-12-31

## Prerequisites

- Node.js 20+ and npm installed in `/web`
- No database migrations or new environment variables required

## 1. Automated Static & Unit Verification (`/web`)

Run from `web/`:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

**Expected Outcomes**:
- `tsc --noEmit` exits `0` with zero strict-mode errors.
- `next lint` exits `0` with zero ESLint warnings/errors.
- Vitest passes all suites, including:
  - `web/tests/routine-checkup.test.ts`:
    - Deterministic normalizer reduces messy fixture character count by >= 20% while preserving 100% of exercise names, sets/reps, weights, and RPE/RIR notations.
    - Normalizer is idempotent and clears whitespace/separator-only input to `""`.
    - Messy paste and pre-normalized paste produce identical `formatUserRoutineBlock` output and identical `normalizeRoutineCheckupCacheKey` hashes.
    - Messy paste > 1,400 raw chars that normalizes under 1,400 chars preserves late-week days in `<user_routine>`.
    - `assessWorkoutTextSafety` accepts `"forearm"`, `"forearms"`, and `"maintenance"` routines.
    - `RoutineCheckupRequestSchema` accepts all 3 hypertrophy goals, `daysPerWeek` `1..7`, `legs`, `arms`, `beginner`, and `intermediate`, and rejects legacy goals (`hypertrophy`, `strength`, `recomp`, `time-efficient`) and out-of-range frequencies (`0`, `8`, `9`).
    - `buildRoutineRetrievalQuery` and `formatUserRoutineBlock` emit descriptive labels (including `1 day / week (maintenance)`, `Arms (Biceps, Triceps & Forearms)` / `forearms`, and `Intermediate (3+ yrs. intelligent training)`).
  - `web/tests/filter-bar.test.ts` and `web/tests/study-badges.test.ts`:
    - Non-checkup `Intermediate+` / `Trained Population` terminology remains unchanged.
- `npm run build` succeeds cleanly.

## 2. Live Browser Verification via Playwright MCP (`/web`)

Start the local dev server in `web/`:

```powershell
npm run dev
```

Verify via Playwright MCP (`playwright`) against `http://localhost:3000` without firing unthrottled uncached LLM calls:

1. **Routine Checkup — Paste Tab (`/routine-checkup`)**:
   - Confirm `"Load sample Upper/Lower split"` is absent and **`Normalize formatting`** is present and disabled when empty.
   - Paste a messy multi-day split containing tabs, repeated spaces, decorative bullets (`•`), and `-----` separator lines.
   - Confirm **`Normalize formatting`** becomes enabled.
   - Click **`Normalize formatting`**: verify textarea compacts in place without altering exercise names/sets/reps, **`"Formatted"`** label appears, and button disables.
   - Type extra spaces into the textarea: verify **`"Formatted"`** clears and button re-enables.
2. **Routine Checkup — 3-Step Quick Form (`/routine-checkup`)**:
   - Switch to **3-Step Quick Form**.
   - Verify **Primary Goal** lists only `Maximalist Hypertrophy`, `Balanced Hypertrophy`, and `Minimalist Hypertrophy`.
   - Verify **Days / Week** lists `1 day / week (maintenance)` through `7 days / week`.
   - Verify **Priority Muscle** lists `Legs` and `Arms (Biceps, Triceps & Forearms)`.
   - Verify **Experience Level** lists `Beginner` and `Intermediate (3+ yrs. intelligent training)`.
3. **Cross-App Terminology Check (`/`, `/search`)**:
   - Visit `/` and `/search` and confirm study-cohort labels continue displaying `Intermediate+` (and `Trained Population` in Nerd Mode).
4. **Responsive & Theme Audit**:
   - Inspect `/routine-checkup` across mobile (`390x844`), tablet (`768x1024`), and desktop (`1440x900`) viewports in both Dark (`#070A12`) and Light (`[data-theme="light"]`) themes, plus Gym-Floor and Nerd modes.
   - Confirm zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`), clean contrast, and zero console/hydration errors.
