# Bug Assessment: Admin Clear AI Cache Fails & Top Nav Saved Button Appears Inert

- **Slug**: buggy-buttons
- **Created**: 2026-12-31T14:11:35+08:00
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> "CLEAR AI CACHE in admin review queue does nothing and only returns 'DELETE requires a WHERE clause' and clicking the SAVED button in the top nav. bar does nothing."

## Symptom

This report describes two distinct UI/backend button failures:

1. **Admin `CLEAR AI CACHE` failure**: In the Admin Review Queue (`/admin/review`), clicking `CLEAR AI CACHE` does not clear `public.ai_search_cache` and instead displays the database error `"DELETE requires a WHERE clause"`. Expected behavior: all cached AI search entries are deleted, the active count drops to `0`, and a success confirmation message is shown.
2. **Top-nav `SAVED` button appears to do nothing**: Clicking the `SAVED` item in the top navigation bar (`/profile?tab=saved`) does not visibly navigate to or reveal the user's Saved Library. Expected behavior: clicking `SAVED` reliably brings the user directly to their Saved Library (activating the `Saved Library` tab and showing saved videos immediately, whether navigating from another page or already on `/profile`).

## Reproduction

### Issue 1 — `CLEAR AI CACHE` returns `DELETE requires a WHERE clause`

1. Sign in as an admin account and navigate to `/admin/review` against a hosted Supabase Postgres instance (where `pg_safeupdate` is enabled).
2. Locate the **AI SEARCH CACHE** section (`AiCacheControlPanel`).
3. Click the **CLEAR AI CACHE** button.
4. Observe the red/amber alert banner returning `DELETE requires a WHERE clause`, while the active cache entry count remains unchanged.

### Issue 2 — Clicking `SAVED` in the top navigation bar does nothing

1. Sign in to an account and open `/profile` (for example via the account menu -> **Profile**, or after navigating to `/profile?tab=saved`).
2. Optionally switch the activity tabs at the bottom of `/profile` to **Upvoted Videos**, **Recently Viewed**, or **Comment History**, or remain at the top of `/profile` viewing **PROFILE SETTINGS**.
3. Click **SAVED** in the top navigation bar (`href="/profile?tab=saved"`).
4. Observe that nothing scrolls, the **Saved Library** section remains below the fold beneath `AvatarUploadControl` and `ProfileSettingsForm`, and if another activity tab was active, it does not switch back to **Saved Library**.
5. `[NEEDS CLARIFICATION: Confirm whether clicking SAVED from a non-profile route (such as /admin/review or /) also failed to change the URL at all, or whether it navigated to /profile?tab=saved and landed on PROFILE SETTINGS / appeared unchanged.]`

## Suspected Code Paths

### Issue 1 — `CLEAR AI CACHE`

- `supabase/migrations/20261222000000_ai_cache_invalidation_and_reanalysis.sql:30-34` — `public.invalidate_ai_search_cache` executes an unqualified `DELETE FROM public.ai_search_cache;` with no `WHERE` clause when `p_clear_all` is `true`, which hosted Supabase's `pg_safeupdate` extension rejects with `DELETE requires a WHERE clause`.
- `web/src/lib/actions/moderation.ts:1034-1078` — `clearAiSearchCacheAction()` calls `serviceClient.rpc("invalidate_ai_search_cache", { p_clear_all: true })` and returns `error.message` verbatim to the client when the RPC errors.
- `web/src/components/admin/ai-cache-control-panel.tsx:26-38, 63-95` — Triggers `clearAiSearchCacheAction()` on button click and renders the error message in `feedback`, leaving `activeCount` unchanged.
- `web/src/app/admin/review/page.tsx:96-109` — Renders the `AI SEARCH CACHE` section and `AiCacheControlPanel` on `/admin/review`.

### Issue 2 — Top-nav `SAVED` button

- `web/src/components/layout/top-nav.tsx:18-24, 68-98, 162-187` — Defines the `Saved` nav link with `href: "/profile?tab=saved"` and `matchPath: "/profile"`, matching active state via `pathname?.startsWith("/profile")` (which also highlights `SAVED` on `/profile` settings and `/profile/[id]` public profiles) and providing no same-route scroll/tab trigger when already on `/profile`.
- `web/src/app/profile/page.tsx:23-81` — `ProfilePage()` does not accept or read `searchParams` (`?tab=saved`). For signed-in users, it always renders `PROFILE SETTINGS`, `AvatarUploadControl`, and the tall `ProfileSettingsForm` above `ProfileActivityLists`, pushing the Saved Library off-screen below the fold.
- `web/src/components/profile/profile-activity-lists.tsx:583-609` — Renders `<Tabs defaultValue="saved">` as an uncontrolled Radix Tabs component with no `id` anchor, no `useSearchParams` / `initialTab` prop synchronization, and no scroll-into-view behavior when `?tab=saved` is requested.
- `web/src/components/profile/profile-sign-in-gate.tsx:21-72` & `web/src/components/bookmarks/guest-saved-library.tsx:19-31` — When signed out, `/profile?tab=saved` ignores `?tab=saved` and renders `GuestSavedLibrary` beneath the sign-in gate (or renders nothing below the card when no local bookmarks exist).

## Root Cause Hypothesis

**Issue 1 (Confidence: high)**: Hosted Supabase databases enable the `pg_safeupdate` extension on API/PostgREST sessions (including `service_role` RPC calls), which blocks any `DELETE` or `UPDATE` statement lacking a `WHERE` clause with the exact error `DELETE requires a WHERE clause`. Inside `public.invalidate_ai_search_cache` (`supabase/migrations/20261222000000_ai_cache_invalidation_and_reanalysis.sql:31`), the `p_clear_all` branch runs `DELETE FROM public.ai_search_cache;` without a `WHERE` clause (unlike the targeted invalidation branch on line 47, which has a `WHERE` clause). Because `web/tests/ai-cache-invalidation.test.ts` mocks the Supabase RPC call, this SQL defect was never caught in unit tests.

**Issue 2 (Confidence: medium-high)**: The `SAVED` nav button links to `/profile?tab=saved`, but the `?tab=saved` query parameter is completely unimplemented on `/profile`. `ProfilePage` ignores `searchParams`, places `ProfileActivityLists` at the bottom of a tall settings page, and mounts Radix `<Tabs defaultValue="saved">` uncontrolled with no anchor or scroll target. As a result, clicking `SAVED` while already on `/profile` produces zero visible change (no scroll, no tab reset), and arriving from another route shows `PROFILE SETTINGS` at the top rather than the Saved Library. Note that no click-blocking overlay, missing route, or unhandled server error in `TopNav` or `ProfilePage` was found in static inspection; if the user saw clicking `SAVED` fail to change the URL even from another route such as `/admin/review`, a runtime client/browser issue would need reproduction.

## Proposed Remediation

### Preferred

1. **Fix `invalidate_ai_search_cache` with a forward SQL migration**:
   - Add a new timestamped migration under `supabase/migrations/` (e.g., `supabase/migrations/20261231000000_fix_invalidate_ai_search_cache_where.sql`) that runs `CREATE OR REPLACE FUNCTION public.invalidate_ai_search_cache(...)` keeping the exact signature, `SECURITY DEFINER`, `SET search_path = ''`, and `service_role`-only grants, while replacing `DELETE FROM public.ai_search_cache;` with `DELETE FROM public.ai_search_cache WHERE cache_key IS NOT NULL;` (using the primary key column guarantees 100% row deletion while satisfying `pg_safeupdate` and any constant-predicate linters).
   - Apply the migration to the hosted Supabase database so the live RPC is updated.

2. **Make `/profile?tab=saved` (and repeated clicks on `SAVED` in `TopNav`) actively show and focus the Saved Library**:
   - Update `web/src/app/profile/page.tsx` to read `searchParams` (`tab`), validate allowed private tab keys (`saved | upvotes | recent | comments`), and either render the Saved Library view prominently when `tab === "saved"` (e.g., hoisting/prioritizing Saved Library or rendering a focused Saved view with a link to Profile Settings) or pass the active tab + auto-scroll behavior down to `ProfileActivityLists`.
   - Update `web/src/components/profile/profile-activity-lists.tsx` to support controlled tab state synced with the `tab` query parameter (and an `id="saved-library"` anchor with `scroll-mt-24`), scrolling the Saved Library section into view whenever `?tab=saved` is navigated to or re-triggered.
   - Update `web/src/components/layout/top-nav.tsx` so:
     - Active-state matching for `SAVED` does not erroneously match other users' public profiles (`/profile/[id]`) or non-saved profile views.
     - Clicking `SAVED` while already on `/profile` still triggers the tab switch to `saved` and scrolls to the Saved Library section (rather than acting as a no-op same-URL link click).
   - For signed-out users on `/profile?tab=saved`, ensure `GuestSavedLibrary` (or a clear empty-state message explaining how to save videos locally) is clearly visible without requiring the user to scroll past the sign-in card to discover saved items.

### Alternatives (optional)

- **Dedicated `/saved` route (for Issue 2)**: Create `web/src/app/saved/page.tsx` dedicated solely to the Saved Library (signed-in bookmarks or guest bookmarks + compact sign-in sync prompt) and point `TopNav` (`Saved`) and `/guide` (`Open Saved`) to `/saved`, while keeping `/profile?tab=saved` redirecting to `/saved` or scrolling to the Saved tab.
  - *Trade-off*: Cleanest UX and unambiguous active nav state (separates "Saved Library" from "Profile Settings"), but modifies the route contract documented in `specs/020-ux-modes-terminology-and-bookmarks` and `specs/027-guide-disclaimer` and requires updating existing link assertions in `web/tests/top-nav.test.ts` and `web/tests/guide-and-footer.test.ts`.
- **Use `WHERE true` instead of `WHERE cache_key IS NOT NULL` (for Issue 1)**: `pg_safeupdate` accepts `WHERE true`, though `WHERE cache_key IS NOT NULL` is equally cheap on the primary key and avoids warnings from SQL linters that flag tautological predicates.

### Files likely to change

- `supabase/migrations/<timestamp>_fix_invalidate_ai_search_cache_where.sql` (new forward migration)
- `web/src/app/profile/page.tsx`
- `web/src/components/profile/profile-activity-lists.tsx`
- `web/src/components/layout/top-nav.tsx`
- `web/src/components/profile/profile-sign-in-gate.tsx` (optional, for signed-out `?tab=saved` clarity)
- `web/tests/ai-cache-invalidation.test.ts`
- `web/tests/top-nav.test.ts`
- `web/tests/profile.test.ts`

### Tests to add or update

- **SQL migration regression test** in `web/tests/ai-cache-invalidation.test.ts`: Assert that the latest `invalidate_ai_search_cache` SQL migration contains a `WHERE` clause on every `DELETE FROM public.ai_search_cache` statement (preventing future `pg_safeupdate` regressions).
- **TopNav active-state and link tests** in `web/tests/top-nav.test.ts`: Verify `Saved` links to `/profile?tab=saved`, is active on `/profile?tab=saved`, and is not highlighted on public profile routes (`/profile/<uuid>`).
- **Profile tab selection & Saved Library tests** in `web/tests/profile.test.ts`: Verify `?tab=saved` (and other valid tab values, plus invalid fallback) resolves the active tab properly and renders the Saved Library anchor/focus behavior.
- **Manual/E2E verification**: Click `CLEAR AI CACHE` on `/admin/review` against Supabase and verify `0 Active Entries` + success banner; click `SAVED` in `TopNav` from `/`, `/admin/review`, and `/profile` (including after switching to another profile tab) and verify the Saved Library is immediately visible and active.

## Risks & Considerations

- **Database migration deployment**: Fixing Issue 1 requires applying the new SQL migration to the live Supabase project (`supabase db push` or SQL Editor); deploying only Next.js code will NOT resolve `DELETE requires a WHERE clause`.
- **Function grant preservation**: When replacing `public.invalidate_ai_search_cache`, preserve `SECURITY DEFINER`, `SET search_path = ''`, and `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;` so client roles cannot clear the shared AI cache.
- **Hydration & Suspense boundaries**: If `useSearchParams()` is used in `TopNav` or `ProfileActivityLists`, wrap any client consumer in `<Suspense>` or pass `searchParams` from Server Component `ProfilePage` so Next.js static prerendering (e.g., `/guide`, which uses `force-static` and renders `TopNav` via `RootLayout`) does not break during `next build`!
- **Spec & test contract compatibility**: `web/tests/top-nav.test.ts` and `web/tests/guide-and-footer.test.ts` currently assert `href="/profile?tab=saved"`. Keeping `/profile?tab=saved` avoids breaking `/guide` and existing spec contracts unless a dedicated `/saved` route is explicitly chosen.

## Open Questions

- [NEEDS CLARIFICATION: For the top-nav `SAVED` button, did clicking it from another page (e.g., `/admin/review` or `/`) fail to change the browser URL at all, or did it navigate to `/profile?tab=saved` and leave you looking at `PROFILE SETTINGS` (or do nothing when already on `/profile`)?]
- [NEEDS CLARIFICATION: Should clicking `SAVED` keep routing to `/profile?tab=saved` (focusing/scrolling to or prioritizing the Saved Library section), or would you prefer a dedicated `/saved` page separate from Profile Settings?]
