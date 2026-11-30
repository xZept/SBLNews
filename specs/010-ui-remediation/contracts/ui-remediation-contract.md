# UI Layout & Spatial Remediation Contract (`010-ui-remediation`)

**Date**: 2026-11-30  
**Branch**: `010-ui-remediation`  
**Spec**: [spec.md](../spec.md)

## 1. Scope & Route Boundary Contract

- **Modified Route**: `/` (`web/src/app/page.tsx`) and its supporting feed/branding components (`web/src/components/feed/feed-client.tsx`, `web/src/components/feed/filter-bar.tsx`, `web/src/components/social/top-users-rail.tsx`, `web/src/components/layout/brand-logo.tsx`, `web/src/app/layout.tsx`).
- **Preserved Secondary Routes**: `/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, and `/admin/review` MUST retain their existing `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">` container width and compact headers without regression (**FR-010**).
- **ISR Preservation**: `web/src/app/page.tsx` MUST remain an `async` Server Component exporting `export const revalidate = 3600;` (**Constitution Principle I**).

---

## 2. Hero Banner & Title-Adjacent Search Contract (`/`)

1. **Full-Viewport-Width Space Backdrop (`FR-001`, `FR-002`, `SC-001`)**:
   - The hero `<section aria-label="SBL News Research Lab">` on `/` MUST span `100%` of the visible viewport width (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -mt-6 overflow-hidden bg-canvas`) with `overflow-x-clip` on `body` in `web/src/app/layout.tsx` so `0px` of unintended horizontal page overflow occurs on any viewport (`320px` to `2560px+`).
   - The hero backdrop `<img>` MUST render `src="/img/space.png"` (`web/public/img/space.png`) with `className="pixelated absolute inset-0 h-full w-full object-cover object-center select-none"`.
   - The lower edge of the hero section MUST include the smooth canvas blend overlay (`<div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />`) transitioning cleanly into `var(--color-canvas)`.

2. **Prominent Brand Logo & Title Stack (`FR-003`, `SC-002`)**:
   - Inside the hero focal container, `<BrandLogo size="xl" />` (`h-16 w-16 sm:h-20 sm:w-20`, `64px` mobile / `80px` desktop) MUST render prominently above/accompanying the `SBL NEWS` `h1` wordmark (`font-pixel text-4xl sm:text-6xl font-bold uppercase leading-none tracking-tight text-[#F8FAFC]`) and the `DAILY RESISTANCE-TRAINING RESEARCH` subtitle (`font-pixel text-[11px] sm:text-xs uppercase tracking-widest text-[#CBD5E1]`).

3. **Title-Adjacent Search Bar (`FR-004`, `FR-005`, `SC-002`)**:
   - Directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle inside the hero banner, the interactive search bar (`#feed-search-q` input + `SEARCH` submit button + `ASK AI` action button) MUST render inside a focal container (`mx-auto mt-6 w-full max-w-3xl`).
   - Submitting `SEARCH` MUST navigate to `buildStandardSearchPath({ query, studyDesign, trainedOnly })`, preserving any active `studyDesign` and `trainedOnly` selections made in the research feed filter bar below.
   - Clicking `ASK AI` MUST:
     - Toggle the inline `AskAiOAuthPrompt` double-frame RPG dialog directly below the search bar when the visitor is logged out (`!profile`).
     - Validate `query.trim().length >= 3` and navigate to `buildAskAiReturnPath({ query: trimmed, studyDesign, trainedOnly })` when the visitor is authenticated.
   - Only **one** `#feed-search-q` element may exist in the `/` DOM at runtime.

---

## 3. Wide Two-Column Desktop Content Layout Contract (`/`)

1. **Full Website Width with Balanced Outer Whitespace (`FR-006`, `SC-003`)**:
   - Below the hero section, the `/` main content area MUST break out of the narrow `max-w-4xl` (`896px`) wrapper into a full-website-width layout container:
     - Outer breakout wrapper: `w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]`
     - Inner centered container with balanced outer whitespace: `mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12`

2. **Left Top Users Leaderboard & Right Research Feed Proportions (`FR-007`, `FR-008`, `SC-003`)**:
   - The inner container MUST use a two-column responsive CSS Grid:
     `grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)] lg:gap-8`
   - **First Grid Child (Left Column on `lg+`, Top Collapsible Strip on `< lg`)**: `<TopUsersRail users={topUsers} />`
     - Desktop (`>= 1024px`): `hidden lg:block lg:w-[260px] xl:w-[280px] lg:shrink-0 lg:sticky lg:top-20`
     - Mobile/Tablet (`< 1024px`): `lg:hidden` collapsible card strip above the research feed.
   - **Second Grid Child (Right Column on `lg+`, Stacked Below on `< lg`)**: `<FeedClient initialStudies={studies} />`
     - Desktop (`>= 1024px`): `min-w-0` occupying `minmax(0, 1fr)` (**>= 70%** of the two-column content width across all desktop viewports `>= 1024px`).
     - Contains the feed filter controls (`Daily | Weekly | Top` tabs, `Trained Lifters Only` toggle, live study count readout, `Filter by study design` pills), the 12-studies-per-page `StudyCard` list, and `ArcadePagination`.

---

## 4. Verification & Test Suite Contract (`SC-004`, `SC-005`)

- `web/tests/brand-logo.test.ts`: Verifies `sm` (`h-8 w-8`), `md` (`h-10 w-10`), `lg` (`h-12 w-12`), and `xl` (`h-16 w-16 sm:h-20 sm:w-20`) variants on `BrandLogo`, plus hero logo placement on `/`.
- `web/tests/filter-bar.test.ts`: Verifies `FilterBar` search and filter rendering, top-ordered search row in `"full"` mode, `"search-only"` and `"filters-only"` modes, and shared filter context synchronization (`studyDesign` and `trainedOnly` serialized into `SEARCH` and `ASK AI` paths).
- `web/tests/ui-refactorization.test.ts`: Continues to pass with zero prohibited utility classes (`purple`, `violet`, `indigo`, `backdrop-blur`, soft shadows, rounded pills) and allows the bottom-edge `bg-gradient-to-b from-transparent to-canvas` hero blend in `app/page.tsx`.
