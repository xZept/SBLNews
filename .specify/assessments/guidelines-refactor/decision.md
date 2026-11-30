# Decision: Admin-Managed Indexed Variables in Guidelines

- **Slug**: guidelines-refactor
- **Decided**: 2026-11-30
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Administrators currently have zero in-app capability to add new training variables to `/guidelines`; the 5 initial variables can only be expanded by authoring and deploying raw SQL migrations. |
| Evidence strength | strong | High-confidence codebase and schema inspection confirmed `public.guidelines` already dynamically powers `HubGrid` and `VariableDirectory`, identified the missing `GRANT INSERT` privilege in `0006_grant_role_privileges.sql`, and pinpointed the 5-slug literal in `pipeline/src/models.py`. |
| Value vs. inaction | strong | Enables live editorial expansion of the Living Evidence Matrix across the three core hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) without developer/SQL deployment friction. |
| Feasibility / appetite | strong | Option A fits comfortably in a `small` appetite by reusing the existing `public.guidelines` schema, `guideline_hub_type` enum, `assertAdmin()` Server Action pattern, and client-side admin role gating. |
| Strategic fit | strong | Aligns with Constitution Principles I (ISR preserved on `/guidelines`, $0/month stack), II (Human-in-the-Loop admin governance of guidelines), III (16-Bit Retro-RPG Gallery aesthetic with fixed 3-column Core Hubs and 4-column Indexed Variables grid), IV (RLS + `assertAdmin()` + Zod), and V (stays within the 8 approved routes). |
| Risk posture | strong | All key risks (preserving ISR on `/guidelines`, granting PostgREST table privileges alongside existing `public.is_admin()` RLS policies, and relaxing `/pipeline`'s hardcoded 5-slug literal) are identified and have straightforward mitigations. |

## Verdict & Rationale

**Verdict: `go` (Option A — In-Context Admin Variable Creator on `/guidelines` with Dynamic Pipeline Slug Support).** Every scorecard criterion rates `strong`, and the project owner explicitly confirmed proceeding with Option A. Because `HubGrid` and `VariableDirectory` already render dynamically from `public.guidelines` grouped by the three fixed core hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`), adding a client-gated admin creation workflow on `/guidelines` backed by an admin-verified Server Action, a SQL privilege grant migration, and dynamic pipeline slug matching solves the problem cleanly within existing architectural boundaries.

## If go — Handoff to `/speckit-specify`

- **Problem**: Site administrators cannot add new indexed training variables to `/guidelines` or assign them to one of the three core evidence hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) in-app because variables are only populated via static SQL seed migrations.
- **Chosen approach**: **Option A — In-Context Admin Variable Creator on `/guidelines` (with Dynamic Pipeline Slug Support)**. Keep the three Core Evidence Hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) intact, add a client-gated admin control on `/guidelines` (visible only when `profile.role === 'admin'` so public ISR caching remains active) to create new indexed variables and select their core hub, grant the required table privileges on `public.guidelines` protected by `public.is_admin()` RLS + `assertAdmin()` + Zod validation, and allow `/pipeline` to match against active guideline slugs dynamically.
- **In scope / out of scope**:
  - **In scope**:
    - Client-gated admin UI on `/guidelines` (inside the `INDEXED VARIABLES` section) to add a new variable and select which of the 3 fixed Core Evidence Hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) it belongs to, along with its variable name, evidence grade (`A`–`D`), practical prescription, consensus summary, and optional initial changelog/anchor study selection (plus optional admin edit/delete if specified).
    - Auto-generation/validation of unique `slug` and `display_order` for newly added variables, plus initial changelog entry creation.
    - Server Action enforcing `assertAdmin()`, Zod validation, and `revalidatePath("/guidelines")` (and `/admin/review`).
    - SQL migration granting `INSERT` (and `DELETE` if deletion is included) on `public.guidelines` to `authenticated` (relying on existing `guidelines_insert_admin` / `guidelines_delete_admin` RLS policies).
    - Updating `/pipeline` (`StudyExtractionSchema.matched_guideline_slugs`) so newly added guideline variable slugs are recognized for Consensus Drift alerts rather than only the initial 5 hardcoded slugs.
  - **Out of scope**:
    - Adding, renaming, or removing any of the three Core Evidence Hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`).
    - Allowing non-admin users or automated AI pipelines to directly create or mutate guidelines.
    - Adding any new top-level page routes outside the 8 approved routes.
- **Success metrics**:
  - Authenticated admins can add a new indexed variable on `/guidelines` and assign it to any of the 3 core hubs without writing SQL, and it immediately appears in both the selected Core Hub card and the `INDEXED VARIABLES` directory.
  - 100% of non-admin or unauthenticated creation attempts are rejected by server-side RBAC and RLS.
  - `/guidelines` remains statically cached via ISR (`revalidate = 3600`) for public visitors.
- **Carried-forward open questions**:
  - Whether admins should also be able to edit or delete existing indexed variables directly from `/guidelines` in addition to adding new ones.
