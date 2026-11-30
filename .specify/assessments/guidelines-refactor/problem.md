# Problem Definition: Admin-Managed Indexed Variables in Guidelines

- **Slug**: guidelines-refactor
- **Created**: 2026-11-30
- **Inputs used**: intake.md | research.md

## Problem Statement

Site administrators cannot add new training variables to the `/guidelines` Living Evidence Matrix or assign them to one of the three core evidence hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) within the application. Because the current 5 variables are only populated via a static SQL seed migration, expanding or curating the guidelines directory requires manual database/SQL intervention outside the product.

## Affected Users & Stakeholders

- **Users**: Site administrators (`profiles.role = 'admin'`) — blocked from adding new indexed training variables and organizing them into the three core evidence hubs through the app.
- **Users**: Readers and lifters visiting `/guidelines` — limited to the initial 5 seeded variables until an administrator manually authors and deploys a new SQL migration.
- **Stakeholders**: Project owner / editorial lead — wants live editorial control over indexed variables while keeping the three core evidence hub domains intact.

## Goals

- Enable administrators to add new indexed training variables to the guidelines directory without writing or deploying SQL migrations.
- Preserve the three core evidence hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) as the fixed organizational structure and allow administrators to choose which hub each new variable belongs to.
- Ensure newly added variables appear in both the corresponding core hub summary and the indexed variables directory on `/guidelines` while maintaining public read performance (ISR) and admin-only write access.

## Non-Goals

- Adding, renaming, or removing the three core evidence hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`).
- Allowing non-admin members or unauthenticated visitors to create or modify guidelines.
- Introducing new top-level page routes outside the 8 approved routes in the constitution.
- Redesigning the visual layout or retro-RPG aesthetic of `/guidelines`.

## Success Metrics

- **Admin variable creation without SQL**: An authenticated administrator can create a new indexed variable and assign it to one of the 3 core hubs in-app, with the variable visible on `/guidelines` (baseline: 0 in-app creation capability; requires SQL migration).
- **Access control integrity**: 100% of guideline creation attempts by non-admin or unauthenticated users are rejected (baseline: enforced by RLS, but no in-app admin mutation path exists).
- **ISR preservation**: `/guidelines` continues to serve statically cached public reads (`revalidate = 3600`) without per-request dynamic server rendering (baseline: `revalidate = 3600` on `/guidelines`).

## Cost of Inaction

Administrators remain unable to expand the Living Evidence Matrix through the application. Every new training variable (e.g., range of motion, exercise order, tempo, creatine, sleep) requires manual SQL authoring and migration deployment, slowing editorial updates and leaving the guidelines section static.

## Open Questions

- [NEEDS CLARIFICATION: Where should the admin "Add Variable" workflow live — on `/guidelines` (gated client-side for admins), on `/admin/review`, or both?]
- [NEEDS CLARIFICATION: Beyond creating a variable and selecting its hub, should admins also be able to edit or delete existing variables in the same scope?]
- [NEEDS CLARIFICATION: Should `/pipeline` also be updated to dynamically recognize newly added variable slugs for `Consensus Drift` alerts, or is that out of scope for this change?]
