# Contract: Admin Guideline Variable Creation & Dynamic Pipeline Slug Matching

**Date**: 2026-11-30  
**Spec**: `specs/011-admin-indexed-variables/spec.md`

## 1. Server Action Contract (`/web`)

### Action: `createGuidelineVariableAction`

- **Module**: `web/src/lib/actions/moderation.ts`
- **Authorization Boundary**:
  1. Server-side `assertAdmin()` (`web/src/lib/supabase/admin-guard.ts`) verifies `supabase.auth.getUser()` (`401 UNAUTHORIZED` if unauthenticated) and `supabase.rpc("get_my_account_profile")` with `profile.role === "admin"` (`403 FORBIDDEN` if non-admin).
  2. Database Row-Level Security policy `guidelines_insert_admin` on `public.guidelines` (`WITH CHECK (public.is_admin())`) independently enforces administrator role at the PostgreSQL layer.

#### Input Schema (`CreateGuidelineVariableSchema` in `web/src/lib/validations/moderation.ts`)

```typescript
export interface CreateGuidelineVariableInput {
  variableName: string;          // Required, trimmed 3..80 chars; must normalize to valid kebab-case slug (2..64 chars)
  hub: "Hypertrophy" | "Maximal Strength" | "Recovery & Nutrition"; // Required, strictly one of the 3 Core Evidence Hubs
  evidenceGrade: "A" | "B" | "C" | "D"; // Required
  practicalPrescription: string; // Required, trimmed 3..500 chars
  consensusSummary: string;      // Required, trimmed 10..2000 chars
  anchorStudyId?: string;        // Optional UUID of a published study in public.studies (or "")
  initialChangelogNote?: string; // Optional, trimmed 3..500 chars when non-empty
}
```

#### Deterministic Slug Generator (`slugifyGuidelineVariableName`)

```typescript
export function slugifyGuidelineVariableName(variableName: string): string;
```

- Lowercases input, replaces non-alphanumeric runs (`[^a-z0-9]+`) with a single hyphen (`-`), strips leading/trailing hyphens, and truncates cleanly at 64 characters (stripping any trailing hyphen after truncation).
- Returns `""` if the input contains fewer than 2 alphanumeric characters, causing `CreateGuidelineVariableSchema` validation to fail with a clear inline message.

#### Output Contract (`ModerationActionResult`)

```typescript
export type ModerationActionResult =
  | {
      ok: true;
      message: string;
      slug?: string;
    }
  | {
      ok: false;
      error: "UNAUTHORIZED" | "FORBIDDEN" | "VALIDATION_ERROR" | "DB_ERROR";
      message: string;
    };
```

#### Behavioral Guarantees & Side Effects

1. **Unauthenticated / Non-Admin Rejection**: Returns `{ ok: false, error: "UNAUTHORIZED" | "FORBIDDEN", message: ... }` without querying or mutating `public.guidelines`.
2. **Schema & Duplicate Slug Validation**:
   - Returns `{ ok: false, error: "VALIDATION_ERROR", message: ... }` if any required field is invalid or if the generated `slug` already exists in `public.guidelines`.
   - If `anchorStudyId` is provided, verifies that the study exists in `public.studies` with `publication_status = 'published'`, returning `VALIDATION_ERROR` otherwise.
3. **Persistence & Cache Revalidation**:
   - Computes `display_order = COALESCE(MAX(display_order), 0) + 1`.
   - Inserts into `public.guidelines` with `anchor_study_ids = anchorStudyId ? [anchorStudyId] : []` and `changelog = [{ updated_at: nowIso, summary: initialChangelogNote || "Initial guideline variable published to the Living Evidence Matrix.", study_id: anchorStudyId ?? null }]`.
   - Calls `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")`.
   - Returns `{ ok: true, message: "Indexed variable published to Living Evidence Matrix.", slug }`.

---

## 2. UI Component Contract (`/guidelines`)

### Component: `AdminAddVariablePanel` (`web/src/components/guidelines/admin-add-variable-panel.tsx`)

- **Mounting Location**: Inside the `INDEXED VARIABLES` section header of `VariableDirectory` (`web/src/components/guidelines/variable-directory.tsx`).
- **Props**:
  ```typescript
  export interface AnchorStudyOption {
    id: string;
    title: string;
    journal: string;
    publication_year: number;
  }

  export interface AdminAddVariablePanelProps {
    anchorStudyOptions: AnchorStudyOption[];
  }
  ```
- **Client-Side Admin Gate & ISR Preservation**:
  - Reads `const { profile, loading } = useAccountProfile();`.
  - When `loading || !profile || profile.role !== "admin"`, renders `null` so public visitors and non-admin members see zero administrator controls while `/guidelines` remains statically cached via ISR (`export const revalidate = 3600;`).
  - When `profile.role === "admin"`, renders an arcade `+ ADD VARIABLE` trigger button (`Button variant="primary" size="sm"`, `font-pixel uppercase`) in the `INDEXED VARIABLES` header bar.
  - Clicking `+ ADD VARIABLE` toggles an inline double-framed RPG creation dialog (`Card variant="dialog"`) with fields for Variable Name (plus live read-only slug preview), Core Evidence Hub (`Hypertrophy` | `Maximal Strength` | `Recovery & Nutrition`), Evidence Grade (`A`–`D`), Practical Prescription, Consensus Summary, optional Anchor Study dropdown, and optional Initial Changelog Note.
  - Preserves entered form values if submission fails (e.g., validation error or expired session) and refreshes the route (`router.refresh()`) and closes/resets on `{ ok: true }`.

---

## 3. Pipeline Contract (`/pipeline`)

### Dynamic Guideline Slug Extraction & Matching

- **`pipeline/src/models.py`**:
  - `DEFAULT_GUIDELINE_SLUGS: tuple[str, ...] = ("weekly-volume", "rir-failure", "frequency", "rest-intervals", "protein-intake")`
  - `GuidelineSlugStr = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=64)]`
  - `StudyExtractionSchema.matched_guideline_slugs: list[GuidelineSlugStr]`
- **`pipeline/src/storage/supabase_store.py`**:
  - `SupabaseStore.fetch_active_guideline_slugs(self) -> list[str]`: Executes a read-only `SELECT slug FROM public.guidelines ORDER BY display_order ASC` and returns all active slugs (falling back to `list(DEFAULT_GUIDELINE_SLUGS)` if none are returned).
- **`pipeline/src/extraction/gemini_extractor.py`**:
  - `extract_study_metadata(record: RawLiteratureRecord, api_key: str, active_guideline_slugs: Sequence[str] | None = None) -> StudyExtractionSchema`: Injects the active guideline slugs list into the extraction prompt/instructions so Gemini can match both seeded and newly added indexed variables.
