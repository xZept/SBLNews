# Quickstart & Verification Guide: `030-routine-checkup-home-pivot`

## Local Verification Steps

1. **Typecheck**:
   ```powershell
   npm --prefix web run typecheck
   ```
2. **Unit & Contract Tests**:
   ```powershell
   npm --prefix web test
   ```
3. **Production Build Check**:
   ```powershell
   npm --prefix web run build
   ```
4. **Expected Route Behaviors**:
   - `/` renders the `/img/space.webp` hero (`SBL NEWS` `<h1>`), `<RoutineCheckupClient />` first, and 5 compact creator `StudyCard`s with a `BROWSE ALL CREATOR VIDEOS →` link to `/feed`.
   - `/feed` renders `<h1>CREATOR FEED</h1>` (no `space.webp`), `FilterBar mode="search-only"`, and full paginated `FeedClient`.
   - `TopNav` highlights `Checkup` on `/` and `/routine-checkup`, and highlights `Feed` on `/feed` and `/study/*`.
   - `/study/[id]` displays `Back to Creator Feed` linking to `/feed`.
