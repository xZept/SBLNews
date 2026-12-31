# Bug Fix: Admin Clear AI Cache WHERE Clause & Top Nav Saved Tab Removal

- **Slug**: buggy-buttons
- **Fixed**: 2026-12-31T14:25:36+08:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Added a forward SQL migration fixing `public.invalidate_ai_search_cache` to include `WHERE cache_key IS NOT NULL` when `p_clear_all` is `true` (satisfying Supabase `pg_safeupdate`), and removed the `Saved` tab from the top navigation bar while updating `/guide` to direct users to `/profile` per user instruction so the Saved Library is accessed strictly through the user profile.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `supabase/migrations/20261231000000_fix_invalidate_ai_search_cache_where.sql` | added | Replaces `DELETE FROM public.ai_search_cache;` with `DELETE FROM public.ai_search_cache WHERE cache_key IS NOT NULL;` while preserving exact signature, `SECURITY DEFINER`, `SET search_path = ''`, and `service_role`-only grants. |
| `web/src/components/layout/top-nav.tsx` | modified | Removed the `Saved` (`/profile?tab=saved`) entry from `NAV_LINKS`, removed the unused `Bookmark` import, and simplified active-state matching in both desktop and mobile nav bars. |
| `web/src/app/guide/page.tsx` | modified | Updated the `saved-library` feature entry from `launchHref: "/profile?tab=saved"` / `"Open Saved"` to `launchHref: "/profile"` / `"Open Profile"` and clarified that Saved Library is accessed strictly from the user Profile. |
| `web/tests/ai-cache-invalidation.test.ts` | modified | Added regression test verifying the latest `invalidate_ai_search_cache` migration includes a `WHERE` clause on every `DELETE FROM public.ai_search_cache` statement and preserves `SECURITY DEFINER`, `search_path`, and `service_role` grant restrictions. |
| `web/tests/top-nav.test.ts` | modified | Updated nav link assertions to confirm `Saved` / `/profile?tab=saved` is omitted from both desktop and mobile navigation while `Feed`, `Playbook`, `Checkup`, `Guide`, and the `Gym-Floor`/`Nerd` toggle remain. |
| `web/tests/guide-and-footer.test.ts` | modified | Updated the `saved-library` feature assertion to expect `href: "/profile"` and `label: "Open Profile"`. |

## Diff Highlights (optional)

```sql
-- supabase/migrations/20261231000000_fix_invalidate_ai_search_cache_where.sql
IF COALESCE(p_clear_all, false) THEN
  -- Explicit primary-key predicate satisfies pg_safeupdate while clearing all rows.
  DELETE FROM public.ai_search_cache
  WHERE cache_key IS NOT NULL;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END IF;
```

```tsx
// web/src/components/layout/top-nav.tsx
const NAV_LINKS = [
  { href: "/", label: "Feed" },
  { href: "/guidelines", label: APP_COPY.playbookNavLabel },
  { href: "/routine-checkup", label: "Checkup" },
  { href: "/guide", label: "Guide" },
] as const;
```

```tsx
// web/src/app/guide/page.tsx
launchHref: "/profile",
launchLabel: "Open Profile",
note: "Access your Saved Library strictly from your user Profile. Guests can save breakdowns locally in the browser with no account required. Sign in to sync your saved library across devices.",
```

## Tests Added or Updated

- `web/tests/ai-cache-invalidation.test.ts::invalidate_ai_search_cache SQL migration` — Pins down that the latest migration defining `public.invalidate_ai_search_cache` includes a `WHERE` clause on every `DELETE FROM public.ai_search_cache` statement and retains `SECURITY DEFINER`, `SET search_path = ''`, and `service_role`-only execute grants.
- `web/tests/top-nav.test.ts::TopNav navigation links & DisplayModeToggle` — Verifies `/profile?tab=saved` and `Saved` are omitted from both desktop and mobile nav while the remaining 4 links and `DisplayModeToggle` render.
- `web/tests/guide-and-footer.test.ts::GuidePage rendering` — Verifies the `saved-library` card links to `/profile` with label `Open Profile`.

## Local Verification

- Commands run:
  - `npx vitest run tests/ai-cache-invalidation.test.ts tests/top-nav.test.ts tests/guide-and-footer.test.ts` → passed (3 files, 28/28 tests passed).
  - `npm run typecheck` (`tsc --noEmit`) → exited with code 0 (no errors).
- Manual checks: None performed yet; database migration has not been pushed to the remote Supabase project in this step.

## Deviations from Assessment

- **Issue 2 (`SAVED` top-nav button)**: Rather than implementing `?tab=saved` query parameter handling and scrolling on `/profile`, the user explicitly instructed to remove the `SAVED` tab from the top navigation bar (restricting access strictly through the user Profile) and update `/guide` accordingly. Consequently, `web/src/app/profile/page.tsx`, `web/src/components/profile/profile-activity-lists.tsx`, `web/src/components/profile/profile-sign-in-gate.tsx`, and `web/tests/profile.test.ts` were left untouched, and `web/src/app/guide/page.tsx` + `web/tests/guide-and-footer.test.ts` were updated instead.

## Follow-ups

- Apply `supabase/migrations/20261231000000_fix_invalidate_ai_search_cache_where.sql` to the hosted Supabase database (`supabase db push` or via the Supabase SQL Editor) so the live `CLEAR AI CACHE` button stops returning `DELETE requires a WHERE clause`.
- Optionally remove the now-unused `APP_COPY.savedNavLabel` property in `web/src/lib/copy.ts` in a future cleanup commit if nothing else references it.
- Verify in the live browser that `/admin/review` → `CLEAR AI CACHE` succeeds and resets the count to `0 Active Entries`, and that desktop/mobile nav show only `Feed`, `Playbook`, `Checkup`, and `Guide`.
