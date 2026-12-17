# UI Contract: Home Page Hero (`/`)

**Feature**: `014-restore-home-hero`  
**Route**: `/` (`web/src/app/page.tsx`)  
**Scope**: Public ISR Server Component hero section & preserved feed layout

## 1. Route & Caching Contract

- **Route**: `/` (one of the 8 approved user-facing routes under Constitution Principle V).
- **Rendering Mode**: Incremental Static Regeneration with `export const revalidate = 3600;`.
- **Dynamic Server APIs**: MUST NOT call `cookies()`, `headers()`, or dynamic auth checks in `web/src/app/page.tsx`.

## 2. Hero Section DOM & Accessibility Contract

Inside `<section aria-label="SBL News Research Lab">`:

1. **Container**:
   - Full-bleed viewport width (`w-screen`, `overflow-hidden`, `bg-canvas` fallback background so text remains legible if the image is slow/unavailable).
2. **Backdrop Image (`<img>`)**:
   - `src="/img/space.webp"`
   - `alt="SBL News pixel-art space research backdrop"`
   - Classes preserve crisp pixel rendering and full-bleed cover (`pixelated absolute inset-0 h-full w-full object-cover object-center select-none`).
3. **Bottom-Edge Transition Overlay (`<div aria-hidden="true">`)**:
   - Classes: `pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas`
   - MUST NOT render a hard pixel-stepped horizontal divider (`h-2 border-t-2 border-border bg-canvas`).
   - Automatically blends into `#070A12` (default Deep-Void Dark) and `#F8FAFC` (`[data-theme="light"]`) via `--color-canvas`.
4. **Foreground Content Stack**:
   - `<BrandLogo size="xl" className="mb-4" />`
   - `<h1>`: `"SBL NEWS"` (`font-pixel`, high-contrast `#F8FAFC` with hard pixel offset shadow `6px 6px 0px #000000`)
   - `<p>` (Subtitle): `"DAILY RESISTANCE-TRAINING RESEARCH"` (`font-pixel`, uppercase, `#CBD5E1` with hard pixel offset shadow `2px 2px 0px #000000`)
   - `<FilterBar mode="search-only" />` centered in the lower-hero focal slot (`max-w-3xl`).

## 3. Preserved Home Page Composition Contract

Below the hero `<section>`, `/` MUST continue to render:
- `FeedFilterProvider` wrapping the hero and feed grid with `initialTotalCount`, `initialChannels`, and `initialGuidelines`.
- Two-column responsive layout (`lg:grid-cols-[260px_minmax(0,1fr)]`, `xl:grid-cols-[280px_minmax(0,1fr)]`) containing:
  - `<TopUsersRail users={topUsers} />`
  - `<FeedClient initialStudies={studies} channels={channels} guidelines={guidelineOptions} />`

## 4. Route Isolation Contract

- Secondary routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) MUST NOT reference `/img/space.webp` or `bg-gradient-to-b` and MUST retain compact `Silkscreen` page headers.
