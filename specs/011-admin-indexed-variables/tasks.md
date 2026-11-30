---

description: "Task list for Admin-Managed Indexed Variables in Guidelines"
---

# Tasks: Admin-Managed Indexed Variables in Guidelines

**Input**: Design documents from `/specs/011-admin-indexed-variables/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/admin-guideline-variable.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `[US1]`, `[US2]`, `[US3]`)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify baseline `/web` and `/pipeline` environments before making changes.

- [X] T001 Verify baseline `/web` typecheck and unit tests pass (`cd web && npx tsc --noEmit && npm test`)
- [X] T002 [P] Verify baseline `/pipeline` pytest suite passes (`cd pipeline && .\.venv\Scripts\pytest.exe`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared validation schemas, deterministic slugification, and egress-safe anchor study query helpers required by the admin creation workflow.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 Implement `slugifyGuidelineVariableName(variableName: string): string` (lowercase ASCII kebab-case `^[a-z0-9]+(?:-[a-z0-9]+)*$`, `2`–`64` chars, stripping leading/trailing hyphens) and `CreateGuidelineVariableSchema` (`variableName` trimmed `3..80` chars, `hub` strictly `"Hypertrophy" | "Maximal Strength" | "Recovery & Nutrition"`, `evidenceGrade` strictly `"A" | "B" | "C" | "D"`, `practicalPrescription` trimmed `3..500` chars, `consensusSummary` trimmed `10..2000` chars, optional `anchorStudyId` UUID or `""`, optional `initialChangelogNote` trimmed `3..500` chars when non-empty) in `web/src/lib/validations/moderation.ts`
- [X] T004 [P] Add `AnchorStudyOption` interface and `getPublishedAnchorStudyOptions(): Promise<AnchorStudyOption[]>` using `createPublicClient()` with explicit column projection (`id, title, journal, publication_year`, `publication_status = 'published'`, ordered by `quality_score DESC, published_at DESC`, limit `50`—no `SELECT *`) in `web/src/lib/queries/guidelines.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Administrator Adds and Publishes a New Indexed Variable (Priority: P1) 🎯 MVP

**Goal**: Allow authenticated administrators on `/guidelines` to open `+ ADD VARIABLE` inside `INDEXED VARIABLES`, fill out variable details assigned to one of the three intact Core Evidence Hubs, and publish immediately to both the selected Core Evidence Hub and the `INDEXED VARIABLES` directory.

**Independent Test**: Sign in as an administrator, open `/guidelines`, submit a new variable assigned to one of the three core hubs, and verify it appears in both the selected Core Evidence Hub summary and the `INDEXED VARIABLES` directory without requiring a code or database deployment.

### Implementation for User Story 1

- [X] T005 [US1] Implement `createGuidelineVariableAction(input: CreateGuidelineVariableInput): Promise<ModerationActionResult>` in `web/src/lib/actions/moderation.ts` enforcing `assertAdmin()`, `CreateGuidelineVariableSchema` validation, duplicate `slug` collision rejection (`VALIDATION_ERROR`), optional published `anchorStudyId` verification, sequential `display_order = COALESCE(MAX(display_order), 0) + 1`, initial `changelog` entry (`{ updated_at, summary, study_id }`), `public.guidelines` insert, and `revalidatePath("/guidelines")` + `revalidatePath("/admin/review")`
- [X] T006 [P] [US1] Create `AdminAddVariablePanel` client component in `web/src/components/guidelines/admin-add-variable-panel.tsx` gated on `useAccountProfile()` (`profile?.role === "admin"`), rendering the `+ ADD VARIABLE` arcade trigger button and focal double-framed RPG dialog (`Card variant="dialog"`, `Silkscreen` headings/CTA, `JetBrains Mono` labels + live slug preview, 3-hub `<select>`, `A`–`D` grade `<select>`, prescription, consensus summary, optional anchor study `<select>`, optional changelog note, inline error/status alerts, preserving entered values on error, and calling `router.refresh()` on success)
- [X] T007 [US1] Update `VariableDirectory` in `web/src/components/guidelines/variable-directory.tsx` to accept `anchorStudyOptions: AnchorStudyOption[]` and mount `AdminAddVariablePanel` inside the `INDEXED VARIABLES` section header bar
- [X] T008 [US1] Update `GuidelinesPage` in `web/src/app/guidelines/page.tsx` to fetch `getPublishedAnchorStudyOptions()` in parallel with `getLivingGuidelines()` and pass `anchorStudyOptions` to `VariableDirectory` while keeping `export const revalidate = 3600;` and `HubGrid` intact

**Checkpoint**: User Story 1 is fully functional and testable independently.

---

## Phase 4: User Story 2 - Public & Non-Admin Isolation with Cached Public Delivery (Priority: P2)

**Goal**: Ensure unauthenticated visitors and standard non-admin members receive statically cached `/guidelines` responses with zero admin controls rendered, and that 100% of unauthorized creation attempts are rejected server-side.

**Independent Test**: Visit `/guidelines` while logged out and while signed in as a non-admin member to confirm no admin controls are shown and `/guidelines` remains statically cached; invoke `createGuidelineVariableAction` as an unauthenticated or non-admin caller to confirm rejection.

### Implementation for User Story 2

- [X] T009 [P] [US2] Add unit tests in `web/tests/validations.test.ts` verifying `slugifyGuidelineVariableName` normalization/edge cases, `CreateGuidelineVariableSchema` validation bounds (including rejecting invalid hubs/grades), and `createGuidelineVariableAction` authorization (`UNAUTHORIZED` / `FORBIDDEN`), duplicate slug rejection, and `revalidatePath` behavior
- [X] T010 [P] [US2] Add static/ISR and client-gating contract tests in `web/tests/validations.test.ts` (or `web/tests/ui-refactorization.test.ts`) verifying `web/src/app/guidelines/page.tsx` preserves `export const revalidate = 3600;` without `cookies()`/`assertAdmin()` and `AdminAddVariablePanel` returns `null` when `profile?.role !== "admin"`

**Checkpoint**: User Stories 1 AND 2 both work and are verified independently.

---

## Phase 5: User Story 3 - Dynamic Recognition of New Guideline Variables in Literature Ingestion (Priority: P3)

**Goal**: Enable `/pipeline` to dynamically recognize all active published guideline variable slugs from `public.guidelines`—including newly added ones—so matching systematic reviews and meta-analyses queue `Consensus Drift` alerts in `/admin/review` without mutating `public.guidelines`.

**Independent Test**: Publish a new indexed variable slug, run the pipeline extraction/matching logic against a mock systematic review matching that slug, and verify the slug is accepted by `StudyExtractionSchema` and routed to `consensus_drift_alerts`.

### Implementation for User Story 3

- [X] T011 [P] [US3] Replace hardcoded `GuidelineSlugLiteral` on `StudyExtractionSchema.matched_guideline_slugs` with `GuidelineSlugStr = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=64)]` and export `DEFAULT_GUIDELINE_SLUGS` in `pipeline/src/models.py`
- [X] T012 [P] [US3] Add read-only `fetch_active_guideline_slugs(self) -> list[str]` to `SupabaseStore` in `pipeline/src/storage/supabase_store.py` querying `public.guidelines` (`SELECT slug ORDER BY display_order ASC`) with fallback to `list(DEFAULT_GUIDELINE_SLUGS)`
- [X] T013 [US3] Update `extract_study_metadata` in `pipeline/src/extraction/gemini_extractor.py` to accept `active_guideline_slugs: Sequence[str] | None = None` and inject the active slug list into the extraction prompt, and update `run_ingest` in `pipeline/src/cli.py` to fetch active slugs from `store.fetch_active_guideline_slugs()` before extraction
- [X] T014 [P] [US3] Add pytest coverage in `pipeline/tests/test_models.py` (dynamic kebab-case slug acceptance and malformed slug rejection) and `pipeline/tests/test_drift_alerts.py` (`fetch_active_guideline_slugs()` and `Consensus Drift` alert creation for newly added variable slugs without mutating `guidelines`)

**Checkpoint**: All user stories (P1, P2, P3) are complete and independently testable.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final verification across both `/web` and `/pipeline` workspaces.

- [X] T015 Run `/web` typecheck, lint, and unit test suite (`cd web && npx tsc --noEmit && npm run lint && npm test`)
- [X] T016 [P] Run `/pipeline` pytest suite (`cd pipeline && .\.venv\Scripts\pytest.exe`)
- [X] T017 Validate end-to-end scenarios from `specs/011-admin-indexed-variables/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories.
- **User Story 1 (Phase 3, P1)**: Depends on Phase 2 (`T003`, `T004`).
- **User Story 2 (Phase 4, P2)**: Depends on Phase 2 (`T003`) and `T005`/`T006` for action & component test targets.
- **User Story 3 (Phase 5, P3)**: Depends on Phase 1 (`T002`) — independent of `/web` UI tasks and can run in parallel with Phase 3/4.
- **Polish (Phase 6)**: Depends on all desired user stories being complete.

### Parallel Opportunities

- `T001` and `T002` can run in parallel.
- `T003` and `T004` can run in parallel.
- `T005` and `T006` can run in parallel within US1.
- `T009` and `T010` can run in parallel within US2.
- `T011`, `T012`, and `T014` can run in parallel within US3 (with `T013` integrating `T011` and `T012`).

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1: `T005`–`T008`).
3. **STOP and VALIDATE**: Sign in as admin on `/guidelines`, create a new indexed variable, and verify it appears in both the selected Core Evidence Hub and `INDEXED VARIABLES`.

### Incremental Delivery

1. Deliver **US1 (P1)** for immediate editorial self-service on `/guidelines`.
2. Deliver **US2 (P2)** automated verification for ISR preservation and RBAC/RLS isolation.
3. Deliver **US3 (P3)** dynamic slug recognition in `/pipeline` so new variables receive automated `Consensus Drift` monitoring.
4. Run **Phase 6** full verification (`tsc`, `lint`, `npm test`, `pytest`).
