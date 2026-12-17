# Phase 0 Research: Restore Home Page Hero UI

**Feature**: `014-restore-home-hero`  
**Date**: 2026-12-17  
**Spec**: [spec.md](./spec.md)

## Research Summary

Codebase inspection of `web/src/app/page.tsx`, `web/public/img/`, and `web/tests/ui-refactorization.test.ts` confirmed that no technical ambiguities remain. The optimized WebP hero backdrop (`/img/space.webp`) and smooth bottom-edge fade (`h-24 bg-gradient-to-b from-transparent to-canvas`) are already present in `web/src/app/page.tsx`; only the hero image accessible `alt` attribute, hero subtitle copy, and automated regression test coverage require updates.

---

## Decisions

### 1. Hero Backdrop Asset Format & Size Compliance

- **Decision**: Retain the existing `/img/space.webp` asset at `web/public/img/space.webp` (`144,920` bytes / ~141.5 KB) and update its `alt` attribute in `web/src/app/page.tsx` from `"SBL News pixel-art space backdrop"` to `"SBL News pixel-art space research backdrop"`.
- **Rationale**: Constitution v2.1.0 Principle III explicitly authorizes `/web/public/img/space.webp` (`<= 150 KB`, derived from `space.png`) on `/` only. The existing file is 144,920 bytes (under the 150 KB ceiling), avoids reintroducing a ~310 KB PNG, and satisfies FR-001 and SC-001 once the `alt` text is updated.
- **Alternatives considered**:
  - Restoring `/img/space.png` (~310 KB): Rejected because it violates Constitution Principle III's `<= 150 KB` WebP asset rule and increases page payload on Vercel Hobby.
  - Using `next/image` instead of `<img>`: Rejected to preserve exact `pixelated` CSS rendering and zero layout-shift parity with the existing full-bleed `object-cover` hero markup without unnecessary Next.js image optimization quota usage.

### 2. Bottom-Edge Transition & Theme Compatibility

- **Decision**: Preserve the existing `h-24 bg-gradient-to-b from-transparent to-canvas` bottom-edge fade element (`aria-hidden="true"`, `pointer-events-none`) in `web/src/app/page.tsx`, ensuring no solid stepped horizontal divider (`h-2 border-t-2 border-border bg-canvas`) is present.
- **Rationale**: `to-canvas` resolves dynamically to the active theme's `--color-canvas` token (`#070A12` in default Deep-Void Dark theme and `#F8FAFC` in opt-in `[data-theme="light"]` theme), ensuring seamless blending in both themes. Constitution v2.1.0 Principle III explicitly grants a sole narrow exception for `h-24 bg-gradient-to-b from-transparent to-canvas` on `/`, and `web/tests/ui-refactorization.test.ts` already whitelists `bg-gradient-` strictly on `app/page.tsx`.
- **Alternatives considered**:
  - Hard stepped border divider (`h-2 border-t-2 border-border bg-canvas`): Explicitly rejected by FR-002 and SC-002.
  - Hardcoded hex gradient (`to-[#070A12]`): Rejected because it breaks seamless transitions when a user switches to Light Mode (`[data-theme="light"]`, `#F8FAFC`).

### 3. Hero Tagline Restoration & Component Preservation

- **Decision**: Replace the subtitle copy in `web/src/app/page.tsx` from `"CURATED CREATOR EVIDENCE & TRAINING GUIDELINES"` to `"DAILY RESISTANCE-TRAINING RESEARCH"`, while keeping `export const revalidate = 3600;`, `BrandLogo`, `FilterBar` (`mode="search-only"`), `TopUsersRail`, `FeedClient`, and `FeedFilterProvider` untouched.
- **Rationale**: Directly fulfills FR-003, FR-004, and SC-001/SC-003 with a minimal, surgical diff in a single server component (`web/src/app/page.tsx`), guaranteeing zero regression to ISR caching, search/filter state, or Supabase query projections.
- **Alternatives considered**:
  - Extracting the hero into a new client component: Rejected because the hero is purely static markup around the existing `FilterBar` client island; keeping it in the Server Component (`page.tsx`) minimizes client JS and preserves ISR.

### 4. Verification & Regression Test Strategy

- **Decision**:
  1. Update the outdated `hero-lab.webp` comment in `web/tests/ui-refactorization.test.ts` to reference `space.webp`.
  2. Add deterministic Vitest unit/static-contract tests verifying `web/src/app/page.tsx` hero markup (asset path, exact `alt` text, exact subtitle copy, bottom fade class, absence of stepped divider, preserved ISR `revalidate = 3600`, preserved `BrandLogo`/`FilterBar`/`TopUsersRail`/`FeedClient`), `web/public/img/space.webp` file size `<= 150 KB`, and absence of `/img/space.webp` or `bg-gradient-to-b` on secondary routes.
  3. Run `npm run typecheck`, `npm run lint`, `npm test`, and Playwright MCP live browser verification on `/` across dark and light themes and desktop/mobile viewports per Constitution Principle VI.
- **Rationale**: Satisfies Constitution Principle VI (static checks, Vitest unit tests, and conditional Playwright MCP verification for `/web` UI changes) while locking in all 5 functional requirements against future regressions.
- **Alternatives considered**:
  - Manual visual check only: Rejected as insufficient under Constitution Principle VI's deterministic test and Playwright MCP gates.
