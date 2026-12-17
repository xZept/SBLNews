# Tasks: Creator-Video-Driven Guideline Updates

**Feature Branch**: `013-creator-video-guidelines`  
**Input**: Design documents from `specs/013-creator-video-guidelines/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Organization**: Tasks are grouped by user story (US1–US5) to enable independent implementation and testing. All `/web` UI/route changes include Playwright MCP verification per Constitution Principle VI.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps to user story (`[US1]`..`[US5]`). Setup, Foundational, and Polish phases omit story labels.

---

## Phase 1: Setup (Shared Infrastructure & Environment)

- [X] T001 Update versioned environment variable templates (`pipeline/.env.example`, `web/.env.example`) and setup docs for `SUPADATA_API_KEY`, `SUPADATA_MONTHLY_CREDIT_CAP=95`, and `DISCORD_WEBHOOK_URL` (removing `PUBMED_EMAIL`, `NCBI_API_KEY`, `OPENALEX_MAILTO` from required runtime config; local `.env` / `.env.local` populated by developer per `quickstart.md`)
- [X] T002 [P] Update `pipeline/src/config.py` to load `SUPADATA_API_KEY`, `SUPADATA_MONTHLY_CREDIT_CAP` (default `95`, hard ceiling `99`), and optional `DISCORD_WEBHOOK_URL` while retiring PubMed/OpenAlex config fields

---

## Phase 2: Foundational (Blocking Database & Shared Schema Prerequisites)

**Purpose**: Sequential SQL migration `0015_creator_video_guidelines_pivot.sql` and shared TypeScript/Python domain types that ALL user stories depend on.

- [X] T003 Author `supabase/migrations/0015_creator_video_guidelines_pivot.sql` to:
  - Execute `TRUNCATE TABLE public.ai_search_cache; DELETE FROM public.studies;` and `DROP TABLE IF EXISTS public.secondary_commentaries CASCADE;`
  - Replace `public.guideline_hub_type` with `'Program Design & Volume' | 'Execution, Selection & Intensity' | 'Recovery, Nutrition & Progress'` and add `public.video_ingestion_source_type` (`'scheduled_rss' | 'manual_admin'`) and `public.video_ingestion_status_type` (`'reserved' | 'processed' | 'skipped_no_captions' | 'deferred_quota_cap' | 'failed_transient'`)
  - Create `public.curated_channels` (`channel_id ~ '^UC[A-Za-z0-9_-]{22}$'`, generated `uulf_playlist_id`, generated `channel_url`, `is_active`, `consecutive_failures >= 0`, RLS enabled) and seed the 6 Phase 1 channel IDs (`UCSoSg7Zhjsjl1-Vo7coevDA`, `UCZMLNVZW6RVGzyYOfos4TYg`, `UCPGKTqWgO_XtDOL1ECRRmKg`, `UC2vtoPWPQ9monjgRl_yZR5w`, `UCnZH_HMJwxseGWN1qyG4Y1g`, `UCGlWEW-B0qyCGaq0FUgWLEw`)
  - Evolve `public.studies` in-place: drop `abstract_text`, `doi`, `pubmed_id`, `openalex_id`, `journal`, `study_design`, `population`, `is_human`, `is_acute_emg_only`, `sample_size_n`, `duration_weeks`, `primary_outcome`, `inspection_depth`, `quality_score`, `studies_canonical_id_check`; add `youtube_video_id` (`UNIQUE NOT NULL`, `~ '^[A-Za-z0-9_-]{11}$'`), `channel_id` (FK to `curated_channels` `ON DELETE SET NULL`), `creator_name`, `channel_url`, `video_embed_url`, `duration_seconds` (`>= 120` when non-null), `primary_hub`, `matched_guideline_slugs` (`text[]`), `extracted_claims` (`jsonb`), `research_anchors` (`jsonb`), generated `has_research_anchor`, `cites_meta_analysis`, `cites_human_rct`, `ingestion_source`, `claims_search_text`, and updated `search_tsv` + HNSW/GIN/FK indexes
  - Expand `public.guidelines` with `research_anchors` (`jsonb`) and seed all 19 canonical training variables (`display_order` `1..19`) across the 3 hubs
  - Extend `public.consensus_drift_alerts` with `drift_type` (`'update_proposal' | 'conflict_detected'`), `supporting_claims` (`jsonb`), `proposed_consensus_summary`, `proposed_practical_prescription`, `proposed_evidence_grade`, plus FK indexes on `trigger_study_id` and `reviewer_id`
  - Create `public.video_ingestion_ledger` (`credits_charged IN (0, 1)`, zero transcript columns, RLS admin-only `SELECT`) and `SECURITY DEFINER` (`SET search_path = ''`, `service_role`-only) RPCs `reserve_supadata_credit` and `finalize_supadata_credit`
  - Update `public.search_studies_hybrid` RPC to filter on `filter_hub`, `filter_guideline_slug`, `filter_channel_id`, `filter_research_anchored_only`, `filter_trained_only` and return egress-safe creator-video summary columns
- [X] T004 [P] Update TypeScript domain types and egress-safe column projections (`STUDY_SUMMARY_COLUMNS`, `AI_CITATION_STUDY_COLUMNS`, `GuidelineHubType`, `CreatorVideoSummary`, `CreatorVideoDetail`, `ResearchAnchor`, `ConsensusDriftAlert`, `VideoIngestionLedgerItem`) in `web/src/lib/queries/projections.ts`
- [X] T005 [P] Update Pydantic domain models (`RawCreatorVideoRecord`, `CreatorVideoExtractionSchema`, `ExtractedClaim`, `ProposedGuidelineDiff`, `ResearchAnchor`, `CANONICAL_19_GUIDELINE_SLUGS`) in `pipeline/src/models.py`

**Checkpoint**: Migration `0015` and shared `/web` + `/pipeline` types ready; all user stories can now proceed.

---

## Phase 3: User Story 1 — Curated Creator Video Feed & Attribution-First Discovery (Priority: P1) 🎯 MVP

**Goal**: Scheduled ingestion polls the 6 curated YouTube channels via `UULF` long-form RSS, fetches native-only captions (`mode=native`, `< 100` credits/month), extracts non-verbatim takeaways/claims/anchors, and surfaces attribution-first creator video cards on `/` and official `youtube-nocookie.com` embeds on `/study/[id]` with zero raw transcripts.

**Independent Test**: Run `python -m src.cli ingest --dry-run` and `pytest` in `/pipeline`, then verify `/` and `/study/[id]` render creator video cards, official embeds, attribution, structured claims, optional research anchors, and zero raw transcripts in Playwright MCP.

- [X] T006 [P] [US1] Implement curated YouTube `UULF` long-form RSS fetcher with bounded exponential backoff (`3` attempts, `1.5s/3s/6s`, `10s` timeout), per-channel fault isolation, and `/shorts/` exclusion in `pipeline/src/fetchers/youtube_rss.py`
- [X] T007 [P] [US1] Implement native-only Supadata HTTP transcript client (`GET https://api.supadata.ai/v1/transcript?...&mode=native&text=true`, immutable `mode=native`, ephemeral in-memory return) in `pipeline/src/fetchers/supadata_transcripts.py`
- [X] T008 [P] [US1] Implement `youtube_video_id` and recent `skipped_no_captions` deduplication in `pipeline/src/deduplication.py`
- [X] T009 [US1] Implement `CreatorVideoExtractionSchema` Gemini extractor (`gemini-3.5-flash-lite`, `temperature=0.1`) with 19-variable slug filtering and `research_anchors` DOI/PubMed normalization in `pipeline/src/extraction/gemini_extractor.py`
- [X] T010 [P] [US1] Update `768`-dim `gemini-embedding-001` input builder (`title + creator_name + summary_takeaway + claims_search_text`, zero raw transcript) in `pipeline/src/extraction/embeddings.py`
- [X] T011 [US1] Update `SupabaseStore` in `pipeline/src/storage/supabase_store.py` to sync `curated_channels`, call `reserve_supadata_credit` / `finalize_supadata_credit`, and upsert creator videos into `public.studies` without touching `public.guidelines`
- [X] T012 [US1] Update `pipeline/src/cli.py` `ingest` command to orchestrate `youtube_rss` -> `deduplication` -> `supadata_transcripts` -> `gemini_extractor` -> `embeddings` -> `supabase_store`
- [X] T013 [P] [US1] Add/update unit tests for `UULF` RSS & retry isolation (`pipeline/tests/test_youtube_rss_fetcher.py`), `mode=native` & `< 100` credit cap (`pipeline/tests/test_supadata_transcripts.py`), creator-video schema & zero-transcript guards (`pipeline/tests/test_models.py`), and `youtube_video_id`/caption-skip deduplication (`pipeline/tests/test_deduplication.py`)
- [X] T014 [P] [US1] Update feed, detail, and badge query helpers in `web/src/lib/queries/studies.ts` and `web/src/lib/queries/study-badges.ts` for creator-video projections (`primary_hub`, `research_anchors`, `cites_meta_analysis`, `cites_human_rct`, `is_trained_population`)
- [X] T015 [P] [US1] Create `VideoEmbedPlayer` (`youtube-nocookie.com/embed/{youtube_video_id}?rel=0`) in `web/src/components/study/video-embed-player.tsx`
- [X] T016 [US1] Update `StudyCard` (`web/src/components/feed/study-card.tsx`), `FilterBar` (`web/src/components/feed/filter-bar.tsx`), and `FeedClient` (`web/src/components/feed/feed-client.tsx`) for creator attribution, Training Hub / variable badges, and direct YouTube links
- [X] T017 [US1] Update `web/src/app/page.tsx` (preserving ISR `revalidate = 3600`) and `web/src/app/study/[id]/page.tsx` + `web/src/components/study/metadata-breakdown.tsx` to render `VideoEmbedPlayer`, structured `extracted_claims`, optional `research_anchors`, and preserved `DiscussionThread`
- [X] T018 [P] [US1] Update community, sharing, and profile queries/UI (`web/src/lib/queries/profile.ts`, `web/src/lib/queries/social.ts`, `web/src/lib/share-links.ts`, `web/src/components/social/`, `web/src/components/ui/study-search-selector.tsx`, `web/src/app/profile/page.tsx`, `web/src/app/profile/[id]/page.tsx`) to project `creator_name`, `primary_hub`, and `published_at` instead of dropped academic columns (`journal`, `study_design`, `quality_score`)

**Checkpoint**: User Story 1 complete — `/` and `/study/[id]` serve curated creator videos with attribution-first embeds, preserved community/social/profile cards, and zero raw transcripts.

---

## Phase 4: User Story 2 — Expanded 19-Variable Living Guidelines & HITL Diff Review (Priority: P1)

**Goal**: `/guidelines` renders all 19 canonical training variables across 3 hubs, `/pipeline` queues high-precision `Consensus Drift` diffs (`<= 20%` false-positive rate) without mutating live guidelines, and `/admin/review` lets admins inspect, edit, approve, or dismiss diffs.

**Independent Test**: Ingest a creator video with claims updating a canonical variable, verify a pending `Consensus Drift` alert appears in `/admin/review` while `/guidelines` is unchanged, then approve/dismiss in `/admin/review` and verify `/guidelines` updates only on approval.

- [X] T019 [US2] Update `SupabaseStore` in `pipeline/src/storage/supabase_store.py` to fetch the 19-variable baseline (`slug`, `practical_prescription`, `consensus_summary`) for `gemini_extractor.py` and insert `proposed_guideline_diffs` into `public.consensus_drift_alerts` (`status = 'pending'`)
- [X] T020 [P] [US2] Update `pipeline/tests/test_drift_alerts.py` to verify `SupabaseStore` never mutates `public.guidelines` and separates `matched_guideline_slugs` from `proposed_guideline_diffs`
- [X] T021 [P] [US2] Update `web/src/lib/queries/guidelines.ts` and `web/src/lib/queries/admin.ts` for the 3 new hubs, 19 canonical variables, `research_anchors`, and `ConsensusDriftAlert` proposed diff fields
- [X] T022 [US2] Update `HubGrid` (`web/src/components/guidelines/hub-grid.tsx`), `VariableDirectory` (`web/src/components/guidelines/variable-directory.tsx`), and `web/src/app/guidelines/page.tsx` to display all 3 hubs and 19 canonical variables with pixel emblem tiles, grades, attributed creator-video & research anchors, and changelog
- [X] T023 [US2] Update `web/src/lib/validations/moderation.ts` (update `CreateGuidelineVariableSchema`/`UpdateGuidelineVariableSchema` hub enum to the 3 new hubs, support optional `researchAnchors` in `ModerateStudySchema`/`ResolveConsensusDriftSchema`, remove `AddSecondaryCommentarySchema`), `web/src/lib/actions/moderation.ts` (`resolveConsensusDriftAction` + `moderateStudyAction` with optional `research_anchors`, removing `addSecondaryCommentaryAction`), and `web/src/components/admin/consensus-drift-card.tsx` to pre-populate proposed diffs and atomically update `public.guidelines` only on explicit admin approval

**Checkpoint**: User Story 2 complete — 19-variable Living Evidence Matrix and HITL diff review operate end-to-end.

---

## Phase 5: User Story 3 — Creator-Video-Grounded Search & AI Synthesis (Priority: P2)

**Goal**: Public hybrid search (`/search` & `/`) filters creator videos by Hub, Variable, Channel, and `Research Anchored`, while authenticated `/api/ai-search` synthesizes answers grounded strictly in the top 3–5 creator videos (`< 2,000` tokens, zero raw transcripts).

**Independent Test**: Run public filter/keyword/semantic queries on `/search`, invoke `/api/ai-search` with valid auth, and verify `vitest` tests pass for query normalization, `< 2,000`-token truncation, `401`/quota/cache-hit rules, and 3-tier failover.

- [X] T024 [P] [US3] Update `web/src/lib/validations/search.ts` and `web/src/lib/validations/ai-search.ts` for `hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, and `trainedOnly` filters
- [X] T025 [P] [US3] Update `web/src/lib/ai-search/cache-key.ts` and `web/src/lib/ai-search/context-builder.ts` to format creator-video claims/takeaways/anchors strictly `< 2,000` tokens with zero raw transcripts
- [X] T026 [US3] Update `web/src/app/api/ai-search/route.ts` and `web/src/app/search/page.tsx` to query `search_studies_hybrid` over creator videos and return `[S1]`..`[S5]` creator-video citations (with no-match refund & zero fabricated advice)
- [X] T027 [P] [US3] Update Vitest unit tests in `web/tests/` for creator-video `normalizeAiQueryKey`, `< 2,000`-token `buildAiStudyContext`, and `/api/ai-search` `401`/quota/failover contracts

**Checkpoint**: User Story 3 complete — public search and authenticated AI synthesis are 100% grounded in indexed creator videos.

---

## Phase 6: User Story 4 — Manual Creator Video URL Submission & Review Alerts (Priority: P2)

**Goal**: Admins can submit ad-hoc YouTube URLs inside `/admin/review` (with instant missing-caption feedback and `/shorts/` rejection), view monthly caption credit usage, and receive Discord webhook notifications when reviewable items are queued.

**Independent Test**: Submit a valid captioned YouTube URL and an uncaptioned YouTube URL via `/admin/review`, verify `PendingStudiesTable` and `ConsensusDriftCard` update, and verify Discord webhook dispatch.

- [X] T028 [P] [US4] Implement non-fatal Discord webhook notifier (`POST $DISCORD_WEBHOOK_URL`, `5s` timeout, single retry) in `pipeline/src/notifications/discord.py` and wire it into `pipeline/src/cli.py` (`ingest` and `ingest-url` subcommands)
- [X] T029 [P] [US4] Implement native-`fetch` single-URL ingestion helper (YouTube oEmbed + `reserve_supadata_credit` + Supadata `mode=native` + Gemini extraction/embedding + Discord alert) in `web/src/lib/ingestion/manual-youtube-ingest.ts`
- [X] T030 [US4] Add `SubmitCreatorVideoUrlSchema` (`web/src/lib/validations/moderation.ts`) and `submitCreatorVideoUrlAction` (`web/src/lib/actions/moderation.ts`) with `assertAdmin()`, `/shorts/` rejection, and `NO_NATIVE_CAPTIONS` / `QUOTA_DEFERRED` handling
- [X] T031 [US4] Create `ManualVideoSubmissionForm` (`web/src/components/admin/manual-video-submission-form.tsx`), update `PendingStudiesTable` (`web/src/components/admin/pending-studies-table.tsx`), and wire both + monthly credit meter into `web/src/app/admin/review/page.tsx`

**Checkpoint**: User Story 4 complete — manual URL submission and Discord review alerts are operational.

---

## Phase 7: User Story 5 — Retiring Academic Literature Primary Ingestion (Priority: P3)

**Goal**: Remove legacy PubMed, OpenAlex, and journal RSS fetchers, update GitHub Actions cron and `/methodology` transparency docs, and remove retired `secondary-commentary-*` components.

**Independent Test**: Verify `daily-ingestion.yml` and `pipeline/src/cli.py` make zero requests to PubMed/OpenAlex/journal RSS, and `/methodology` accurately documents the creator-video pipeline.

- [X] T032 [P] [US5] Remove legacy academic fetchers, scoring module, and stale tests (`pipeline/src/fetchers/pubmed.py`, `pipeline/src/fetchers/openalex.py`, `pipeline/src/fetchers/rss.py`, `pipeline/src/scoring.py`, `pipeline/tests/test_pubmed_fetcher.py`, `pipeline/tests/test_scoring.py`, `pipeline/tests/test_historical_lookback.py`) plus retired commentary UI (`web/src/components/admin/secondary-commentary-form.tsx`, `web/src/components/study/secondary-commentary-list.tsx`)
- [X] T033 [P] [US5] Update `.github/workflows/daily-ingestion.yml` to pass `SUPADATA_API_KEY`, `SUPADATA_MONTHLY_CREDIT_CAP`, and `DISCORD_WEBHOOK_URL` and invoke `python -m src.cli ingest`
- [X] T034 [P] [US5] Update `web/src/app/methodology/page.tsx` (`PILLAR 01–05`) to document the 6-channel curated allowlist, native-only Supadata captions, zero public raw transcripts, deterministic hybrid retrieval, and HITL 19-variable governance

**Checkpoint**: User Story 5 complete — legacy academic primary ingestion is fully retired.

---

## Phase 8: Polish, Static Gates & Playwright MCP Browser Verification

- [X] T035 Run `/pipeline` verification (`cd pipeline; pytest -v; python -m src.cli ingest --dry-run`) and `/web` static/unit gates (`cd web; npm run typecheck; npm run lint; npm test`)
- [X] T036 Execute Playwright MCP live-browser verification (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across `/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, and `/profile/[id]` in both Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes per `specs/013-creator-video-guidelines/quickstart.md`

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** -> **Phase 2 (Foundational)**: Must complete first (`0015_creator_video_guidelines_pivot.sql` and shared types block all stories).
- **Phase 3 (US1)** & **Phase 4 (US2)**: Both P1; US1 establishes creator-video ingestion & `/study/[id]`, US2 adds 19-variable `/guidelines` & HITL diff review.
- **Phase 5 (US3)** & **Phase 6 (US4)**: Both P2; depend on Phase 2/3 schemas and can run in parallel.
- **Phase 7 (US5)**: P3 cleanup; runs after US1–US4 are wired.
- **Phase 8 (Polish)**: Final verification gate across `/pipeline`, `/web`, and Playwright MCP.

## Implementation Strategy

- **MVP First**: Complete Phases 1–3 (`Setup` + `0015` migration + `US1`) to deliver the curated creator video feed (`/`) and attribution-first detail pages (`/study/[id]`), then layer `US2` (19-variable `/guidelines` & HITL diffs), `US3` (search & AI synthesis), `US4` (manual URL submission & Discord alerts), and `US5` (legacy cleanup).


---

## Phase 9: Convergence

- [X] T037 [CRITICAL] Remove the smooth CSS gradient overlay (`bg-gradient-to-b`) on the `/` hero bottom edge in `web/src/app/page.tsx` and use a solid/pixel-stepped transition into `#070A12` per Constitution III (contradicts)
- [X] T038 Preserve `credits_charged=transcript_res.credits_charged` when finalizing `failed_transient` in `pipeline/src/cli.py` after Supadata has already returned `200 OK` so monthly caption credit tracking never undercounts spent credits per SC-002 / data-model.md (contradicts)
- [X] T039 Add Vitest unit tests in `web/tests/` covering `ingestManualCreatorVideoUrl` (`web/src/lib/ingestion/manual-youtube-ingest.ts`) and `submitCreatorVideoUrlAction` (`web/src/lib/actions/moderation.ts`) for immutable `mode=native`, `NO_NATIVE_CAPTIONS`, `QUOTA_DEFERRED`, duplicate short-circuit, zero raw-transcript persistence, and `assertAdmin()` RBAC guards per Constitution VI / plan.md (missing)
- [X] T040 Return matched/proposed canonical guideline slugs from `_process_video_with_credit_ledger` in `pipeline/src/cli.py` and pass them into `send_discord_review_alert` for both `ingest` and `ingest-url` per contracts/pipeline-cli-and-upstream.md §2.3 (partial)
- [X] T041 Forward `hub`, `guidelineSlug`, `channelId`, and `researchAnchoredOnly` props to `AskAiOAuthPrompt` in `web/src/components/feed/filter-bar.tsx` so logged-out `/` filters survive OAuth sign-in per US3 / T016 (partial)
- [X] T042 Change the Monthly Caption Credit Meter progress bar fill in `web/src/app/admin/review/page.tsx` from `bg-accent-ink` to `bg-accent` (`#38BDF8`) so the bar has high contrast in Default Deep-Void Dark Theme per Constitution III / T031 (partial)
- [X] T043 Add pipeline unit tests in `pipeline/tests/test_drift_alerts.py` (non-empty `matched_guideline_slugs` with empty `proposed_guideline_diffs=[]` inserts zero drift alerts) and `pipeline/tests/test_models.py` (`build_embedding_input` excludes raw transcripts) per T020 / T013 / Constitution VI (partial)
- [X] T044 Clean up minor creator-video copy and UI polish: update `web/src/app/methodology/page.tsx` (`public.studies` creator-video grounding accuracy), replace legacy `"literature"` wording in `web/src/app/api/ai-search/route.ts` and `web/src/lib/ai-search/failover-client.ts`, apply standard arcade press state (`active:translate-x-[2px] active:translate-y-[2px] active:shadow-none duration-75`) to `web/src/components/study/video-embed-player.tsx`, and update stale legacy scoring descriptions in `pipeline/pyproject.toml` and `.github/workflows/ci-verify.yml` per T034 / US5 / Constitution III (partial)
- [X] T045 Re-run `/pipeline` `pytest`, `/web` `typecheck`/`lint`/`vitest`, and Playwright MCP live-browser verification (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) across `/`, `/study/[id]`, `/methodology`, and `/admin/review` in both Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) themes to verify Convergence UI fixes per Constitution VI (partial)
