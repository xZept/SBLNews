# Quickstart Validation Guide: Legacy Feature Cleanup (`019-legacy-cleanup`)

**Date**: 2026-12-27 | **Branch**: `019-legacy-cleanup`

This guide verifies every acceptance criterion for `019-legacy-cleanup` end-to-end across static checks, unit tests, and live browser inspection (Playwright MCP).

---

## Prerequisites

- Node.js 20+ and npm installed in `web/`
- `web/.env.local` configured with Supabase credentials for local live-browser checks
- Active workspace root: `c:\Users\allen\Documents\SBLNews`

---

## 1. Automated Static & Unit Verification (`/web`)

Run type checking, linting, and the full Vitest suite from `web/`:

```powershell
cd web
npm run typecheck
npm run lint
npm test
```

**Expected outcomes**:
- `tsc --noEmit` exits `0` with zero strict-mode errors.
- `next lint` exits `0` with zero warnings/errors.
- `vitest run` passes all existing and updated test suites, including:
  - `tests/filter-bar.test.ts` (2-layer Sort + Time Range controls, preserved `Trained Focus`, zero `Daily`/`Weekly`/`Top` tabs)
  - `tests/server-pagination.test.ts` (single-query `getFeedStudiesPage` across all 5 sorts & 6 time ranges, deterministic `hot` scoring, out-of-range page clamping)
  - `tests/validations.test.ts` (`FeedSortEnum`, `FeedTimeRangeEnum`, `parseFeedUrlParams` legacy `?tab=daily` fallback)
  - Admin review contract tests (zero `MONTHLY CAPTION CREDIT METER` markup or `fetchMonthlyCaptionCreditUsage` calls)

---

## 2. Live Browser Verification via Playwright MCP (Principle VI)

Start the local Next.js dev server from `web/`:

```powershell
cd web
npm run dev
```

Use Playwright MCP (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`, interactive clicks/selects) to verify:

### Scenario A — Main Feed (`/`) 2-Layer Sort & Time Range Controls (US2, US3)
1. Navigate to `http://localhost:3000/`.
2. Confirm the hero backdrop (`/img/space.webp`) and stacked `SBL NEWS` wordmark render cleanly and the sticky filter deck shows:
   - Sort selector (`Relevance`, `Hot`, `Top`, `New`, `Comment Count`), defaulting to `New`.
   - Time range selector (`Past Hour`, `Past 24 Hours`, `Past Week`, `Past Month`, `Past Year`, `All Time`), defaulting to `All Time`.
   - `Research Anchored` and `Trained Focus` toggles preserved.
   - Zero `Daily` / `Weekly` / `Top` tabs.
3. Switch Sort (`Top`, `Comment Count`, `Hot`, `Relevance`, `New`) and Time Range (`Past Week`, `Past Month`, `All Time`) and verify cards re-order deterministically with accurate counts and clean pagination (Page 1 → Page 2 → Page 1, zero duplicates).
4. Select a narrow window (e.g., `Past Hour`) if empty and confirm the empty state renders with a working `Reset filters` button.
5. Navigate to `http://localhost:3000/?tab=daily&trainedOnly=true&sort=bogus&t=century` and verify the page loads cleanly with zero errors, falling back to `New` + `All Time`.

### Scenario B — Hybrid Search (`/search`) Preserved Controls & Legacy Params (US3)
1. Navigate to `http://localhost:3000/search` and `http://localhost:3000/search?tab=daily&trainedOnly=true`.
2. Confirm `Trained Focus` toggle and `Trained Population` card badge remain intact and functional, and zero unhandled errors occur.

### Scenario C — Admin Review (`/admin/review`) Obsolete Meter Removal (US1)
1. As an unauthenticated / non-admin visitor, navigate to `http://localhost:3000/admin/review` and confirm existing redirect/access denial is preserved.
2. As an authenticated admin (when an admin session is available locally), navigate to `http://localhost:3000/admin/review` and confirm:
   - Zero `MONTHLY CAPTION CREDIT METER` section or monthly transcript credit copy.
   - `MANUAL CREATOR VIDEO SUBMISSION`, `CURATED CHANNELS`, `AI SEARCH CACHE`, `CONSENSUS DRIFT ALERTS`, and `PENDING CREATOR VIDEOS QUEUE` remain intact and interactive.

### Scenario D — Theme Fidelity & Clean Runtime Logs (FR-008, SC-004)
1. Capture `browser_take_screenshot` on `/` (and `/search`) in both default **Deep-Void Dark** (`#070A12`) and opt-in **Light** (`[data-theme="light"]`) themes.
2. Verify Neo-Brutalist Sky Blue token fidelity (zero purple/violet hues, crisp borders, readable contrast, compact HUD spacing).
3. Inspect `browser_console_messages` and `browser_network_requests` and confirm **0** console errors and **0** unexpected failed network requests.

---

## Reference Links

- Specification: [spec.md](./spec.md)
- Research Decisions: [research.md](./research.md)
- Data Model: [data-model.md](./data-model.md)
- Interface Contracts: [contracts/feed-and-admin-contracts.md](./contracts/feed-and-admin-contracts.md)
