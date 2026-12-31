# Tasks: Routine Checkup v2 — Volume Analytics, Hybrid Split Generation, Exports & Persistence

**Input**: Design documents from `/specs/029-routine-checkup-analytics-and-persistence/`

## Phase 1: Spec Kit & Database Migration

- [X] T001 Author Spec Kit SDD artifacts in `specs/029-routine-checkup-analytics-and-persistence/` (`spec.md`, `research.md`, `data-model.md`, `contracts/routine-analytics-and-persistence.md`, `plan.md`, `quickstart.md`, `tasks.md`, `checklists/requirements.md`).
- [X] T002 Create `supabase/migrations/20261231010000_user_routines_and_audits.sql` with `public.user_routines` (max-10 advisory-locked trigger, quick-form `parsed_draft IS NULL` support), `public.routine_audits` (ownership-checked `INSERT` RLS), and strict `(select auth.uid()) = user_id` RLS.

## Phase 2: Deterministic Analytics, Hybrid v2, Exports & API Extensions (US1 & US2)

- [X] T003 [US1] Implement direct-sets-only `computeVolumeAnalytics` in `web/src/lib/routine-checkup/volume-analytics.ts`.
- [X] T004 [US2] Implement `generateDeterministicV2Split` in `web/src/lib/routine-checkup/v2-generator.ts`.
- [X] T005 [US2] Extend `schema.ts`, `prompt-builder.ts`, `cache-key.ts`, and `web/src/app/api/routine-checkup/route.ts` for optional `includeRewrite: boolean` and bounded `rewrittenSplit` (`< 7,900` chars).
- [X] T006 [US2] Implement `exportToHevyCsv`, `exportToStrongCsv`, `exportToGenericCsv`, and `exportRoutineMarkdown` in `web/src/lib/routine-checkup/exporters.ts`.

## Phase 3: Persistence, Auto-Merge & UI Components (US3)

- [X] T007 [US3] Implement guest `localStorage` persistence (`"sbl_saved_routines"`, max 3 splits) in `web/src/lib/routine-checkup/guest-routines.ts`.
- [X] T008 [US3] Implement Zod schemas (`web/src/lib/validations/routines.ts`), explicit-projection queries (`web/src/lib/queries/routines.ts`), and Server Actions (`web/src/lib/actions/routines.ts`).
- [X] T009 [US3] Update `web/src/components/layout/account-profile-provider.tsx` to export `useOptionalAccountProfile()` and execute in-flight-locked, overflow-preserving guest routine auto-merge on sign-in.
- [X] T010 [US1] [US2] [US3] Build `web/src/components/routine-checkup/volume-analytics-panel.tsx`, `web/src/components/routine-checkup/saved-routines-drawer.tsx`, and integrate them into `web/src/components/routine-checkup/routine-checkup-client.tsx` and `web/src/app/routine-checkup/page.tsx`.

## Phase 4: Verification

- [X] T011 Author and update `web/tests/routine-analytics.test.ts`, `web/tests/routine-persistence.test.ts`, and `web/tests/routine-checkup.test.ts`.
- [X] T012 Run `npx tsc --noEmit` and Vitest suites (`routine-checkup.test.ts`, `routine-analytics.test.ts`, `routine-persistence.test.ts`, `routine-preparser.test.ts`).
