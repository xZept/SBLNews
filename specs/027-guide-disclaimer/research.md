# Phase 0 Research: Guide Section and Creator Attribution Disclaimer

**Feature**: `027-guide-disclaimer`  
**Date**: 2026-12-31  
**Status**: Complete (all technical unknowns resolved)

## Research Decisions

### 1. Static Rendering Strategy for `/guide`
- **Decision**: Implement `web/src/app/guide/page.tsx` as a pure Server Component exporting `export const dynamic = "force-static"` and static `metadata`, with zero Supabase, database, `fetch()`, or AI imports.
- **Rationale**: Directly mirrors existing static informational routes (`web/src/app/methodology/page.tsx` and `web/src/app/architecture/page.tsx`) and satisfies Constitution Principle I (`$0/month` free-tier first, zero runtime DB/AI cost) and FR-001 / SC-003.
- **Alternatives considered**:
  - ISR with live creator counts from Supabase — rejected because `/status` already serves live telemetry, and querying the DB on `/guide` violates the spec assumption and Constitution Principle I's `force-static` mandate for `/guide`.
  - Client-side interactive onboarding tour / modal — explicitly out of scope per spec assumptions and adds unnecessary client JS.

### 2. Top Navigation 5-Link Budget (`TopNav`)
- **Decision**: Update `NAV_LINKS` in `web/src/components/layout/top-nav.tsx` to replace `{ href: "/methodology", label: "Methodology" }` with `{ href: "/guide", label: "Guide" }`, preserving the 5-link layout: `Feed` (`/`), `Playbook` (`/guidelines`), `Checkup` (`/routine-checkup`), `Saved` (`/profile?tab=saved`), and `Guide` (`/guide`). Keep `Methodology` linked in `SiteFooter` and cross-linked inside `/guide`.
- **Rationale**: Matches the clarified requirement (FR-003), shortens the 5th nav label from 11 characters (`Methodology`) to 5 characters (`Guide`)—which *reduces* horizontal crowding on tablet (`768px`) and mobile (`390px`)—and reuses the existing `pathname?.startsWith(target)` active-link logic for both desktop and mobile nav bars.
- **Alternatives considered**:
  - Keeping 6 links (`Methodology` + `Guide`) in `TopNav` — rejected during specification clarification to avoid nav crowding at `768px` and `390px`.

### 3. Global Footer Attribution Notice (`SiteFooter`)
- **Decision**: Update `web/src/components/layout/site-footer.tsx` to:
  1. Add a `Guide` link (`/guide`) to the footer navigation alongside `Training Playbook`, `Routine Checkup`, `Methodology`, `System Status`, and `For Recruiters / Architecture`.
  2. Add a concise, single-row non-affiliation notice bar below the primary footer row (separated by a hairline `border-t border-divider`) stating that SBL News is an independent aggregator not affiliated with or endorsed by featured creators, with a direct link to `/guide#disclaimer`.
- **Rationale**: Ensures 100% of public pages display the non-affiliation notice (FR-011, SC-002, Constitution Principle II) without cluttering the top bar or breaking the existing footer flex layout on mobile/desktop.
- **Alternatives considered**:
  - Inline notice crammed into the brand span on the left — rejected because it wraps awkwardly on `390px` mobile and competes visually with the brand tagline.

### 4. Sticky Header Clearance for `/guide#disclaimer`
- **Decision**: Apply `id="disclaimer"` with `scroll-mt-28 md:scroll-mt-20` on the Creator Attribution & Non-Affiliation Disclaimer `<section>` in `web/src/app/guide/page.tsx`.
- **Rationale**: `TopNav` is `sticky top-0 z-40`. On desktop (`md:` and up), the single-row header is ~56px tall (`scroll-mt-20` = `80px` leaves comfortable breathing room). On mobile (`< 768px`), `TopNav` renders the primary row plus the mobile navigation strip (~96px total), so `scroll-mt-28` (`112px`) guarantees the `#disclaimer` heading is never obscured when deep-linking or clicking the footer link.
- **Alternatives considered**:
  - Global `scroll-padding-top` on `html` — avoided to prevent unintended side effects on other pages' anchor jumps; scoped `scroll-mt-*` on `#disclaimer` is self-contained and predictable.

### 5. Creator Contact & Opt-Out Channel
- **Decision**: Link directly to the public repository Issues tracker (`https://github.com/xZept/SBLNews/issues`, confirmed from `git remote -v`) with `target="_blank" rel="noopener noreferrer"` and clear instructions for removal, opt-out, or attribution correction requests.
- **Rationale**: Confirmed in specification clarification (FR-010); avoids exposing a personal email address to scrapers and requires zero new environment variables.
- **Alternatives considered**:
  - Configurable `NEXT_PUBLIC_CONTACT_EMAIL` — rejected during clarification to avoid extra env config and email exposure.

### 6. Visual Design & Principle III Token Compliance
- **Decision**: Model `/guide` directly after `web/src/app/methodology/page.tsx`:
  - Centered `max-w-4xl` (`896px`) reading column on `#070A12` (Dark) / `#F8FAFC` (Light).
  - Compact `Silkscreen` (`font-pixel`) `h1` header paired with `BrandLogo` and `Badge` (`USER GUIDE`).
  - Clean `border-b border-divider` sections and subtle `bg-surface/30 border border-divider` cards—zero bright `2px` box-inside-a-box outlines, zero purple/violet/indigo hues, zero smooth CSS gradients, zero glassmorphism.
  - `PixelEmblemTile` (`size="methodology"`) for section emblems, `Space Grotesk` (`font-display font-bold`) for feature titles, `Inter` (`text-sm sm:text-base leading-relaxed max-w-[70ch]`) for plain-English prose, and `JetBrains Mono` (`font-mono`) for badges, labels, and action links.
  - Direct launch links styled with sharp Neo-Brutalist arcade controls (`rounded-sm border-[1.5px] border-accent-ink bg-accent text-accent-ink shadow-control active:translate-x-[2px] active:translate-y-[2px] active:shadow-none duration-75`) or secondary links for cross-links.
- **Rationale**: Enforces Constitution Principle III across both Deep-Void Dark and opt-in Light themes with zero new CSS tokens or dependencies.
- **Alternatives considered**:
  - Adding a hero banner to `/guide` — explicitly prohibited by Constitution Principle III (hero backdrop is allowed on `/` only).

### 7. Verification Strategy
- **Decision**:
  1. Update `web/tests/top-nav.test.ts` to assert the 5-link structure (`Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`) and active state when `pathname === "/guide"`.
  2. Add `web/tests/guide-and-footer.test.ts` using Vitest + `renderToStaticMarkup` and source-inspection guards (matching `web/tests/status-and-architecture.test.ts`) to verify `force-static`, zero DB/AI imports, all 6 active features & links, omission of disabled social features, cross-links to `/methodology` and `/architecture`, `#disclaimer` anchor & all 6 policy points + GitHub Issues link, and `SiteFooter` `Guide` + disclaimer notice links.
  3. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` inside `web/`.
  4. Execute Playwright MCP live-browser verification (Constitution Principle VI) against local `web` dev/production server across `390×844`, `768×1024`, and `1440×900` in both Dark and Light themes on `/`, `/guide`, `/guide#disclaimer`, and `/guidelines`.
- **Rationale**: Fully satisfies Constitution Principle VI and all 5 Success Criteria (SC-001 through SC-005).
