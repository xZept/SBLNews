# Tasks: Open Ask AI, Starter Chips & Timestamps (`021`)

- [x] T001 Create and apply SQL migration `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql` (`anon_ai_rate_limits`, `ai_request_telemetry`, server-only cache read & anon quota/burst RPCs).
- [x] T002 [P] Implement `web/src/lib/ai-search/anon-rate-limit.ts`, `web/src/lib/ai-search/starter-chips.ts`, `web/src/lib/ai-search/timestamps.ts`, and update `web/src/lib/ai-search/config.ts`, `web/src/lib/ai-search/quota-and-cache.ts`, `web/.env.example`.
- [x] T003 Update `web/src/app/api/ai-search/route.ts` for open cached answers, burst guard, 3/24h hashed-IP uncached quota, failure refund, and sanitized telemetry logging.
- [x] T004 Update `web/src/components/feed/filter-bar.tsx`, `web/src/components/search/ai-search-workspace.tsx`, `web/src/components/search/ask-ai-oauth-prompt.tsx`, and `web/src/app/search/page.tsx`.
- [x] T005 Update `web/src/lib/queries/projections.ts`, `web/src/lib/queries/studies.ts`, `web/src/lib/ai-search/context-builder.ts`, `web/src/components/search/ai-synthesis-panel.tsx`, `web/src/components/study/video-embed-player.tsx`, `web/src/components/study/metadata-breakdown.tsx`, and `web/src/lib/ingestion/manual-youtube-ingest.ts`.
- [x] T006 [P] Create idempotent cache warmer `web/scripts/warm_ai_cache.ts`.
- [x] T007 [P] Update `pipeline/ingest_apify.py`, `pipeline/src/models.py`, and `pipeline/src/extraction/gemini_extractor.py` with optional `start_seconds` extraction and duration clamping.
- [x] T008 Update `web/tests/ai-search.test.ts` and add `web/tests/anon-ai-quota.test.ts`, `web/tests/timestamps.test.ts`, and `pipeline/tests/test_timestamps.py`.
- [x] T009 Run verification gate (`tsc`, `eslint`, `vitest`, `next build`, `pytest`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 2.
