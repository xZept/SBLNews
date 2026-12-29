# Feature Specification: UX Modes, Plain-English Copy, Social Flag & Bookmarks

**Feature Branch**: `feat/prelaunch-yoonet-upgrade`

**Created**: 2026-12-29

**Status**: Approved

**Input**: Bundle 1 (`020-ux-modes-terminology-and-bookmarks`) — Gym-Floor Mode (default) vs. Nerd Mode persistent toggle, plain-English terminology across Training Playbook (`/guidelines`), Video Breakdown (`/study/[id]`), Experience Level filter, and time-range defaults (`This Week`–`All Time` with legacy URL fallback), typed `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` feature flag (default `false`), and Saved Library / Bookmarks across navigation, feed cards, Video Breakdown, and Profile.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Switch Between Gym-Floor Mode and Nerd Mode (Priority: P1)

An everyday lifter opens SBL News on their phone between sets and sees a crisp, plain-English **Gym-Floor Mode** experience by default: concise actionable takeaways, plain-English confidence badges (`Strong Proof`, `Mixed Evidence`, `Early Debate`), quick topic tags, and a streamlined filter deck. When a coach or research enthusiast wants academic depth, they toggle **Nerd Mode** in the top navigation bar to unlock `GRADE A–D` evidence grades, academic filter terminology (`Trained Population`), peer-reviewed research anchors, and methodological limitations—with their choice remembered across reloads and synced to their account when signed in.

**Why this priority**: Reducing jargon and cognitive friction on first load is the core pre-launch UX upgrade; every downstream route (`/`, `/guidelines`, `/study/[id]`, `/search`) adapts to this preference.

**Independent Test**: Load `/` as a guest, confirm `Gym-Floor Mode` is active by default with zero hydration warnings, switch to `Nerd Mode`, reload the page, and verify `Nerd Mode` persists and reveals academic metadata on `/`, `/guidelines`, and `/study/[id]`.

**Acceptance Scenarios**:

1. **Given** a first-time visitor with no stored preference, **When** they open `/`, `/guidelines`, or `/study/[id]`, **Then** `Gym-Floor Mode` is active by default and displays plain-English copy without hydration warnings or flash of wrong mode.
2. **Given** a visitor in `Gym-Floor Mode`, **When** they toggle `Nerd Mode` in the top navigation bar and reload the page, **Then** `Nerd Mode` remains active across routes and reloads.
3. **Given** a signed-in member, **When** they toggle between `Gym-Floor Mode` and `Nerd Mode`, **Then** their preference persists to their private account profile and restores on sign-in without exposing the preference on their public `/profile/[id]` page.

---

### User Story 2 - Read Plain-English Training Playbook, Video Breakdowns & Practical Filters (Priority: P1)

A lifter browses `/`, `/guidelines`, and `/study/[id]` using plain-English gym-floor terminology: `/guidelines` is titled **Training Playbook** with plain-English confidence badges (`Strong Proof`, `Mixed Evidence`, `Early Debate`) that reveal the underlying `GRADE A–D` rating on hover/click or in `Nerd Mode`; `/study/[id]` is framed as **Video Breakdown** with **Key Takeaways** as the primary heading; feed and search filters use **Experience Level** (`All Levels`, `Beginner`, `Intermediate+`) with `Trained Population` shown only in `Nerd Mode` tooltips/labels; and feed time-range defaults show `This Week`, `This Month`, `This Year`, and `All Time` without empty `Past Hour` or `Past 24 Hours` buckets.

**Why this priority**: Eliminates academic jargon and empty-filter frustration across the primary reading journeys.

**Independent Test**: Inspect `/`, `/guidelines`, `/study/[id]`, and `/search` in both `Gym-Floor` and `Nerd` modes, and visit `/?t=hour` and `/?t=day` to verify graceful fallback to `This Week`.

**Acceptance Scenarios**:

1. **Given** a visitor on `/guidelines` in `Gym-Floor Mode`, **When** they scan the Core Hubs and Indexed Variables, **Then** the page is titled `Training Playbook`, confidence pills display `Strong Proof` (Grade A/B), `Mixed Evidence` (Grade C), or `Early Debate` (Grade D), and hovering/clicking a confidence badge or switching to `Nerd Mode` reveals the exact `GRADE A–D` label.
2. **Given** a visitor on `/study/[id]`, **When** the page renders in `Gym-Floor Mode`, **Then** the record header reads `Video Breakdown`, primary takeaways appear under `Key Takeaways` (concise 3-bullet "What to actually do" view), and switching to `Nerd Mode` reveals full structured claim contexts, peer-reviewed research anchors, and methodological limitations.
3. **Given** a visitor on `/` or `/search`, **When** they inspect time-range and experience filters, **Then** time-range options default to `This Week`, `This Month`, `This Year`, and `All Time`, experience filter reads `Experience Level` (`Beginner`, `Intermediate+`), and visiting legacy URLs `/?t=hour` or `/?t=day` cleanly maps to `This Week` without errors.

---

### User Story 3 - Save Videos to Personal Bookmarks / Saved Library (Priority: P2)

A lifter finds a helpful creator video breakdown on the main feed or detail page and clicks **Save** to bookmark it for later gym-floor reference. Signed-in users have bookmarks persisted to their account and visible in a dedicated **Saved Library** tab on `/profile` (accessible via a `Saved` nav link). Signed-out visitors can save videos locally in their browser and see a clear non-blocking option to sign in to sync their saved library across devices.

**Why this priority**: Replaces low-signal social clutter with an immediately useful single-player retention utility that works even with one user.

**Independent Test**: Toggle Save on a feed card and on `/study/[id]` both signed-out (local storage persistence + sign-in sync prompt) and signed-in (database persistence, visible and removable in `/profile` Saved Library).

**Acceptance Scenarios**:

1. **Given** a signed-in user viewing `/` or `/study/[id]`, **When** they click `Save`, **Then** the video is persisted to their personal bookmarks, the button updates to `Saved`, and the item appears in `/profile` under the `Saved Library` tab with an option to remove it.
2. **Given** a signed-out visitor viewing `/` or `/study/[id]`, **When** they click `Save`, **Then** the item is saved locally in their browser and a subtle non-blocking hint informs them they can sign in to sync bookmarks across devices.
3. **Given** two different signed-in users, **When** User A saves a video, **Then** User B cannot read, modify, or delete User A's bookmarks.

---

### User Story 4 - Gate Social Features Behind Typed Feature Flag (Priority: P2)

When `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is unset or `false` (default), SBL News hides empty-room social chrome—including the `Top Users` Aura leaderboard rail on `/`, the `Friends & Chat` drawer trigger and drawer overlay, friend request actions on `/profile/[id]`, and `Send to Friend` inside the share menu—allowing the feed to occupy a clean centered reading column while preserving all database triggers, Aura records, and components so setting the flag to `true` re-enables them cleanly with zero schema rebuild.

**Why this priority**: Eliminates empty-room friction at launch while preserving the engineering investment in Aura/social features for future growth.

**Independent Test**: Render `/`, `TopNav`, `StudyShareMenu`, and `/profile/[id]` with `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false` (default) vs. `true` and confirm social UI toggles cleanly without errors.

**Acceptance Scenarios**:

1. **Given** `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is `false` or unset, **When** any user visits `/`, `/study/[id]`, or `/profile/[id]`, **Then** `Top Users`, `Friends & Chat` drawer trigger, `Send to Friend`, and friend-action buttons are hidden while feed, bookmarks, upvotes, comments, and external share links continue working normally.
2. **Given** `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is `true`, **When** a signed-in user visits `/` or `/profile/[id]`, **Then** `Top Users`, `Friends & Chat` drawer, `Send to Friend`, and friend-action buttons render normally.

---

### Edge Cases

- **Legacy time-range URLs (`?t=hour`, `?t=day`)**: Automatically normalize to `"week"` (`This Week`) without failing validation or returning empty screens.
- **Unpublished/deleted study bookmark attempts**: Server-side bookmark creation rejects unpublished or non-existent video IDs cleanly.
- **Guest localStorage unavailable (private browsing / quota exceeded)**: Bookmark button and display-mode toggle degrade gracefully in-memory without throwing client exceptions.
- **SSR hydration & ISR preservation**: `/` and `/guidelines` MUST remain ISR-cached (`revalidate = 3600`) with zero `cookies()` reads on the server and zero React hydration mismatches when a returning visitor has `Nerd Mode` saved in `localStorage`.
- **Signed-out user clicking `Saved` in navigation**: Routes to `/profile?tab=saved` (or displays locally saved guest bookmarks on the sign-in gate) so guest saves remain accessible even before signing in.
- **Mobile 390px viewport**: Top navigation bar with `Gym-Floor / Nerd` toggle, `Saved` link, and Neo-Brutalist borders MUST NOT cause horizontal overflow.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a persistent `Gym-Floor Mode` (default) / `Nerd Mode` toggle in the top navigation bar across all routes, storing guest selection locally without hydration warnings and syncing signed-in selections to the user's private profile preference.
- **FR-002**: In `Gym-Floor Mode`, feed cards and Video Breakdowns MUST prioritize plain-English summaries, concise 3-bullet "What to actually do" takeaways, quick topic tags, and a streamlined filter deck; in `Nerd Mode`, UI MUST reveal `GRADE A–D`, study/anchor citations, methodological limitations, academic filter labels (`Trained Population`), and retrieval context.
- **FR-003**: System MUST rename front-facing `Living Evidence Matrix` copy to `Training Playbook` (preserving `/guidelines` route), `Video Dossier` to `Video Breakdown` with `Key Takeaways` primary heading, and `Trained Focus` / `Trained Population` to `Experience Level` (`Beginner`, `Intermediate+`) with original academic term shown in `Nerd Mode` tooltips/labels.
- **FR-004**: On `/guidelines` (`Training Playbook`), default `Gym-Floor Mode` MUST display plain-English confidence badges (`Strong Proof` for Grade A/B, `Mixed Evidence` for Grade C, `Early Debate` for Grade D) and reveal the underlying `GRADE A–D` label on hover/click or when `Nerd Mode` is active.
- **FR-005**: Feed default time-range selector MUST expose only `This Week`, `This Month`, `This Year`, and `All Time`, while safely mapping legacy URL query values `hour` and `day` to `week`.
- **FR-006**: System MUST gate `Friends / DM Drawer`, `Top Users` leaderboard rail, `Send to Friend` share controls, and profile friend-request buttons behind a typed feature flag `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` defaulting to `false`, without altering existing database triggers or Aura records.
- **FR-007**: System MUST provide personal video bookmarking (`Save` / `Saved`) on feed cards and Video Breakdown pages, backed by an owner-scoped persisted bookmarks store for signed-in users and local browser storage (with non-blocking sign-in sync prompt) for signed-out visitors.
- **FR-008**: `/profile` MUST feature a `Saved Library` tab showing bookmarked videos with direct links and one-click removal, and signed-out visitors navigating to `Saved` MUST still be able to view and manage their locally saved videos alongside the sign-in CTA.
- **FR-009**: All new icons and components MUST adhere strictly to the Neo-Brutalist Sky Blue design system (Deep-Void Dark default + Light opt-in, `< 2 KB` crisp inline pixel SVGs, zero `lucide-react` imports, zero prohibited Tailwind utilities).

### Key Entities

- **User Bookmark (`user_bookmarks`)**: Associates a signed-in user with a published creator video and a `created_at` timestamp; strictly private to the owning user.
- **User Display Mode Preference (`profiles.display_mode`)**: Private account preference (`'gym-floor' | 'nerd'`, default `'gym-floor'`) synced alongside `theme_preference`, never exposed on public `/profile/[id]`.
- **Feature Flag (`NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES`)**: Typed boolean environment switch controlling visibility of social UI surfaces.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of first-time visits default to `Gym-Floor Mode` and show plain-English labels (`Training Playbook`, `Video Breakdown`, `Key Takeaways`, `Experience Level`, `Strong Proof` / `Mixed Evidence` / `Early Debate`) with zero console or React hydration warnings.
- **SC-002**: Switching between `Gym-Floor Mode` and `Nerd Mode` updates visible evidence detail immediately (< 100ms) and persists across full page reloads for both guests and signed-in users.
- **SC-003**: Users can save and remove a video bookmark in 1 click from `/` or `/study/[id]` and access their saved items from `/profile` (`Saved Library`), with 100% owner isolation enforced at the database layer.
- **SC-004**: With `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false` (default), zero empty-room social chrome (`Top Users`, `Friends & Chat`, `Send to Friend`) renders, while toggling the flag to `true` restores all social UI without code or schema changes.
- **SC-005**: Legacy URLs `/?t=hour` and `/?t=day` resolve deterministically to `This Week` with zero validation errors, and `/` and `/guidelines` remain statically ISR-cached (`revalidate = 3600`).

## Assumptions

- `Experience Level` maps cleanly onto the existing `is_trained_population` boolean (`All Levels` = unfiltered, `Intermediate+` = `trainedOnly: true`, `Beginner` = `trainedOnly: false` / general-novice focus filter), avoiding destructive schema changes to `public.studies`.
- Grade-to-confidence mapping: `GRADE A` & `GRADE B` → `Strong Proof` (with tooltip/hover showing `GRADE A · Strong meta-analytic consensus` vs. `GRADE B · Consistent controlled trials`), `GRADE C` → `Mixed Evidence`, `GRADE D` → `Early Debate`.
- Guest local bookmarks are stored under `localStorage["sbl_saved_studies"]` as compact video summary cards so guests can view their Saved Library immediately and optionally sync on sign-in.
