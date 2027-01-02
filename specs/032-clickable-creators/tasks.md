---

description: "Actionable, dependency-ordered task list for Clickable Creators & Creator-Scoped Search"
---

# Tasks: Clickable Creators & Creator-Scoped Search

**Input**: Design documents from `/specs/032-clickable-creators/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/creator-page-contracts.md`, `quickstart.md`  
**Constitution Status**: v2.6.0 (Principle V amended `13 -> 14` approved user-facing routes to authorize `/creators/[slug]`; internal Route Handlers remain strictly `3`)

**Tests**: Included per Constitution Principle VI (deterministic `/web` Vitest unit tests + Playwright MCP live browser verification across Dark/Light, Gym-Floor/Nerd, and `390x844` / `768x1024` / `1440x900` viewports).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps task to user story from `spec.md` (`[US1]`, `[US2]`, `[US3]`)
- Exact file paths included in every task

## Path Conventions

- All implementation changes are confined to `web/` (`/pipeline` and `supabase/migrations/` are untouched).

---

## Phase 1: Setup (Shared Helpers & Contracts)

**Purpose**: Establish pure creator link/URL validation helpers and optional backward-compatible projection types required across all user stories.

- [X] T001 [P] Create pure creator link and URL validation helpers (`CREATOR_SLUG_REGEX`, `YOUTUBE_CHANNEL_ID_REGEX`, `CreatorSlugParamSchema`, `buildCreatorHref`, `toSafeYouTubeChannelUrl`, and `isPlaceholderCreatorName`) in `web/src/lib/creators/links.ts`
- [X] T002 [P] Add optional `channel_id?: string | null` to `AiCitationStudy` in `web/src/lib/queries/projections.ts`
- [X] T003 Populate `channel_id` on returned `AiCitationStudy` objects inside `getAiCitationStudies` in `web/src/lib/queries/studies.ts` (depends on T002)

---

## Phase 2: Foundational (Public Creator Resolution Layer)

**Purpose**: Build egress-safe, RLS-compliant read-only creator resolution helpers used by `/creators/[slug]` and all video cards/headers.

**⚠️ CRITICAL**: Complete before starting Phase 3 user story work.

- [X] T004 Implement `PublicCreatorProfile`, `CreatorSlugMap`, `fetchCreatorSlugMap`, and `resolvePublicCreator` (using `createPublicClient()`, explicit column projections `PUBLIC_CREATOR_COLUMNS` and `PUBLIC_CHANNEL_CREATOR_COLUMNS`, zero `SELECT *`, `creators.is_active = true` + `curated_channels` fallback, and placeholder display-name precedence) in `web/src/lib/queries/creators.ts` (depends on T001)

**Checkpoint**: Foundational creator link and resolution helpers ready — user stories can now proceed.

---

## Phase 3: User Story 1 - Click Through to a Creator's Dedicated Page (Priority: P1) 🎯 MVP

**Goal**: Make creator names 1-click internal links to `/creators/[slug]` across all video cards, `/study/[id]` headers, and AI citation cards, while preserving explicit outbound YouTube channel links on both `/study/[id]` and `/creators/[slug]`.

**Independent Test**: Open `/`, `/feed`, `/search`, and `/study/[id]`. Click any mapped creator's name to land on `/creators/[slug]` showing a compact `Silkscreen` `h1` header (display name, published count, outbound `YouTube Channel ↗` link if valid, non-affiliation cue linking to `/guide#disclaimer`) and that creator's published videos. Verify unknown slugs render a clean `404` state.

### Implementation for User Story 1

- [X] T005 [P] [US1] Add optional `creatorSlugByChannelId?: Readonly<Record<string, string>>` prop to `StudyCard` in `web/src/components/feed/study-card.tsx` and render `study.creator_name` as an internal `<Link href={creatorHref}>` via `buildCreatorHref` (keeping `YOUTUBE ↗` intact and rendering plain text if `channel_id` is missing)
- [X] T006 [P] [US1] Add optional `creatorHref?: string | null` prop to `MetadataBreakdown` in `web/src/components/study/metadata-breakdown.tsx`, convert the header creator name to an internal `<Link>` when `creatorHref` is non-null, and display a separate explicit outbound `YouTube Channel ↗` link (`target="_blank" rel="noopener noreferrer"`) when `toSafeYouTubeChannelUrl(study.channel_url)` is valid
- [X] T007 [P] [US1] Add optional `creatorSlugByChannelId?: Readonly<Record<string, string>>` prop to `AiSynthesisPanel` in `web/src/components/search/ai-synthesis-panel.tsx` and render cited video `study.creator_name` as an internal `<Link href={creatorHref}>` when `study.channel_id` resolves cleanly
- [X] T008 [US1] Forward `creatorSlugByChannelId` from `FeedClient` to `StudyCard` in `web/src/components/feed/feed-client.tsx` (depends on T005)
- [X] T009 [US1] Forward `creatorSlugByChannelId` from `AiSearchWorkspace` to `AiSynthesisPanel` in `web/src/components/search/ai-search-workspace.tsx` (depends on T007)
- [X] T010 [P] [US1] Fetch `fetchCreatorSlugMap()` and pass `creatorSlugByChannelId` to home preview `StudyCard` items in `web/src/app/page.tsx` (depends on T004, T005)
- [X] T011 [P] [US1] Fetch `fetchCreatorSlugMap()` and pass `creatorSlugByChannelId` to `FeedClient` in `web/src/app/feed/page.tsx` (depends on T004, T008)
- [X] T012 [P] [US1] Fetch `fetchCreatorSlugMap()` and pass `creatorSlugByChannelId` to `StudyCard` items and `AiSearchWorkspace` in `web/src/app/search/page.tsx` (depends on T004, T005, T009)
- [X] T013 [P] [US1] Resolve `creatorHref` (via `fetchCreatorSlugMap()` + `buildCreatorHref`) and pass it to `MetadataBreakdown` in `web/src/app/study/[id]/page.tsx` (depends on T004, T006)
- [X] T014 [P] [US1] Create the clean `404` creator-not-found page with links back to `/feed` and `/search` in `web/src/app/creators/[slug]/not-found.tsx`
- [X] T015 [US1] Create the ISR (`export const revalidate = 3600`, zero `searchParams`/`cookies()`/`headers()`) dedicated creator page with `generateMetadata`, compact `Silkscreen` `h1` header (display name, published video count, validated outbound `YouTube Channel ↗` CTA, non-affiliation cue linking to `/guide#disclaimer`), and initial paginated video breakdown list in `web/src/app/creators/[slug]/page.tsx` (depends on T004, T005, T014)

**Checkpoint**: User Story 1 (MVP) is complete and independently testable — 1-click creator navigation works everywhere with full outbound YouTube attribution.

---

## Phase 4: User Story 2 - Browse, Sort, and Filter a Creator's Video Catalog (Priority: P2)

**Goal**: Provide a client-side interactive workspace on `/creators/[slug]` for paginated browsing (`12` items/page), deterministic sorting, topic/experience filtering, filter reset, and viewer vote/bookmark hydration strictly scoped to that creator's `channelId`.

**Independent Test**: On a creator page with multiple published videos, change sort order (`New`, `Top`, `Comment Count`, `Hot`, `Relevance`), toggle hub/experience filters, paginate, reset filters, and toggle `Gym-Floor`/`Nerd` mode and Dark/Light themes with zero loss of creator context.

### Implementation for User Story 2

- [X] T016 [US2] Create `CreatorPageClient` client island in `web/src/components/creators/creator-page-client.tsx` supporting browse mode via existing `getFeedStudiesPageAction` locked to `creator.channelId`, `sort` (`relevance | hot | top | new | comments`), `timeRange` (`week | month | year | all`), `hub`, `guidelineSlug`, `researchAnchoredOnly`, `trainedOnly`, `Clear filters`, `ArcadePagination`, viewer vote/bookmark hydration, and `0`-video empty state linking to `/feed` and `/search` (depends on T005, T015)
- [X] T017 [US2] Wire `CreatorPageClient` into `web/src/app/creators/[slug]/page.tsx` passing `creator`, initial `feedPage`, `guidelines`, `guidelineNameBySlug`, and `creatorSlugByChannelId` (depends on T016)

**Checkpoint**: User Stories 1 and 2 work independently and together inside the ISR-cached creator page.

---

## Phase 5: User Story 3 - Search Within a Single Creator's Videos (Priority: P3)

**Goal**: Add inline creator-scoped hybrid search (`keyword + pgvector`) on `/creators/[slug]` via a Zod-validated `"use server"` Server Action (zero new Route Handlers) and an `"Ask AI"` handoff to `/search?ai=1&channel_id=...&q=...` preserving creator scope and query text.

**Independent Test**: Submit a training keyword in the creator search bar and verify 100% of inline results belong to that creator. Submit an unmatched query and verify empty-state actions (`Clear search` and `Search all creators`). Click `ASK AI` and verify arrival at `/search` pre-scoped to that creator's `channel_id` and query (including when the creator is inactive in `public.curated_channels`).

### Implementation for User Story 3

- [X] T018 [P] [US3] Create Zod-validated Server Action `searchCreatorVideosAction` (`channelId` matching `^UC[A-Za-z0-9_-]{22}$`, `q` length `1..300`, optional `hub`, `guidelineSlug`, `researchAnchoredOnly`, `trainedOnly`, `page`) calling `searchStudiesHybrid` with explicit `channelId` and returning paginated `CreatorSearchPageResult` in `web/src/lib/actions/creators.ts`
- [X] T019 [US3] Add the focal HUD creator-scoped search bar, inline `search` mode (`searchCreatorVideosAction`), empty/whitespace reset to `browse` mode, zero-result empty state (`Clear search` + `Search all creators` link via `buildStandardSearchPath`), and `"ASK AI"` handoff button (via `buildAskAiReturnPath`, with `< 3` char validation notice) to `CreatorPageClient` in `web/src/components/creators/creator-page-client.tsx` (depends on T016, T018)
- [X] T020 [P] [US3] Update `AiSearchWorkspace` in `web/src/components/search/ai-search-workspace.tsx` to preserve `initialChannelId` as a selectable `<option>` in the Channel dropdown even when that channel is inactive and omitted from active `channels`

**Checkpoint**: All three user stories (P1, P2, P3) are independently functional and complete.

---

## Phase 6: Verification, Tests & Polish

**Purpose**: Satisfy Constitution Principle VI automated test gates and Playwright MCP live browser verification.

- [X] T021 [P] Add Vitest unit tests covering `buildCreatorHref`, `toSafeYouTubeChannelUrl`, `CreatorSlugParamSchema`, `isPlaceholderCreatorName`, and `searchCreatorVideosAction` validation/scoping in `web/src/__tests__/creators.test.ts` (depends on T001, T018)
- [X] T022 Run static, unit, and production build checks from `web/` (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`) and confirm `/creators/[slug]` builds as ISR with zero errors (depends on T017, T019, T020, T021)
- [X] T023 Execute live browser verification via Playwright MCP (`playwright`) following `specs/032-clickable-creators/quickstart.md` Scenarios A–D across Dark (`#070A12`) and Light (`[data-theme="light"]`) themes, `Gym-Floor` vs. `Nerd Mode`, and `390x844` / `768x1024` / `1440x900` viewports confirming zero console/hydration errors and `0px` horizontal overflow (depends on T022)

---

## Dependencies & Execution Order

- **Phase 1 (Setup)**: T001, T002 can run in parallel; T003 depends on T002.
- **Phase 2 (Foundational)**: T004 depends on T001. Blocks all story page wiring.
- **Phase 3 (US1 - P1 MVP)**: T005, T006, T007, T014 can run in parallel immediately. Page wiring (T010–T013, T015) follows T004 and component updates.
- **Phase 4 (US2 - P2)**: T016 → T017 (depends on Phase 3).
- **Phase 5 (US3 - P3)**: T018 and T020 can run in parallel with earlier phases; T019 depends on T016 + T018.
- **Phase 6 (Polish & Verification)**: T021 → T022 → T023.

## Parallel Opportunities

- **Setup**: `T001` (`links.ts`) and `T002` (`projections.ts`)
- **US1 Components**: `T005` (`study-card.tsx`), `T006` (`metadata-breakdown.tsx`), `T007` (`ai-synthesis-panel.tsx`), `T014` (`not-found.tsx`)
- **US1 Page Wiring**: `T010` (`app/page.tsx`), `T011` (`app/feed/page.tsx`), `T012` (`app/search/page.tsx`), `T013` (`app/study/[id]/page.tsx`)
- **US3 Independent Files**: `T018` (`lib/actions/creators.ts`) and `T020` (`ai-search-workspace.tsx`)

## Implementation Strategy

- **MVP First**: Complete Phases 1–3 (`T001`–`T015`) to ship 1-click creator navigation, outbound YouTube attribution, and shareable `/creators/[slug]` pages with clean `404` handling.
- **Incremental Delivery**: Layer Phase 4 (`T016`–`T017`) for interactive browse/sort/filter/pagination, then Phase 5 (`T018`–`T020`) for inline creator-scoped hybrid search and Ask AI handoff, finishing with Phase 6 (`T021`–`T023`) verification gates.


---

## Phase 7: Convergence

- [X] T024 Enforce strict `row.channel_id === parsed.data.channelId` filtering in `searchCreatorVideosAction` (`web/src/lib/actions/creators.ts`) so rows with `null` or `undefined` `channel_id` are dropped rather than passed through, and add a regression test case in `web/src/__tests__/creators.test.ts` per `SC-002` / `contracts/creator-page-contracts.md` (partial)
- [X] T025 Add Vitest unit tests for `resolvePublicCreator` and `fetchCreatorSlugMap` in `web/src/__tests__/creators.test.ts` covering active `creators` resolution, inactive/`curated_channels`-only fallback, placeholder display-name precedence, and unknown slug returning `null` per `plan.md` Principle VI / `quickstart.md` (partial)
- [X] T026 Complete live Playwright MCP verification of `/creators/[slug]` explicitly exercising Light theme (`[data-theme="light"]`), `Nerd Mode` toggle, and interactive sort/hub filter + `Clear filters` transitions across `390x844` / `768x1024` / `1440x900` viewports per `US2/AC2`, `US2/AC3`, and `SC-006` (partial)
