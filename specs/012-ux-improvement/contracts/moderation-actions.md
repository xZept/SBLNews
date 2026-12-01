# Contract: Admin Guideline Moderation Server Actions

**Feature Branch**: `012-ux-improvement`  
**Module**: `web/src/lib/actions/moderation.ts` & `web/src/lib/validations/moderation.ts`  
**Return Envelope**: `ModerationActionResult`

```ts
export type ModerationActionResult =
  | { ok: true; message: string; slug?: string }
  | {
      ok: false;
      error: "UNAUTHORIZED" | "FORBIDDEN" | "VALIDATION_ERROR" | "DB_ERROR";
      message: string;
    };
```

## 1. `updateGuidelineVariableAction(input: UpdateGuidelineVariableInput)`

### Authorization & Validation
1. Calls `assertAdmin()` (`401` -> `"UNAUTHORIZED"`, `403` -> `"FORBIDDEN"`).
2. Validates `input` with `UpdateGuidelineVariableSchema`:

| Field | Type | Constraints |
|-------|------|-------------|
| `guidelineId` | `string` | Required, valid UUID |
| `variableName` | `string` | Required, trimmed, 3–80 chars |
| `hub` | `GuidelineHubType` | `"Hypertrophy" \| "Maximal Strength" \| "Recovery & Nutrition"` |
| `evidenceGrade` | `EvidenceGradeType` | `"A" \| "B" \| "C" \| "D"` |
| `practicalPrescription` | `string` | Required, trimmed, 3–500 chars |
| `consensusSummary` | `string` | Required, trimmed, 10–2000 chars |
| `anchorStudyId` | `string \| undefined` | Optional; empty string `""` or valid UUID |
| `changelogNote` | `string \| undefined` | Optional; empty or trimmed 3–500 chars |

### Behavior
- Fetches existing row from `public.guidelines` (`id, slug, anchor_study_ids, changelog`) by `guidelineId`. If not found, returns `{ ok: false, error: "DB_ERROR", message: "Guideline variable not found." }`.
- If `anchorStudyId` is non-empty, verifies study exists in `public.studies` with `publication_status = 'published'`. If not found, returns `VALIDATION_ERROR`.
- Computes `nextAnchorIds = mergePrimaryAnchorStudy(existingAnchors, anchorStudyId)`.
- Prepends changelog entry `{ updated_at: nowIso, summary: changelogNote || "Guideline variable updated by administrator.", study_id: anchorStudyId || null }`.
- Updates `variable_name`, `hub`, `evidence_grade`, `practical_prescription`, `consensus_summary`, `anchor_study_ids`, `changelog`, `updated_at`. **Never updates `slug` or `display_order`.**
- Calls `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")`.
- Returns `{ ok: true, message: "Indexed variable updated in Living Evidence Matrix.", slug: existing.slug }`.

---

## 2. `deleteGuidelineVariableAction(input: DeleteGuidelineVariableInput)`

### Authorization & Validation
1. Calls `assertAdmin()` (`401` -> `"UNAUTHORIZED"`, `403` -> `"FORBIDDEN"`).
2. Validates `input` with `DeleteGuidelineVariableSchema`:

| Field | Type | Constraints |
|-------|------|-------------|
| `guidelineId` | `string` | Required, valid UUID |

### Behavior
- Executes `DELETE FROM public.guidelines WHERE id = guidelineId` with `.select("id, slug").maybeSingle()` using the authenticated admin Supabase client (enforcing `guidelines_delete_admin` RLS + `0014` `GRANT DELETE`).
- PostgreSQL automatically cascades deletion to any linked `public.consensus_drift_alerts`.
- If no row was deleted, returns `{ ok: false, error: "DB_ERROR", message: "Guideline variable not found or already deleted." }`.
- Calls `revalidatePath("/guidelines")` and `revalidatePath("/admin/review")`.
- Returns `{ ok: true, message: "Indexed variable deleted from Living Evidence Matrix.", slug: deleted.slug }`.
