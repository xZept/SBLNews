# Idea Research: UI Layout and Backdrop Remediation

- **Slug**: ui-remediation
- **Created**: 2026-11-30T19:34:45+08:00
- **Evidence confidence (overall)**: high

## Users & Demand

- **Direct project owner visual feedback after the `009-retro-rpg-gallery-ui` branch changes**: The user added `web/public/img/space.png` (`3840x2160`, `316,889` bytes) to the untracked working tree and requested five concrete adjustments to the current `/` layout: (1) use `web/public/img/space.png` as a full-screen-width backdrop, (2) enlarge the logo, (3) place the search bar below the title area, (4) restore the Top Users (`TopUsersRail`) card to the left side next to the research feed (`FeedClient`) with the feed taking the majority of the width, and (5) expand the main content layout across the full website width with balanced whitespace rather than a cramped column — [source: `.specify/assessments/ui-remediation/intake.md`, `git status -s`] (confidence: high)
- **Observed regression in `TopUsersRail` placement on `/`**: In the current uncommitted `009-retro-rpg-gallery-ui` changes to `web/src/app/page.tsx` (lines 47–50), `<FeedClient initialStudies={studies} />` and `<TopUsersRail users={topUsers} />` were stacked vertically inside `<div className="mx-auto max-w-4xl space-y-8">`. Because `TopUsersRail` (`web/src/components/social/top-users-rail.tsx`, line 107) still renders its desktop container with `className="hidden lg:block lg:w-[260px] lg:shrink-0 lg:sticky lg:top-20"`, stacking it below `FeedClient` causes a lone `260px`-wide card to sit at the bottom of the page beneath the entire study feed instead of beside it — [source: `web/src/app/page.tsx#L47-L50`, `web/src/components/social/top-users-rail.tsx#L106-L108`] (confidence: high)
- **Observed viewport width constraint on the hero backdrop and main content**: `RootLayout` (`web/src/app/layout.tsx`, line 112) wraps all route children inside `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">` (`1152px` max width with horizontal/vertical padding), and `HomePage` (`web/src/app/page.tsx`, line 18) further constrains the hero `<section>` to `max-w-5xl` (`1024px`) and the content column to `max-w-4xl` (`896px`). As a result, neither the hero backdrop nor the main content can span the full screen/website width on desktop displays — [source: `web/src/app/layout.tsx#L112-L114`, `web/src/app/page.tsx#L18-L47`] (confidence: high)

## Prior Art

- **Internal precedent — `004-socialization-layer` two-column desktop grid (`TopUsersRail` left + `FeedClient` right)**: In commit `7fc9da8340836e55565edb0e346455e234c9fb31` (`feat: add Aura leaderboard`), `web/src/app/page.tsx` rendered `<TopUsersRail users={topUsers} />` on the left and `<FeedClient initialStudies={studies} />` on the right using `<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">`. `TopUsersRail` was specifically designed as a sticky `260px` desktop left rail (`lg:w-[260px] lg:shrink-0 lg:sticky lg:top-20`) with a collapsible mobile strip (`lg:hidden`) — [source: `git log -n 5 -p web/src/app/page.tsx`, `web/src/components/social/top-users-rail.tsx#L72-L107`] (confidence: high)
- **Internal precedent — `002-brand-logo-favicon` (`BrandLogo` component)**: `web/src/components/layout/brand-logo.tsx` renders `/img/logo.png` (`512x512` pixel-art emblem, `33,212` bytes) in three fixed sizes: `sm` (`32x32` / `h-8 w-8`, used in `TopNav` line 63), `md` (`40x40` / `h-10 w-10`, used in empty states and secondary headers), and `lg` (`48x48` / `h-12 w-12`, used on `/methodology`). Currently, the `/` hero section (`web/src/app/page.tsx#L29-L44`) does not render `BrandLogo` at all, and `TopNav` renders it at `32x32` (`size="sm"`) — [source: `web/src/components/layout/brand-logo.tsx#L3-L13`, `web/src/components/layout/top-nav.tsx#L59-L65`, `web/src/app/page.tsx#L29-L44`] (confidence: high)
- **Internal precedent — `006-relocate-search-ask-ai` & `009-retro-rpg-gallery-ui` (`FilterBar` & lower-hero HUD)**: In `specs/009-retro-rpg-gallery-ui/spec.md` (FR-003, FR-004) and `.specify/memory/constitution.md` (v1.4.0 Principle III), the hero was specified to overlay the stacked `SBL NEWS` wordmark and 1-line subtitle near the top and place the Search & Filter HUD in the lower-hero slot. In the current `web/src/app/page.tsx` and `web/src/components/feed/filter-bar.tsx`, `FilterBar` renders below the hero `<section>` inside `FeedClient`, with the search `<form>` (`#feed-search-q`, `SEARCH`, `ASK AI`) at the bottom of `FilterBar` below the timeframe tabs and study-design pills — [source: `specs/009-retro-rpg-gallery-ui/spec.md#L91-L92`, `web/src/app/page.tsx#L16-L50`, `web/src/components/feed/filter-bar.tsx#L101-L218`] (confidence: high)

## Market & Context

- **Cost of doing nothing**: Leaving `web/src/app/page.tsx` in its current state keeps `/img/hero-lab.webp` boxed inside a `max-w-5xl` container rather than using the user's `web/public/img/space.png` across the full screen width, leaves `TopUsersRail` stranded at the bottom of the page as a `260px`-wide orphan block below the paginated feed, and confines the page to `max-w-4xl` (`896px`), wasting horizontal viewport real estate on desktop screens — [source: `web/src/app/page.tsx#L18-L50`, `web/src/components/social/top-users-rail.tsx#L107`] (confidence: high)
- **Readability vs. full-width layout trade-off**: While widening the outer page container accommodates a side-by-side left rail (`TopUsersRail`) and main feed (`FeedClient`) across the full website width with comfortable margins, individual study takeaway prose still benefits from readable line-length constraints (`65ch–70ch` on text paragraphs per Constitution Principle III) so wider cards do not degrade reading comfort — [source: `.specify/memory/constitution.md#L67`, `ASSUMPTION`] (confidence: medium)

## Data & Constraints

- **Hero asset dimensions & file size (`space.png` vs. Constitution `<= 150 KB` budget)**:
  - `web/public/img/space.png` is `3840x2160` (`16:9` aspect ratio) and `316,889` bytes (~`309.5 KB`) — [source: `web/public/img/space.png` filesystem inspection] (confidence: high)
  - `web/public/img/hero-lab.webp` is `65,396` bytes (~`63.9 KB`), converted from `web/public/img/hero-lab.jpg` (`2752x1536`, `1,760,164` bytes) — [source: `web/public/img/` filesystem inspection] (confidence: high)
  - Constitution v1.4.0 Principle III currently states: *"a single static, optimized pixel-art Research Lab hero backdrop (`/web/public/img/hero-lab.webp`, `<= 150 KB`, zero parallax, zero GIFs) at the top of `/` ONLY"* and specifies a centered reading column (`max-w-4xl` / `896px`) — [source: `.specify/memory/constitution.md#L54`, `.specify/memory/constitution.md#L62`] (confidence: high)
- **Existing automated test assertions in `web/tests/`**:
  - `web/tests/brand-logo.test.ts` (lines 47–97, 176–203) asserts that `BrandLogo` defaults to `size="sm"` (`h-8 w-8`), supports `sm`/`md`/`lg` (`h-8 w-8`, `h-10 w-10`, `h-12 w-12`), renders inside `TopNav` (`<span>SBL NEWS</span>`), and that `<BrandLogo size="md" />` appears in `guidelines/page.tsx`, `feed-client.tsx`, and `search/page.tsx` — [source: `web/tests/brand-logo.test.ts#L47-L203`] (confidence: high)
  - `web/tests/filter-bar.test.ts` (lines 56–196) asserts the structure of `FilterBar` (`aria-label="Feed filters"`, `sm:grid-cols-4`, `#feed-search-q`, `SEARCH`, `ASK AI`, and the ordering of `Trained Lifters Only` -> `Filter by study design` -> `sm:grid-cols-4` split search row) — [source: `web/tests/filter-bar.test.ts#L56-L196`] (confidence: high)
  - `web/tests/ui-refactorization.test.ts` (lines 93–119) audits all `.tsx` and `.css` files under `web/src/` and forbids `bg-gradient-*` everywhere except `app/page.tsx` (for the bottom-edge hero blend into `#070A12`) — [source: `web/tests/ui-refactorization.test.ts#L93-L119`] (confidence: high)
- **ISR preservation on `/`**: `web/src/app/page.tsx` exports `revalidate = 3600` and fetches `[studies, topUsers]` at build/revalidation time; any search bar or filter UI reorganization on `/` must remain client-side so `/` stays statically cached via ISR per Constitution Principle I — [source: `web/src/app/page.tsx#L6-L12`, `.specify/memory/constitution.md#L26`] (confidence: high)

## Evidence Against the Idea

- **Constitution v1.4.0 & Spec 009 alignment tension**: Constitution v1.4.0 explicitly names `/web/public/img/hero-lab.webp` (`<= 150 KB`) and `max-w-4xl` (`896px`) for `/` (`.specify/memory/constitution.md#L54`, `#L136-L137`). Switching directly to an uncompressed `316.9 KB` `space.png` and widening `/` beyond `max-w-4xl` conflicts with the literal asset path/size and column-width tokens in Constitution v1.4.0 unless `space.png` is also optimized (or allowed) and Constitution Principle III / Spec 009 are kept in sync — [source: `.specify/memory/constitution.md#L54`, `.specify/memory/constitution.md#L136-L137`] (confidence: high)
- **RootLayout `<main>` container coupling**: Because `web/src/app/layout.tsx` wraps `{children}` in `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">`, making the `/` backdrop cover the full screen width and widening the `/` content layout either requires breaking out of `<main>` on `/` or adjusting `<main>` in `layout.tsx` without unintentionally breaking the container width of the other 7 routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) — [source: `web/src/app/layout.tsx#L112-L114`] (confidence: high)
- **Existing unit test coupling (`brand-logo.test.ts` and `filter-bar.test.ts`)**: Changing `BrandLogo`'s default size classes or reordering/extracting the search bar out of `FilterBar` without updating or preserving the tested contracts will cause `web/tests/brand-logo.test.ts` or `web/tests/filter-bar.test.ts` to fail — [source: `web/tests/brand-logo.test.ts#L57-L97`, `web/tests/filter-bar.test.ts#L87-L99`] (confidence: high)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: For "make the logo bigger", should the logo in `TopNav` be enlarged, or should `BrandLogo` (`/img/logo.png`) also be displayed prominently inside the hero section alongside/above the `SBL NEWS` title (and at what target pixel size, e.g., `48px`–`96px`)?]
- [NEEDS CLARIFICATION: For "put the search bar below the title and title" (likely "title and subtitle"), should the standalone search input + `SEARCH` / `ASK AI` bar be overlaid inside the hero directly beneath `SBL NEWS` and `DAILY RESISTANCE-TRAINING RESEARCH`, or should the entire `FilterBar` deck move into the lower hero / should the search bar move to the top of `FilterBar`?]
- [NEEDS CLARIFICATION: For the full-screen-width `space.png` backdrop, should it cover only the top hero banner area edge-to-edge (`100vw`) blending into `#070A12` at the bottom, or act as a fixed full-page background behind the entire page?]
- [NEEDS CLARIFICATION: For the wider main content container housing the left-side `TopUsersRail` and right-side `FeedClient`, what outer max-width and padding are preferred (e.g., `max-w-7xl` / `1280px` or `max-w-[1440px]` with `px-6`/`px-8` whitespace, and `260px`–`300px` left rail beside the `1fr` feed)?]

## Sources

- Local repository file: `.specify/assessments/ui-remediation/intake.md`
- Local repository file: `.specify/memory/constitution.md` (v1.4.0)
- Local repository file: `specs/009-retro-rpg-gallery-ui/spec.md` & `specs/009-retro-rpg-gallery-ui/plan.md`
- Local repository file: `specs/008-ui-refactorization/spec.md`
- Local repository file: `web/src/app/layout.tsx`
- Local repository file: `web/src/app/page.tsx` (working tree and git commits `7fc9da8340836e55565edb0e346455e234c9fb31`, `6476f69ac698b907030956dd275cff5468551834`)
- Local repository file: `web/src/components/feed/feed-client.tsx`
- Local repository file: `web/src/components/feed/filter-bar.tsx`
- Local repository file: `web/src/components/social/top-users-rail.tsx`
- Local repository file: `web/src/components/layout/brand-logo.tsx`
- Local repository file: `web/src/components/layout/top-nav.tsx`
- Local repository assets: `web/public/img/space.png` (`3840x2160`, `316,889` bytes), `web/public/img/hero-lab.webp` (`65,396` bytes), `web/public/img/logo.png` (`512x512`, `33,212` bytes)
- Local repository tests: `web/tests/brand-logo.test.ts`, `web/tests/filter-bar.test.ts`, `web/tests/ui-refactorization.test.ts`
