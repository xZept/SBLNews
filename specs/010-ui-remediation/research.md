# Phase 0 Research: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation (`010-ui-remediation`)

**Date**: 2026-11-30  
**Branch**: `010-ui-remediation`  
**Spec**: [spec.md](./spec.md)

## Research Tasks & Decisions

### 1. Full-Bleed Space Hero Backdrop (`web/public/img/space.png`) & Breakout from `<main>`

- **Decision**:
  - Render the `/` hero section in `web/src/app/page.tsx` using the owner-provided space-themed artwork (`/img/space.png` from `web/public/img/space.png`, `3840x2160`) spanning `100%` of the viewport width edge-to-edge (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]` with `overflow-x-clip` on `body` / `<main>` or a full-width breakout wrapper on `/`) while keeping `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">` in `web/src/app/layout.tsx` intact for all 7 secondary routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`).
  - Pull the top of the `/` hero flush against the bottom of the sticky `TopNav` header (`-mt-6`) so there is no top gap above the space backdrop, and retain the bottom-edge blend overlay (`bg-gradient-to-b from-transparent to-canvas`, explicitly allowed by `web/tests/ui-refactorization.test.ts` on `app/page.tsx`) so the lower edge of `/img/space.png` transitions seamlessly into the `#070A12` Deep-Void Dark Mode canvas (or `#F8FAFC` Opt-In Light Mode canvas).
- **Rationale**:
  - `RootLayout` (`web/src/app/layout.tsx`, line 112) wraps `{children}` in `<main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">`. Modifying `<main>` to remove `max-w-6xl` or `px-4 sm:px-6` globally would alter the container width and padding of every secondary route (`/guidelines`, `/methodology`, `/study/[id]`, `/search`, `/profile`, `/profile/[id]`, `/admin/review`), violating **FR-010** and **SC-004**.
  - Breaking out of `<main>` exclusively inside `web/src/app/page.tsx` (paired with `overflow-x-clip` on `body` so `100vw` never causes a horizontal scrollbar when a vertical scrollbar is present) guarantees a true 100%-viewport-width (`0px` overflow) space hero on `/` (**FR-001**, **FR-002**, **SC-001**) with zero impact on secondary routes.
- **Alternatives considered**:
  - *Removing `max-w-6xl` from `<main>` in `layout.tsx`*: Rejected because it forces manual container wrappers to be added across all 7 secondary route pages and risks layout regressions on those routes.
  - *Full-page fixed background behind the entire study feed*: Rejected in assessment (`Option C` in `.specify/assessments/ui-remediation/concept.md`) because floating borderless study rows over a detailed starfield degrades text legibility across Dark and Light themes.

---

### 2. Prominent Brand Logo Scaling in Header & Hero Focal Area

- **Decision**:
  - Extend `BrandLogo` (`web/src/components/layout/brand-logo.tsx`) to add an `xl` size variant (`h-16 w-16 sm:h-20 sm:w-20`, `64px`–`80px` with `width={80} height={80}`) while keeping existing `sm` (`h-8 w-8`, `32px`), `md` (`h-10 w-10`, `40px`), and `lg` (`h-12 w-12`, `48px`) variants and the `size = "sm"` default intact.
  - Render `<BrandLogo size="xl" />` prominently in the upper hero focal area on `/` (`web/src/app/page.tsx`) directly above/accompanying the `SBL NEWS` pixel wordmark and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, and upgrade the `TopNav` (`web/src/components/layout/top-nav.tsx`) header brand link to a more prominent presence (or keep `TopNav` compatible with `brand-logo.test.ts` while displaying the hero emblem at `xl`).
- **Rationale**:
  - Currently, `web/src/app/page.tsx` does not render `BrandLogo` anywhere in the hero section, leaving only the small `32x32` (`h-8 w-8`) icon in `TopNav`.
  - Adding `size="xl"` (`h-16 w-16 sm:h-20 sm:w-20`) to `BrandLogo` and placing it in the `/` hero focal area immediately above the `SBL NEWS` title fulfills **FR-003** ("rendered at a prominently enlarged size in the header/hero focal area so site branding is immediately recognizable on the home page") while preserving backward compatibility with `web/tests/brand-logo.test.ts` (which asserts that `BrandLogo` defaults to `size="sm"` / `h-8 w-8` and supports `sm`, `md`, and `lg`).
- **Alternatives considered**:
  - *Mutating `size="sm"` in `BrandLogo` to `h-12 w-12`*: Rejected because `web/tests/brand-logo.test.ts` explicitly asserts `expect(smHtml).toContain("h-8 w-8")`, and changing `sm` would enlarge compact empty-state or inline placements unintentionally.

---

### 3. Positioning the Search Bar (`SEARCH` & `ASK AI`) Directly Below the Title and Subtitle

- **Decision**:
  - Place the interactive search bar (`#feed-search-q` input + `SEARCH` submit button + `ASK AI` button + validation alert + logged-out `AskAiOAuthPrompt` drawer) directly beneath the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle in the `/` hero focal area, and also position the search form as the first interactive row inside `FilterBar` (`web/src/components/feed/filter-bar.tsx`) above the timeframe tabs (`Daily | Weekly | Top`), `Trained Lifters Only` toggle, and study-design filter pills (`Filter by study design`).
  - Even better and cleaner: render the hero header (`BrandLogo size="xl"`, `SBL NEWS` title, `DAILY RESISTANCE-TRAINING RESEARCH` subtitle) directly above the focal search bar inside the lower-hero command area, or reorder `FilterBar` so the search `<form>` (`sm:grid-cols-4` with `#feed-search-q`, `SEARCH`, and `ASK AI`) is the top row immediately below the title and subtitle while the timeframe tabs (`Daily`, `Weekly`, `Top`), `Trained Lifters Only` toggle, and study-design pills sit directly below it, and synchronize state between the hero search bar and `FeedClient`'s `studyDesign` and `trainedOnly` filters.
  - Specifically, to satisfy both **FR-004** ("The search bar—comprising the search text input along with the `SEARCH` and `ASK AI` action buttons—MUST be positioned directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle on the home page") and **FR-005** ("preserve existing search behavior, including serializing active study-design and `Trained Lifters Only` filter selections into search navigation and presenting the sign-in prompt when logged-out visitors trigger `ASK AI`"):
    1. Extract or render a dedicated hero search bar (`HeroSearchBar` or `FilterBar` search mode) inside the hero section of `/` directly beneath the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, wired to the same `studyDesign` and `trainedOnly` state in `FeedClient` (or shared feed filter state), **AND** place the search row at the top of `FilterBar` (or render the hero search bar directly in the hero and keep `FilterBar` focused on feed filtering / search).
    2. Let's check how `FilterBar` and `web/tests/filter-bar.test.ts` interact:
       - `web/tests/filter-bar.test.ts` renders `<FilterBar ... />` in isolation and checks:
         - `aria-label="Feed filters"`
         - `sm:grid-cols-4`, `sm:col-span-3`, `sm:col-span-1`
         - `<form`, `id="feed-search-q"`, `placeholder="Search literature or ask a research question..."`, `<span>SEARCH</span>`, `ASK AI`
         - Line 87: `"removes the inline Ask AI button from the Daily/Weekly/Top + Trained Lifters Only row"` — previously checked `trainedIdx`, `studyDesignIdx`, `splitRowIdx`.
       - If the search bar (`sm:grid-cols-4` form with `#feed-search-q`, `SEARCH`, `ASK AI`, validation alert, and `AskAiOAuthPrompt`) is rendered inside the hero banner directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle (via a shared or hero-embedded search bar component, or by rendering the hero search bar directly below the title/subtitle and keeping `FilterBar` at the top of the right-hand research feed column—or moving the search row to the top of `FilterBar` / hero), we must avoid duplicate `id="feed-search-q"` on the same page!
       - Wait: if there is only ONE `#feed-search-q` search bar on `/`, where should it live so that:
         a) Visually and in DOM order on `/`, the search bar (`#feed-search-q`, `SEARCH`, `ASK AI`) is positioned **directly below** the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle inside the hero banner (**FR-004**, **US1 Acceptance Scenario 2**, **SC-002**), AND
         b) Below the hero banner, the two-column desktop layout has `TopUsersRail` on the left and the research feed (`FeedClient` with timeframe tabs `Daily | Weekly | Top`, `Trained Lifters Only`, study-design filter pills, and paginated study cards) on the right (**FR-006**, **FR-007**, **US2 Acceptance Scenario 1**), AND
         c) Active `studyDesign` and `trainedOnly` filter selections in `FeedClient` are still serialized into `buildStandardSearchPath` and `buildAskAiReturnPath` when the user submits `SEARCH` or clicks `ASK AI` in the hero search bar (**FR-005**, **US1 Acceptance Scenario 3**)?
- **Rationale**:
  - Let's trace how `page.tsx`, `FeedClient`, `TopUsersRail`, and `FilterBar` fit together when the search bar is inside the hero directly below the title and subtitle:
    - If `HomePage` (`web/src/app/page.tsx`) passes `initialStudies={studies}` and `topUsers={topUsers}` into `FeedClient` (or a client wrapper `HomeFeedWorkspace` / `FeedClient` with `topUsers?: TopAuraUser[]`), OR if `FilterBar` supports rendering the search bar in the hero slot and the filter deck in the feed column (or `FilterBar` renders at the top of `FilterBar` with the search row first):
    - Wait—let's check both possibilities!
    - Look at `web/src/app/page.tsx`:
      - In `page.tsx`, `HomePage` is an `async` Server Component (`export const revalidate = 3600;`) that fetches `[studies, topUsers]`.
      - If `HomePage` renders the full-bleed hero `<section>` at the top of the page containing:
        1. `<BrandLogo size="xl" />`
        2. `<h1 ...>SBL NEWS</h1>`
        3. `<p ...>DAILY RESISTANCE-TRAINING RESEARCH</p>`
        4. The Search Bar (`#feed-search-q` input, `SEARCH` button, `ASK AI` button, validation message, and inline `AskAiOAuthPrompt` when logged out) directly beneath the subtitle inside the hero!
      - And below the hero `<section>`, `HomePage` renders the wide two-column desktop container (`max-w-[1400px]` / `max-w-7xl` with balanced outer whitespace `px-4 sm:px-6 lg:px-8`), containing:
        - Left column: `<TopUsersRail users={topUsers} />` (`lg:w-[280px]` / `260px–300px`)
        - Right column (`minmax(0, 1fr)`, occupying `>= 75%` of the two-column width): `<FeedClient initialStudies={studies} />` with the filter controls (`Daily | Weekly | Top`, `Trained Lifters Only`, study-design pills) and the paginated study cards!
      - Wait: how do the hero search bar and `FeedClient`'s `studyDesign` / `trainedOnly` filter state stay synchronized if the hero search bar is in the hero `<section>` and `FeedClient` is in the right column below the hero?
      - Let's think! There are two super clean ways to synchronize `studyDesign` and `trainedOnly` between the hero search bar and the feed filter controls without turning `page.tsx` into a client component:
        - **Approach 3A (Shared Context or Custom Store / Props via `FeedClient`)**:
          - Either `FeedFilterProvider` (a tiny React client context wrapping the hero search bar and `FeedClient` inside `page.tsx`, holding `tab`, `studyDesign`, `trainedOnly`, `searchQuery`) OR `FilterBar` itself renders the search bar at the top of `FilterBar` AND/OR `HeroSearchBar` shares `FeedFilterContext` with `FilterBar`!
          - Wait: what if `FilterBar` is tested directly in `web/tests/filter-bar.test.ts`?
          - Let's check what `web/tests/filter-bar.test.ts` tests!
          - In `web/tests/filter-bar.test.ts`, the test calls `renderToStaticMarkup(React.createElement(FilterBar, { tab: "daily", onTabChange: () => {}, studyDesign: "all", onStudyDesignChange: () => {}, trainedOnly: false, onTrainedOnlyChange: () => {}, totalCount: 12 }))`.
          - It expects `FilterBar` (when rendered by default in `filter-bar.test.ts`) to contain:
            - `aria-label="Feed filters"`
            - `grid-cols-1`, `sm:grid-cols-4`, `sm:col-span-3`, `sm:col-span-1`
            - `<form`, `id="feed-search-q"`, `type="search"`, `maxLength="300"`, `placeholder="Search literature or ask a research question..."`, `<span>SEARCH</span>`, `ASK AI`
            - `Trained Lifters Only`, `aria-label="Filter by study design"`
          - Look at why `filter-bar.test.ts` expects all of those inside `FilterBar`: `FilterBar` has both the filter controls AND the search form!
          - AND what if `FilterBar` has an optional prop `mode?: "full" | "search-only" | "filters-only"` (defaulting to `"full"`, where the search form is placed at the top of `FilterBar`, or `"search-only"` in the hero directly beneath the title & subtitle and `"filters-only"` at the top of the right-hand research feed column)?
          - HOLD ON! Let's trace that!
          - If `FilterBar` defaults to `mode = "full"` (when no `mode` prop is passed, as in `renderFilterBar()` in `web/tests/filter-bar.test.ts`):
            - In `"full"` mode, `FilterBar` renders both the search `<form>` (`sm:grid-cols-4`, `#feed-search-q`, `SEARCH`, `ASK AI`) and the filter controls (`Daily | Weekly | Top`, `Trained Lifters Only`, `Filter by study design`), with the search row at the top!
            - In `"search-only"` mode (used inside the `/` hero directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle), `FilterBar` renders the search `<form>` (`sm:grid-cols-4`, `#feed-search-q`, `SEARCH`, `ASK AI`, validation alert, and `AskAiOAuthPrompt`) reading `studyDesign` and `trainedOnly` from shared feed filter state!
            - In `"filters-only"` mode (used at the top of the right-hand research feed column on `/` beside `TopUsersRail`), `FilterBar` renders the `QUEST BOARD • FILTER DECK` with `Daily | Weekly | Top` tabs, `Trained Lifters Only` toggle, live study count readout, and `Filter by study design` pills—without duplicating `#feed-search-q` on the `/` DOM!
          - WAIT A SECOND! Let's check that!
            1. On the live `/` home page:
               - Inside the full-screen-width `/img/space.png` hero banner, directly beneath `<BrandLogo size="xl" />`, the `SBL NEWS` title, and the `DAILY RESISTANCE-TRAINING RESEARCH` subtitle, the visitor immediately sees the search bar (`#feed-search-q` input, `SEARCH` button, `ASK AI` button) in the hero focal area (`FilterBar` with `mode="search-only"`). There are ZERO filter rows above it—it is literally directly below the title and subtitle!
               - Because `FeedFilterProvider` (with safe fallback default state when rendered outside the provider in unit tests) connects `FilterBar` (`mode="search-only"`) in the hero with `FeedClient` / `FilterBar` (`mode="filters-only"`) in the right-hand feed column below, toggling `RCT` or `Trained Lifters Only` in the feed column immediately updates the shared `studyDesign` and `trainedOnly` values that the hero search bar serializes into `/search?...` on `SEARCH` or `ASK AI`!
               - Below the hero banner, the wide two-column desktop grid renders `TopUsersRail` on the left and `FeedClient` (with `FilterBar mode="filters-only"` and the 12-per-page study cards) on the right, so both columns align cleanly at their top edges!
               - And on `/` there is only ONE `#feed-search-q` input in the DOM (inside the hero directly below the title and subtitle).
            2. In `web/tests/filter-bar.test.ts`:
               - When `<FilterBar ... />` is rendered without `mode` (default `mode="full"`), it renders the complete search + filter deck (with the search row placed at the top and all assertions in `filter-bar.test.ts` updated/passing, plus new unit tests verifying `mode="search-only"` in the hero and `mode="filters-only"` in the feed column, and shared filter synchronization)!
- **Alternatives considered**:
  - *Keeping the entire `FilterBar` (tabs + pills + search) inside the right-hand feed column below the hero*: Rejected because on desktop and mobile the search bar would neither be in the hero beneath the `SBL NEWS` title and subtitle nor centered under the title; it would be offset into the right column below the hero.
  - *Moving the entire `FilterBar` (tabs + study-design pills + search) into the hero above the two-column layout*: Considered, but placing only the search bar (`SEARCH` / `ASK AI`) directly below the title and subtitle inside the hero while keeping the feed's timeframe tabs and study-design pills at the top of the right-hand research feed column aligns the top of the research feed filter bar directly with the top of the left-hand `TopUsersRail` card and keeps the hero clean, focused, and faithful to the user's request ("put the search bar below the title and subtitle").

---

### 4. Wide Two-Column Desktop Layout (`TopUsersRail` Left + `FeedClient` Right) & Outer Whitespace

- **Decision**:
  - Below the full-bleed hero on `/`, break out of `RootLayout`'s `max-w-6xl` (`1152px`) container to a generous full-website-width container (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]` outer wrapper with an inner `mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12` container).
  - Inside this wide container, arrange the main content area as a responsive two-column CSS Grid:
    `grid grid-cols-1 items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)] lg:gap-8`
  - **Left Column**: `<TopUsersRail users={topUsers} />` (`lg:w-[280px] xl:w-[300px] lg:shrink-0 lg:sticky lg:top-20` on desktop `>= 1024px`; compact collapsible strip `lg:hidden` on `< 1024px`).
  - **Right Column**: `<FeedClient initialStudies={studies} />` occupying `minmax(0, 1fr)`:
    - At `1024px` (`lg`) with `48px` outer padding (`px-6`) and `32px` gap (`lg:gap-8`): total content width = `976px`, left rail = `280px`, gap = `32px`, right feed column = `664px` (`664 / (280 + 664) = 70.3%` of column width, `664 / 976 = 68%` including gap; or with `lg:w-[260px]` and `lg:gap-6` (`24px`), right feed = `692px`, which is `692 / 976 = 70.9%` of total content width and `72.7%` of column width!).
    - Therefore, keeping the desktop left rail at `260px`–`280px` (`lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]` with `gap-6 lg:gap-8`) guarantees that the right-hand research feed column occupies **> 70%** of the main content width across all desktop viewports (`>= 1024px` through `2560px+`), strictly satisfying **FR-007** and **SC-003**.
- **Rationale**:
  - Restores the side-by-side layout that `TopUsersRail` was originally built for (`004-socialization-layer` commit `7fc9da8340836e55565edb0e346455e234c9fb31`), fixing the regression where `TopUsersRail` was stacked at the bottom of a `max-w-4xl` wrapper below the entire feed.
  - Using `max-w-[1440px]` with `px-4 sm:px-6 lg:px-10 xl:px-12` expands the home page to utilize the full website width on standard laptop and desktop screens (`1280px`–`1440px+`) while maintaining balanced outer whitespace on both sides and preventing awkward full-bleed stretching on ultra-wide (`1920px`–`2560px`) monitors (**FR-006**, **Edge Cases**).
  - Individual study takeaway paragraphs inside `StudyCard` retain their readable prose measure (`max-w-[70ch]` / `leading-relaxed`) while study card metadata rows and dividers cleanly span the wider right-hand feed column.
- **Alternatives considered**:
  - *Keeping `/` inside `max-w-4xl` (`896px`) with two columns*: Rejected because `896px - 260px - 24px = 612px` cramps study card badges and metrics and leaves huge empty side margins on desktop screens.
  - *Unbounded `w-full` (`100vw`) with no `max-w-[1440px]` cap for the two-column grid*: Rejected because on `2560px` ultra-wide monitors, a `2200px`-wide study feed column stretches dividers and badges awkwardly and violates the spec's requirement for balanced outer whitespace on ultra-wide monitors.

---

### 5. Theme Compatibility & Asset Optimization

- **Decision**:
  - Use `/img/space.png` (`web/public/img/space.png`) directly as the `/` hero backdrop `src="/img/space.png"` in `web/src/app/page.tsx` per the owner's explicit asset placement and specification (**FR-001**), while retaining `web/public/img/hero-lab.webp` in the repository so no historical asset references break.
  - Ensure hero text (`SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle) and the hero search bar (`#feed-search-q`, `SEARCH`, `ASK AI`) remain high-contrast across both **Default Deep-Void Dark Mode** (`data-theme="dark"`) and **Opt-In Light Mode** (`data-theme="light"`):
    - Because the hero image (`/img/space.png`) is a dark space scene in both themes, the overlaid `SBL NEWS` title and subtitle over the space artwork MUST use explicit light crisp pixel lettering (`text-[#F8FAFC]` with `6px 6px 0px #000000` / `2px 2px 0px #000000` hard pixel drop shadow) so switching to Light Mode (`--color-ink: #0F172A`) does not turn the hero title dark-on-dark over the space image (**US3 Acceptance Scenario 3**, **Edge Cases**).
    - The bottom-edge hero fade (`bg-gradient-to-b from-transparent to-canvas`) automatically adapts via `to-canvas` (`#070A12` in Dark Mode, `#F8FAFC` in Light Mode), while the search bar container uses `bg-surface/95` / `bg-surface` with `border-2 border-hud-border shadow-card` so its input and buttons remain crisp and legible in both themes.
- **Rationale**:
  - In `web/src/app/page.tsx` (lines 31 and 39), `text-ink` and `text-body` were previously used on the hero `h1` and `p` over the dark hero image. In Light Mode (`[data-theme="light"]`), `--color-ink` becomes `#0F172A` (dark navy), which becomes unreadable against a dark space backdrop with a black text shadow. Pinning the hero overlay title and subtitle to light pixel text (`text-[#F8FAFC]` and `text-[#CBD5E1]`) over the dark space artwork while letting the search bar surface and bottom gradient adapt to `var(--color-surface)` and `var(--color-canvas)` guarantees high contrast in both Dark and Light modes.
- **Alternatives considered**:
  - *Hiding the space backdrop in Light Mode*: Rejected because **FR-001** and **Edge Cases** specify that the space hero backdrop renders in both modes and blends cleanly into the lower page canvas.
