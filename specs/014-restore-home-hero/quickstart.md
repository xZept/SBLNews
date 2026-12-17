# Quickstart Validation Guide: Restore Home Page Hero UI

**Feature**: `014-restore-home-hero`  
**Spec**: [spec.md](./spec.md) | **Contract**: [contracts/home-hero-ui.md](./contracts/home-hero-ui.md)

## Prerequisites

- Node.js & npm installed
- Dependencies installed in `web/` (`npm install` already run)
- Local environment configured in `web/.env.local` (for live browser verification against `/`)
- Playwright MCP server (`playwright`) available for UI verification

## 1. Automated Static & Unit Verification (`/web`)

Run from `c:\Users\allen\Documents\SBLNews\web`:

```powershell
npm run typecheck
npm run lint
npm test
```

**Expected Outcomes**:
- `tsc --noEmit` exits `0` with zero TypeScript errors.
- `next lint` exits `0` with zero ESLint errors or warnings.
- `vitest run` exits `0`, including:
  - `web/tests/ui-refactorization.test.ts` confirming zero prohibited styles across `web/src` (with `bg-gradient-` permitted exclusively on `app/page.tsx` for the `space.webp` bottom fade).
  - Home hero contract tests confirming `/img/space.webp` (`<= 150 KB`), `alt="SBL News pixel-art space research backdrop"`, subtitle `"DAILY RESISTANCE-TRAINING RESEARCH"`, bottom fade `h-24 bg-gradient-to-b from-transparent to-canvas`, absence of stepped divider, preserved `revalidate = 3600`, preserved `BrandLogo`/`FilterBar`/`TopUsersRail`/`FeedClient`, and zero hero backdrop leakage on secondary routes.

## 2. Live Browser Verification via Playwright MCP (`/web`)

Start the local dev server in `web/`:

```powershell
npm run dev
```

Then run the following Playwright MCP verification checks against `http://localhost:3000/`:

1. **Desktop Default Deep-Void Dark Theme (`1440x900`)**:
   - Navigate to `http://localhost:3000/` (`browser_navigate`).
   - Inspect DOM/accessibility tree (`browser_snapshot`) to confirm:
     - Hero `<img>` renders `/img/space.webp` with accessible name `"SBL News pixel-art space research backdrop"`.
     - Heading `"SBL NEWS"` and subtitle `"DAILY RESISTANCE-TRAINING RESEARCH"` appear above the search bar.
     - `BrandLogo`, `FilterBar`, `TopUsersRail`, and `FeedClient` are all present and interactive.
   - Capture screenshot (`browser_take_screenshot`) verifying the pixel-art space backdrop fades smoothly into `#070A12` with zero hard stepped divider and zero purple/blurry styling.
   - Interact with the hero search/filter bar (enter a search term or toggle a filter) and verify the feed updates cleanly without layout breakage.

2. **Opt-In Light Theme (`[data-theme="light"]`)**:
   - Toggle theme to Light mode (or evaluate `document.documentElement.setAttribute("data-theme", "light")`).
   - Capture screenshot (`browser_take_screenshot`) confirming the bottom fade blends smoothly into `#F8FAFC` and the hero title/subtitle remain high-contrast over the backdrop.

3. **Mobile Viewport (`390x844`)**:
   - Resize viewport to `390x844` (`browser_resize`).
   - Capture screenshot (`browser_take_screenshot`) confirming full-bleed hero coverage, centered legible tagline/search bar, and zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).

4. **Console & Network Health**:
   - Check `browser_console_messages` for zero unexpected runtime/hydration errors.
   - Check `browser_network_requests` to confirm `/img/space.webp` returns HTTP `200` and no `404` requests occur for `/img/hero-lab.webp` or `/img/space.png`.
