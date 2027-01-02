# Quickstart Validation Guide: Clickable Creators & Creator-Scoped Search

**Feature**: `032-clickable-creators`  
**Date**: 2027-01-02  
**References**: [spec.md](./spec.md) · [data-model.md](./data-model.md) · [creator-page-contracts.md](./contracts/creator-page-contracts.md)

## Prerequisites

- Node.js 20+ and npm installed
- Working `/web` environment variables configured in `web/.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, plus optional `GEMINI_API_KEY` for semantic query embeddings)
- Constitution Principle V `MINOR` amendment (`2.5.0 -> 2.6.0`, `13 -> 14` approved user-facing routes) applied prior to final sign-off

## 1. Automated Static & Unit Verification (`/web`)

Run from `web/`:

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
```

**Expected outcomes**:
- `tsc --noEmit` exits `0` under strict TypeScript.
- ESLint exits `0` with zero errors.
- Vitest passes all existing and new creator unit tests covering:
  - `buildCreatorHref` (canonical slug, `UC...` fallback, null/invalid channel handling)
  - `toSafeYouTubeChannelUrl` (valid YouTube URLs vs. unsafe schemes/domains)
  - `resolvePublicCreator` (active `creators` row, inactive/`curated_channels`-only fallback, placeholder display-name resolution, unknown slug -> `null`)
  - `searchCreatorVideosAction` (Zod validation, mandatory `channelId` scoping, empty-input rejection)
- `npm run build` succeeds and confirms `/creators/[slug]` compiles cleanly with ISR (`revalidate = 3600`) and zero new Route Handlers.

## 2. End-to-End Live Browser Verification (Playwright MCP)

Start the local `/web` server (`npm run dev` or `npm run start` on `http://localhost:3000`) and verify with Playwright MCP (`playwright`) across viewports (`390x844`, `768x1024`, `1440x900`), themes (Dark `#070A12` default and Light `[data-theme="light"]`), and reading modes (`Gym-Floor Mode` and `Nerd Mode`):

### Scenario A — 1-Click Navigation & Outbound Attribution (US1)
1. Navigate to `/` and `/feed`. Click a creator's name on a `StudyCard`.
   - **Expected**: Navigates directly to `/creators/<slug-or-channel-id>` inside SBL News.
2. Navigate to `/study/<published-study-id>`.
   - **Expected**: Creator name in header is an internal link to `/creators/<slug-or-channel-id>`, and a separate outbound `YouTube Channel ↗` link (`target="_blank"`) is visible and 1-click accessible.
3. On `/creators/<slug>`, inspect the header.
   - **Expected**: Compact `Silkscreen` `h1` creator display name (no hero banner), published video count, outbound `YouTube Channel ↗` link (when valid), and non-affiliation cue linking to `/guide#disclaimer`.

### Scenario B — Paginated Browse, Sort, Filter & Theme/Mode Fidelity (US2)
1. On `/creators/<slug>`, change sort (`New` -> `Top` -> `Comment Count`), apply a Hub pill filter, and click `Clear filters`.
   - **Expected**: Only that creator's published videos appear; creator header stays visible; pagination reflects that creator's count.
2. Toggle `Gym-Floor Mode` <-> `Nerd Mode` and Dark <-> Light theme at `390x844`, `768x1024`, and `1440x900`.
   - **Expected**: Zero console/hydration errors and `document.documentElement.scrollWidth <= document.documentElement.clientWidth` (`0px` horizontal overflow).

### Scenario C — Inline Creator-Scoped Search & Ask AI Handoff (US3)
1. On `/creators/<slug>`, enter a topic keyword in the creator search bar and submit `SEARCH`.
   - **Expected**: Results render inline on `/creators/<slug>`; 100% of returned cards belong to that creator.
2. Enter an unmatched nonsense query (e.g., `zzzznonexistenttopic999`) and submit `SEARCH`.
   - **Expected**: Empty state renders with 1-click `Clear search` button and a `Search all creators` link to `/search?q=...`.
3. Enter a valid query (e.g., `weekly volume`) and click `ASK AI`.
   - **Expected**: Navigates to `/search?ai=1&channel_id=<channelId>&q=weekly+volume` with that creator pre-selected and query preserved (do not trigger unthrottled uncached LLM calls if testing against production keys).

### Scenario D — Edge Cases & Not-Found Handling
1. Navigate to `/creators/this-creator-does-not-exist-999`.
   - **Expected**: Clean `404` creator-not-found state with navigation links to `/feed` and `/search`.
2. Navigate to `/creators/<UC-channel-id>` directly using a known `UC...` channel ID.
   - **Expected**: Resolves cleanly to the creator's header and published videos (or clean `0` videos empty state if none are published).
