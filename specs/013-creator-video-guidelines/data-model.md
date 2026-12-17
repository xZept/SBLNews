# Data Model: Creator-Video-Driven Guideline Updates

**Feature**: `013-creator-video-guidelines`  
**Date**: 2026-12-17  
**Migration Target**: `supabase/migrations/0015_creator_video_guidelines_pivot.sql`

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    CURATED_CHANNELS ||--o{ STUDIES : "publishes (optional for manual ad-hoc URLs)"
    STUDIES ||--o{ CONSENSUS_DRIFT_ALERTS : "triggers (trigger_study_id)"
    GUIDELINES ||--o{ CONSENSUS_DRIFT_ALERTS : "targets (guideline_id)"
    PROFILES ||--o{ CONSENSUS_DRIFT_ALERTS : "reviews (reviewer_id)"
    STUDIES ||--o{ VOTES : "upvoted via (study_id)"
    STUDIES ||--o{ COMMENTS : "discussed via (study_id)"
    STUDIES ||--o{ STUDY_SHARES : "shared via (study_id)"
    STUDIES ||--o{ RECENT_STUDY_VIEWS : "tracked via (study_id)"
    STUDIES ||--o{ DIRECT_MESSAGES : "attached via (study_id)"
```

> **Legacy Cleanup Invariant (FR-001 & SC-005)**: Migration `0015_creator_video_guidelines_pivot.sql` executes `TRUNCATE TABLE public.ai_search_cache;` and `DELETE FROM public.studies;` prior to applying creator-video NOT NULL constraints, permanently removing all legacy academic literature rows and stale cached AI syntheses while leaving all community/social tables (`votes`, `comments`, `comment_endorsements`, `study_shares`, `recent_study_views`, `direct_messages`, `profiles`) and triggers intact for new creator-video items.

---

## 2. Domain Enums

### `public.guideline_hub_type` (Replaced)
Replaces the legacy 3-hub academic enum (`Hypertrophy`, `Maximal Strength`, `Recovery & Nutrition`) with the 3 canonical hubs defined in FR-007:
- `'Program Design & Volume'`
- `'Execution, Selection & Intensity'`
- `'Recovery, Nutrition & Progress'`

### `public.video_ingestion_source_type` (New)
- `'scheduled_rss'` — Ingested by `/pipeline` scheduled polling of `public.curated_channels`
- `'manual_admin'` — Submitted ad-hoc by an authenticated administrator in `/admin/review`

### `public.video_ingestion_status_type` (New)
- `'reserved'` — Credit slot reserved in-flight prior to Supadata HTTP call
- `'processed'` — Native captions retrieved (`1` credit), structured claims & embedding persisted, raw transcript discarded
- `'skipped_no_captions'` — No native/auto-generated captions available (`0` fallback credits used; refunded from reservation)
- `'deferred_quota_cap'` — Monthly `< 100` credit cap reached; deferred to next billing month (`0` credits used)
- `'failed_transient'` — Upstream HTTP/LLM transient error; reservation refunded (`0` credits charged if Supadata failed before `200 OK`)

### Existing Retained Enums
- `public.publication_status_type`: `'pending' | 'published' | 'rejected'`
- `public.evidence_grade_type`: `'A' | 'B' | 'C' | 'D'`
- `public.drift_alert_status_type`: `'pending' | 'approved' | 'dismissed'`
- `public.user_role`: `'member' | 'admin'`

---

## 3. Core Tables

### 3.1 `public.curated_channels` (Curated Creator Channel)
Stores the owner-curated YouTube creator allowlist polled by `/pipeline` (FR-002).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `channel_id` | `text` | `NOT NULL` | — | `PRIMARY KEY`, `CHECK (channel_id ~ '^UC[A-Za-z0-9_-]{22}$')` |
| `uulf_playlist_id` | `text` | `NOT NULL` | Generated | `GENERATED ALWAYS AS ('UULF' \|\| substring(channel_id FROM 3)) STORED` |
| `display_name` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120)` |
| `channel_url` | `text` | `NOT NULL` | Generated | `GENERATED ALWAYS AS ('https://www.youtube.com/channel/' \|\| channel_id) STORED` |
| `is_active` | `boolean` | `NOT NULL` | `true` | Only `is_active = true` rows are polled by scheduled cron |
| `last_polled_at` | `timestamptz` | `NULL` | `NULL` | Updated after each scheduled poll attempt |
| `last_poll_status` | `text` | `NULL` | `NULL` | `'ok'`, `'error_404'`, `'error_5xx'`, `'timeout'` |
| `consecutive_failures` | `int` | `NOT NULL` | `0` | `CHECK (consecutive_failures >= 0)` |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

**Seeded Phase 1 Curated Channels (6 rows, `< 100` combined long-form videos/month)**:
1. `UCSoSg7Zhjsjl1-Vo7coevDA` (refreshed with live channel `author.name` on first RSS poll if placeholder name used at seed time)
2. `UCZMLNVZW6RVGzyYOfos4TYg`
3. `UCPGKTqWgO_XtDOL1ECRRmKg`
4. `UC2vtoPWPQ9monjgRl_yZR5w`
5. `UCnZH_HMJwxseGWN1qyG4Y1g`
6. `UCGlWEW-B0qyCGaq0FUgWLEw`

**Indexes & RLS**:
- `idx_curated_channels_active` on `(is_active, channel_id)` WHERE `is_active = true`.
- RLS enabled: `SELECT` public (`USING (true)` so channel filter labels render publicly); `INSERT/UPDATE/DELETE` restricted to `(select public.is_admin())` and `service_role`.

---

### 3.2 `public.studies` (Evolved In-Place -> Creator Video Item)
Represents an indexed long-form science-based lifting creator video powering `/`, `/study/[id]`, `/search`, and `/api/ai-search`, while preserving all foreign keys from `votes`, `comments`, `study_shares`, `recent_study_views`, `direct_messages`, and `consensus_drift_alerts`.

> **Zero Raw Transcript Invariant (FR-004 & SC-003)**: Legacy `abstract_text`, `doi`, `pubmed_id`, `openalex_id`, `journal`, `study_design`, `population`, `is_human`, `is_acute_emg_only`, `sample_size_n`, `duration_weeks`, `primary_outcome`, `inspection_depth`, `quality_score`, and `studies_canonical_id_check` are dropped (optional peer-reviewed links are stored as structured `research_anchors`). No column on `public.studies` ever stores raw or verbatim video transcripts.

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `youtube_video_id` | `text` | `NOT NULL` | — | `UNIQUE`, `CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$')` |
| `channel_id` | `text` | `NULL` | `NULL` | `REFERENCES public.curated_channels(channel_id) ON DELETE SET NULL` (`NULL` allowed for ad-hoc admin URLs outside the 6 routine channels) |
| `creator_name` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(creator_name)) BETWEEN 1 AND 120)` |
| `channel_url` | `text` | `NOT NULL` | — | `CHECK (channel_url ~ '^https://(www\.)?youtube\.com/')` |
| `title` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(title)) BETWEEN 3 AND 300)` |
| `publication_year` | `int` | `NOT NULL` | — | `CHECK (publication_year BETWEEN 2005 AND 2100)` |
| `published_at` | `date` | `NOT NULL` | — | Original YouTube upload date |
| `primary_url` | `text` | `NOT NULL` | — | Canonical watch URL (`https://www.youtube.com/watch?v={youtube_video_id}`) |
| `video_embed_url` | `text` | `NOT NULL` | — | Official privacy-enhanced embed URL (`https://www.youtube-nocookie.com/embed/{youtube_video_id}`) |
| `duration_seconds` | `int` | `NULL` | `NULL` | `CHECK (duration_seconds IS NULL OR duration_seconds >= 120)` (excludes `< 120s` Shorts when duration is known) |
| `primary_hub` | `public.guideline_hub_type` | `NOT NULL` | — | Primary Training Hub classification for pixel emblem tile & deterministic filtering |
| `matched_guideline_slugs` | `text[]` | `NOT NULL` | `'{}'` | Array of canonical training variable slugs discussed in the video |
| `summary_takeaway` | `text` | `NOT NULL` | — | `CHECK (char_length(btrim(summary_takeaway)) BETWEEN 20 AND 650)` — 2–3 concise non-verbatim sentences |
| `extracted_claims` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(extracted_claims) = 'array')` — array of `{claim, variable_slug, evidence_context}` objects (1–8 non-verbatim claims) |
| `limitations` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(limitations) = 'array')` — 1–5 scope/nuance caveats noted in the synthesis |
| `research_anchors` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(research_anchors) = 'array')` — optional peer-reviewed anchors `[{label, url, doi, pubmed_id}]` |
| `has_research_anchor` | `boolean` | `NOT NULL` | Generated | `GENERATED ALWAYS AS (jsonb_array_length(research_anchors) > 0) STORED` |
| `cites_meta_analysis` | `boolean` | `NOT NULL` | `false` | True when extracted claims explicitly synthesize a meta-analysis / systematic review |
| `cites_human_rct` | `boolean` | `NOT NULL` | `false` | True when extracted claims explicitly synthesize a longitudinal human RCT |
| `is_trained_population` | `boolean` | `NOT NULL` | `false` | True when guidance specifically targets resistance-trained lifters |
| `ingestion_source` | `public.video_ingestion_source_type` | `NOT NULL` | `'scheduled_rss'` | Provenance (`scheduled_rss` vs `manual_admin`) |
| `publication_status` | `public.publication_status_type` | `NOT NULL` | `'pending'` | `'published'` for validated allowlist videos; `'pending'` for manual ad-hoc submissions or 0-claim items |
| `upvote_count` | `int` | `NOT NULL` | `0` | Maintained by `trg_sync_study_upvote_count` |
| `comment_count` | `int` | `NOT NULL` | `0` | Maintained by `trg_sync_study_comment_count` |
| `claims_search_text` | `text` | `NOT NULL` | `''` | Concatenated non-verbatim `extracted_claims` summaries populated at write time for FTS indexing |
| `embedding` | `vector(768)` | `NULL` | `NULL` | `gemini-embedding-001` (`768`-dim) over `title + creator_name + summary_takeaway + claims_search_text` |
| `search_tsv` | `tsvector` | `NULL` | Generated | `GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title, '')), 'A') \|\| setweight(to_tsvector('english', coalesce(creator_name, '')), 'A') \|\| setweight(to_tsvector('english', coalesce(summary_takeaway, '')), 'B') \|\| setweight(to_tsvector('english', coalesce(claims_search_text, '')), 'B')) STORED` |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

**Indexes & RLS**:
- `idx_studies_channel_id` on `(channel_id)` WHERE `channel_id IS NOT NULL` (foreign-key index).
- `idx_studies_feed` on `(publication_status, published_at DESC, upvote_count DESC, id DESC)`.
- `idx_studies_filters` on `(publication_status, primary_hub, has_research_anchor, is_trained_population)`.
- `idx_studies_guideline_slugs` USING `GIN (matched_guideline_slugs)`.
- `idx_studies_search_tsv` USING `GIN (search_tsv)`.
- `idx_studies_embedding` USING `hnsw (embedding vector_cosine_ops)`.
- RLS policies optimized with `(select public.is_admin())`: public `SELECT` restricted to `publication_status = 'published' OR (select public.is_admin())`; writes restricted to `(select public.is_admin())` and `service_role`.

---

### 3.3 `public.guidelines` (Expanded 19 Canonical Training Variables across 3 Hubs)
Stores the Living Evidence Matrix rendered on `/guidelines` (FR-007). Never mutated directly by `/pipeline` or `/api/ai-search` (FR-008, SC-003).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `slug` | `text` | `NOT NULL` | — | `UNIQUE`, `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` |
| `hub` | `public.guideline_hub_type` | `NOT NULL` | — | One of the 3 canonical Training Hubs |
| `variable_name` | `text` | `NOT NULL` | — | Canonical display title |
| `display_order` | `int` | `NOT NULL` | — | `1..19` deterministic ordering |
| `evidence_grade` | `public.evidence_grade_type` | `NOT NULL` | — | `'A' | 'B' | 'C' | 'D'` |
| `consensus_summary` | `text` | `NOT NULL` | — | Current published guidance prose |
| `practical_prescription` | `text` | `NOT NULL` | — | Concise actionable prescription |
| `anchor_study_ids` | `uuid[]` | `NOT NULL` | `'{}'` | Array of supporting published creator-video `public.studies(id)` UUIDs |
| `research_anchors` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(research_anchors) = 'array')` — optional peer-reviewed `[{label, url, doi, pubmed_id}]` anchors |
| `changelog` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | Array of `{updated_at, summary, study_id}` audit entries |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

**Canonical 19 Seeded Rows (`0015_creator_video_guidelines_pivot.sql`)**:

| Order | Hub | `slug` | `variable_name` |
|------:|-----|--------|-----------------|
| 1 | `Program Design & Volume` | `training-days-per-week` | How Many Days Per Week Should You Train |
| 2 | `Program Design & Volume` | `best-training-split` | Best Training Split For Your Schedule |
| 3 | `Program Design & Volume` | `optimal-training-frequency` | Optimal Training Frequency |
| 4 | `Program Design & Volume` | `adjusting-frequency-experienced` | Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency |
| 5 | `Program Design & Volume` | `sets-per-session` | Sets per Session |
| 6 | `Program Design & Volume` | `training-volume-and-experience` | Training Volume and Experience |
| 7 | `Program Design & Volume` | `exercise-order-muscle-prioritisation` | Exercise Order and Muscle Prioritisation |
| 8 | `Execution, Selection & Intensity` | `maximalist-vs-minimalist-selection` | Maximalist vs Minimalist Exercise Selection |
| 9 | `Execution, Selection & Intensity` | `principles-of-exercise-selection` | Principles of Exercise Selection |
| 10 | `Execution, Selection & Intensity` | `optimal-rep-ranges-hypertrophy` | Optimal Rep Ranges for Hypertrophy |
| 11 | `Execution, Selection & Intensity` | `training-intensity-and-rir` | Training Intensity and Reps in Reserve |
| 12 | `Execution, Selection & Intensity` | `training-to-failure-long-term` | Training to Failure and Long-Term Progress |
| 13 | `Execution, Selection & Intensity` | `managing-intra-session-fatigue` | Managing Fatigue Within a Session |
| 14 | `Execution, Selection & Intensity` | `optimal-session-length` | Optimal Session Length |
| 15 | `Recovery, Nutrition & Progress` | `managing-training-fatigue` | Managing Training Fatigue |
| 16 | `Recovery, Nutrition & Progress` | `pain-injury-and-recovery` | Pain, Injury and Recovery |
| 17 | `Recovery, Nutrition & Progress` | `expected-rates-of-progress` | Expected Rates of Progress |
| 18 | `Recovery, Nutrition & Progress` | `nutrition-sleep-stress-management` | Nutrition, Sleep and Stress Management |
| 19 | `Recovery, Nutrition & Progress` | `supplementation` | Supplementation |

---

### 3.4 `public.consensus_drift_alerts` (Guideline Diff / Consensus Drift Alert)
Represents a pending HITL guideline diff queued for administrator review in `/admin/review` (FR-008).

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `guideline_id` | `uuid` | `NOT NULL` | — | `REFERENCES public.guidelines(id) ON DELETE CASCADE` |
| `trigger_study_id` | `uuid` | `NOT NULL` | — | `REFERENCES public.studies(id) ON DELETE CASCADE` |
| `drift_type` | `text` | `NOT NULL` | `'update_proposal'` | `CHECK (drift_type IN ('update_proposal', 'conflict_detected'))` |
| `drift_rationale` | `text` | `NOT NULL` | — | Non-verbatim explanation of how the creator video's claims update or conflict with current guidance |
| `supporting_claims` | `jsonb` | `NOT NULL` | `'[]'::jsonb` | `CHECK (jsonb_typeof(supporting_claims) = 'array')` — subset of extracted claims backing this diff |
| `proposed_consensus_summary` | `text` | `NULL` | `NULL` | Pre-drafted guideline summary diff for admin inspection/editing in `/admin/review` |
| `proposed_practical_prescription` | `text` | `NULL` | `NULL` | Pre-drafted practical prescription diff for admin inspection/editing |
| `proposed_evidence_grade` | `public.evidence_grade_type` | `NULL` | `NULL` | Optional suggested grade change |
| `status` | `public.drift_alert_status_type` | `NOT NULL` | `'pending'` | `'pending' | 'approved' | 'dismissed'` |
| `reviewer_id` | `uuid` | `NULL` | `NULL` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `reviewer_notes` | `text` | `NULL` | `NULL` | Admin resolution / changelog note |
| `created_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `resolved_at` | `timestamptz` | `NULL` | `NULL` | — |

**Constraints & Indexes**:
- `UNIQUE (guideline_id, trigger_study_id)` prevents duplicate diffs for the same `(variable, video)` pair.
- `idx_consensus_drift_alerts_status` on `(status, created_at DESC)`.
- `idx_consensus_drift_alerts_trigger_study_id` on `(trigger_study_id)` (foreign-key index).
- `idx_consensus_drift_alerts_reviewer_id` on `(reviewer_id)` WHERE `reviewer_id IS NOT NULL` (foreign-key index).

---

### 3.5 `public.video_ingestion_ledger` (Monthly Native Caption Credit & Attempt Ledger)
Enforces the `< 100` Supadata native-caption credits/month budget (`SC-002`) and records skipped/deferred videos (`FR-003`, `FR-009`). Contains **zero** transcript text.

| Column | Type | Nullable | Default | Constraints & Validation |
|--------|------|----------|---------|--------------------------|
| `id` | `uuid` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `youtube_video_id` | `text` | `NOT NULL` | — | `CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$')` |
| `billing_month` | `text` | `NOT NULL` | `(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'))` | `CHECK (billing_month ~ '^\d{4}-\d{2}$')` |
| `source` | `public.video_ingestion_source_type` | `NOT NULL` | `'scheduled_rss'` | `'scheduled_rss' | 'manual_admin'` |
| `status` | `public.video_ingestion_status_type` | `NOT NULL` | `'reserved'` | Lifecycle state |
| `credits_charged` | `int` | `NOT NULL` | `1` | `CHECK (credits_charged IN (0, 1))` |
| `video_url` | `text` | `NOT NULL` | — | Submitted/polled canonical watch URL |
| `video_title` | `text` | `NULL` | `NULL` | Optional title for `/admin/review` status display |
| `detail_message` | `text` | `NULL` | `NULL` | Human-readable outcome (e.g., `"Skipped: no native captions available"`, `"Deferred: monthly 95-credit cap reached"`) |
| `study_id` | `uuid` | `NULL` | `NULL` | `REFERENCES public.studies(id) ON DELETE SET NULL` |
| `submitted_by` | `uuid` | `NULL` | `NULL` | `REFERENCES public.profiles(id) ON DELETE SET NULL` (populated for `manual_admin`) |
| `attempted_at` | `timestamptz` | `NOT NULL` | `now()` | — |
| `updated_at` | `timestamptz` | `NOT NULL` | `now()` | — |

**Indexes & RLS**:
- `idx_video_ingestion_ledger_month_credits` on `(billing_month, credits_charged)` (fast monthly sum check).
- `idx_video_ingestion_ledger_video_id` on `(youtube_video_id, attempted_at DESC)` (deduplicates repeated attempts on known uncaptioned videos).
- `idx_video_ingestion_ledger_study_id` on `(study_id)` WHERE `study_id IS NOT NULL` (FK index).
- `idx_video_ingestion_ledger_submitted_by` on `(submitted_by)` WHERE `submitted_by IS NOT NULL` (FK index).
- RLS enabled: `SELECT` restricted to `(select public.is_admin())`; writes restricted strictly to `service_role` / `SECURITY DEFINER` RPCs (`reserve_supadata_credit`, `finalize_supadata_credit`).

---

### 3.6 Legacy Table Retirement: `public.secondary_commentaries`
Dropped in `0015_creator_video_guidelines_pivot.sql` (`DROP TABLE IF EXISTS public.secondary_commentaries CASCADE;`) because creator videos are now primary indexed items on `public.studies` and optional peer-reviewed study links are stored directly in `studies.research_anchors` and `guidelines.research_anchors`.

---

## 4. State Transitions

### 4.1 Video Ingestion & Credit Reservation Lifecycle (`public.video_ingestion_ledger`)
1. **Pre-Check**: If `youtube_video_id` already exists in `public.studies`, skip caption fetch (`0` credits). If `scheduled_rss` encounters a `youtube_video_id` marked `skipped_no_captions` within the past 7 days, skip re-polling (`0` credits).
2. **Reservation (`reserved`, `credits_charged = 1`)**: Atomic `reserve_supadata_credit(p_youtube_video_id, p_video_url, p_source, p_monthly_cap)` acquires a transaction-scoped advisory lock on `billing_month`. If `SUM(credits_charged) >= p_monthly_cap` (where `p_monthly_cap <= 99`, default `95`), it inserts `status = 'deferred_quota_cap'`, `credits_charged = 0` and returns `allowed = false`.
3. **Finalization**:
   - Native captions returned (`200 OK` with non-empty text) -> `status = 'processed'`, `credits_charged = 1`, `study_id` linked after extraction.
   - Missing native captions (`206`/`404` or empty native transcript) -> `status = 'skipped_no_captions'`, `credits_charged = 0` by default (set to `1` only if an explicit `x-credits-used: 1` response header is returned), never invoking AI fallback.
   - Network timeout / `5xx` -> `status = 'failed_transient'`, `credits_charged = 0`.

### 4.2 Creator Video Publication Lifecycle (`public.studies.publication_status`)
- **Scheduled Curated Allowlist Video** (`ingestion_source = 'scheduled_rss'`, valid extraction with `>= 1` training claim) -> inserted directly as `'published'` (appears in `/` and `/search` on next ISR revalidation / query).
- **Manual Admin Submission or Zero-Claim Curated Video** -> inserted as `'pending'` in `/admin/review` Pending Videos Queue:
  - `'pending' -> 'published'` via `moderateStudyAction({ studyId, decision: 'published' })`
  - `'pending' -> 'rejected'` via `moderateStudyAction({ studyId, decision: 'rejected' })`

### 4.3 HITL Guideline Diff Lifecycle (`public.consensus_drift_alerts.status`)
- Created exclusively as `'pending'` when `proposed_guideline_diffs` is non-empty (`public.guidelines` remains untouched).
- `'pending' -> 'approved'` via `resolveConsensusDriftAction` (`decision: 'approved'`): atomically updates target `public.guidelines` (`consensus_summary`, `practical_prescription`, `evidence_grade`, appends `trigger_study_id` to `anchor_study_ids`, prepends `changelog` entry) and marks alert `'approved'` with `reviewer_id` and `resolved_at`.
- `'pending' -> 'dismissed'` via `resolveConsensusDriftAction` (`decision: 'dismissed'`): marks alert `'dismissed'` with `reviewer_id`, `reviewer_notes`, and `resolved_at`; target `public.guidelines` row is completely unchanged.
