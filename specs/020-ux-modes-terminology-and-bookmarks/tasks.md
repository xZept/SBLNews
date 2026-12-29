# Tasks: UX Modes, Plain-English Copy, Social Flag & Bookmarks (`020`)

**Input**: Design documents from `/specs/020-ux-modes-terminology-and-bookmarks/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

## Phase 1: Setup & Database Migration

- [x] T001 Create non-destructive SQL migration `supabase/migrations/20261229010000_bookmarks_and_display_mode.sql` adding `public.user_bookmarks` (with `auth.uid()` RLS and published-study check) and private `public.profiles.display_mode` (`'gym-floor' | 'nerd'`, default `'gym-floor'`) + updated `get_my_account_profile()` RPC, and apply via Supabase MCP.
- [x] T002 [P] Add `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false` to `web/.env.example`.
- [x] T003 [P] Add crisp `< 2 KB` `Bookmark`, `BookmarkFilled`, `Dumbbell`, and `Glasses` pixel SVG icons to `web/src/components/ui/pixel-icons.tsx`.

## Phase 2: Foundational Helpers & Projections

- [x] T004 [P] Create typed feature flag helper `web/src/lib/features.ts` exporting `isSocialFeaturesEnabled()` (default `false`).
- [x] T005 [P] Create centralized copy & confidence badge helper `web/src/lib/copy.ts` (`Training Playbook`, `Video Breakdown`, `Key Takeaways`, `Experience Level`, `Strong Proof` / `Mixed Evidence` / `Early Debate` ↔ `GRADE A–D`, gym-floor action bullet helper).
- [x] T006 [P] Create display-mode persistence helper `web/src/lib/display-mode.ts` (`DISPLAY_MODE_STORAGE_KEY = "sbl_display_mode"`, DOM attribute sync).
- [x] T007 Update `web/src/lib/queries/projections.ts` (`DisplayModeType`, `AccountProfile.display_mode`, `PROFILE_BOOKMARK_STUDY_COLUMNS`, `ProfileBookmarkItem`) and `web/src/lib/validations/profile.ts` (`DisplayModeEnum`, `UpdateDisplayModeSchema`) and `web/src/lib/actions/profile.ts` (`updateDisplayModeAction`).

## Phase 3: User Story 1 — Gym-Floor Mode (Default) & Nerd Mode Toggle (P1)

- [x] T008 [US1] Create `web/src/components/layout/display-mode-provider.tsx` (`DisplayModeProvider`, `useDisplayMode`) syncing `localStorage` for guests and `updateDisplayModeAction` for signed-in users without hydration mismatch.
- [x] T009 [P] [US1] Create `web/src/components/layout/display-mode-toggle.tsx` persistent compact top-bar switch (`Gym-Floor` / `Nerd`).
- [x] T010 [US1] Wire inline pre-paint `sbl_display_mode` script and `<DisplayModeProvider>` in `web/src/app/layout.tsx`, plus sync `display_mode` in `web/src/components/layout/account-profile-provider.tsx`.

## Phase 4: User Story 2 — Plain-English Playbook, Video Breakdown & Practical Filters (P1)

- [x] T011 [P] [US2] Update `web/src/lib/validations/search.ts` (`FeedTimeRangeEnum`, `normalizeFeedTimeRange`, `parseFeedUrlParams` mapping legacy `hour`/`day` → `week`) and `web/src/lib/queries/study-badges.ts` (`Experience Level` / mode-aware labels).
- [x] T012 [US2] Update `web/src/components/feed/filter-bar.tsx` and `web/src/components/feed/feed-client.tsx` (default time options `This Week`–`All Time`, `Experience Level` (`Beginner`, `Intermediate+`) with `Trained Population` Nerd Mode tooltip, streamlined Gym-Floor filter deck).
- [x] T013 [US2] Update `web/src/components/feed/study-card.tsx` and `web/src/components/study/metadata-breakdown.tsx` (`Video Breakdown`, `Key Takeaways`, Gym-Floor 3-bullet action takeaways vs. Nerd academic details/anchors/limitations).
- [x] T014 [US2] Update `web/src/app/guidelines/page.tsx`, `web/src/components/guidelines/hub-grid.tsx`, and `web/src/components/guidelines/guidelines-directory-client.tsx` (`Training Playbook`, plain-English confidence badges with hover/click GRADE reveal + full GRADE in Nerd Mode, preserving `revalidate = 3600` ISR).
- [x] T015 [P] [US2] Update `web/src/components/search/ai-search-workspace.tsx` and `web/src/components/search/ai-synthesis-panel.tsx` for `Experience Level` label alignment.

## Phase 5: User Story 3 — Personal Bookmarks / Saved Library (P2)

- [x] T016 [P] [US3] Create `web/src/lib/validations/bookmarks.ts`, `web/src/lib/queries/bookmarks.ts` (strictly projecting `PROFILE_BOOKMARK_STUDY_COLUMNS`), and `web/src/lib/actions/bookmarks.ts` (`toggleBookmarkAction`, `removeBookmarkAction`, `syncGuestBookmarksAction`, `loadMoreBookmarksAction`).
- [x] T017 [US3] Create `web/src/components/bookmarks/bookmark-button.tsx` (signed-in DB toggle + signed-out `localStorage` save with subtle sign-in sync hint) and `web/src/components/bookmarks/guest-saved-library.tsx`.
- [x] T018 [US3] Integrate `BookmarkButton` into `web/src/components/feed/study-card.tsx`, `web/src/components/feed/feed-client.tsx`, `web/src/app/study/[id]/page.tsx`, `web/src/components/study/metadata-breakdown.tsx`, and `web/src/app/search/page.tsx`.
- [x] T019 [US3] Promote `Saved Library` in `web/src/app/profile/page.tsx`, `web/src/components/profile/profile-activity-lists.tsx` (default `Saved Library` tab with one-click remove), `web/src/components/profile/profile-sign-in-gate.tsx` (show guest saved items + sign-in to sync), and `web/src/components/layout/top-nav.tsx` (`Saved` nav link).

## Phase 6: User Story 4 — Social Feature Flag Gating (P2)

- [x] T020 [US4] Gate `TopUsersRail` and layout grid width in `web/src/app/page.tsx` (retaining `TopUsersRail` import for `home-hero.test.ts`), `<FriendsChatDrawer />` in `web/src/app/layout.tsx`, Friends & Chat button in `web/src/components/layout/top-nav.tsx`, `Send to Friend` in `web/src/components/social/study-share-menu.tsx`, and friend controls in `web/src/components/social/profile-friend-actions.tsx` behind `isSocialFeaturesEnabled()`.

## Phase 7: Tests, Verification & Convergence

- [x] T021 [P] Update coupled Vitest suites (`web/tests/filter-bar.test.ts`, `web/tests/top-nav.test.ts`, `web/tests/study-badges.test.ts`, `web/tests/projections.test.ts`).
- [x] T022 [P] Add new unit tests: `web/tests/display-mode.test.ts`, `web/tests/bookmarks.test.ts`, and `web/tests/features.test.ts`.
- [x] T023 Run full verification gate (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`), run convergence check against `spec.md`, update `specs/prelaunch-progress.md`, and commit Bundle 1.
