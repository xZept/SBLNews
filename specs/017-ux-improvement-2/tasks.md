---

description: "Actionable, dependency-ordered task list for User & Admin UX Improvements (Round 2)"
---

# Tasks: User & Admin UX Improvements (Round 2)

**Input**: Design documents from `/specs/017-ux-improvement-2/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/server-actions.md](./contracts/server-actions.md), [quickstart.md](./quickstart.md)

**Tests**: Included per Constitution Principle VI (deterministic unit tests in `/web` via Vitest and `/pipeline` via `pytest`, plus conditional Playwright MCP live-browser verification across Dark and Light themes).

**Organization**: Tasks are grouped by user story (`US1`–`US5`) so each story can be implemented and validated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US5]`), omitted in Setup, Foundational, and Polish phases
- All descriptions include exact repository-relative file paths

---

## Phase 1: Setup & Governance Alignment

**Purpose**: Align Constitution wording with the dynamic variable matrix before database and feature work.

- [X] T001 [P] Update `.specify/memory/constitution.md` (PATCH `2.2.0` → `2.2.1`) replacing hardcoded `"19 canonical training variables"` / `"19 canonical variables"` wording in Principles II and V with dynamic canonical variable phrasing.

---

## Phase 2: Foundational (Blocking Database & Shared Helpers)

**Purpose**: Sequential Git-first SQL migration and shared TypeScript projections/helpers required across multiple user stories.

**⚠️ CRITICAL**: Apply and commit this phase before running story integration or live browser checks.

- [X] T002 Create `supabase/migrations/20261220000000_ux_improvement_round2.sql` containing:
  - Atomic `SECURITY INVOKER` RPC `public.create_curated_channel_sync(p_channel_id text, p_display_name text, p_handle text, p_creator_slug text, p_is_active boolean DEFAULT true)` (`SET search_path = public`, checks `public.is_admin()` raising `42501`, validates `^UC[A-Za-z0-9_-]{22}$`, `btrim(display_name)` 1..120, `^@[A-Za-z0-9._-]{1,100}$`, `^[a-z0-9]+(?:-[a-z0-9]+)*$`, checks duplicate `channel_id` and `(platform, handle)` raising `23505`, writes both `public.curated_channels` and `public.creators` in one transaction).
  - Atomic `SECURITY INVOKER` RPC `public.update_curated_channel_sync(p_channel_id text, p_display_name text, p_handle text DEFAULT NULL, p_is_active boolean DEFAULT NULL)` (`SET search_path = public`, checks `public.is_admin()` raising `42501`, updates `public.curated_channels` raising `P0002` if missing, updates or reconciles matching `public.creators` row in the same transaction).
  - In-place `UPDATE` of all 19 existing `public.guidelines` rows to the standardized American-English noun-phrase names from `data-model.md` (keeping all 19 existing `slug` values immutable, fixing the 87-char `adjusting-frequency-experienced` name to `Individualized Training Frequency`, US spelling `Exercise Order and Muscle Prioritization`, and renaming `nutrition-sleep-stress-management` to `Nutrition & Energy Balance`).
  - `INSERT` (`ON CONFLICT (slug) DO NOTHING`) of the 6 new SBL rows from `data-model.md`: `periodization-training-blocks` (`Periodization & Training Blocks`, Grade B), `range-of-motion-lengthened-partials` (`Range of Motion & Lengthened Partials`, Grade B), `tempo-eccentric-control` (`Tempo & Eccentric Control`, Grade B), `progressive-overload-methods` (`Progressive Overload Methods`, Grade A), `warm-up-ramp-up-sets` (`Warm-Up & Ramp-Up Sets`, Grade B), and `sleep-stress-management` (`Sleep & Stress Management`, Grade A), updating `display_order` to 1..25 across the 3 hubs.
- [X] T003 [P] Add `AdminCuratedChannel` interface (`channel_id`, `display_name`, `handle`, `creator_slug`, `is_active`, `is_synced`, `updated_at`) to `web/src/lib/queries/projections.ts`.
- [X] T004 [P] Add pure helper `resolveGuidelineLabel(slug: string, nameBySlug?: Readonly<Record<string, string>>): string` (returning `nameBySlug[slug]` when non-empty, falling back to `formatGuidelineSlug(slug)`) in `web/src/lib/queries/study-badges.ts`.

**Checkpoint**: Database migration, shared projection types, and canonical label helper are ready. User stories `US1`–`US5` can proceed.

---

## Phase 3: User Story 1 - Bulk Moderation of Pending Creator Videos (Priority: P1) 🎯 MVP

**Goal**: Enable administrators in `/admin/review` to select multiple pending videos (current-page Select All + per-row checkboxes), confirm **Approve Selected** or **Reject Selected** with an exact count prompt, and review a per-item success/failure summary keeping failed items visible for retry.

**Independent Test**: Open `/admin/review` with multiple pending videos, select 2+ rows, cancel the confirmation modal (no change), then confirm **Approve Selected** or **Reject Selected** and verify exact per-item outcome reporting.

### Implementation for User Story 1

- [X] T005 [US1] Add `BulkModerateStudiesSchema` (`studyIds`: array of 1..50 unique UUIDs, `decision`: `"published" | "rejected"`) and `BulkModerateStudiesInput` type in `web/src/lib/validations/moderation.ts`.
- [X] T006 [US1] Implement `bulkModerateStudiesAction(input)` (`assertAdmin()`, Zod validation, deduplicated per-item `.eq("id", studyId).eq("publication_status", "pending").select("id")` updates, per-item `failedItems` for 0-row or DB errors, single `revalidatePath` pass for `/`, `/search`, `/admin/review`, and succeeded `/study/[id]`) in `web/src/lib/actions/moderation.ts`.
- [X] T007 [US1] Update `web/src/components/admin/pending-studies-table.tsx` to add per-row selection checkboxes, current-page-only Select All checkbox, disabled bulk toolbar when 0 selected, **Approve Selected** and **Reject Selected** triggers, a Neo-Brutalist confirmation dialog showing action type and exact count (preserving selection on cancel), and a per-item outcome summary banner keeping failed items in the queue for retry.

### Tests for User Story 1

- [X] T008 [P] [US1] Create `web/tests/bulk-moderation.test.ts` verifying `BulkModerateStudiesSchema` bounds (0 rejected, >50 rejected, duplicates/invalid UUIDs), `assertAdmin()` rejection, full success, and partial failure when a row is no longer pending.

**Checkpoint**: User Story 1 is independently functional and testable as the MVP increment.

---

## Phase 4: User Story 2 - Synchronized Curated Channel Onboarding & Management (Priority: P1)

**Goal**: Allow administrators to add new curated YouTube channels (`UC...`, Display Name, `@handle`, default `Active = On`), rename existing placeholder channels, and toggle `is_active` directly inside `/admin/review` with atomic sync across `public.curated_channels` and `public.creators` and zero live external scraping.

**Independent Test**: Add a new channel, verify duplicate/malformed inputs show inline errors, rename a placeholder channel, toggle active state, reload `/admin/review`, and verify persistence across both tables and the `/` channel filter dropdown.

### Implementation for User Story 2

- [X] T009 [P] [US2] Add `CreateCuratedChannelSchema` (`channelId`: `/^UC[A-Za-z0-9_-]{22}$/`, `displayName`: trimmed 1..120 chars, `handle`: trimmed `/^@[A-Za-z0-9._-]{1,100}$/`, `isActive`: boolean default `true`) and `UpdateCuratedChannelSchema` (`channelId`, `displayName`, optional `handle`, optional `isActive`) in `web/src/lib/validations/moderation.ts`.
- [X] T010 [P] [US2] Add `getAdminCuratedChannels()` in `web/src/lib/queries/admin.ts` (`assertAdmin()`, explicit column projections on `curated_channels` and `creators`, merges rows into `AdminCuratedChannel[]` with `is_synced` flag).
- [X] T011 [US2] Implement `createCuratedChannelAction` and `updateCuratedChannelAction` in `web/src/lib/actions/moderation.ts` invoking `create_curated_channel_sync` and `update_curated_channel_sync` RPCs, mapping `23505` duplicate errors to field-level errors, and revalidating `/`, `/search`, and `/admin/review` (no external scraping).
- [X] T012 [US2] Create `web/src/components/admin/curated-channels-panel.tsx` (in-page Neo-Brutalist panel with Add Channel form requiring `UC...` ID, Display Name, `@handle`, Active toggle defaulting On; inline rename/edit display name; active/inactive toggle; sync status badge; field-level error display).
- [X] T013 [US2] Render `CuratedChannelsPanel` inside `web/src/app/admin/review/page.tsx` using data from `getAdminCuratedChannels()`.

### Tests for User Story 2

- [X] T014 [P] [US2] Create `web/tests/curated-channels.test.ts` verifying `CreateCuratedChannelSchema` / `UpdateCuratedChannelSchema` validation (invalid `UC...`, missing `@`, length bounds, default `isActive = true`), `assertAdmin()` guard, and RPC duplicate error mapping.

**Checkpoint**: User Story 2 is complete and keeps `curated_channels` and `creators` synchronized from `/admin/review`.

---

## Phase 5: User Story 3 - Standardized Variable Naming & SBL-Only Matrix Expansion (Priority: P2)

**Goal**: Ensure all 25 active SBL training variables render cleanly on `/guidelines` with concise American-English noun phrases (`<= 45` chars, well under `maxLength={80}`), immutable slugs, and editable/re-saveable forms including the previously oversized `adjusting-frequency-experienced` variable.

**Independent Test**: Open `/guidelines`, confirm all 25 variables render with valid `#<slug>` anchor links, and edit + save `Individualized Training Frequency` (`adjusting-frequency-experienced`) without validation errors.

### Implementation for User Story 3

- [X] T015 [US3] Verify and finalize `web/src/app/guidelines/page.tsx` and `web/src/components/guidelines/guideline-variable-form.tsx` so all 25 standardized variable names (max 40 chars) load cleanly under `maxLength={80}`, preserve immutable `slug` on edit, and preserve ISR (`export const revalidate = 3600`).

**Checkpoint**: User Story 3 is satisfied by the foundational SQL migration (`T002`) and `/guidelines` verification (`T015`).

---

## Phase 6: User Story 4 - Dynamic Variable Counts, Canonical Labels & Dynamic Pipeline Mapping (Priority: P2)

**Goal**: Eliminate every hardcoded `"19"` count and stale `Supadata` / `Native Captions Only` / `Scheduled RSS` reference, render canonical `variable_name` labels everywhere badges/claims appear, and enable `/pipeline` to map newly ingested videos against the live `public.guidelines` table instead of a hardcoded 19-slug allowlist.

**Independent Test**: Verify zero `"19"` or stale pipeline strings remain on `/`, `/guidelines`, `/admin/review`, `/search`, and `/methodology`; verify canonical labels appear on feed cards and pending claims; and run `pytest` confirming custom/new variable slugs pass extraction validation while unrecognized slugs are dropped cleanly.

### Implementation for User Story 4 (`/web`)

- [X] T016 [P] [US4] Replace hardcoded `"19"` counts with dynamic counts in `web/src/components/feed/filter-bar.tsx` (`All ${visibleGuidelines.length} Variables`), `web/src/components/search/ai-search-workspace.tsx` (`All ${guidelines.length} Variables`), `web/src/app/guidelines/page.tsx` (header + metadata copy), and `web/src/app/methodology/page.tsx`.
- [X] T017 [P] [US4] Update `web/src/app/admin/review/page.tsx`, `web/src/components/admin/pending-studies-table.tsx`, and `web/src/components/admin/manual-video-submission-form.tsx` to use dynamic variable count and remove stale `Supadata`, `Native Captions Only`, and `Scheduled RSS` UI copy (display `"Scheduled Pipeline"` for `scheduled_rss` while preserving the DB enum).
- [X] T018 [US4] Pass `guidelineNameBySlug` lookup map from `web/src/app/page.tsx` → `web/src/components/feed/feed-client.tsx` → `web/src/components/feed/study-card.tsx`, and from `web/src/app/admin/review/page.tsx` → `web/src/components/admin/pending-studies-table.tsx`, using `resolveGuidelineLabel()` (also wire fallback in `web/src/components/study/metadata-breakdown.tsx` and `web/src/components/search/ai-synthesis-panel.tsx`).

### Implementation & Tests for User Story 4 (`/pipeline`)

- [X] T019 [P] [US4] Update `pipeline/ingest_apify.py` to remove the hardcoded 19-slug `_CANONICAL_SLUG_SET` restriction from Pydantic `@field_validator`s (validate slug syntax `^[a-z0-9]+(?:-[a-z0-9]+)*$`), inject all live `guidelines` rows in `_format_guideline_baselines` / `_build_extraction_prompt`, update `SYSTEM_INSTRUCTION` copy from `"19 canonical"` to dynamic wording, and filter extracted `matched_guideline_slugs`, `extracted_claims`, and `proposed_guideline_diffs` against live `active_slugs` from `public.guidelines`.
- [X] T020 [P] [US4] Update `pipeline/src/models.py` and `pipeline/src/extraction/gemini_extractor.py` to validate extracted slugs against live `guideline_baselines` instead of intersecting with `_CANONICAL_SLUG_SET`.
- [X] T021 [US4] Update `pipeline/tests/test_ingest_extraction.py` and `pipeline/tests/test_models.py` to assert that live/custom variable slugs (including the 6 new SBL slugs) are accepted while unrecognized slugs not in live `guidelines` are dropped cleanly.

**Checkpoint**: User Story 4 is complete across `/web` and `/pipeline`.

---

## Phase 7: User Story 5 - End-User Feed Reset & Guidelines Quick Filtering (Priority: P3)

**Goal**: Provide a one-click `"Clear filters"` control on `/` when any filter is active, and a zero-round-trip client-side quick search + hub filter island on `/guidelines` while preserving ISR static caching.

**Independent Test**: Apply multiple filters on `/` and reset in 1 click; search/filter `/guidelines` by keyword (with mixed case/whitespace) and hub pill with zero network requests, and reset from the empty state.

### Implementation for User Story 5

- [X] T022 [US5] Add `hasActiveFilters` boolean and `resetFilters()` callback to `web/src/components/feed/feed-filter-context.tsx` (covering `hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`, and search query state).
- [X] T023 [US5] Render a Neo-Brutalist `"Clear filters"` button in `web/src/components/feed/filter-bar.tsx` shown only when `hasActiveFilters` is `true`, wired to `resetFilters()`.
- [X] T024 [US5] Create client island `web/src/components/guidelines/guidelines-directory-client.tsx` (case-insensitive, whitespace-trimmed search across `variable_name`, `hub`, `practical_prescription`, and `consensus_summary`; hub filter pills; live match count; clear empty state with reset button) and delegate rendering from `web/src/components/guidelines/variable-directory.tsx`.

### Tests for User Story 5

- [X] T025 [P] [US5] Update `web/tests/filter-bar.test.ts` (dynamic variable count + `"Clear filters"` visibility when active/inactive) and `web/tests/study-badges.test.ts` (`resolveGuidelineLabel` canonical hit + legacy fallback).
- [X] T026 [P] [US5] Create `web/tests/guidelines-filter.test.ts` covering case-insensitive trimmed search, hub filtering, live match count, and zero-match empty state with reset control.

**Checkpoint**: All 5 user stories are implemented and unit-tested.

---

## Phase 8: Polish & Cross-Cutting Verification

**Purpose**: Run full automated gates and live Playwright MCP verification across both Dark and Light themes per `quickstart.md`.

- [X] T027 Run `/web` static and unit gates (`npm run typecheck`, `npm run lint`, `npm test` in `web/`) and resolve any failures.
- [X] T028 [P] Run `/pipeline` unit tests (`pytest` in `pipeline/`) and resolve any failures.
- [ ] T029 Run live Playwright MCP browser verification against `http://localhost:3000` for `/`, `/guidelines`, and `/admin/review` in both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes per `specs/017-ux-improvement-2/quickstart.md` (verifying `browser_snapshot`, `browser_take_screenshot`, zero console/network errors, zero `"19"`/`Supadata`/`Native Captions Only`/`Scheduled RSS` strings, and Neo-Brutalist Sky Blue compliance).

---

## Dependencies & Execution Order

- **Phase 1 (Setup)**: Independent; completes first.
- **Phase 2 (Foundational)**: Depends on Phase 1 (SQL migration `T002`, types `T003`, helper `T004`). `T003` and `T004` run in parallel.
- **Phase 3 (US1 - P1 MVP)**: Depends on Phase 2.
- **Phase 4 (US2 - P1)**: Depends on Phase 2 (`T002`, `T003`).
- **Phase 5 (US3 - P2)**: Depends on Phase 2 (`T002`).
- **Phase 6 (US4 - P2)**: Depends on Phase 2 (`T004`). Pipeline tasks (`T019`–`T021`) can run in parallel with `/web` tasks (`T016`–`T018`).
- **Phase 7 (US5 - P3)**: Can run in parallel with US1–US4 (coordinate shared edit in `filter-bar.tsx` between `T016` and `T023`).
- **Phase 8 (Polish)**: Depends on all desired user stories being complete.

## Parallel Execution Examples

- **Foundational**: Run `T003` (`projections.ts`) and `T004` (`study-badges.ts`) alongside `T002` (SQL migration).
- **US1 + US2 + US4 Pipeline**: Run `T008` (`bulk-moderation.test.ts`), `T009`–`T010` (channel validation/query), and `T019`–`T020` (dynamic pipeline allowlist) in parallel.
- **Verification**: Run `T027` (`/web` checks) and `T028` (`/pipeline` `pytest`) in parallel before `T029` (Playwright MCP).

## Implementation Strategy

1. **MVP First**: Complete Phases 1–3 (`T001`–`T008`) to deliver Bulk Moderation in `/admin/review`.
2. **Admin Onboarding**: Complete Phase 4 (`T009`–`T014`) for synchronized Curated Channels.
3. **Standardization & Dynamic Parity**: Complete Phases 5–6 (`T015`–`T021`) for the 25-variable SBL matrix, canonical labels, updated copy, and dynamic `/pipeline` mapping.
4. **End-User Polish & QA**: Complete Phases 7–8 (`T022`–`T029`) for `"Clear filters"`, `/guidelines` quick filtering, and full automated + Playwright MCP verification.


---

## Phase 9: Convergence

**Purpose**: Remediate design-token contrast/utility defects and complete remaining live-browser verification identified during `/speckit-converge`.

- [X] T030 Fix inline field validation error contrast in `web/src/components/admin/curated-channels-panel.tsx` (replace bare `text-accent-ink` on dark `bg-surface`/`bg-canvas` with a high-contrast Neo-Brutalist warning pill such as `bg-badge-abstract text-accent-ink border border-accent-ink px-2 py-0.5` or a light-on-dark token) so field errors are legible in both Deep-Void Dark and Light themes per Constitution III / FR-010 (contradicts)
- [X] T031 Execute live Playwright MCP browser verification against `http://localhost:3000` for `/`, `/guidelines`, and `/admin/review` across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes (after applying `supabase/migrations/20261220000000_ux_improvement_round2.sql`), confirming zero console/network errors, zero stale strings, and Principle III visual compliance per Constitution VI / SC-007 / T029 (missing)
- [X] T032 Replace undefined Tailwind utilities (`bg-black/60` and `shadow-dialog`) on the bulk moderation confirmation dialog in `web/src/components/admin/pending-studies-table.tsx` with defined Neo-Brutalist theme tokens (`bg-shadow/80` and `rpg-dialog-frame` / `shadow-card`) per Constitution III / FR-023 (contradicts)
