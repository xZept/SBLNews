# Phase 0 Research: Cloud-Only YouTube Creator Ingestion & Two-Tier Apify Transcript Waterfall

**Feature**: `015-youtube-creator-ingestion`  
**Date**: 2026-12-19  
**Status**: Complete — All technical unknowns and architecture decisions resolved

---

## 1. Pure `requests` + Pydantic Dependency Architecture in `/pipeline`

- **Decision**: Restrict `/pipeline` runtime dependencies exclusively to `requests>=2.32.0` and `pydantic>=2.0.0` (with `pytest>=8.0.0` for development/testing), communicating directly over HTTPS JSON REST endpoints for Supabase PostgREST, YouTube Data API v3, Apify API v2, Google Gemini API (`v1beta`), and Discord Webhooks.
- **Rationale**:
  - Satisfies the hard technical plan constraint (`no apify-client, google-api-python-client, or LLM SDKs`) and strengthens compliance with Constitution Principle I (*Stack & Dependency Discipline*).
  - Eliminates transitive dependency bloat (`grpcio`, `google-genai`, `supabase-py`, `httpx`, `feedparser`) in GitHub Actions runners, cutting `pip install` startup time to seconds while keeping full control over timeouts, headers, retry backoff, and PostgREST projection query strings.
- **Alternatives Considered**:
  - *Retaining `supabase-py` and `google-genai` SDKs*: Rejected because both violate the explicit native `requests` + Pydantic constraint and obscure underlying HTTP headers/query projections.
  - *`httpx` instead of `requests`*: Rejected because synchronous batch orchestration in `discover_youtube.py` and `ingest_apify.py` is explicitly constrained to native Python `requests` + Pydantic.

---

## 2. YouTube Data API v3 Discovery & Quota-Safe Pre-Filtering

- **Decision**: Use YouTube Data API v3 REST endpoints (`channels`, `playlistItems`, `videos`) via `requests.Session` to resolve channel metadata, enumerate uploads, and deterministically filter out Shorts (`<= 180s`) and obvious non-training titles prior to transcription.
- **Rationale**:
  - YouTube RSS (`UULF` feeds) caps responses at the 15 most recent items and omits exact video duration, preventing historical backfills and deterministic `<= 180s` Shorts filtering.
  - YouTube Data API v3 provides **10,000 free quota units/day** (`$0/month`). Using `channels.list` (1 unit), `playlistItems.list` (1 unit per 50 videos), and batched `videos.list` (1 unit per 50 video IDs) consumes **< 25 units/day** across all 6 channels in incremental mode and **< 150 units** for a full multi-hundred-video historical backfill—well under 2% of the free daily quota (`avoiding search.list`, which costs 100 units/call).
  - Placeholder resolution (`uploads_playlist_id IS NULL` or `display_name LIKE 'Pending Resolve%'` or `handle LIKE 'Pending Resolve%'`) executes automatically via `channels.list?part=snippet,contentDetails&id=...` when an inactive placeholder creator (`creator-5`, `creator-6`) is later activated.
- **Alternatives Considered**:
  - *YouTube `search.list`*: Rejected due to 100-unit cost per page and imprecise ordering compared to canonical `UU...` uploads playlists (`contentDetails.relatedPlaylists.uploads`).
  - *YouTube Atom/RSS feeds*: Rejected because of the 15-item ceiling and missing `contentDetails.duration` field required for `duration_seconds <= 180` Shorts exclusion.

---

## 3. Two-Tier Apify Transcript Waterfall & Error Classification

- **Decision**: Implement `/pipeline/providers/apify_transcripts.py` using synchronous dataset execution (`run-sync-get-dataset-items`) authenticated strictly via `Authorization: Bearer $APIFY_TOKEN` header (supporting `APIFY_TOKEN` with fallback to `APIFY_API_TOKEN`, never appending `?token=` to URLs):
  - **Tier 1 (Primary)**: `POST https://api.apify.com/v2/acts/seemuapps~youtube-transcript-scraper/run-sync-get-dataset-items` in strict chunks of **at most 10 URLs** (`{"videoUrls": [...], "languages": ["en"], "preferManualCaptions": true, "proxyMode": "auto"}`).
  - **Tier 2 (Transient-Only Fallback)**: `POST https://api.apify.com/v2/acts/supreme_coder~youtube-transcript-scraper/run-sync-get-dataset-items` in batches of **up to 25 URLs** (`{"urls": [{"url": "..."}], "outputFormat": "json"}`).
- **Rationale**:
  - Apify's Free plan provides `$5/month` in recurring free platform usage (`$0/month` cost). Batching Tier 1 in 10-URL chunks respects `seemuapps` memory/timeout limits on `run-sync-get-dataset-items` (300s sync window) while preferring manual English captions (`preferManualCaptions: true`).
  - Strict separation of **permanent** vs. **transient** failures prevents burning Tier 2 fallback compute on videos that simply do not have English captions:
    - *Permanent (`no_transcript` — NEVER sent to Tier 2)*: Explicit actor error/status indicating captions are disabled/unavailable, or `availableLanguages` list present without any `"en"` / `"en-*"` language code.
    - *Transient (Routed to Tier 2)*: Apify HTTP `408`/`429`/`5xx`, `requests.Timeout` / `ConnectionError`, actor proxy/bot-check/network error payload, or **dropped URLs** (a requested URL absent from Tier 1's returned dataset items).
  - Sending `Authorization: Bearer <token>` in request headers guarantees secrets never leak into URL strings, exception messages, or proxy access logs.
  - Both providers normalize into an identical Pydantic model (`NormalizedTranscript` with `segments: list[NormalizedTranscriptSegment]`) before persistence in `public.video_transcripts`.
- **Alternatives Considered**:
  - *Single-tier scraper with blind retries*: Rejected because IP/proxy hiccups or dropped batch items in a single actor leave recoverable videos stranded, while retrying permanent no-caption videos wastes free-tier compute.
  - *`apify-client` Python SDK*: Rejected per technical plan constraints and Principle I dependency minimalism.

---

## 4. Supabase PostgREST Explicit Projections, Upsert Semantics & Private Transcript RLS

- **Decision**:
  - Create sequential migration `supabase/migrations/<timestamp>_youtube_ingestion_pipeline.sql` (generated via `npx supabase migration new youtube_ingestion_pipeline`) defining `public.creators`, `public.creator_videos`, `public.video_transcripts`, `public.pipeline_runs`, and `public.guideline_diffs` with RLS enabled on all tables and FK/status indexes.
  - Enforce explicit `?select=col1,col2,...` projections on **every** PostgREST `GET`, `POST`, and `PATCH` call (never `SELECT *`, and never bare `Prefer: return=representation` without an explicit `select` list).
  - Isolate `public.video_transcripts` strictly to `service_role` (`ENABLE ROW LEVEL SECURITY`, zero `anon`/`authenticated` policies, and `REVOKE ALL ON TABLE public.video_transcripts FROM PUBLIC, anon, authenticated`).
  - Preserve existing processed video states on discovery conflict: discovery inserts new `creator_videos` rows with `Prefer: resolution=ignore-duplicates` on `external_video_id` (or conditional update of mutable metadata only when status is still `discovered`), ensuring `pending`, `approved`, `rejected`, `skipped_short`, `skipped_irrelevant`, and `no_transcript` rows are never reset.
- **Rationale**:
  - PostgREST defaults `return=representation` to `SELECT *` unless `?select=` is specified; passing explicit column projections on every call enforces Constitution Principle IV egress guardrails.
  - Database-enforced `REVOKE` + RLS with zero public/authenticated policies on `public.video_transcripts` guarantees raw transcript `segments` JSONB cannot be queried through the Supabase Data API by `anon` or signed-in users (`FR-002`, Principle II).
- **Alternatives Considered**:
  - *Storing raw transcript JSONB as a column on `public.creator_videos`*: Rejected because column-level privilege revocation breaks standard client ORM/PostgREST ergonomics and increases accidental leakage risk; table-level isolation in `public.video_transcripts` is cleaner and defense-in-depth safe.

---

## 5. Gemini `v1beta` REST Structured Output, Rate Pacing & `/admin/review` HITL Bridge

- **Decision**:
  - Call `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent` via `requests` using header `x-goog-api-key: $GEMINI_API_KEY` and `generationConfig: {"responseMimeType": "application/json", "responseJsonSchema": <Pydantic JSON Schema>, "temperature": 0.1}`.
  - Extend the structured Pydantic extraction schema with `is_actionable_training_advice: bool` and `references_visual_context: bool` while preserving the existing 19 canonical variable slugs (`CANONICAL_19_GUIDELINE_SLUGS`), `ResearchAnchor` normalization, and high-precision `ProposedGuidelineDiff` rules from `pipeline/src/extraction/gemini_extractor.py`.
  - Enforce **6–8 second random jittered pacing** between Gemini calls (`time.sleep(random.uniform(6.0, 8.0))`), exponential backoff on transient HTTP `429`/`503` (up to 3 attempts), and **clean early exit** (`exit 0` after persisting `pipeline_runs` and posting Discord telemetry) if daily Gemini free-tier quota (`RESOURCE_EXHAUSTED` per-day limit) is reached.
  - When `is_actionable_training_advice == true`, update `creator_videos.status = 'pending'`, insert proposed diffs into `public.guideline_diffs`, and sync the non-verbatim extracted record + 768-dim `gemini-embedding-001` vector into `public.studies` (`publication_status = 'pending'`) and `public.consensus_drift_alerts` (`status = 'pending'`) so the existing `/admin/review` UI (`web/src/lib/queries/admin.ts`) immediately surfaces reviewable videos and diffs without mutating `public.guidelines` or touching `/web` routes.
- **Rationale**:
  - `gemini-3.5-flash-lite` natively supports `generationConfig.responseJsonSchema` over REST, eliminating the `google-genai` SDK without losing schema-constrained output guarantees.
  - 6–8s pacing caps throughput at ~7.5–10 RPM, staying comfortably beneath Gemini Free Tier 15 RPM limits during `--max-videos 100` runs (~12–15 minutes total runtime, well inside GitHub Actions' 60-minute job timeout).
  - Bridging actionable `pending` items to `studies` + `consensus_drift_alerts` alongside `guideline_diffs` satisfies `FR-009` and User Story 3 (`/admin/review` visibility) with zero frontend churn.
- **Alternatives Considered**:
  - *Rewriting `/web/src/app/admin/review` to read new tables directly*: Rejected for this feature because keeping `/web` untouched avoids UI regressions and adheres to strict backend/pipeline task scoping while preserving existing HITL review workflows.

---

## 6. Cloud Orchestration, Concurrency Locking & Step 7 Multi-Creator Rollout

- **Decision**:
  - Configure `/.github/workflows/ingest-youtube.yml` with `schedule: [{ cron: "0 10 * * *" }]`, `workflow_dispatch` inputs (`mode`: `incremental|backfill`, `max_videos`: default `'100'`, optional `creator`), and top-level `concurrency: { group: youtube-ingestion-pipeline, cancel-in-progress: false }`.
  - Retire/disable the legacy `0 6 * * *` cron in `.github/workflows/daily-ingestion.yml` (keeping manual dispatch or removing its schedule trigger) so legacy Supadata/RSS runs do not collide with the new pipeline.
  - Provide both a `--activate-all` CLI flag on `pipeline/discover_youtube.py` and an idempotent SQL snippet documented in `README.md` to enable all 6 seeded creators (`UPDATE public.creators SET is_active = true, updated_at = now() WHERE is_active = false;`) for Step 7 rollout after the 10-video `hypertrophy-academy` smoke test passes.
- **Rationale**:
  - `cancel-in-progress: false` queues at most one pending run without aborting an in-flight batch mid-extraction, preventing partial/orphaned runs while guaranteeing non-overlapping execution (`FR-011`).
  - Documenting both `--activate-all` and the SQL rollout snippet gives operators a one-command path from single-creator smoke testing (`hypertrophy-academy`) to full 6-creator production operation.
- **Alternatives Considered**:
  - *`cancel-in-progress: true`*: Rejected because cancelling an active ingestion run mid-flight skips `pipeline_runs` finalization and Discord summary delivery.

---

## 7. Constitution Reconciliation Assessment

- **Decision**: Document two narrow wording reconciliations in `plan.md` (`Constitution Check` & `Complexity Tracking`) for follow-up via `/speckit-constitution` (minor amendment `v2.1.0 -> v2.2.0`) while upholding every non-negotiable financial, architectural, security, and HITL guardrail:
  1. **Discovery & Caption Provider Transport (Principle II & Stack Table)**: Update references from "YouTube RSS `UULF` feeds + Supadata Free tier (`< 100` credits/month)" to "YouTube Data API v3 (`channels`/`playlistItems`/`videos`) + Two-Tier Apify Free-Tier Transcript Waterfall (`seemuapps` 10-URL primary + `supreme_coder` 25-URL transient fallback)". Recurring cost remains `$0/month`, dependencies remain pure HTTP (`requests`) + Pydantic (removing 4 third-party Python packages), and no paid/per-minute AI speech-to-text is used.
  2. **Internal Service-Role Transcript Isolation (Principle II)**: Clarify that internal pipeline storage of normalized caption segments in `public.video_transcripts` (RLS enabled, `REVOKE ALL` from `anon`/`authenticated`, service-role only) satisfies the "Zero Public Raw Transcripts" mandate because raw transcripts remain strictly internal to `/pipeline` and inaccessible to public pages, `/api/ai-search`, and client queries.
- **Rationale**: Surfaces the exact reconciliation anticipated in `spec.md` (*Constitution Alignment Note*) transparently before implementation.
