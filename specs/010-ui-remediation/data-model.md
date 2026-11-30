# Phase 1 Data & View-Model Design: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation (`010-ui-remediation`)

**Date**: 2026-11-30  
**Branch**: `010-ui-remediation`  
**Spec**: [spec.md](./spec.md)

## Overview

`010-ui-remediation` is a frontend layout, visual hierarchy, and spatial remediation confined to `/web`. It introduces **zero** PostgreSQL database schema migrations, RPC changes, or `/pipeline` model modifications. All existing Supabase projections (`StudySummary`, `TopAuraUser`, `AccountProfile`) remain unchanged.

To coordinate the title-adjacent hero search bar (`#feed-search-q`, `SEARCH`, `ASK AI`) inside the full-bleed `/` hero banner with the interactive filter controls (`Daily | Weekly | Top` timeframe tabs, `Trained Lifters Only` toggle, and `Filter by study design` pills) at the top of the right-hand research feed column, this feature formalizes the client-side view-state entities below.

---

## 1. Shared Home Feed Filter & Search View State (`FeedFilterState`)

Used to synchronize active filter selections between the hero search bar (positioned directly below the `SBL NEWS` title and `DAILY RESISTANCE-TRAINING RESEARCH` subtitle) and the research feed column (`FeedClient` / `FilterBar`).

| Field | Type | Default | Validation / Constraints | Description |
|-------|------|---------|--------------------------|-------------|
| `tab` | `FeedTab` (`"daily" \| "weekly" \| "top"`) | `"daily"` | Enum validated via `FeedTab` | Active timeframe/ranking tab for the research feed. Changing `tab` resets `currentPage` to `1`. |
| `studyDesign` | `StudyDesignType \| "all"` | `"all"` | `"all" \| "meta_analysis" \| "systematic_review" \| "rct" \| "controlled_trial" \| "cohort_observational"` | Active study-design filter pill. Serialized as `study_design` into `/search` URLs when non-`"all"`. Changing `studyDesign` resets `currentPage` to `1`. |
| `trainedOnly` | `boolean` | `false` | Boolean | Whether to filter for resistance-trained populations (`is_trained_population === true`). Serialized as `trained_only=true` into `/search` URLs when `true`. Changing `trainedOnly` resets `currentPage` to `1`. |
| `totalCount` | `number` | `initialStudies.length` | Non-negative integer | Count of studies matching the active `tab`, `studyDesign`, and `trainedOnly` filters. |

### State Transitions

1. **Filter Toggle (`tab`, `studyDesign`, `trainedOnly`)**:
   - Triggered in the research feed filter bar (`FilterBar`).
   - Recomputes `filteredAndSorted` studies in `FeedClient`, resets pagination `currentPage` to `1`, updates `totalCount`, and immediately updates the shared `studyDesign` and `trainedOnly` context consumed by the hero search bar.
2. **Standard Search Submission (`SEARCH` button or Enter key in `#feed-search-q`)**:
   - Reads current `searchQuery` from the hero search input plus active `studyDesign` and `trainedOnly` from `FeedFilterState`.
   - Calls `buildStandardSearchPath({ query: searchQuery, studyDesign, trainedOnly })` and navigates to `/search?...`.
3. **Ask AI Action (`ASK AI` button in hero search bar)**:
   - **If `authLoading === true`**: No-op.
   - **If `!profile` (unauthenticated visitor)**: Toggles `oauthPromptOpen` to render the inline `AskAiOAuthPrompt` double-frame RPG dialog directly beneath the search bar inside the hero area, preserving `query`, `studyDesign`, and `trainedOnly` in the OAuth redirect return path.
   - **If `profile` (authenticated user) and `searchQuery.trim().length < 3`**: Displays inline validation alert (`#feed-search-validation`: `"Enter at least 3 characters to ask AI."`) and focuses `#feed-search-q`.
   - **If `profile` and `searchQuery.trim().length >= 3`**: Calls `buildAskAiReturnPath({ query: trimmed, studyDesign, trainedOnly })` and navigates to `/search?q=...&ai=1...`.

---

## 2. `BrandLogo` View-Model Props (`BrandLogoProps`)

Located in `web/src/components/layout/brand-logo.tsx`. Extended with an `xl` variant for prominent hero/header branding while preserving `sm`, `md`, and `lg`.

| Prop | Type | Default | Pixel Dimensions / Classes | Usage |
|------|------|---------|----------------------------|-------|
| `size` | `"sm" \| "md" \| "lg" \| "xl"` | `"sm"` | `sm`: `32x32` (`h-8 w-8`)<br>`md`: `40x40` (`h-10 w-10`)<br>`lg`: `48x48` (`h-12 w-12`)<br>`xl`: `64x64` mobile / `80x80` desktop (`h-16 w-16 sm:h-20 sm:w-20`, `width={80} height={80}`) | `xl` used in the `/` hero focal area above/beside the `SBL NEWS` title; `sm`/`md`/`lg` preserved across `TopNav`, `/methodology`, and empty states. |
| `alt` | `string` | `""` | Decorative (`aria-hidden="true"`) when `alt === ""`; announced when non-empty `alt` is passed. | Accessibility compliance when paired with adjacent `"SBL NEWS"` text. |
| `className` | `string \| undefined` | `undefined` | Merged via `cn(...)` | Optional layout/spacing class overrides. |

---

## 3. `FilterBar` Display Mode Contract (`FilterBarProps`)

Located in `web/src/components/feed/filter-bar.tsx`. Supports rendering either the full combined filter & search deck (default, preserving existing unit test contracts) or splitting the title-adjacent search bar (`"search-only"`) from the feed filter deck (`"filters-only"`).

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `mode` | `"full" \| "search-only" \| "filters-only"` | `"full"` | `"full"`: renders both the search `<form>` (at the top) and the timeframe/study-design filter rows.<br>`"search-only"`: renders the title-adjacent hero search bar (`#feed-search-q`, `SEARCH`, `ASK AI`, validation alert, and `AskAiOAuthPrompt`).<br>`"filters-only"`: renders the sticky feed filter deck (`QUEST BOARD • FILTER & SEARCH DECK`, live study count, `Daily \| Weekly \| Top` tabs, `Trained Lifters Only` toggle, and `Filter by study design` pills). |
| `tab` | `FeedTab` | `"daily"` (via context fallback) | Active timeframe tab. |
| `onTabChange` | `(tab: FeedTab) => void` | Context setter | Callback when timeframe tab changes. |
| `studyDesign` | `StudyDesignType \| "all"` | `"all"` (via context fallback) | Active study-design filter. |
| `onStudyDesignChange` | `(design: StudyDesignType \| "all") => void` | Context setter | Callback when study-design pill is clicked. |
| `trainedOnly` | `boolean` | `false` (via context fallback) | Active trained-population filter state. |
| `onTrainedOnlyChange` | `(trainedOnly: boolean) => void` | Context setter | Callback when `Trained Lifters Only` is toggled. |
| `totalCount` | `number` | `0` (via context fallback) | Active filtered study count. |

---

## 4. Home Page Spatial Layout Regions (`web/src/app/page.tsx`)

| Region | Viewport Scope | Layout & Sizing Rules | Child Entities |
|--------|----------------|-----------------------|----------------|
| **Full-Bleed Space Hero Banner** | All viewports (`320px` to `2560px+`) | Full viewport width (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -mt-6 overflow-hidden bg-canvas`), backdrop `img` `src="/img/space.png"`, bottom fade `bg-gradient-to-b from-transparent to-canvas`. | 1. `<BrandLogo size="xl" />`<br>2. `<h1 className="font-pixel ... text-[#F8FAFC]">SBL NEWS</h1>`<br>3. `<p className="font-pixel ... text-[#CBD5E1]">DAILY RESISTANCE-TRAINING RESEARCH</p>`<br>4. Title-adjacent Search Bar (`FilterBar mode="search-only"` inside a centered `max-w-3xl` focal container directly below the subtitle). |
| **Wide Two-Column Main Content Container** | Desktop (`lg: >= 1024px`) & Mobile/Tablet (`< 1024px`) | Full-bleed breakout wrapper (`w-screen relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]`) containing a centered wide website container (`mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12`) with a two-column grid (`grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)] lg:gap-8`). | **Left Column (`TopUsersRail`)**: `260px` (`lg`) / `280px` (`xl`) sticky Aura leaderboard card on desktop; collapsible top strip on `< lg`.<br>**Right Column (`FeedClient`)**: `minmax(0, 1fr)` (`>= 70%` of content width on desktop) containing `FilterBar mode="filters-only"`, 12-per-page `StudyCard` list, and `ArcadePagination`. |
