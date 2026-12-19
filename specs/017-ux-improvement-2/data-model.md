# Data Model: User & Admin UX Improvements (Round 2)

**Feature**: `017-ux-improvement-2` | **Date**: 2026-12-20

## Overview

This feature introduces **zero new tables** and preserves the existing schema split between `/web` (`public.curated_channels`, `public.studies`) and `/pipeline` (`public.creators`, `public.creator_videos`). Instead, it adds:
1. **Atomic synchronization RPCs** (`public.create_curated_channel_sync`, `public.update_curated_channel_sync`) that keep `public.curated_channels` and `public.creators` transactionally aligned from `/admin/review`.
2. **Standardized 25-variable seed/update data** in `public.guidelines` (updating all 19 existing rows in-place with immutable slugs, splitting `nutrition-sleep-stress-management` with a new `sleep-stress-management` row, and adding 5 new SBL-principle rows).
3. **Transient TypeScript/Pydantic models** for bulk moderation outcomes, synchronized channel view rows, and dynamic pipeline variable allowlists.

---

## 1. Existing Database Entities (Modified Data / Synced Boundary)

### 1.1 `public.curated_channels` (Web Filter Directory)
- **Primary Key**: `channel_id text CHECK (channel_id ~ '^UC[A-Za-z0-9_-]{22}$')`
- **Columns**:
  - `display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120)`
  - `is_active boolean NOT NULL DEFAULT true`
  - `uulf_playlist_id text GENERATED ALWAYS AS ('UULF' || substring(channel_id FROM 3)) STORED`
  - `channel_url text GENERATED ALWAYS AS ('https://www.youtube.com/channel/' || channel_id) STORED`
  - `last_polled_at timestamptz NULL`, `last_poll_status text NULL`, `consecutive_failures int NOT NULL DEFAULT 0`
  - `created_at timestamptz`, `updated_at timestamptz`
- **Relationships**: Referenced by `public.studies.channel_id` (`ON DELETE SET NULL`).
- **RLS**: Public `SELECT`; admin-only `INSERT / UPDATE / DELETE` via `(select public.is_admin())`.

### 1.2 `public.creators` (Pipeline Discovery Allowlist)
- **Primary Key**: `id uuid DEFAULT gen_random_uuid()`
- **Unique Keys**:
  - `youtube_channel_id text NOT NULL UNIQUE CHECK (youtube_channel_id ~ '^UC[A-Za-z0-9_-]{22}$')`
  - `creator_slug text NOT NULL UNIQUE CHECK (creator_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')`
  - `CONSTRAINT uq_creators_platform_handle UNIQUE (platform, handle)`
- **Columns**:
  - `display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120)`
  - `platform text NOT NULL DEFAULT 'youtube' CHECK (platform = 'youtube')`
  - `handle text NOT NULL CHECK (char_length(btrim(handle)) BETWEEN 1 AND 120)`
  - `uploads_playlist_id text NULL CHECK (uploads_playlist_id IS NULL OR uploads_playlist_id ~ '^UU[A-Za-z0-9_-]{22}$')`
  - `is_active boolean NOT NULL DEFAULT false`
  - `created_at timestamptz`, `updated_at timestamptz`
- **Relationships**: Referenced by `public.creator_videos.creator_id` (`ON DELETE CASCADE`).
- **RLS**: Public `SELECT` where `is_active = true`; admin-only `ALL` via `(select public.is_admin())`.

### 1.3 Synchronized Channel View Model (`AdminCuratedChannel` — Read Projection)
Merged in `/web` (`web/src/lib/queries/admin.ts`) from explicit column projections of `public.curated_channels` (`channel_id, display_name, is_active, updated_at`) and `public.creators` (`youtube_channel_id, creator_slug, display_name, handle, is_active, updated_at`):

| Field | Type | Validation / Notes |
|---|---|---|
| `channel_id` | `string` | `^UC[A-Za-z0-9_-]{22}$` (join key = `creators.youtube_channel_id`) |
| `display_name` | `string` | 1–120 chars; canonical name displayed in `/admin/review` and `/` |
| `handle` | `string` | `@...` handle from `creators.handle` (empty string fallback if missing) |
| `creator_slug` | `string \| null` | Slug from `creators.creator_slug` |
| `is_active` | `boolean` | Active toggle synchronized across both tables |
| `is_synced` | `boolean` | `true` when matching row exists in both tables with identical `display_name` and `is_active` |
| `updated_at` | `string` | ISO-8601 timestamp |

**Validation Rules (Create / Update)**:
- `channelId`: Required on create; trimmed; matches `/^UC[A-Za-z0-9_-]{22}$/`.
- `displayName`: Required; trimmed; 1–120 characters.
- `handle`: Required on create (optional/editable on update); trimmed; starts with `@`; matches `/^@[A-Za-z0-9._-]{1,100}$/`.
- `isActive`: Boolean; defaults to `true` on create (FR-009).
- **Uniqueness**: Rejects duplicate `channel_id` in either `curated_channels` or `creators`, and rejects duplicate `(platform, handle)` in `creators`, returning a clear field-level validation error without mutating either table.

---

### 1.4 `public.guidelines` (25 Standardized SBL Training Variables)
- **Table**: `public.guidelines` (unchanged schema; `slug` UNIQUE NOT NULL, `variable_name` NOT NULL, `hub public.guideline_hub_type`, `display_order int`, `evidence_grade public.evidence_grade_type`, `consensus_summary text`, `practical_prescription text`, `anchor_study_ids uuid[]`, `research_anchors jsonb`, `changelog jsonb`, `updated_at timestamptz`).
- **Immutability Rule (FR-013)**: All 19 existing `slug` values remain unchanged.
- **Naming Rule (FR-012)**: Every `variable_name` uses a concise American-English noun phrase (`<= 45` chars, strictly under the `maxLength={80}` form validation limit), with no question marks or slashes.

#### Complete 25-Variable Canonical Matrix

| Order | Hub | Immutable `slug` | Standardized `variable_name` (Chars) | Status | Grade |
|---:|---|---|---|---|---|
| 1 | Program Design & Volume | `training-days-per-week` | `Weekly Training Days` (20) | Renamed | A |
| 2 | Program Design & Volume | `best-training-split` | `Training Split Selection` (24) | Renamed | B |
| 3 | Program Design & Volume | `optimal-training-frequency` | `Muscle Training Frequency` (25) | Renamed | A |
| 4 | Program Design & Volume | `adjusting-frequency-experienced` | `Individualized Training Frequency` (33) | Renamed (was 87) | B |
| 5 | Program Design & Volume | `sets-per-session` | `Sets per Session` (16) | Unchanged | A |
| 6 | Program Design & Volume | `training-volume-and-experience` | `Training Volume and Experience` (30) | Unchanged | A |
| 7 | Program Design & Volume | `exercise-order-muscle-prioritisation` | `Exercise Order and Muscle Prioritization` (40) | Renamed (US spelling) | A |
| 8 | Program Design & Volume | `periodization-training-blocks` | `Periodization & Training Blocks` (31) | **New (SBL)** | B |
| 9 | Execution, Selection & Intensity | `maximalist-vs-minimalist-selection` | `Maximalist vs. Minimalist Selection` (35) | Renamed | B |
| 10 | Execution, Selection & Intensity | `principles-of-exercise-selection` | `Exercise Selection Principles` (29) | Renamed | A |
| 11 | Execution, Selection & Intensity | `optimal-rep-ranges-hypertrophy` | `Hypertrophy Rep Ranges` (22) | Renamed | A |
| 12 | Execution, Selection & Intensity | `training-intensity-and-rir` | `Training Intensity and RIR` (26) | Renamed | A |
| 13 | Execution, Selection & Intensity | `training-to-failure-long-term` | `Training to Failure` (19) | Renamed | B |
| 14 | Execution, Selection & Intensity | `managing-intra-session-fatigue` | `Intra-Session Fatigue Management` (32) | Renamed | A |
| 15 | Execution, Selection & Intensity | `optimal-session-length` | `Session Duration` (16) | Renamed | C |
| 16 | Execution, Selection & Intensity | `range-of-motion-lengthened-partials` | `Range of Motion & Lengthened Partials` (37) | **New (SBL)** | B |
| 17 | Execution, Selection & Intensity | `tempo-eccentric-control` | `Tempo & Eccentric Control` (25) | **New (SBL)** | B |
| 18 | Execution, Selection & Intensity | `progressive-overload-methods` | `Progressive Overload Methods` (28) | **New (SBL)** | A |
| 19 | Execution, Selection & Intensity | `warm-up-ramp-up-sets` | `Warm-Up & Ramp-Up Sets` (22) | **New (SBL)** | B |
| 20 | Recovery, Nutrition & Progress | `managing-training-fatigue` | `Systemic Fatigue Management` (27) | Renamed | B |
| 21 | Recovery, Nutrition & Progress | `pain-injury-and-recovery` | `Pain, Injury, and Recovery` (26) | Renamed | B |
| 22 | Recovery, Nutrition & Progress | `expected-rates-of-progress` | `Expected Rates of Progress` (26) | Unchanged | B |
| 23 | Recovery, Nutrition & Progress | `nutrition-sleep-stress-management` | `Nutrition & Energy Balance` (26) | Split (slug kept) | A |
| 24 | Recovery, Nutrition & Progress | `sleep-stress-management` | `Sleep & Stress Management` (25) | **New (Split)** | A |
| 25 | Recovery, Nutrition & Progress | `supplementation` | `Supplementation` (15) | Unchanged | A |

---

## 2. Transient Application Entities

### 2.1 `BulkModerationResult` (`/web`)
Returned by `bulkModerateStudiesAction` to `PendingStudiesTable`:
- `decision`: `"published" | "rejected"`
- `totalRequested`: `number` (1–50)
- `succeededIds`: `string[]` (UUIDs successfully transitioned from `pending` to `decision`)
- `failedItems`: `Array<{ studyId: string; title?: string; error: string }>` (rows that failed, e.g., already moderated, missing, or DB error; kept visible in the pending queue for retry)

### 2.2 State Transitions
- **Pending Creator Video (`public.studies.publication_status`)**:
  - `pending` → `published` (via single Approve or confirmed Bulk Approve)
  - `pending` → `rejected` (via single Reject or confirmed Bulk Reject)
  - Concurrent moderation guard: Bulk update filters `.eq("publication_status", "pending")` and checks affected row count; if 0 rows matched, records a per-item failure (`"Video is no longer pending (already moderated or removed)."`).
- **Curated Channel (`is_active`)**:
  - Created with `is_active = true` (default) or `false` (explicit admin toggle) in BOTH `curated_channels` and `creators`.
  - Toggled `true` ↔ `false` atomically in BOTH tables.
