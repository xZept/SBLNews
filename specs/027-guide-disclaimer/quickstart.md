# Quickstart Validation Guide: Guide Section & Creator Attribution Disclaimer

**Feature**: `027-guide-disclaimer`  
**References**: [data-model.md](./data-model.md) · [ui-routes-and-navigation.md](./contracts/ui-routes-and-navigation.md)

## Prerequisites

- Node.js 20+ and npm dependencies installed in `web/` (`npm install` if needed).
- No database migration, Supabase connection, or LLM API key is required to validate `/guide`.

## 1. Automated Static, Unit & Build Checks

Run from the `web/` directory:

```powershell
cd web
npm run typecheck
npm run lint
npm test
npm run build
```

**Expected outcomes**:
- `tsc --noEmit` exits `0` with zero TypeScript errors.
- `next lint` exits `0` with zero ESLint warnings/errors.
- `vitest run` passes 100%, including updated `tests/top-nav.test.ts` and new `tests/guide-and-footer.test.ts`.
- `next build` succeeds and reports `/guide` as static (`○ Static`).

## 2. Live Browser Validation (Playwright MCP)

Start the local web server from `web/`:

```powershell
npm run dev
```

Verify the following end-to-end scenarios using Playwright MCP (`playwright`) across **`390×844` (mobile)**, **`768×1024` (tablet)**, and **`1440×900` (desktop)** in both **Deep-Void Dark Mode (default)** and **Light Mode (`[data-theme="light"]`)**:

1. **Top Navigation & Active State**:
   - Visit `/`. Confirm `TopNav` shows `Feed`, `Playbook`, `Checkup`, `Saved`, `Guide` (and omits `Methodology`).
   - Click `Guide` → lands on `/guide` with `Guide` highlighted in the active Sky Blue state (`bg-accent`).
2. **Plain-English Feature Walkthroughs (SC-001)**:
   - On `/guide`, confirm all 6 active capabilities appear with plain-English explanations, practical "when to use it" guidance, and working 1-click launch links (`/`, `/search`, `/guidelines`, `/routine-checkup`, `/profile?tab=saved`).
   - Confirm disabled social features (`Friends`, `Direct Messages`, `Leaderboard`, `Aura`) are NOT listed as active features.
   - Confirm cross-links to `/methodology` and `/architecture` are present and reachable.
3. **Global Footer Notice & `#disclaimer` Deep-Link (SC-002)**:
   - On `/` and `/guidelines`, scroll to `SiteFooter` and confirm the `Guide` link and concise one-line non-affiliation notice linking to `/guide#disclaimer` are visible.
   - Click the disclaimer link → lands at `/guide#disclaimer` with the **Creator Attribution & Non-Affiliation Disclaimer** heading clearly visible below the sticky `TopNav` (zero header overlap).
   - Confirm all 6 policy points and the GitHub Issues link (`https://github.com/xZept/SBLNews/issues`) are rendered.
4. **Layout, Theme & Console Integrity (SC-004)**:
   - Verify `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) at `390×844`, `768×1024`, and `1440×900` in both Dark and Light themes.
   - Verify zero browser console errors, zero hydration mismatches, and zero failed network requests triggered by `/guide`.
