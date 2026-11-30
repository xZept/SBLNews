# Idea Research: Admin-Managed Indexed Variables in Guidelines

- **Slug**: guidelines-refactor
- **Created**: 2026-11-30
- **Evidence confidence (overall)**: high

## Users & Demand

- **Direct administrator request to expand `/guidelines` beyond the 5 seeded rows**: The project owner/admin wants the ability to add new training variables to the `INDEXED VARIABLES` section and assign each variable to one of the three fixed `CORE EVIDENCE HUBS` (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) directly as an admin, rather than being locked to the initial hardcoded/seeded variables — [source: `.specify/assessments/guidelines-refactor/intake.md`] (confidence: high)
- **Observed absence of any admin creation workflow for guideline variables**: In the current codebase, `/guidelines` (`web/src/app/guidelines/page.tsx`) and `/admin/review` (`web/src/app/admin/review/page.tsx`) have zero UI controls or Server Actions for inserting a new row into `public.guidelines`. The only mutation against `public.guidelines` in `web/src/lib/actions/moderation.ts` is `resolveConsensusDriftAction` (lines 84–223), which only updates an *existing* guideline when an automated `Consensus Drift` alert is approved — [source: `web/src/app/guidelines/page.tsx#L16-L46`, `web/src/app/admin/review/page.tsx#L11-L93`, `web/src/lib/actions/moderation.ts#L84-L223`] (confidence: high)

## Prior Art

- **Internal precedent — Dynamic database-backed rendering in `HubGrid` and `VariableDirectory`**:
  - `public.guidelines` (`supabase/migrations/0002_tables_and_indexes.sql#L82-L94`) already stores variables as rows with `slug`, `hub` (`public.guideline_hub_type` enum: `'Hypertrophy' | 'Maximal Strength' | 'Recovery & Nutrition'`), `variable_name`, `display_order`, `evidence_grade` (`'A' | 'B' | 'C' | 'D'`), `consensus_summary`, `practical_prescription`, `anchor_study_ids` (`uuid[]`), and `changelog` (`jsonb`).
  - `HubGrid` (`web/src/components/guidelines/hub-grid.tsx#L12-L39`, `#L74-L138`) already keeps the 3 core hubs fixed via `HUB_DEFINITIONS` (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) and dynamically filters `guidelines.filter((g) => g.hub === hub)` to populate each hub's variable count (`X VARS`) and anchor links (`#var-${item.slug}`).
  - `VariableDirectory` (`web/src/components/guidelines/variable-directory.tsx#L54-L222`) already renders `guidelines.length` active variables dynamically in a responsive grid (`grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4`), deriving the pixel emblem tile style (`barbell`, `lightning`, `recovery`) from `guideline.hub` — [source: `supabase/migrations/0002_tables_and_indexes.sql#L82-L94`, `web/src/components/guidelines/hub-grid.tsx#L12-L138`, `web/src/components/guidelines/variable-directory.tsx#L28-L222`] (confidence: high)
- **Internal precedent — Seeded baseline variables (`0005_seed_guidelines.sql`)**: The 5 current variables (`weekly-volume`, `rir-failure`, `frequency`, `rest-intervals`, `protein-intake`) were inserted via a static SQL seed migration (`supabase/migrations/0005_seed_guidelines.sql#L5-L72`), making the set appear fixed unless an admin runs raw SQL outside the application — [source: `supabase/migrations/0005_seed_guidelines.sql#L1-L72`] (confidence: high)
- **Internal precedent — Admin Server Actions & RBAC pattern (`assertAdmin` + Zod + `revalidatePath`)**: Existing admin mutations in `web/src/lib/actions/moderation.ts` (`moderateStudyAction`, `resolveConsensusDriftAction`, `addSecondaryCommentaryAction`) and form components such as `SecondaryCommentaryForm` (`web/src/components/admin/secondary-commentary-form.tsx`) enforce server-side RBAC via `assertAdmin()` (`web/src/lib/supabase/admin-guard.ts`), validate payloads with Zod (`web/src/lib/validations/moderation.ts`), execute writes with the authenticated admin Supabase client, and call `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")` — [source: `web/src/lib/actions/moderation.ts#L38-L273`, `web/src/lib/validations/moderation.ts#L1-L63`] (confidence: high)
- **Internal precedent — Past RBAC & table privilege bugs (`.specify/bugs/studies-permission-denied` & `0006_grant_role_privileges.sql`)**: In `supabase/migrations/0003_rls_policies_and_triggers.sql` (lines 110–121), RLS policies `guidelines_insert_admin`, `guidelines_update_admin`, and `guidelines_delete_admin` (`USING / WITH CHECK (public.is_admin())`) were already created. However, `supabase/migrations/0006_grant_role_privileges.sql` (line 25) only granted `GRANT UPDATE ON TABLE public.guidelines TO authenticated;` and omitted `INSERT` (and `DELETE`). Any admin Server Action attempting to `INSERT` into `public.guidelines` as `authenticated` will fail with a PostgreSQL permission error unless `GRANT INSERT` (and `DELETE` if deletion is supported) is added via a new SQL migration — [source: `supabase/migrations/0003_rls_policies_and_triggers.sql#L105-L121`, `supabase/migrations/0006_grant_role_privileges.sql#L22-L28`] (confidence: high)

## Market & Context

- **Cost of doing nothing**: Without an in-app admin workflow to add indexed variables, expanding `/guidelines` to cover additional resistance-training variables (e.g., range of motion, exercise order, tempo, deloading, creatine, sleep) requires authoring and deploying a new SQL seed migration every time, preventing live editorial management by administrators — [source: `supabase/migrations/0005_seed_guidelines.sql`, `web/src/lib/actions/moderation.ts`] (confidence: high)
- **Alternative admins rely on today**: Admins must manually write `INSERT INTO public.guidelines ...` SQL statements in the Supabase dashboard or Git migrations, manually computing `slug`, `display_order`, and JSONB `changelog` arrays — [source: `supabase/migrations/0005_seed_guidelines.sql#L5-L72`] (confidence: high)

## Data & Constraints

- **Database Schema & Constraints on `public.guidelines`**:
  - `hub` is typed as `public.guideline_hub_type` (`ENUM ('Hypertrophy', 'Maximal Strength', 'Recovery & Nutrition')`), which strictly enforces at the PostgreSQL level that every variable belongs to one of the three core evidence hubs — [source: `supabase/migrations/0001_enable_pgvector_and_enums.sql#L31-L37`, `supabase/migrations/0002_tables_and_indexes.sql#L85`] (confidence: high)
  - Required `NOT NULL` columns when inserting a new row into `public.guidelines` are: `slug` (`text UNIQUE`), `hub` (`guideline_hub_type`), `variable_name` (`text`), `display_order` (`int`), `evidence_grade` (`evidence_grade_type`: `'A' | 'B' | 'C' | 'D'`), `consensus_summary` (`text`), and `practical_prescription` (`text`). `anchor_study_ids` defaults to `'{}'` and `changelog` defaults to `'[]'::jsonb` — [source: `supabase/migrations/0002_tables_and_indexes.sql#L82-L94`] (confidence: high)
- **ISR & Public Client Constraint on `/guidelines`**:
  - `/guidelines` (`web/src/app/guidelines/page.tsx#L8`) sets `export const revalidate = 3600;` and `getLivingGuidelines()` (`web/src/lib/queries/guidelines.ts#L45-L55`) uses `createPublicClient()` (cookie-free) so `/guidelines` remains statically cached via ISR per Constitution Principle I (`.specify/memory/constitution.md#L26`).
  - If admin variable creation UI is placed on `/guidelines` (or if `/guidelines` checks admin auth on the server), reading cookies during the server render of `/guidelines` would opt `/guidelines` out of ISR into dynamic rendering. Keeping `/guidelines` ISR-safe requires either placing the admin form on `/admin/review` (which is already `force-dynamic`), or gating any admin UI on `/guidelines` behind a client-side island reading `useAccountProfile()` while mutating through a `revalidatePath("/guidelines")` Server Action — [source: `web/src/app/guidelines/page.tsx#L8`, `web/src/lib/queries/guidelines.ts#L45-L55`, `web/src/components/layout/account-profile-provider.tsx`, `.specify/memory/constitution.md#L26`] (confidence: high)
- **Pipeline Hardcoded Slug Constraint (`GuidelineSlugLiteral`)**:
  - In `pipeline/src/models.py` (lines 16–22, 105–108), `GuidelineSlugLiteral` is hardcoded to `Literal["weekly-volume", "rir-failure", "frequency", "rest-intervals", "protein-intake"]`. Although `SupabaseStore.upsert_study_and_alerts` (`pipeline/src/storage/supabase_store.py#L99-L104`) queries `public.guidelines` dynamically by slug, Gemini structured extraction can only emit slugs allowed by `StudyExtractionSchema.matched_guideline_slugs` — [source: `pipeline/src/models.py#L16-L22`, `pipeline/src/models.py#L105-L108`, `pipeline/src/storage/supabase_store.py#L99-L104`] (confidence: high)
- **Constitution Scoped Route Discipline (Principle V)**:
  - Constitution Principle V restricts user-facing pages to the 8 approved routes (including `/guidelines` and `/admin/review`). Admin variable management must reside within `/guidelines` and/or `/admin/review` without adding a new page route — [source: `.specify/memory/constitution.md#L90-L103`] (confidence: high)

## Evidence Against the Idea

- **Pipeline Consensus Drift coupling**: Newly added admin variables will immediately display in `/guidelines` (`HubGrid` and `VariableDirectory`), but `/pipeline` will not automatically generate `Consensus Drift` alerts for new variables unless `/pipeline` also fetches active guideline slugs (or accepts free-form/dynamic slugs in `StudyExtractionSchema`) instead of the hardcoded 5-slug `GuidelineSlugLiteral` — [source: `pipeline/src/models.py#L16-L22`] (confidence: high)
- **ISR preservation risk if admin UI is server-rendered on `/guidelines`**: Directly calling `assertAdmin()` or reading auth cookies inside `web/src/app/guidelines/page.tsx` would break ISR caching on `/guidelines` and violate Constitution Principle I unless the admin trigger on `/guidelines` uses client-side profile context or lives on `/admin/review` — [source: `.specify/memory/constitution.md#L26`, `web/src/app/guidelines/page.tsx#L8`] (confidence: high)
- **Constitution Principle III parenthetical wording**: Constitution v1.4.0 Principle III (line 73) lists the 5 initial variables in parentheses (`INDEXED VARIABLES: Weekly Volume, RIR / Failure, Frequency, Rest Intervals, Protein Intake`) and specifies a 4-column variable directory (`lg:grid-cols-4`). The grid already wraps arbitrary numbers of variables gracefully, though the parenthetical list in Principle III reflects the initial seed rather than a hard cap — [source: `.specify/memory/constitution.md#L73`, `web/src/components/guidelines/variable-directory.tsx#L80`] (confidence: high)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Where should the admin "Add Variable" UI live — directly on `/guidelines` (visible only to logged-in admins via a client-side admin control/modal so ISR is preserved), on `/admin/review` alongside the existing moderation forms, or both?]
- [NEEDS CLARIFICATION: Beyond adding a new variable and selecting its core hub (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`), should admins also be able to edit or delete existing indexed variables, or attach initial anchor studies / evidence grade / practical prescription / consensus summary when creating one?]
- [NEEDS CLARIFICATION: Should `/pipeline` (`StudyExtractionSchema.matched_guideline_slugs`) also be updated to dynamically load active guideline slugs from `public.guidelines` so newly added variables can receive automated `Consensus Drift` alerts?]

## Sources

- Local repository file: `.specify/assessments/guidelines-refactor/intake.md`
- Local repository file: `.specify/memory/constitution.md` (v1.4.0)
- Local repository file: `supabase/migrations/0001_enable_pgvector_and_enums.sql`
- Local repository file: `supabase/migrations/0002_tables_and_indexes.sql`
- Local repository file: `supabase/migrations/0003_rls_policies_and_triggers.sql`
- Local repository file: `supabase/migrations/0005_seed_guidelines.sql`
- Local repository file: `supabase/migrations/0006_grant_role_privileges.sql`
- Local repository file: `web/src/app/guidelines/page.tsx`
- Local repository file: `web/src/components/guidelines/hub-grid.tsx`
- Local repository file: `web/src/components/guidelines/variable-directory.tsx`
- Local repository file: `web/src/lib/queries/guidelines.ts`
- Local repository file: `web/src/lib/queries/projections.ts`
- Local repository file: `web/src/app/admin/review/page.tsx`
- Local repository file: `web/src/lib/actions/moderation.ts`
- Local repository file: `web/src/lib/validations/moderation.ts`
- Local repository file: `pipeline/src/models.py`
- Local repository file: `pipeline/src/storage/supabase_store.py`
