# Phase 0 Research: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Feature Branch**: `009-retro-rpg-gallery-ui`  
**Date**: 2026-11-30  
**Spec**: [spec.md](./spec.md)

## Overview

This research consolidates architectural and visual-engineering decisions required to transform `/web` from a boxed Neo-Brutalist dashboard into the **Wizardshock-inspired 16-Bit Retro-RPG Gallery** aesthetic mandated by **Constitution v1.4.0** (Principle III), while preserving 100% functional parity across all 8 approved page routes and 2 internal Route Handlers.

---

## Decision 1: Default Deep-Void Dark Theme (`#070A12`) & Opt-In Light Mode (`[data-theme="light"]`)

- **Decision**:
  - Set Deep-Void Dark Mode (`data-theme="dark"` / `:root` default) as the baseline theme across `/web` in `web/src/app/globals.css`, `web/src/app/layout.tsx`, `web/src/lib/theme.ts`, and `web/src/components/layout/account-profile-provider.tsx`.
  - Define `:root` (and `:root[data-theme="dark"]`) with Constitution v1.4.0 tokens:
    - `--color-canvas: #070A12` (matches the bottom night-sky/floor blend of `/img/hero-lab.webp`)
    - `--color-surface: #0F172A` (subtle secondary elevation)
    - `--color-divider: #1E293B` (quiet `1px` hairline dividers)
    - `--color-ink: #F8FAFC` (primary titles & metrics)
    - `--color-body: #CBD5E1` (long-form takeaways & prose)
    - `--color-muted: #94A3B8` (secondary captions/metadata)
    - `--color-accent: #38BDF8` (Sky Blue primary accent)
    - `--color-accent-ink: #0F172A` (dark ink on Sky Blue and pastel badges)
    - `--color-border: #38BDF8` / `--color-hud-border: #38BDF8` (focal HUD border) and `--color-shadow: #020617`
  - Define `:root[data-theme="light"]` as the opt-in light mode override:
    - `--color-canvas: #F8FAFC`
    - `--color-surface: #FFFFFF`
    - `--color-divider: #E2E8F0`
    - `--color-ink: #0F172A`
    - `--color-body: #0F172A`
    - `--color-muted: #475569`
    - `--color-border: #0F172A`
    - `--color-shadow: #0F172A`
  - Update the inline pre-paint script in `web/src/app/layout.tsx` so `document.documentElement.dataset.theme` defaults to `"dark"` unless `localStorage.getItem("sbl_theme") === "light"`, and update `clearStoredThemeAndResetToDefault()` (replacing `clearStoredThemeAndResetToLight()`) to reset unauthenticated/signed-out sessions to `"dark"` (while preserving local unauthenticated theme toggling via `localStorage`).
- **Rationale**:
  - Constitution v1.4.0 mandates Deep-Void Dark Theme (`#070A12`) as the default for new and unauthenticated visitors so the Research Lab hero backdrop blends seamlessly into the reading canvas without a flash of white background.
  - Keeping `[data-theme="light"]` wired to `localStorage` and `profiles.theme_preference` preserves full user choice and WCAG AA (`>= 4.5:1`) contrast across all 8 routes.
- **Alternatives Considered**:
  - *Keep Light Mode as CSS `:root` and toggle Dark via JS after mount*: Rejected because it causes a flash of light canvas (`#F8FAFC`) before hydration and violates FR-001.
  - *Remove Light Mode completely*: Rejected because Constitution v1.4.0 explicitly requires `[data-theme="light"]` as an opt-in user-selectable toggle in the top-right account menu and `/profile`.

---

## Decision 2: Hero Backdrop Asset Optimization (`/web/public/img/hero-lab.webp` <= 150 KB) & Scoped `/` Hero Architecture

- **Decision**:
  - Convert and optimize the existing `web/public/img/hero-lab.jpg` (`1.76 MB`) into `web/public/img/hero-lab.webp` at `<= 150 KB` during implementation using a deterministic build/asset script (Python Pillow or Node/sharp/cwebp), ensuring crisp pixel art preservation and a seamless `#070A12` bottom edge transition.
  - Render the hero backdrop exclusively on `/` (`web/src/app/page.tsx`) with `image-rendering: pixelated`, zero parallax, and a deterministic bottom fade/blend into `#070A12` (`linear-gradient(to bottom, transparent 70%, #070A12 100%)` strictly for blending the raster image edge into `#070A12`, never decorative gradients on UI cards).
  - Overlay the stacked `SBL NEWS` pixel wordmark (`font-pixel`, `48px–64px`, `text-shadow: 6px 6px 0px #000000`) and 1-line uppercase pixel subtitle (`DAILY EXERCISE SCIENCE • DETERMINISTIC EVIDENCE`) in the upper-center sky area of the hero.
  - Place the interactive 3-tier Search & Filter HUD (`FilterBar`) in the lower-hero slot (Wizardshock `"VIEW COLLECTION"` focal position) framed in a `2px solid #38BDF8` retro-RPG container that transitions cleanly to `sticky` when scrolling down the feed.
  - All 7 secondary routes (`/guidelines`, `/search`, `/methodology`, `/study/[id]`, `/profile`, `/profile/[id]`, `/admin/review`) omit the tall hero backdrop and open with compact `Silkscreen` (`font-pixel`) `h1` page headers.
- **Rationale**:
  - Meets Constitution v1.4.0's strict `<= 150 KB` static asset cap for free-tier bandwidth protection and scopes the tall visual backdrop strictly to `/` so secondary reference/utility pages remain immediately scannable.
- **Alternatives Considered**:
  - *Serve `hero-lab.jpg` (1.76 MB) directly*: Rejected because it exceeds the Constitution v1.4.0 `<= 150 KB` asset cap by >11x.
  - *Render the tall hero banner inside `RootLayout` across all routes*: Rejected because Constitution v1.4.0 and FR-003/FR-010 explicitly forbid the tall hero backdrop on secondary routes.

---

## Decision 3: Breathable `max-w-4xl` Reading Column & Elimination of Box-Inside-a-Box Card Clutter

- **Decision**:
  - Refactor standard feed rows (`StudyCard`), guideline items (`HubGrid`, `VariableDirectory`), methodology pillars (`/methodology`), and pending study queue rows (`PendingStudiesTable`) so they sit directly on the `#070A12` canvas (or subtle `#0F172A` surface elevation) separated by `1px solid var(--color-divider)` (`#1E293B` in dark mode) hairline dividers instead of `2px solid #E2E8F0` box outlines.
  - Center the primary study feed on `/` and `/search` inside a breathable `max-w-4xl` (`896px`) reading column (`mx-auto max-w-4xl`). On `/`, keep the Top Contributors (`TopUsersRail`) accessible as a quiet, collapsible or compact gallery bar above/beside the feed without boxing the study rows in heavy `2px` white borders.
  - Reserve `2px solid` high-contrast borders (`#38BDF8` / `#E2E8F0`), `4px 4px 0px` hard offset shadows (`shadow-card`), and double-frame RPG dialog borders (`rpg-dialog-frame`) strictly for focal interactive HUDs:
    1. Search & Filter Command Deck (`FilterBar` on `/` and `AiSearchWorkspace` search deck on `/search`)
    2. `"Ask AI"` Synthesis Panel (`AiSynthesisPanel`) and `AskAiOAuthPrompt`
    3. Study Detail Header Dossier (`MetadataBreakdown` header card) and `#FED7AA` Methodological Limitations callout
    4. Profile Character Sheet Header (`ProfilePage` / `PublicProfilePage` character card)
    5. `CONSENSUS DRIFT` diff alert cards (`ConsensusDriftCard` on `/admin/review`)
- **Rationale**:
  - Directly resolves the "box-inside-a-box" visual fatigue identified in Constitution v1.4.0 while making focal RPG dialogs (`Ask AI`, Search HUD, `Consensus Drift`) pop with authentic 16-bit hierarchy.
- **Alternatives Considered**:
  - *Keep `2px` borders on every `StudyCard` and just darken the background*: Rejected because Constitution v1.4.0 explicitly prohibits bright `2px` `#E2E8F0` box outlines on standard feed items, guideline cards, and methodology pillars.

---

## Decision 4: Wizardshock-Style Flat-Colored Pixel Emblem Tiles & Inline `crispEdges` SVGs

- **Decision**:
  - Introduce a reusable `PixelEmblemTile` component (`web/src/components/ui/pixel-emblem-tile.tsx`) and expand `web/src/components/ui/pixel-icons.tsx` with `< 2 KB` inline `shape-rendering="crispEdges"` pixel-art SVGs (`Scroll` for Meta-Analysis/Systematic Review, `Flask` for RCT/Controlled Trial, `Barbell` for Trained Population / Hypertrophy, `Document` for other designs, `Lightning` for Maximal Strength, `AppleHeart` for Recovery & Nutrition, `TerminalCrystal` for Ask AI, and 5 Pillar icons for `/methodology`).
  - **Study Feed Items (`/` & `/search`)**: Render a left-anchored column combining a `56x56` (`w-14 h-14` / `sm:w-16 sm:h-16`) flat-colored square pixel emblem tile matched deterministically to the study's evidence tier:
    - Meta-Analysis / Systematic Review: `#A7F3D0` (`bg-badge-meta`) + Pixel Scroll SVG
    - RCT (>= 8 weeks, Human): `#BAE6FD` (`bg-badge-rct`) + Pixel Flask SVG
    - Trained Population (when not Meta/RCT or as tier highlight): `#FDE68A` (`bg-badge-trained`) + Pixel Barbell SVG
    - Other designs: `#E2E8F0` + Pixel Document SVG
    Paired directly beneath or beside the clickable `UpvoteButton` (`#38BDF8` active state).
  - **`/guidelines` Core Hubs & Variable Cards**: Top each borderless gallery tile with a full-width `112px–120px` (`h-28` / `h-30`) flat-colored pixel emblem header block with a centered `32x32`–`40x40` crisp pixel sprite matched to the domain (`#A7F3D0`, `#BAE6FD`, `#FDE68A`, `#BBF7D0`, `#FED7AA`).
  - **`/methodology` Pillars (`PILLAR 01`–`PILLAR 05`)**: Pair each `Silkscreen` pillar heading with a `32x32` (`w-8 h-8`) colored pixel icon tile.
- **Rationale**:
  - Replicates Wizardshock's signature visual rhythm—vibrant flat-colored pixel-art emblem blocks floating on a quiet `#070A12` gallery canvas—at zero external dependency cost and `< 2 KB` per inline SVG.
- **Alternatives Considered**:
  - *External raster PNG sprites for each study tier*: Rejected because inline `crispEdges` SVGs scale cleanly at `32x32`, `56x56`, and `120px` heights with zero additional HTTP requests.

---

## Decision 5: 12-Studies-Per-Page Arcade Pagination on `/` and `/search` Preserving ISR

- **Decision**:
  - Create a reusable chunky retro arcade pagination component (`ArcadePagination` in `web/src/components/ui/arcade-pagination.tsx`) rendering `< PREV`, `PAGE X / Y`, and `NEXT >` using `Silkscreen` / `JetBrains Mono` typography, `2px` border controls, and snappy `active:translate-x-[2px] active:translate-y-[2px]` press states.
  - **On `/` (ISR-cached `HomePage` + `FeedClient`)**:
    - `HomePage` (`export const revalidate = 3600`) continues to fetch `initialStudies` (`getFeedStudies(100)`) at build/revalidation time without reading dynamic request `searchParams` on the server, preserving 100% static/ISR caching on Vercel Hobby.
    - `FeedClient` slices `filteredAndSorted` into pages of `PAGE_SIZE = 12` studies, resets to page `1` whenever `tab`, `studyDesign`, or `trainedOnly` changes, clamps out-of-range page numbers (`1..totalPages`), and synchronizes `?page=N` client-side (via `window.history` / URL state) without triggering a dynamic server render on `/`.
  - **On `/search` (`SearchPage`)**:
    - Accept an optional `page` query parameter in `HybridSearchSchema` (default `1`, coerced integer, clamped gracefully to `[1, totalPages]` so out-of-bounds values like `?page=0` or `?page=999` never error or crash).
    - Fetch up to `50` matching hybrid results from `search_studies_hybrid` (preserving existing bounded egress) and slice/paginate at `12` studies per page (`PAGE_SIZE = 12`), rendering `ArcadePagination` with links/controls preserving active search query and deterministic filter parameters.
- **Rationale**:
  - Keeps `/` 100% ISR-cached (satisfying Principle I and FR-008) while providing identical 12-study gallery pacing and out-of-bounds clamping on both `/` and `/search`.
- **Alternatives Considered**:
  - *Server-side `searchParams.page` on `/`*: Rejected because reading `searchParams` in Next.js App Router `app/page.tsx` opts `/` into dynamic rendering and breaks ISR (`revalidate = 3600`), violating Principle I.

---

## Decision 6: Strict 4-Font Typography Hierarchy Enforcement

- **Decision**:
  - Configure and audit typography classes across all 8 routes:
    1. **`Silkscreen` (`font-pixel`, weights `400`/`700`)**: Stacked `SBL NEWS` hero wordmark, all `h1` page titles (`/guidelines`, `/search`, `/methodology`, `/study/[id]` header label, `/profile`, `/profile/[id]`, `/admin/review`), major section headings (`CORE EVIDENCE HUBS`, `INDEXED VARIABLES`, `PILLAR 01`–`PILLAR 05`), and primary arcade CTA buttons (`SEARCH`, `ASK AI`, `DISCUSSION (N)`, `< PREV`, `NEXT >`). Never applied to study titles or long-form reading copy.
    2. **`Space Grotesk` (`font-display`, weight `700`)**: Study titles on feed rows, `/study/[id]` study title, guideline variable titles, and subheadings.
    3. **`Inter` (`font-sans`, `15px–16px`, `leading-relaxed`, `max-w-[65ch]` to `max-w-[70ch]`, `#CBD5E1` in dark mode / `#0F172A` in light mode)**: Study 2-sentence takeaways, AI synthesis prose, guideline consensus summaries, methodology prose, and discussion comments.
    4. **`JetBrains Mono` (`font-mono`)**: Semantic & inspection badges, study metrics (`n=42`, `10W`, `Score 85`), upvote counts, avatar initials, timestamps, pagination readouts (`PAGE 1 / 4`), and AI quota counters (`4/5 LEFT`, `ADMIN • UNLIMITED`).
- **Rationale**:
  - Directly enforces Constitution v1.4.0 Principle III and FR-014, balancing 16-bit arcade flavor on display/CTA headers with effortless academic readability on study titles and prose.
- **Alternatives Considered**:
  - *Set all `h1–h4` globally to `font-pixel` in `globals.css`*: Rejected because `h2`/`h3` are used for study titles, which MUST remain `Space Grotesk` (`700`) per Principle III. Instead, apply `font-pixel` explicitly to `h1` and designated section headings/arcade CTAs.
