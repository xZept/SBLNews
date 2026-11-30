# Concept: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

- **Slug**: ui-remediation
- **Created**: 2026-11-30T19:38:08+08:00
- **Recommended option**: Option A — Full-Bleed Space Hero Banner with Title-Adjacent Search & Wide Two-Column Layout

## Options

### Option A — Full-Bleed Space Hero Banner with Title-Adjacent Search & Wide Two-Column Layout
- **Sketch**: On `/`, the hero banner spans edge-to-edge across the full screen width (`100vw`) using the `space.png` backdrop and blends smoothly at its bottom edge into the deep-void canvas. The brand logo is rendered at a larger, prominent scale alongside/above the stacked `SBL NEWS` title and subtitle, and the search bar (`SEARCH` and `ASK AI`) is positioned directly below the title and subtitle as the primary hero call-to-action. Below the hero, the main content area expands to utilize the full website width with balanced outer whitespace, placing the Top Users leaderboard card in a dedicated left column beside the research feed, which occupies the majority of the width on the right while keeping its internal study cards and filter mechanics intact.
- **Appetite**: small
- **Trade-offs**: Wins on all five owner requirements—full-screen-width `space.png` backdrop, larger logo, search bar directly beneath the title and subtitle, left-hand Top Users card beside a majority-width research feed, and generous full-website width with balanced whitespace—while preserving the solid deep-void reading surface for borderless study items below the hero. Requires coordinating the search input with the active feed filters (or placing the search bar at the top of the lower-hero deck directly beneath the title/subtitle) and updating unit tests that assert the previous layout order.
- **Rabbit holes**: Splitting search state away from the study-design and `Trained Lifters Only` filter state (which `SEARCH` and `ASK AI` serialize into `/search` navigation), or altering the global `<main>` wrapper in a way that unintentionally stretches secondary routes (`/guidelines`, `/methodology`, `/study/[id]`, `/profile`, `/admin/review`).

### Option B — Minimal Layout & Asset Swap (Smallest Thing That Could Work)
- **Sketch**: Swap the hero backdrop image to `space.png` at full screen width, enlarge the existing brand logo size, and restore the side-by-side desktop layout (Top Users card on the left, research feed on the right) inside a wider home-page container, while leaving the internal arrangement of the filter and search deck unchanged below the hero.
- **Appetite**: small
- **Trade-offs**: Minimizes component changes and preserves existing `FilterBar` test assertions untouched, since the search input remains at the bottom of the filter deck below the timeframe tabs and study-design pills. Sacrifices direct alignment with "put the search bar below the title and [subtitle]", as two rows of filter controls still separate the title area from the search bar.
- **Rabbit holes**: Delivering a half-measure on search placement that requires an immediate follow-up UI adjustment.

### Option C — Full-Page Fixed Space Backdrop Behind All Content
- **Sketch**: Apply `space.png` as a full-screen-width backdrop covering the entire viewport behind both the header and the main content area, floating the enlarged logo, title, search bar, left-side Top Users card, and right-side research feed over the space scene across the full website width.
- **Appetite**: small
- **Trade-offs**: Showcases `space.png` continuously while scrolling, but sacrifices text legibility on the borderless deep-void study rows unless opaque card surfaces and borders are reintroduced around the feed items, conflicting with the low-clutter gallery aesthetic and opt-in Light Mode behavior.
- **Rabbit holes**: Rebuilding study card surface backgrounds and contrast tokens across Dark and Light themes to stay readable over a busy starfield image.

## Recommendation

**Option A — Full-Bleed Space Hero Banner with Title-Adjacent Search & Wide Two-Column Layout** is recommended. It directly fulfills every part of the owner's request and targets all five success metrics in `problem.md`:
1. `space.png` covers `100%` of the screen width in the hero without compromising the readability of the borderless study feed below.
2. The enlarged logo and search bar sit immediately below the title and subtitle above the fold.
3. The Top Users card sits on the left beside a majority-width (`>= 70%`) research feed across a wide desktop container with balanced outer whitespace.
4. Existing study card content, filter mechanics, pagination, ISR caching, and `/api/ai-search` flows remain unchanged.

## Out of Scope (for the recommended option)

- Modifying backend database schemas, RPCs, ISR revalidation intervals, `/api/ai-search` endpoints, or authentication/RBAC rules.
- Changing the internal content or badge layout of individual study cards in the research feed.
- Redesigning secondary routes (`/guidelines`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) or adding new routes.
- Adding third-party UI, icon, or animation libraries.

## Assumptions to Validate

- "Below the title and title" refers to placing the search bar directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle in the hero focal area (either as the top row of the hero command deck or directly above the filter controls).
- Enlarging the logo applies to the brand emblem (`BrandLogo` / `/img/logo.png`) in the hero header area and/or top navigation bar.
- `space.png` is intended as the full-screen-width hero backdrop at the top of `/` blending into the `#070A12` feed canvas below (and can be served directly or optimized to WebP while keeping Constitution Principle III and Spec 009 aligned).
- A wide desktop container (such as `1280px`–`1440px` / `max-w-7xl` or similar with comfortable horizontal padding) satisfies "accomodate the full website width, leaving only the ample whitespace without the page looking too cramped" while stacking cleanly to a single column on mobile/tablet viewports.
