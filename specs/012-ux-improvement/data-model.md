# Data Model: Guidelines Management, Upgraded Pagination & Searchable Study Selectors

**Feature Branch**: `012-ux-improvement`  
**Date**: 2026-12-01  
**Spec**: [spec.md](./spec.md)

## 1. Database Schema & Permissions

No new tables or columns are required. This feature operates on existing PostgreSQL tables defined in `supabase/migrations/0002_tables_and_indexes.sql` and `0003_rls_policies_and_triggers.sql`, plus one new sequential privilege migration.

### 1.1 Existing Entity: `public.guidelines` (Indexed Variable)

| Column | Type | Mutability on Edit | Validation Rules | Notes |
|--------|------|--------------------|------------------|-------|
| `id` | `uuid` (PK) | Immutable | UUID v4 | Primary identifier for update & delete mutations |
| `slug` | `text` (UNIQUE, NOT NULL) | **Immutable** | Generated on create only; never altered on update | Preserves `#var-<slug>` deep links & `/pipeline` Consensus Drift matching |
| `hub` | `public.guideline_hub_type` | Mutable | `"Hypertrophy" \| "Maximal Strength" \| "Recovery & Nutrition"` | Core Evidence Hub category |
| `variable_name` | `text` (NOT NULL) | Mutable | Trimmed, 3–80 chars | Display name on `/guidelines` card |
| `display_order` | `int` (NOT NULL) | Immutable | Auto-assigned on create | Preserves card ordering on `/guidelines` |
| `evidence_grade` | `public.evidence_grade_type` | Mutable | `"A" \| "B" \| "C" \| "D"` | Semantic evidence strength grade |
| `practical_prescription` | `text` (NOT NULL) | Mutable | Trimmed, 3–500 chars | Actionable lifting guidance callout |
| `consensus_summary` | `text` (NOT NULL) | Mutable | Trimmed, 10–2000 chars | Evidence summary prose |
| `anchor_study_ids` | `uuid[]` (NOT NULL, default `{}`) | Mutable (primary slot merged) | Optional UUID of a `published` study | Primary slot (`[0]`) updated via `mergePrimaryAnchorStudy`; additional Consensus Drift anchors (`[1..]`) preserved |
| `changelog` | `jsonb` (NOT NULL, default `[]`) | Append-only (prepended) | Array of `{ updated_at, summary, study_id }` | Every admin edit prepends an audit entry (`summary`: optional 3–500 char note or default update message) |
| `updated_at` | `timestamptz` (NOT NULL) | Updated on edit | ISO-8601 UTC timestamp | Refreshed on every admin edit |

### 1.2 Related Entity: `public.consensus_drift_alerts`

- **Relationship**: `guideline_id uuid NOT NULL REFERENCES public.guidelines(id) ON DELETE CASCADE`
- **Cascade Behavior**: Deleting a row in `public.guidelines` automatically cascades and permanently deletes all rows in `public.consensus_drift_alerts` referencing that `guideline_id`.
- **UI Safety Requirement**: The delete confirmation dialog MUST warn the admin of this cascade before invoking `deleteGuidelineVariableAction`.

### 1.3 New Sequential Migration: `supabase/migrations/0014_grant_guidelines_delete_authenticated.sql`

```sql
-- 0014_grant_guidelines_delete_authenticated.sql
-- Grant DELETE privilege on public.guidelines to authenticated callers.
-- Row-Level Security policy `guidelines_delete_admin` (`USING (public.is_admin())`)
-- in 0003_rls_policies_and_triggers.sql enforces that only admins can delete rows.
-- Foreign key `consensus_drift_alerts.guideline_id` cascades deletes automatically.

GRANT DELETE ON TABLE public.guidelines TO authenticated;
```

### 1.4 Read-Only Projection: `StudySelectorOption` (Published Study)

Shared across `web/src/lib/queries/guidelines.ts` (`AnchorStudyOption`) and `web/src/lib/queries/admin.ts` (`StudyOptionItem`). Strictly projects 4 summary columns (no `SELECT *`, no embeddings, no full text):

| Field | Type | Source Column |
|-------|------|---------------|
| `id` | `string` (UUID) | `public.studies.id` |
| `title` | `string` | `public.studies.title` |
| `journal` | `string` | `public.studies.journal` |
| `publication_year` | `number` | `public.studies.publication_year` |

## 2. State Transitions & Domain Rules

### 2.1 Primary Anchor Study Merge (`mergePrimaryAnchorStudy`)

Given `existingAnchorIds: readonly string[]` and `nextPrimaryId: string` (trimmed UUID or `""`):

1. `additionalAnchors = existingAnchorIds.slice(1)` (all anchors beyond the primary slot).
2. If `nextPrimaryId` is empty (`""`):
   - Return `additionalAnchors` (clears primary slot, preserves additional Consensus Drift anchors).
3. If `nextPrimaryId` is non-empty:
   - Return `[nextPrimaryId, ...additionalAnchors.filter((id) => id !== nextPrimaryId)]` (sets primary slot, deduplicates, preserves additional anchors).

### 2.2 Pagination Window & Jump Clamping

- **`getPaginationWindow(currentPage, totalPages, windowSize = 5)`**:
  - If `totalPages <= 1`, returns `[]`.
  - Computes `half = Math.floor(windowSize / 2)` (`2` for size `5`).
  - `start = Math.max(1, Math.min(clampedCurrent - half, totalPages - windowSize + 1))`
  - `end = Math.min(totalPages, start + windowSize - 1)`
  - Returns inclusive integer range `[start..end]`.
- **`parsePageJumpInput(rawValue, totalPages)`**:
  - Trims `rawValue`. If empty or `/^[+-]?\d+$/` fails (non-numeric), returns `null` (submission ignored/reset).
  - Parses integer and clamps to `[1, Math.max(1, totalPages)]`.
- **Pending Studies Queue Shrinkage**:
  - Approving or rejecting a pending study removes it from client state `items`.
  - `paginateItems(items, currentPage, FEED_PAGE_SIZE)` automatically clamps `currentPage` to the new `totalPages` so the admin is never stranded on an empty page.
