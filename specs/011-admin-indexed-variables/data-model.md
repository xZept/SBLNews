# Data Model: Admin-Managed Indexed Variables in Guidelines (`011-admin-indexed-variables`)

**Date**: 2026-11-30  
**Spec**: `specs/011-admin-indexed-variables/spec.md`

## Overview

This feature operates directly on the existing `public.guidelines`, `public.studies`, `public.consensus_drift_alerts`, and `public.profiles` PostgreSQL tables in Supabase without requiring destructive schema alterations. Existing Row-Level Security (RLS) policies in `supabase/migrations/0003_rls_policies_and_triggers.sql` already enforce `guidelines_select_public` (`USING (true)`) and `guidelines_insert_admin` (`WITH CHECK (public.is_admin())`).

---

## Entities & Domain Types

### 1. Core Evidence Hub (`public.guideline_hub_type` / `GuidelineHubType`)

Fixed 3-value domain enumeration representing the three non-editable Core Evidence Hubs on `/guidelines` (FR-001):

| Enum Value | Description | Emblem Tile Token & Icon |
|------------|-------------|--------------------------|
| `'Hypertrophy'` | Dose-response set volume and proximity-to-failure thresholds for skeletal muscle growth | `bg-badge-meta` (`#A7F3D0`), `barbell` |
| `'Maximal Strength'` | Weekly lift frequency and inter-set recovery strategies supporting neural and 1RM adaptations | `bg-badge-rct` (`#BAE6FD`), `lightning` |
| `'Recovery & Nutrition'` | Daily protein targets and nutritional recovery baselines for resistance-trained lifters | `bg-badge-fulltext` (`#BBF7D0`), `recovery` |

- **Invariants**:
  - Exactly 3 Core Evidence Hubs exist; no user or administrator workflow may add, rename, reorder, or delete a Core Evidence Hub.

---

### 2. Indexed Variable / Guideline (`public.guidelines` / `Guideline`)

Represents a published resistance-training or nutritional guideline variable displayed under its assigned Core Evidence Hub card and in the 4-column `INDEXED VARIABLES` directory.

| Column | PostgreSQL Type | TypeScript Type | Constraints & Defaults |
|--------|-----------------|-----------------|------------------------|
| `id` | `uuid` | `string` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `slug` | `text` | `string` | `UNIQUE NOT NULL`, URL-safe lowercase kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, `2`–`64` chars), deterministically generated from `variable_name` |
| `hub` | `public.guideline_hub_type` | `GuidelineHubType` | `NOT NULL` (`'Hypertrophy' \| 'Maximal Strength' \| 'Recovery & Nutrition'`) |
| `variable_name` | `text` | `string` | `NOT NULL`, trimmed `3`–`80` chars (e.g., `"Range of Motion"`) |
| `display_order` | `int` | `number` | `NOT NULL`, sequential integer assigned on creation as `COALESCE(MAX(display_order), 0) + 1` |
| `evidence_grade` | `public.evidence_grade_type` | `EvidenceGradeType` | `NOT NULL` (`'A' \| 'B' \| 'C' \| 'D'`) |
| `practical_prescription` | `text` | `string` | `NOT NULL`, trimmed `3`–`500` chars |
| `consensus_summary` | `text` | `string` | `NOT NULL`, trimmed `10`–`2000` chars |
| `anchor_study_ids` | `uuid[]` | `string[]` | `NOT NULL DEFAULT '{}'`, 0 or 1 initial published study UUID on creation |
| `changelog` | `jsonb` | `GuidelineChangelogEntry[]` | `NOT NULL DEFAULT '[]'::jsonb`, initialized with 1 creation entry |
| `updated_at` | `timestamptz` | `string` (ISO-8601) | `NOT NULL DEFAULT now()` |

#### Validation Rules (`CreateGuidelineVariableSchema`)

- `variableName`: required, trimmed length `3..80`, must normalize via `slugifyGuidelineVariableName` to a non-empty slug (`2..64` chars) that does not collide with any existing `public.guidelines.slug`.
- `hub`: required, strictly one of `"Hypertrophy"`, `"Maximal Strength"`, `"Recovery & Nutrition"`.
- `evidenceGrade`: required, strictly one of `"A"`, `"B"`, `"C"`, `"D"`.
- `practicalPrescription`: required, trimmed length `3..500`.
- `consensusSummary`: required, trimmed length `10..2000`.
- `anchorStudyId`: optional UUID of a published study in `public.studies` (or omitted/empty).
- `initialChangelogNote`: optional trimmed string (`3..500` chars when provided; defaults to `"Initial guideline variable published to the Living Evidence Matrix."` when omitted/empty).

---

### 3. Guideline Changelog Entry (`GuidelineChangelogEntry` inside `public.guidelines.changelog`)

JSON object persisted inside the `changelog` JSONB array on `public.guidelines`:

| Field | Type | Description |
|-------|------|-------------|
| `updated_at` | `string` (ISO-8601 timestamp) | Timestamp when the variable was created or updated |
| `summary` | `string` | Human-readable note describing the initial publication or Consensus Drift update |
| `study_id` | `string \| null` | Optional UUID of the anchor or trigger study in `public.studies` |

---

### 4. Pipeline Extraction & Consensus Drift Alert (`StudyExtractionSchema` & `public.consensus_drift_alerts`)

- **Pydantic Extraction Field (`pipeline/src/models.py`)**:
  - `matched_guideline_slugs: list[GuidelineSlugStr]` where `GuidelineSlugStr = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=64)]`.
  - Dynamically accepts both the initial 5 seeded slugs (`DEFAULT_GUIDELINE_SLUGS`) and any newly published guideline variable slug fetched from `public.guidelines`.
- **Alert Queueing (`public.consensus_drift_alerts`)**:
  - When a newly ingested `meta_analysis` or `systematic_review` matches any active `slug` in `public.guidelines`, `SupabaseStore.upsert_study_and_alerts` performs a read-only `SELECT id, slug FROM public.guidelines WHERE slug IN (...)` and upserts a `pending` row in `public.consensus_drift_alerts` (`UNIQUE (guideline_id, trigger_study_id)`).
  - Automated ingestion NEVER mutates `public.guidelines` directly.

---

## Entity Relationships & Data Flow

```text
+---------------------------+          1 : N (grouped by hub)         +-------------------------------+
|    Core Evidence Hubs     | <-------------------------------------- |       public.guidelines       |
| (3 fixed enum domains:    |                                         | - id (uuid PK)                |
|  Hypertrophy,             |                                         | - slug (unique kebab-case)    |
|  Maximal Strength,        |          N : M (anchor_study_ids)       | - hub (guideline_hub_type)    |
|  Recovery & Nutrition)    |          +----------------------------> | - variable_name               |
+---------------------------+          |                              | - display_order               |
                                       |                              | - evidence_grade (A..D)       |
                                       v                              | - practical_prescription      |
+---------------------------+     +----+----------------------+       | - consensus_summary           |
|      public.studies       |     | public.consensus_drift_   |       | - changelog (jsonb)           |
| (published primary papers | --> | alerts                    | <---- | - updated_at                  |
|  & meta-analyses)         |     | (pending -> approved /    |       +-------------------------------+
+---------------------------+     |  dismissed in /admin)     |
                                  +---------------------------+
```
