# Phase 0 Research: Admin-Managed Indexed Variables in Guidelines (`011-admin-indexed-variables`)

**Date**: 2026-11-30  
**Spec**: `specs/011-admin-indexed-variables/spec.md`

## 1. Preserving ISR Caching on `/guidelines` While Exposing Admin Variable Creation Controls

- **Decision**: Keep `web/src/app/guidelines/page.tsx` as a static/ISR Server Component (`export const revalidate = 3600;`) that fetches published guidelines and candidate published anchor studies via the cookie-free `createPublicClient()`, and render the administrator "Add Variable" trigger and creation dialog inside a client-side island component (`web/src/components/guidelines/admin-add-variable-panel.tsx`) mounted inside the `INDEXED VARIABLES` header of `VariableDirectory` (`web/src/components/guidelines/variable-directory.tsx`). The client island reads `useAccountProfile()` from `AccountProfileProvider` (`profile?.role === "admin"`) after hydration and renders nothing (`null`) for logged-out visitors and standard non-admin members.
- **Rationale**: Calling `cookies()` or `assertAdmin()` during `/guidelines` Server Component render would force Next.js App Router to opt `/guidelines` into dynamic per-request rendering, violating Constitution Principle I (`ISR for / and /guidelines`) and FR-002 / SC-004. Gating the creation trigger on `useAccountProfile()` in a client island keeps the HTML/RSC payload 100% static and cacheable while revealing the creation control immediately for authenticated administrators.
- **Alternatives considered**:
  - *Server-side session check in `GuidelinesPage`*: Rejected because reading auth cookies in `GuidelinesPage` disables ISR for all visitors.
  - *Moving variable creation exclusively to `/admin/review`*: Rejected because User Story 1 and FR-002 explicitly require the creation workflow inside the `INDEXED VARIABLES` section on `/guidelines`.

## 2. Deterministic URL-Safe Slug Generation, Collision Handling & Display Ordering

- **Decision**:
  - Implement a pure, deterministic helper `slugifyGuidelineVariableName(variableName: string): string` in `web/src/lib/validations/moderation.ts` (or a dedicated `web/src/lib/guidelines.ts` utility) that normalizes the variable name to lowercase ASCII kebab-case (`a-z0-9` tokens separated by single hyphens, trimmed of leading/trailing hyphens, max 64 chars).
  - Reject variable names that produce an empty slug or collide with an existing `public.guidelines.slug` with a clear `VALIDATION_ERROR` message (e.g., `"A guideline variable with identifier 'weekly-volume' already exists."`) so administrators receive explicit inline feedback rather than silent overwrites or cryptic database errors.
  - Compute `display_order` server-side inside `createGuidelineVariableAction` as `MAX(display_order) + 1` (defaulting to `1` if the table is empty) and initialize `changelog` with a single `GuidelineChangelogEntry` (`{ updated_at: nowIso, summary: initialChangelogNote || "Initial guideline variable published to the Living Evidence Matrix.", study_id: anchorStudyId ?? null }`).
- **Rationale**: Satisfies FR-004 and the duplicate-identifier edge case deterministically without requiring administrators to hand-craft slugs or display order numbers, while keeping URL anchors (`#var-${slug}`) human-readable and stable.
- **Alternatives considered**:
  - *Auto-appending random suffixes on collision (`weekly-volume-2`)*: Rejected because training variables in the Living Evidence Matrix are canonical domain concepts; silently creating duplicate variables under suffixed slugs would fragment `Consensus Drift` alerts.

## 3. Server-Side Admin RBAC, Zod Validation & Supabase RLS Enforcement

- **Decision**:
  - Add `CreateGuidelineVariableSchema` to `web/src/lib/validations/moderation.ts` validating:
    - `variableName`: trimmed string, `3`–`80` characters, producing a valid non-empty slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
    - `hub`: `z.enum(["Hypertrophy", "Maximal Strength", "Recovery & Nutrition"])` (strictly locked to the 3 Core Evidence Hubs per FR-001 & FR-003).
    - `evidenceGrade`: `z.enum(["A", "B", "C", "D"])`.
    - `practicalPrescription`: trimmed string, `3`–`500` characters.
    - `consensusSummary`: trimmed string, `10`–`2000` characters.
    - `anchorStudyId`: optional UUID string (`z.string().uuid().optional().or(z.literal(""))` normalized to `string | null`).
    - `initialChangelogNote`: optional trimmed string (`3`–`500` characters when provided).
  - Add `createGuidelineVariableAction(input: CreateGuidelineVariableInput): Promise<ModerationActionResult>` to `web/src/lib/actions/moderation.ts`:
    1. Enforces `assertAdmin()` (`supabase.auth.getUser()` + `get_my_account_profile()` checking `profile.role === "admin"`), returning `UNAUTHORIZED` (`401`) or `FORBIDDEN` (`403`) on failure.
    2. Validates input with `CreateGuidelineVariableSchema.safeParse(input)`.
    3. Checks for slug uniqueness and queries `MAX(display_order)` from `public.guidelines`.
    4. Inserts the new row into `public.guidelines` using the authenticated admin Supabase client (which is additionally checked by the existing PostgreSQL RLS policy `guidelines_insert_admin` requiring `public.is_admin()`).
    5. Calls `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")` so the ISR cache for `/guidelines` is invalidated immediately upon publication.
- **Rationale**: Provides defense-in-depth across client gating, server action `assertAdmin()`, Zod runtime validation, and PostgreSQL RLS (`guidelines_insert_admin` in `0003_rls_policies_and_triggers.sql`), requiring zero schema or RLS migrations because `public.guidelines` already has `guidelines_insert_admin` (`WITH CHECK (public.is_admin())`) and `GRANT INSERT, UPDATE, DELETE ON TABLE public.guidelines TO authenticated` (in `0006_grant_role_privileges.sql`).
- **Alternatives considered**:
  - *Adding a new Next.js Route Handler (`/api/guidelines`)*: Rejected because Constitution Principle V strictly restricts internal Next.js Route Handlers to the 2 approved endpoints (`/auth/callback` and `/api/ai-search`). Next.js Server Actions in `web/src/lib/actions/moderation.ts` are the established constitutional pattern for admin mutations.

## 4. Dynamic Guideline Variable Slug Recognition in `/pipeline`

- **Decision**:
  - Replace the hardcoded 5-slug `GuidelineSlugLiteral` constraint on `StudyExtractionSchema.matched_guideline_slugs` in `pipeline/src/models.py` with a validated slug string type (`GuidelineSlugStr = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=64)]`) while keeping `DEFAULT_GUIDELINE_SLUGS: tuple[str, ...]` (`"weekly-volume"`, `"rir-failure"`, `"frequency"`, `"rest-intervals"`, `"protein-intake"`) as a fallback constant.
  - Add `SupabaseStore.fetch_active_guideline_slugs() -> list[str]` in `pipeline/src/storage/supabase_store.py` that performs a read-only `SELECT slug, variable_name, hub FROM public.guidelines ORDER BY display_order ASC` (or returns active slugs) at the start of `run_ingest` in `pipeline/src/cli.py`.
  - Pass `active_guideline_slugs: Sequence[str] | None = None` into `extract_study_metadata(record, api_key, active_guideline_slugs=...)` in `pipeline/src/extraction/gemini_extractor.py` so the Gemini extraction prompt/system instruction explicitly lists all currently published guideline slugs (falling back to `DEFAULT_GUIDELINE_SLUGS` when `active_guideline_slugs` is omitted or empty).
  - Existing `SupabaseStore.upsert_study_and_alerts` already queries `self._client.table("guidelines").select("id, slug").in_("slug", list(extraction.matched_guideline_slugs)).execute()` read-only and upserts `consensus_drift_alerts` rows without mutating `guidelines`.
- **Rationale**: Previously, `StudyExtractionSchema.matched_guideline_slugs: list[GuidelineSlugLiteral]` restricted Gemini's structured JSON schema and Pydantic validation to only the initial 5 hardcoded slugs, meaning any newly added indexed variable would be rejected by Pydantic or never emitted by Gemini. Making `matched_guideline_slugs` validate kebab-case slugs and injecting live slugs from `public.guidelines` into `extract_study_metadata` satisfies FR-007, FR-008, and SC-005 while preserving 100% backward compatibility with existing pipeline tests.
- **Alternatives considered**:
  - *Removing slug pattern validation entirely (`list[str]`)*: Rejected because enforcing the kebab-case slug regex (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) in Pydantic prevents malformed whitespace/uppercase strings while allowing any admin-created variable slug.

## 5. 16-Bit Retro-RPG Gallery Aesthetic & Optional Anchor Study Picker

- **Decision**:
  - Fetch a lightweight list of recent published anchor-candidate studies (`id, title, journal, publication_year, study_design` via ` createPublicClient()`, ordered by `quality_score DESC, published_at DESC`, limit `50`) inside `getLivingGuidelines()` or a companion `getPublishedAnchorStudyOptions()` query in `web/src/lib/queries/guidelines.ts` so the `AdminAddVariablePanel` dialog can offer an optional anchor study `<select>` dropdown without extra client-side database fetches.
  - Style the open creation panel using `<Card variant="dialog">` (the focal double-frame RPG dialog box with `2px solid` border and `4px 4px 0px` hard shadow authorized by Constitution Principle III for focal interactive HUDs), `Silkscreen` (`font-pixel`) uppercase headings and primary CTA button (`PUBLISH VARIABLE`), `JetBrains Mono` (`font-mono`) field labels, and snappy arcade press states (`active:translate-x-[2px] active:translate-y-[2px] active:shadow-none duration-75`).
  - Newly published variable cards automatically inherit the hub's `112px–120px` `PixelEmblemTile` (`size="guideline"`, mapped via `getVariableTileStyle(guideline.hub)`) and borderless `bg-surface/40 border-b border-divider` reading surface inside the 4-column `INDEXED VARIABLES` grid and the 3-column `CORE EVIDENCE HUBS` summary list.
- **Rationale**: Satisfies FR-006 and Principle III without requiring custom artwork uploads or introducing any new routes, modal libraries, or non-token colors.
- **Alternatives considered**:
  - *Requiring administrators to copy-paste raw study UUIDs for anchor studies*: Rejected as poor UX when a lightweight egress-safe projection of published study options can be passed alongside `guidelines` (with an optional UUID/none selection).
