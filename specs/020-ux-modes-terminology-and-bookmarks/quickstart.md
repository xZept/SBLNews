# Quickstart Validation Guide: Bundle 1

## Prerequisites
- Migration `supabase/migrations/20261229010000_bookmarks_and_display_mode.sql` applied to Supabase.
- `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` unset or `"false"` (default).

## Verification Commands
```powershell
cd web
npx tsc --noEmit
npm run lint
npm test
npm run build
```

## Validation Scenarios
1. **Gym-Floor Default & Nerd Toggle**: Open `/` as guest → verify `Gym-Floor` active, toggle `Nerd`, reload → persists; verify `/guidelines` shows `Training Playbook` & `Strong Proof`/`Mixed Evidence`/`Early Debate` in Gym-Floor vs `GRADE A–D` in Nerd Mode.
2. **Video Breakdown & Filters**: Open `/study/[id]` → verify `Video Breakdown` & `Key Takeaways`; open `/?t=hour` and `/?t=day` → verify time selector resolves to `This Week`.
3. **Bookmarks**: Click `Save` on `/` and `/study/[id]` → persists locally when signed out and in `user_bookmarks` when signed in; visible and removable in `/profile` (`Saved Library`).
4. **Social Flag**: Confirm `Top Users` rail and `Friends & Chat` icon are hidden by default (`false`), and appear when `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=true`.
