# Feature Specification: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Feature Branch**: `009-retro-rpg-gallery-ui`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "Redesign the SBL News web UI (`/web`) to implement the Wizardshock-inspired 16-Bit Retro-RPG Gallery aesthetic codified in Constitution v1.4.0, using the custom pixel-art Research Lab backdrop (`/web/public/images/hero-lab.webp`) on `/` while preserving 100% of existing features, routes, ISR caching, and `/api/ai-search` functionality."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Home Hero Backdrop, Overlaid Search HUD & Paginated Deep-Void Feed (Priority: P1)

A visitor arrives at the main research feed (`/`) and immediately experiences a cohesive 16-bit retro-RPG gallery atmosphere: a pixel-art Research Lab backdrop at the top of the page blending seamlessly into a deep-void dark canvas, with the stacked `SBL NEWS` pixel wordmark and a focal, retro-framed Search & Filter deck positioned directly in the lower hero. Below the hero, the visitor browses a spacious, borderless reading column of peer-reviewed studies—each anchored by a vibrant flat-colored pixel emblem tile matched to its evidence tier, an interactive upvote trigger, scannable study metrics, evidence and transparency badges, a two-sentence takeaway, and arcade action buttons—paginated at 12 studies per page.

**Why this priority**: The home feed (`/`) is the primary landing experience and the centerpiece of the Constitution v1.4.0 aesthetic transformation. Delivering the hero backdrop, overlaid command deck, borderless deep-void feed, and pagination establishes the core visual identity and daily reading flow.

**Independent Test**: Can be fully tested by loading `/` as an unauthenticated visitor in default dark mode, verifying the hero backdrop seamlessly meets the `#070A12` canvas, interacting with the timeframe tabs (`Daily`, `Weekly`, `Top`), `Trained Lifters Only` toggle, 6 study-design pills, search input, upvote triggers, and pagination controls (`< PREV`, `PAGE X / Y`, `NEXT >`), and confirming all 12-per-page feed items render without bright white card borders.

**Acceptance Scenarios**:

1. **Given** a new or unauthenticated visitor loads `/`, **When** the page renders, **Then** the interface defaults to Deep-Void Dark Mode (`#070A12` canvas, `#0F172A` subtle surface, `#1E293B` hairline dividers, `#CBD5E1` body copy, `#38BDF8` Sky Blue accent) with a minimal, unobtrusive top navigation bar (`Feed`, `Guidelines`, `Methodology`, and a `32x32` square account/avatar control).
2. **Given** the visitor is at the top of `/`, **When** viewing the hero section, **Then** the static pixel-art Research Lab backdrop renders full-width with crisp pixel edges and blends seamlessly at its bottom edge into the `#070A12` feed canvas, overlaying the stacked `SBL NEWS` pixel wordmark (with hard `6px 6px 0px #000000` shadow) and a 1-line uppercase pixel subtitle in the upper-center sky area.
3. **Given** the visitor views the lower hero on `/`, **When** interacting with the 3-tier Search & Filter HUD (`Daily | Weekly | Top`, `Trained Lifters Only`, live study count, 6 study-design pills, search input, and Sky Blue `SEARCH` & `ASK AI` arcade buttons), **Then** the HUD is framed in a `2px solid #38BDF8` retro-RPG container that transitions cleanly to a sticky bar upon scrolling past the hero.
4. **Given** the visitor scrolls into the main feed on `/`, **When** reading study items inside the centered `max-w-4xl` (`896px`) column, **Then** each study item is borderless with a `1px solid #1E293B` bottom divider (no bright `#E2E8F0` box outlines), displays a left-anchored flat-colored square pixel emblem tile (`56x56`–`64x64`, colored by tier: `#A7F3D0` Meta-Analysis scroll, `#BAE6FD` RCT flask, `#FDE68A` Trained barbell, `#E2E8F0` other) paired with a clickable upvote trigger (`#38BDF8` when active), and displays monospace journal/year + stat chips, bold study title, solid pastel semantic + `Full-Text`/`Abstract-Only` badges, a 2-sentence takeaway (`65ch–70ch`), and flat rectangular arcade buttons (`DISCUSSION (N)`, `PUBMED / DOI ↗`).
5. **Given** the feed contains more than 12 matching studies on `/` or `/search`, **When** the visitor reaches the bottom of the page, **Then** a chunky retro arcade pagination bar (`< PREV`, `PAGE X / Y`, `NEXT >`) allows navigating between 12-study pages while preserving public static caching behavior on `/`.

---

### User Story 2 - Double-Framed "Ask AI" RPG Dialogue & Hybrid Search Experience (Priority: P2)

A visitor on `/` or `/search` invokes `"Ask AI"` or submits a literature query. The `"Ask AI"` panel stands out clearly from the quiet reading feed as a focal double-framed RPG dialogue box with a Sky Blue header strip, displaying either an inline Google/GitHub sign-in prompt for logged-out visitors or a citation-grounded synthesis with clickable inline citations (`[1]`), a live quota readout (`4/5 LEFT` or `ADMIN • UNLIMITED`), and grounded/cached status for authenticated members.

**Why this priority**: `"Ask AI"` is the primary interactive AI feature on both `/` and `/search`. Framing it as a distinct RPG dialogue box maintains visual hierarchy against the borderless feed while preserving 100% of existing OAuth, quota, cache, and citation-grounding behavior.

**Independent Test**: Can be fully tested on both `/` and `/search` by triggering `"Ask AI"` while logged out (verifying the OAuth sign-in teaser inside the double-framed RPG dialog) and while logged in (verifying the `#38BDF8` header strip, monospace quota counter, inline clickable citations, and supporting study cards).

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor clicks `ASK AI` on `/` or `/search`, **When** the `"Ask AI"` panel opens, **Then** it renders inside a `2px solid #38BDF8` double-frame RPG dialog container (`#0F172A` surface) presenting the Google and GitHub OAuth sign-in prompt without leaving the page.
2. **Given** an authenticated user submits an AI literature query on `/` or `/search`, **When** the synthesis streams or loads from cache, **Then** the double-framed RPG dialog displays a `#38BDF8` header strip with pixel title and monospace quota readout (`X/5 LEFT` or `ADMIN • UNLIMITED`), readable synthesis prose with clickable `#BAE6FD` inline citations (`[1]`), supporting study items, and a grounded/cached status footer.
3. **Given** any visitor uses `/search` with keyword/semantic queries and deterministic filters (study type, minimum duration in weeks, training status), **When** results load, **Then** `/search` opens with a compact pixel-font `h1` header (no tall hero backdrop) and renders paginated results (12 per page) using the same borderless deep-void study item layout.

---

### User Story 3 - Wizardshock Gallery Restyle for Guidelines & Methodology (Priority: P3)

A reader navigates to `/guidelines` to consult practical training evidence or `/methodology` to inspect SBL News's scientific scoring rules. On `/guidelines`, the 3 Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) and 4-column Indexed Training Variables appear as clean, borderless Wizardshock-style gallery tiles topped by vibrant flat-colored pixel-art emblem blocks (`112px`–`120px` tall). On `/methodology`, the 5 pillars appear as spacious, readable sections separated by `1px` dark pixel dividers with colored `32x32` pixel icon tiles and clean monospace scoring tables.

**Why this priority**: `/guidelines` and `/methodology` are key public reference routes that establish scientific credibility. Restyling them into the gallery aesthetic eliminates legacy white-bordered box clutter while preserving ISR on `/guidelines` and full data/changelog parity.

**Independent Test**: Can be fully tested by visiting `/guidelines` and `/methodology` in both dark and light themes, verifying compact pixel `h1` headers, `112px`–`120px` pixel emblem blocks on `/guidelines` hubs/variables, `GRADE A/B/C` stamps, anchor citations, changelog, and `PILLAR 01`–`PILLAR 05` sections with `32x32` pixel tiles on `/methodology`.

**Acceptance Scenarios**:

1. **Given** a visitor opens `/guidelines`, **When** the page renders, **Then** it opens with a compact pixel-font `TRAINING GUIDELINES` `h1` header (no tall hero backdrop), renders the 3 Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) and 4-column Indexed Training Variables as borderless gallery tiles topped by vibrant flat-colored `112px`–`120px` pixel-art emblem blocks, followed by pixel titles, crisp `GRADE A/B/C` stamps, readable summaries, anchor citations, and the last-updated changelog.
2. **Given** a visitor opens `/methodology`, **When** the page renders, **Then** it opens with a compact pixel-font `h1` header and renders `PILLAR 01` through `PILLAR 05` as spacious sections separated by `1px solid #1E293B` dividers, each paired with a colored `32x32` pixel icon tile, readable prose, and low-clutter `#1E293B`-divided monospace scoring tables.

---

### User Story 4 - Deep-Void Restyle for Study Detail, Profiles, Light Mode Toggle & Admin Review (Priority: P4)

A user inspects a full study breakdown on `/study/[id]`, manages their account and theme preference on `/profile`, views a commenter's public profile on `/profile/[id]`, or moderates incoming studies and `CONSENSUS DRIFT` alerts on `/admin/review`. All four routes share the low-clutter deep-void aesthetic, reserving double-frame RPG borders for focal headers, character cards, `#FED7AA` limitations callouts, and `CONSENSUS DRIFT` alerts, while allowing users to switch seamlessly between Dark (default) and Light modes.

**Why this priority**: Completing these four routes guarantees 100% visual consistency across all 8 approved routes and preserves theme switching, social profiles, discussion threads, and HITL moderation workflows.

**Independent Test**: Can be fully tested by navigating to `/study/[id]`, `/profile`, `/profile/[id]`, and `/admin/review` (as admin), verifying all existing interactive controls (upvotes, nested comments, profile editing, avatar upload, Dark/Light theme toggle, study approval, drift alert review) work identically and pass contrast checks in both themes.

**Acceptance Scenarios**:

1. **Given** a user opens `/study/[id]`, **When** viewing the page, **Then** it renders a double-framed Study Detail header with RPG stat grid, `Full-Text` vs. `Abstract-Only` badge, `#FED7AA` Limitations callout, `PubMed/DOI` link, subordinate secondary creator video shelf, and nested discussion thread with clickable commenter links to `/profile/[id]`.
2. **Given** a signed-in user opens the top-right account menu or visits `/profile`, **When** toggling between Dark (default) and Light (`#F8FAFC` / `#FFFFFF`) themes, **Then** the selected theme applies immediately across all surfaces, persists as the user's preference, and maintains WCAG AA (`>= 4.5:1`) text contrast.
3. **Given** a user visits `/profile` or `/profile/[id]`, **When** viewing the profile, **Then** the user's character card uses double-frame RPG styling, displays the avatar (or 2-letter initials fallback), display name, role tag, bio, and activity history tabs (with editing and avatar upload on `/profile` and read-only view on `/profile/[id]`).
4. **Given** an administrator visits `/admin/review`, **When** reviewing queued studies and drift alerts, **Then** standard queue items use clean deep-void rows while `CONSENSUS DRIFT` diff alerts use focal double-frame RPG borders, preserving all approval and moderation actions.

---

### Edge Cases

- **Hero Backdrop Load / Slow Network**: If the hero backdrop image takes time to load, the hero container maintains its aspect/height with `#070A12` background color so layout shift is avoided and the stacked `SBL NEWS` logo and Search HUD remain immediately readable.
- **Sticky Search HUD on Mobile & Narrow Viewports**: When scrolling past the hero on small viewports (`375px` width), the sticky Search & Filter HUD must not overflow horizontally or obscure feed items; study-design pills wrap or scroll cleanly within the container.
- **Empty Search / Zero Matching Filter Results**: When a combination of filters (e.g., `Trained Lifters Only` + `Meta-Analysis` + `Daily`) yields 0 studies, the feed displays a clean, borderless deep-void empty state with a single-click reset action and hides or disables the pagination bar.
- **Pagination Out-of-Bounds**: Navigating to an invalid or out-of-range page number (e.g., `?page=999` or `?page=0`) gracefully clamps or redirects to a valid page without crashing or breaking ISR.
- **Theme Persistence & Unauthenticated Default**: Unauthenticated visitors always start in Deep-Void Dark Mode unless they explicitly toggle Light Mode locally; authenticated users' saved theme preference overrides the default on sign-in.
- **Contrast in Both Themes**: Solid pastel semantic badges (`#A7F3D0`, `#BAE6FD`, `#FDE68A`, `#BBF7D0`, `#FED7AA`) must always pair with `#0F172A` dark ink text regardless of whether Dark or Light theme is active.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST set Deep-Void Dark Mode (`#070A12` canvas, `#0F172A` subtle surface, `#1E293B` dividers, `#F8FAFC` primary titles, `#CBD5E1` body copy, `#38BDF8` Sky Blue accent) as the default theme for all routes, while preserving opt-in Light Mode (`#F8FAFC` canvas, `#FFFFFF` surface, `#0F172A` ink, `#475569` muted text) via the account menu and `/profile`.
- **FR-002**: The system MUST NOT introduce purple, violet, or indigo hues, smooth CSS gradients, mesh backgrounds, glassmorphism (`backdrop-blur`), blurry drop-shadows, parallax effects, or heavy GIFs on any route or theme.
- **FR-003**: On `/` only, the system MUST render the static pixel-art Research Lab hero backdrop (`/img/hero-lab.webp`, `<= 150 KB`, crisp pixelated rendering) at the top of the page, seamlessly blending its bottom edge into the `#070A12` canvas, with the stacked `SBL NEWS` pixel wordmark (`48px–64px`, `6px 6px 0px #000000` shadow) and 1-line uppercase pixel subtitle overlaid in the upper-center sky area.
- **FR-004**: On `/`, the system MUST place the 3-tier Search & Filter HUD (`Daily | Weekly | Top`, `Trained Lifters Only`, study count, 6 study-design pills, search input, and Sky Blue `SEARCH` & `ASK AI` arcade buttons) in the lower-hero slot inside a `2px solid #38BDF8` retro-RPG container that transitions cleanly to sticky on scroll.
- **FR-005**: The system MUST render a minimal, unobtrusive top navigation bar (`Feed`, `Guidelines`, `Methodology`, and a `32x32` square account/avatar menu) across all routes.
- **FR-006**: On `/` and `/search`, the system MUST center the study feed in a `max-w-4xl` (`896px`) reading column on `#070A12` with generous vertical spacing, removing bright `#E2E8F0` box outlines around individual study items in favor of borderless rows with `1px solid #1E293B` bottom dividers (and subtle `#0F172A` hover tint).
- **FR-007**: Each study item in `/` and `/search` MUST include a left-anchored flat-colored square pixel emblem tile (`56x56`–`64x64`, colored by tier: `#A7F3D0` Meta-Analysis scroll, `#BAE6FD` RCT flask, `#FDE68A` Trained barbell, `#E2E8F0` other) paired with a clickable upvote trigger (`#38BDF8` when active), plus monospace journal/year and stat chips, bold study title, solid pastel semantic and `Full-Text`/`Abstract-Only` badges, a 2-sentence takeaway (`65ch–70ch`), and flat rectangular arcade action buttons (`DISCUSSION (N)`, `PUBMED / DOI ↗`).
- **FR-008**: The system MUST paginate study results at 12 studies per page on `/` and `/search` with a chunky retro arcade pagination bar (`< PREV`, `PAGE X / Y`, `NEXT >`) while preserving Incremental Static Regeneration (ISR) on `/` and `/guidelines`.
- **FR-009**: The `"Ask AI"` panel on `/` and `/search` MUST render as a focal `2px solid #38BDF8` double-frame RPG dialog (`#0F172A` surface) with a `#38BDF8` header strip, pixel title, monospace quota HUD (`X/5 LEFT` or `ADMIN • UNLIMITED`), synthesis prose with clickable `#BAE6FD` inline citations (`[1]`), grounded/cached status footer, and the existing Google/GitHub OAuth teaser for logged-out visitors.
- **FR-010**: Secondary routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) MUST NOT display the tall hero backdrop and MUST open with compact pixel-font `h1` headers.
- **FR-011**: On `/guidelines`, the 3 Core Evidence Hubs and 4-column Indexed Training Variables MUST render as borderless gallery tiles topped by vibrant flat-colored pixel-art emblem blocks (`112px`–`120px` tall), followed by pixel titles, `GRADE A/B/C` stamps, summaries, anchor citations, and changelog.
- **FR-012**: On `/methodology`, the 5 pillars (`PILLAR 01`–`PILLAR 05`) MUST render as spacious sections separated by `1px` dark dividers with colored `32x32` pixel icon tiles, readable prose, and `#1E293B`-divided monospace scoring tables.
- **FR-013**: On `/study/[id]`, `/profile`, `/profile/[id]`, and `/admin/review`, the system MUST apply the deep-void low-clutter aesthetic while reserving double-frame RPG borders for the Study Detail header, Profile character card, `#FED7AA` Limitations callout, and `/admin/review` `CONSENSUS DRIFT` diff alerts.
- **FR-014**: The system MUST enforce typography hierarchy across all routes: `Silkscreen` (`400`/`700`) for the `SBL NEWS` wordmark, all `h1` titles, major section headings, and primary arcade CTA buttons; `Space Grotesk` (`700`) for study titles; `Inter` (`15px–16px`, `leading-relaxed`, `65ch–70ch`) for takeaways and prose; and `JetBrains Mono` for badges, study metrics, upvote counts, timestamps, pagination readouts, and quota counters.
- **FR-015**: The system MUST preserve 100% functional parity across all 8 approved page routes (`/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, `/profile/[id]`) and 2 internal Route Handlers (`/auth/callback`, `/api/ai-search`), including all existing filters, OAuth flows, quota/cache rules, RBAC protections, and zero new external icon/animation/UI libraries.

### Key Entities

- **Study Feed Item**: Visual representation of a peer-reviewed study containing deterministic tier classification (determining pixel emblem color/icon), upvote state and count, journal/year metadata, sample/duration metrics, title, semantic/inspection-depth badges, 2-sentence takeaway, discussion count, and external DOI/PubMed link.
- **Search & Filter HUD**: Interactive command deck encapsulating timeframe selection (`Daily | Weekly | Top`), `Trained Lifters Only` toggle, live matching study count, 6 study-design filter pills, text query input, and `SEARCH` / `ASK AI` triggers.
- **Pixel Emblem Tile**: Flat-colored square or wide container pairing a semantic tier/category background color with a lightweight inline crisp-edge pixel icon (`56x56`–`64x64` on feed items, `112px`–`120px` on guidelines, `32x32` on methodology).
- **Theme Preference**: User-selectable display mode (`dark` default, `light` opt-in) persisted for authenticated users and toggled via the account menu or `/profile`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the 8 approved user-facing routes render in Deep-Void Dark Mode by default and support opt-in Light Mode with WCAG AA (`>= 4.5:1`) text contrast across all headings, body copy, metrics, and semantic badges.
- **SC-002**: The home page (`/`) renders the static hero backdrop (`<= 150 KB`) seamlessly blended into `#070A12` with zero bright white card outlines on feed items and displays 12 studies per page via working pagination controls while retaining static/ISR delivery for `/` and `/guidelines`.
- **SC-003**: 100% of existing interactive controls—including timeframe tabs, `Trained Lifters Only` toggle, 6 study-design pills, keyword/semantic search, `"Ask AI"` synthesis and OAuth prompt, upvotes, nested discussions, profile editing/avatar upload, and admin review/drift alerts—remain operable with zero regressions.
- **SC-004**: All automated type checks, linting, and unit tests in the web workspace pass after the redesign with zero errors or skipped assertions.

## Assumptions

- **Hero Backdrop Asset**: An existing `web/public/img/hero-lab.jpg` asset is present in the repository; per Constitution v1.4.0, it will be converted/optimized to `/web/public/img/hero-lab.webp` (`<= 150 KB`) so the static hero backdrop meets the free-tier asset budget and matches the `#070A12` bottom-edge blend. (Note: `/web/public/img/` is used consistently with existing repository assets rather than `/web/public/images/`.)
- **Pagination Size**: Feed pagination defaults to 12 studies per page on both `/` and `/search` (within Constitution v1.4.0's `10–12` studies/page range).
- **No Backend Schema Changes**: Because this is a pure UI/layout redesign preserving 100% feature parity, existing database tables, RPCs (`search_studies_hybrid`, `check_and_increment_ai_quota`), and `/api/ai-search` contracts remain unchanged unless minor query-parameter pagination support is needed on `/`.
