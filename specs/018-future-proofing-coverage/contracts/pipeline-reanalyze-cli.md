# Contract: Pipeline Re-Analysis CLI & Workflow Dispatch

**Feature**: `018-future-proofing-coverage`  
**Owner**: `/pipeline/ingest_apify.py`, `.github/workflows/ingest-youtube.yml`

---

## 1. CLI Interface (`pipeline/ingest_apify.py`)

### Flags

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--reanalyze` | boolean flag | `false` | Enables on-demand re-analysis mode using cached `public.video_transcripts`. Makes **0** Apify/Supadata calls. |
| `--max-videos` | int (`>= 1`) | `100` (ingest) / `25` (reanalyze recommended) | Hard upper bound on target videos evaluated in one run. |
| `--creator` | string (`creator_slug`) | `None` | Optional filter scoping re-analysis to a single creator in `public.creators`. |
| `--status` | enum (`published`, `pending`, `all`) | `published` | Used with `--reanalyze` to select target `public.studies.publication_status` (`all` selects `published` and `pending`, excluding `rejected`). |
| `--invalidate-cache` | boolean flag | `false` | Used with `--reanalyze`. When `>= 1` video is successfully updated, calls `public.invalidate_ai_search_cache` targeting affected studies/creators. |

### Exit Codes

- `0`: Run completed cleanly (including partial completion when `GeminiDailyQuotaExhausted` triggers early stop, or when 0 eligible videos are found).
- `1`: Invalid CLI arguments, missing required env vars (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`), unknown `--creator`, or fatal PostgREST schema error (`PGRST204`/`PGRST205`/`42703`/`42P01`).

### Behavioral Guarantees

1. **Zero Caption Credits**: `fetch_transcripts_waterfall` is NEVER invoked in `--reanalyze` mode.
2. **Visibility Preservation**: Updates `public.studies` via column-scoped `PATCH` by `id` (`primary_hub`, `matched_guideline_slugs`, `summary_takeaway`, `extracted_claims`, `limitations`, `research_anchors`, `cites_meta_analysis`, `cites_human_rct`, `is_trained_population`, `claims_search_text`, `embedding`, `updated_at`). `publication_status` is NEVER modified.
3. **Full Re-Extraction**: Each targeted video with a valid cached transcript runs both `extract_video_with_gemini` (against live `public.guidelines`) and `generate_embedding_with_gemini` (from non-verbatim title + creator + takeaway + claims), paced 6–8s apart.
4. **Missing/Invalid Transcript Safety**: Videos missing a `creator_videos` row, a `video_transcripts` row, or non-empty `segments` are skipped, counted in `skipped_no_transcript`, and left untouched.
5. **Non-Actionable / Row-Error Safety**: If a published video fails structured extraction or returns `is_actionable_training_advice = false`, the existing published `public.studies` row is left untouched and the error is logged without aborting the batch.
6. **HITL Drift Safety**: Proposed guideline diffs are inserted into `public.guideline_diffs` and `public.consensus_drift_alerts` with `status = 'pending'` using `Prefer: resolution=ignore-duplicates,return=minimal` so resolved alerts are never overwritten.
7. **Telemetry**: Always inserts a `public.pipeline_runs` row with `run_mode = 'reanalyze'`, `reanalyzed_count`, `skipped_no_transcript`, and `0` for all caption-provider counts, and sends a compact Discord webhook summary if `DISCORD_WEBHOOK_URL` is configured.

---

## 2. GitHub Actions `workflow_dispatch` Inputs (`.github/workflows/ingest-youtube.yml`)

Extends the existing workflow (no new workflow file; daily cron schedule unchanged):

| Input | Type | Options / Default | Behavior |
|-------|------|-------------------|----------|
| `mode` | choice | `incremental` (default), `backfill`, `reanalyze` | When `reanalyze`, skips `discover_youtube.py` and runs `ingest_apify.py --reanalyze`. |
| `max_videos` | string | `"100"` | Passed as `--max-videos`. |
| `creator` | string | `""` | Passed as `--creator` when non-empty. |
| `reanalyze_status` | choice | `published` (default), `pending`, `all` | Passed as `--status` when `mode == 'reanalyze'`. |
| `invalidate_cache` | boolean | `true` | Passes `--invalidate-cache` when `mode == 'reanalyze'`. |

---

## 3. PostgreSQL RPC Contract (`public.invalidate_ai_search_cache`)

```sql
public.invalidate_ai_search_cache(
  p_channel_id text DEFAULT NULL,
  p_study_ids uuid[] DEFAULT NULL,
  p_creator_tokens text[] DEFAULT NULL,
  p_clear_all boolean DEFAULT false
) RETURNS integer
```

- **Auth**: `SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` granted **strictly to `service_role`** (`REVOKE ALL` from `PUBLIC, anon, authenticated`).
- **PostgREST Call**: `POST /rest/v1/rpc/invalidate_ai_search_cache` with `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`.
- **Return Value**: Integer count of deleted rows from `public.ai_search_cache`.
