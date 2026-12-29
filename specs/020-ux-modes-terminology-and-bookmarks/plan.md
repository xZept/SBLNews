# Implementation Plan: UX Modes, Plain-English Copy, Social Flag & Bookmarks

**Branch**: `feat/prelaunch-yoonet-upgrade` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/020-ux-modes-terminology-and-bookmarks/spec.md`

## Summary

Deliver Bundle 1 (`020-ux-modes-terminology-and-bookmarks`):
1. Persistent, hydration-safe **Gym-Floor Mode (default) / Nerd Mode** toggle (`DisplayModeProvider` + `DisplayModeToggle`) backed by `localStorage` for guests and private `profiles.display_mode` for signed-in users.
2. Centralized plain-English copy map (`web/src/lib/copy.ts`) renaming `Living Evidence Matrix` → `Training Playbook`, `Video Dossier` → `Video Breakdown` (`Key Takeaways`), `Trained Focus` → `Experience Level` (`Beginner`, `Intermediate+`), plain-English confidence badges (`Strong Proof`, `Mixed Evidence`, `Early Debate` revealing `GRADE A–D` on hover/click or in `Nerd Mode`), and default time-range filters (`This Week`, `This Month`, `This Year`, `All Time`) with legacy `?t=hour`/`?t=day` → `"week"` mapping.
3. Typed social feature flag (`web/src/lib/features.ts`, `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES`, default `false`) gating `TopUsersRail`, `FriendsChatDrawer`, `TopNav` chat trigger, `Send to Friend` in `StudyShareMenu`, and `ProfileFriendActions` without touching database triggers or Aura records.
4. Personal **Bookmarks / Saved Library** backed by a new `public.user_bookmarks` table with `auth.uid()` RLS for signed-in users and `localStorage` guest saving + sign-in sync hint for guests, surfaced in `TopNav`, `StudyCard`, `MetadataBreakdown`, and `/profile` (`Saved Library` tab + guest saved list on sign-in gate).

## Technical Context

- **Language/Version**: TypeScript 5.8 (`strict: true`), Next.js 15.2 App Router, React 19, Tailwind CSS v4, Zod 3.24, Vitest 3.0
- **Storage**: Supabase PostgreSQL 17 with RLS (`public.user_bookmarks`, `public.profiles.display_mode`)
- **Testing**: Vitest (`npm test`), `npx tsc --noEmit`, `npm run lint`, `npm run build`
- **Target Platform**: Vercel Hobby (`$0/month`), preserving ISR (`revalidate = 3600`) on `/` and `/guidelines`
- **Constraints**: Zero new npm dependencies; zero `lucide-react` imports (all icons in `web/src/components/ui/pixel-icons.tsx` `< 2 KB` `crispEdges`); zero prohibited Tailwind classes (`ui-refactorization.test.ts`); zero `SELECT *`.

## Constitution Check

- **Principle I ($0/Month & ISR)**: PASS — Uses existing Supabase Free + Vercel Hobby; zero `cookies()` on `/` or `/guidelines`; zero new npm dependencies.
- **Principle II (Scientific Integrity)**: PASS — Preserves creator attribution, research anchors (visible in Nerd Mode), and HITL guidelines; zero raw transcript exposure.
- **Principle III (Neo-Brutalist Sky Blue + Gym-Floor/Nerd Modes)**: PASS — Implements v2.3.0 Gym-Floor default / Nerd toggle, plain-English copy, `< 2 KB` pixel SVGs, and `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` default `false`.
- **Principle IV (Egress, RLS & Validation)**: PASS — Explicit column projection (`PROFILE_BOOKMARK_STUDY_COLUMNS`), Zod validation on all actions, `user_bookmarks` RLS scoped strictly to `(select auth.uid()) = user_id`, `profiles.display_mode` excluded from public `GRANT SELECT`.
- **Principle V (Scoped Route Discipline)**: PASS — No new routes added; reuses `/`, `/guidelines`, `/study/[id]`, `/search`, `/profile`, `/profile/[id]`.
- **Principle VI (Verification)**: PASS — Unit tests for display mode, copy helpers, time-range legacy mapping, feature flag, and bookmark CRUD/validation; `tsc`, `lint`, `vitest`, `build`.

## Project Structure

### Documentation (`specs/020-ux-modes-terminology-and-bookmarks/`)
- `spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `tasks.md`

### Source Code & Migration
- `supabase/migrations/20261229010000_bookmarks_and_display_mode.sql`
- `web/src/lib/features.ts`
- `web/src/lib/copy.ts`
- `web/src/lib/display-mode.ts`
- `web/src/lib/validations/bookmarks.ts`
- `web/src/lib/queries/bookmarks.ts`
- `web/src/lib/actions/bookmarks.ts`
- `web/src/components/layout/display-mode-provider.tsx`
- `web/src/components/layout/display-mode-toggle.tsx`
- `web/src/components/bookmarks/bookmark-button.tsx`
- `web/src/components/bookmarks/guest-saved-library.tsx`
- Updates across `layout.tsx`, `page.tsx`, `top-nav.tsx`, `pixel-icons.tsx`, `filter-bar.tsx`, `feed-client.tsx`, `study-card.tsx`, `metadata-breakdown.tsx`, `guidelines/page.tsx`, `hub-grid.tsx`, `guidelines-directory-client.tsx`, `search/page.tsx`, `ai-search-workspace.tsx`, `ai-synthesis-panel.tsx`, `profile/page.tsx`, `profile-activity-lists.tsx`, `profile-sign-in-gate.tsx`, `account-profile-provider.tsx`, `study-share-menu.tsx`, `profile-friend-actions.tsx`, `projections.ts`, `study-badges.ts`, `validations/search.ts`, `validations/profile.ts`, `actions/profile.ts`.
