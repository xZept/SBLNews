# Phase 1 Data Model: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Feature Branch**: `009-retro-rpg-gallery-ui`  
**Date**: 2026-11-30  
**Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Overview

This feature is a pure UI, design-system, and client/view-model redesign within `/web`. It introduces **zero PostgreSQL schema migrations** and preserves all existing Supabase tables (`studies`, `guidelines`, `consensus_drift_alerts`, `profiles`, `votes`, `comments`, `comment_endorsements`, `secondary_commentaries`, `ai_search_cache`, `user_ai_quotas`) and RPCs (`search_studies_hybrid`, `check_and_increment_ai_quota`, `get_my_account_profile`).

Below are the UI/view-model entities, deterministic tier mappings, pagination models, and theme state transitions governed by the redesign.

---

## 1. Entity: `PixelEmblemTier` (Deterministic Emblem Mapping)

Maps a `StudySummary`, `GuidelineHubType`, `GuidelineWithAnchors`, or Methodology Pillar to its Wizardshock-style flat-colored pixel emblem tile (`56x56`–`64x64` on feed items, `112px`–`120px` on `/guidelines`, `32x32` on `/methodology`).

### Fields
- `tierKey`: `"meta_analysis" | "rct_long" | "trained_population" | "general_study" | "hub_hypertrophy" | "hub_strength" | "hub_recovery" | "pillar_01" | "pillar_02" | "pillar_03" | "pillar_04" | "pillar_05"`
- `bgColorToken`:
  - `#A7F3D0` (`bg-badge-meta`) — Meta-Analysis / Systematic Review / Hypertrophy Hub / Pillar 01
  - `#BAE6FD` (`bg-badge-rct`) — RCT (`>= 8` weeks, Human) / Maximal Strength Hub / Pillar 02
  - `#FDE68A` (`bg-badge-trained`) — Trained Lifters Population / Pillar 04
  - `#BBF7D0` (`bg-badge-fulltext`) — Recovery & Nutrition Hub / Pillar 03
  - `#FED7AA` (`bg-badge-abstract`) — Limitations / Warning / Pillar 05
  - `#E2E8F0` (`bg-[#E2E8F0]`) — Other / General Study Designs
- `inkColorToken`: Always `#0F172A` (`text-accent-ink`) across both Dark and Light themes (FR-007, Edge Cases).
- `iconName`: `"scroll" | "flask" | "barbell" | "document" | "lightning" | "recovery" | "shield"`
- `dimensions`:
  - `"feed"`: `56x56` (`h-14 w-14 sm:h-16 sm:w-16`)
  - `"guideline"`: `112px–120px` tall (`h-28 sm:h-30 w-full`)
  - `"methodology"`: `32x32` (`h-8 w-8`)

### Deterministic Resolution Rule (Study Feed Item)
1. If `study.study_design === "meta_analysis" || study.study_design === "systematic_review"` -> `bg-badge-meta` (`#A7F3D0`) + `scroll` pixel icon.
2. Else if `study.study_design === "rct" && (study.duration_weeks ?? 0) >= 8` -> `bg-badge-rct` (`#BAE6FD`) + `flask` pixel icon.
3. Else if `study.is_trained_population === true` -> `bg-badge-trained` (`#FDE68A`) + `barbell` pixel icon.
4. Else if `study.study_design === "rct" || study.study_design === "controlled_trial"` -> `bg-badge-rct` (`#BAE6FD`) + `flask` pixel icon.
5. Else -> `bg-[#E2E8F0]` + `document` pixel icon.

---

## 2. Entity: `FeedPaginationState` (12-Studies-Per-Page View Model)

Controls gallery-paced pagination on `/` (client-side over ISR payload) and `/search` (server/URL-driven over hybrid search results).

### Fields
- `currentPage`: `number` (1-indexed integer, clamped to `[1, totalPages]`)
- `pageSize`: `12` (constant `FEED_PAGE_SIZE = 12`, satisfying FR-008 and Constitution `10–12` range)
- `totalItems`: `number` (`>= 0`)
- `totalPages`: `number` (`Math.max(1, Math.ceil(totalItems / pageSize))`)
- `hasPrevPage`: `boolean` (`currentPage > 1`)
- `hasNextPage`: `boolean` (`currentPage < totalPages`)
- `visibleItems`: `StudySummary[]` (`items.slice((currentPage - 1) * pageSize, currentPage * pageSize)`)

### Validation & Clamping Rules
- Any non-numeric, `<= 0`, or `NaN` page parameter clamps deterministically to `1`.
- Any `page > totalPages` clamps deterministically to `totalPages`.
- When `totalItems === 0`, the empty state renders and the pagination bar is hidden.
- On `/`, changing `tab` (`Daily | Weekly | Top`), `studyDesign`, or `trainedOnly` resets `currentPage` to `1`.

---

## 3. Entity: `ThemePreferenceState` (Default Deep-Void Dark Theme)

Manages active visual theme tokens across unauthenticated and authenticated sessions.

### Fields
- `activeTheme`: `"dark" | "light"` (Default: `"dark"`)
- `storageKey`: `"sbl_theme"` (`localStorage`)
- `domAttribute`: `document.documentElement.dataset.theme` (`"dark"` default, `"light"` opt-in)

### State Transitions
1. **Initial Unauthenticated Visit**:
   - No `localStorage["sbl_theme"]` entry exists -> Pre-paint script sets `data-theme="dark"` and `<meta name="color-scheme" content="dark">`.
2. **Unauthenticated / Authenticated Local Toggle**:
   - User toggles `Dark` / `Light` in `AccountBubble` or `/profile` -> `applyThemeToDocument(nextTheme, true)` updates `data-theme`, `<meta name="color-scheme">`, and `localStorage["sbl_theme"]`.
   - If authenticated, `updateThemePreferenceAction({ themePreference: nextTheme })` persists the choice to `public.profiles.theme_preference`.
3. **Authenticated Sign-In Hydration**:
   - `get_my_account_profile` returns `profile.theme_preference`. If the user has an explicit saved preference or local toggle, it synchronizes cleanly; new/unconfigured sessions default to `"dark"`.
4. **Sign-Out**:
   - `clearStoredThemeAndResetToDefault()` clears `localStorage["sbl_theme"]` and resets DOM `data-theme` to `"dark"` (Deep-Void default).

---

## 4. Entity: `StudyFeedItemViewModel` (Borderless Deep-Void Row)

Represents a single study row inside the centered `max-w-4xl` (`896px`) reading column on `/` and `/search`.

### Visual & Data Contract
- **Container**: Borderless `<article>` on `#070A12` canvas with `border-b border-divider` (`1px solid #1E293B` in dark mode, `1px solid #E2E8F0` in light mode) and subtle hover surface transition (`hover:bg-surface/60`). Zero bright `2px` `#E2E8F0` box outlines.
- **Left Anchor Column**:
  - `PixelEmblemTile` (`56x56`–`64x64`, flat pastel tier fill, `#0F172A` border & crisp pixel SVG)
  - `UpvoteButton` (`JetBrains Mono` count, `#38BDF8` Sky Blue fill when active)
- **Content Column**:
  - **Metadata Strip (`JetBrains Mono`)**: Journal name, publication year, published date, and stat chips (`n={sample_size_n}`, `{duration_weeks}W`, `SCORE {quality_score}`).
  - **Study Title (`Space Grotesk` `700`)**: Linked to `/study/[id]`.
  - **Badge Strip (`JetBrains Mono`)**: Solid pastel evidence design badge (`#A7F3D0` / `#BAE6FD`), inspection transparency badge (`Full-Text` `#BBF7D0` vs. `Abstract-Only` `#FED7AA`), and `Trained Lifters` badge (`#FDE68A`), all with `#0F172A` dark ink text.
  - **Takeaway (`Inter` `15px–16px`)**: 2-sentence takeaway (`leading-relaxed`, `max-w-[68ch]`, `text-body` `#CBD5E1` in dark mode / `#0F172A` in light mode).
  - **Arcade Action Row**: Flat rectangular arcade buttons (`DISCUSSION ({comment_count})` in `Silkscreen`, `PUBMED / DOI ↗`, and `Share`).
