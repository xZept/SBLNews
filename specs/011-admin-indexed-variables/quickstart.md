# Quickstart & Validation Guide: Admin-Managed Indexed Variables in Guidelines (`011-admin-indexed-variables`)

**Date**: 2026-11-30  
**Spec**: `specs/011-admin-indexed-variables/spec.md`  
**Contracts**: `specs/011-admin-indexed-variables/contracts/admin-guideline-variable.md`  
**Data Model**: `specs/011-admin-indexed-variables/data-model.md`

## Prerequisites

- Node.js 20+ and npm installed for `/web`
- Python 3.12 virtualenv at `pipeline/.venv` for `/pipeline`
- Local or hosted Supabase project with migrations `0001`–`0012` applied

## 1. Automated Verification Commands

### Frontend Typecheck, Lint & Unit Tests (`/web`)

```powershell
cd web
npx tsc --noEmit
npm run lint
npm test
```

**Expected Outcome**:
- Zero TypeScript errors under `strict: true`.
- Zero ESLint errors.
- Unit tests verify:
  - `slugifyGuidelineVariableName` normalizes names into URL-safe kebab-case identifiers and rejects empty/symbol-only inputs.
  - `CreateGuidelineVariableSchema` enforces the 3 fixed Core Evidence Hubs (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`), evidence grades (`A`–`D`), length bounds, and optional anchor study / changelog note fields.
  - `createGuidelineVariableAction` rejects unauthenticated (`UNAUTHORIZED`) and non-admin (`FORBIDDEN`) callers, rejects duplicate variable slugs (`VALIDATION_ERROR`), assigns sequential `display_order`, records an initial changelog entry, and revalidates `/guidelines` and `/admin/review`.
  - `/guidelines` preserves `export const revalidate = 3600;` (ISR) and uses the cookie-free public Supabase client for page data loading while `AdminAddVariablePanel` gates the `+ ADD VARIABLE` trigger strictly on `profile?.role === "admin"`.

### Pipeline Unit Tests (`/pipeline`)

```powershell
cd pipeline
.\.venv\Scripts\pytest.exe
```

**Expected Outcome**:
- All existing and new `pytest` suites pass.
- `StudyExtractionSchema` accepts dynamic kebab-case guideline slugs (e.g., `"range-of-motion"`, `"creatine-loading"`) in addition to the initial 5 seeded slugs while rejecting malformed non-slug strings.
- `SupabaseStore.fetch_active_guideline_slugs()` reads active slugs from `public.guidelines` without mutating `guidelines`, and `SupabaseStore.upsert_study_and_alerts()` creates pending `consensus_drift_alerts` rows for newly added guideline variables.

## 2. End-to-End Manual Validation Scenarios

1. **Public & Non-Admin ISR Isolation (User Story 2)**:
   - Start the web app (`cd web && npm run dev`) and visit `http://localhost:3000/guidelines` while logged out and while signed in as a `member`.
   - Confirm the three Core Evidence Hubs (*Hypertrophy*, *Maximal Strength*, *Recovery & Nutrition*) and all published variables render in the 16-bit retro-RPG gallery theme, and confirm no `+ ADD VARIABLE` button or creation dialog is rendered.
2. **Administrator Adds & Publishes a New Indexed Variable (User Story 1)**:
   - Sign in with an account where `public.profiles.role = 'admin'` and navigate to `http://localhost:3000/guidelines`.
   - Confirm the `+ ADD VARIABLE` button appears in the `INDEXED VARIABLES` section header while the 3 Core Evidence Hubs remain unchanged.
   - Click `+ ADD VARIABLE`, enter Variable Name `"Range of Motion"`, select Core Hub `"Hypertrophy"`, select Grade `"B"`, enter Practical Prescription `"Prioritize full ROM including lengthened muscle positions"`, enter Consensus Summary `"Longitudinal trials indicate full range of motion and lengthened partials elicit superior or equivalent distal hypertrophy compared to shortened-range partials."`, optionally pick an anchor study and initial changelog note, and click `PUBLISH VARIABLE`.
   - Confirm the new `"Range of Motion"` variable immediately appears under the *Hypertrophy* Core Evidence Hub summary list and as a card in the 4-column `INDEXED VARIABLES` directory with its `#var-range-of-motion` anchor link and initial changelog entry.
3. **Duplicate Variable Slug Rejection (Edge Case)**:
   - Attempt to submit another variable named `"Range of Motion"` (or `"Weekly Volume"`).
   - Confirm an inline error alert reports the duplicate identifier without overwriting the existing variable or losing the entered form values.
