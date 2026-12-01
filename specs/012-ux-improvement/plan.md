# Implementation Plan: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Branch**: `012-ux-improvement` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/012-ux-improvement/spec.md`

## Summary

Implement Option A (Targeted In-Place Upgrades) across `/guidelines`, `/`, `/search`, and `/admin/review` without adding new routes, Route Handlers, or third-party UI libraries:

1. **Admin Update & Delete of Indexed Variables (`/guidelines`)**: Add a 1-line sequential SQL migration (`0014_grant_guidelines_delete_authenticated.sql`) granting `DELETE` on `public.guidelines` to `authenticated` (gated by existing `guidelines_delete_admin` RLS), add Zod-validated `updateGuidelineVariableAction` (preserving immutable `slug`, `display_order`, and additional Consensus Drift `anchor_study_ids`, while prepending a changelog entry) and `deleteGuidelineVariableAction` in `web/src/lib/actions/moderation.ts`, and render client-gated `EDIT` / `DELETE` controls (with cascade confirmation warning) on each variable card while keeping `/guidelines` ISR-cached (`revalidate = 3600`).
2. **Upgraded Shared Pagination (`ArcadePagination`)**: Extend `web/src/lib/pagination.ts` with `getPaginationWindow` (5-page centered window), `parsePageJumpInput` (clamped jump input), and `buildPageHrefFromConfig` (RSC-safe serializable URL config), upgrade `ArcadePagination` with First (`<<`), Previous (`< PREV`), 5-page window buttons, Next (`NEXT >`), Last (`>>`), and a custom page jump form across `/`, `/search` (passing serializable `hrefConfig`), and `/admin/review` (`PendingStudiesTable` paginated at 12 items/page).
3. **Shared Searchable Study Selector (`StudySearchSelector`)**: Build a zero-dependency WAI-ARIA combobox (`web/src/components/ui/study-search-selector.tsx`) with multi-token filtering across title, journal, and publication year (`web/src/lib/study-selector.ts`) and full wrapped titles, replacing the native `<select>` dropdowns in `SecondaryCommentaryForm` (`/admin/review`) and the shared `GuidelineVariableForm` (`/guidelines` Add & Edit dialogs).

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), Next.js 15.2.4 (App Router), React 19.0.0, PostgreSQL (Supabase SQL migrations)  
**Primary Dependencies**: Tailwind CSS v4 (`@tailwindcss/postcss`), shadcn/ui primitives (`Card`, `Badge`, `Button`, `Input`), `zod` 3.24.2, `@supabase/ssr` / `@supabase/supabase-js`, inline pixel SVGs (`pixel-icons.tsx`) — zero new runtime dependencies  
**Storage**: Supabase PostgreSQL (`public.guidelines`, `public.consensus_drift_alerts`, `public.studies`) via Git-first SQL migrations (`supabase/migrations/0014_grant_guidelines_delete_authenticated.sql`)  
**Testing**: Vitest 3.0.8 (`npm test` -> `vitest run`), `tsc --noEmit` (`npm run typecheck`), `next lint` (`npm run lint`)  
**Target Platform**: Vercel Hobby ($0/month) web runtime + Supabase Free ($0/month)  
**Project Type**: Monorepo web application (`/web` + `/supabase/migrations`; `/pipeline` untouched)  
**Performance Goals**: Preserve `/guidelines` ISR (`revalidate = 3600`) and `/` ISR (`createPublicClient()`), instant (<16ms) client-side filtering over preloaded 50-item study lists, 1-interaction page navigation  
**Constraints**: $0/month free-tier only; no `SELECT *`; no extra UI/combobox libraries; no function props across RSC boundaries (`SearchPage` -> `ArcadePagination`); strict Neo-Brutalist Sky Blue 16-Bit Retro-RPG tokens (dark `#070A12` default + `[data-theme="light"]`, zero purple/violet/indigo, zero blur/gradients)  
**Scale/Scope**: 4 existing routes touched (`/`, `/search`, `/guidelines`, `/admin/review`), 1 SQL migration, 2 new server actions, 2 upgraded/new shared UI components, unit tests covering all deterministic domain logic and RSC boundaries

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Principle | Pre-Research Gate | Post-Design Re-Check | Evidence / Notes |
|-----------|-------------------|----------------------|------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Zero new paid services, zero new libraries (`StudySearchSelector` is custom WAI-ARIA). `/guidelines` and `/` keep ISR (`createPublicClient()`); admin edit/delete buttons live inside client-gated islands (`useAccountProfile()`). `0014` is a Git-first SQL migration. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | HITL governance preserved: only authenticated admins can update/delete guidelines, `slug` stays immutable so `/pipeline` Consensus Drift matching remains intact, and delete requires explicit cascade confirmation. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Edit/delete dialogs use focal double-framed `Card variant="dialog"`, arcade press buttons, `#38BDF8` Sky Blue accents, semantic pastel badges, and existing `crispEdges` pixel icons (`Pencil`, `Trash2`, `Search`, `X`). Zero purple/violet/indigo, zero blur/gradients, radii `<= rounded-md`. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | No `SELECT *` (existing 4-column study projections reused). Server Actions enforce `assertAdmin()` + Zod schemas + PostgreSQL RLS (`guidelines_update_admin` / `guidelines_delete_admin`). No new uncached endpoints. |
| **V. Scoped Route Discipline** | PASS | PASS | Strictly confined to existing approved routes (`/`, `/search`, `/guidelines`, `/admin/review`). Zero new page routes or Route Handlers. |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Unit tests planned in `web/tests/` for Zod schemas, `mergePrimaryAnchorStudy`, `getPaginationWindow`, `parsePageJumpInput`, `buildPageHrefFromConfig`, `filterStudyOptions`, `ArcadePagination` RSC boundary, and `0014` migration, plus `tsc --noEmit` and `next lint`. |

## Project Structure

### Documentation (this feature)

```text
specs/012-ux-improvement/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   ├── moderation-actions.md
│   └── ui-components.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── 0014_grant_guidelines_delete_authenticated.sql   # NEW: GRANT DELETE on public.guidelines to authenticated

web/
├── src/
│   ├── app/
│   │   ├── guidelines/
│   │   │   └── page.tsx                                 # Preserved ISR (revalidate = 3600)
│   │   ├── search/
│   │   │   └── page.tsx                                 # UPDATED: pass serializable hrefConfig to ArcadePagination
│   │   └── admin/review/
│   │       └── page.tsx                                 # Preserved; PendingStudiesTable handles pagination
│   ├── components/
│   │   ├── ui/
│   │   │   ├── arcade-pagination.tsx                    # UPDATED: 5-page window, << / >>, custom page jump, hrefConfig
│   │   │   └── study-search-selector.tsx                # NEW: shared WAI-ARIA searchable study combobox
│   │   ├── guidelines/
│   │   │   ├── variable-directory.tsx                   # UPDATED: render AdminVariableCardActions per card
│   │   │   ├── admin-add-variable-panel.tsx             # UPDATED: reuse GuidelineVariableForm + StudySearchSelector
│   │   │   ├── admin-variable-card-actions.tsx          # NEW: client-gated EDIT/DELETE buttons + dialogs
│   │   │   └── guideline-variable-form.tsx              # NEW: shared create/edit variable form
│   │   └── admin/
│   │       ├── pending-studies-table.tsx                # UPDATED: paginate pending studies (12/page) via ArcadePagination
│   │       └── secondary-commentary-form.tsx            # UPDATED: replace native <select> with StudySearchSelector
│   └── lib/
│       ├── pagination.ts                                # UPDATED: getPaginationWindow, parsePageJumpInput, buildPageHrefFromConfig
│       ├── study-selector.ts                            # NEW: StudySelectorOption type & filterStudyOptions helper
│       ├── validations/
│       │   └── moderation.ts                            # UPDATED: UpdateGuidelineVariableSchema, DeleteGuidelineVariableSchema, mergePrimaryAnchorStudy
│       └── actions/
│           └── moderation.ts                            # UPDATED: updateGuidelineVariableAction, deleteGuidelineVariableAction
└── tests/
    ├── pagination.test.ts                               # UPDATED: test window, jump clamping, hrefConfig, RSC boundary
    ├── validations.test.ts                              # UPDATED: test update/delete guideline schemas & mergePrimaryAnchorStudy
    └── study-selector.test.ts                           # NEW: test filterStudyOptions & StudySearchSelector rendering
```

**Structure Decision**: Existing monorepo layout (`/web` + `/supabase/migrations`) is preserved with zero new workspaces, routes, or Route Handlers. Shared UI primitives (`ArcadePagination`, `StudySearchSelector`) live in `web/src/components/ui/` with pure deterministic helpers in `web/src/lib/` so Vitest unit tests can verify all business logic directly.

## Complexity Tracking

No Constitution Check violations. All requirements fit cleanly within the existing stack, route discipline, and $0/month free-tier guardrails.
