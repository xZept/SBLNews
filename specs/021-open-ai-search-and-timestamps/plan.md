# Implementation Plan & Tasks: Open Ask AI, Starter Chips & Timestamps (`021`)

**Branch**: `feat/prelaunch-yoonet-upgrade` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Constitution Check
- **Principle I & IV**: PASS — Zero Redis, zero raw IP persistence, `service_role`-only cache reads & hashed-IP rolling-window RPCs, `< 2,000`-token context, 3-tier failover preserved.
- **Principle II**: PASS — Optional `start_seconds` clamped to `0 <= t <= duration_seconds`; zero raw transcript exposure in SSE or public tables.
- **Principle III**: PASS — Neo-Brutalist starter chips and timestamp pills using crisp `< 2 KB` pixel SVGs.
- **Principle V & VI**: PASS — Uses existing `/`, `/search`, `/study/[id]`, `/api/ai-search`; covered by Vitest + pytest.

## Data Model (Migration 2: `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql`)
1. `public.anon_ai_rate_limits (ip_hash char(64) PRIMARY KEY, window_started_at timestamptz, uncached_count int, burst_window_started_at timestamptz, burst_count int, updated_at timestamptz)` — RLS enabled, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role`.
2. `public.ai_request_telemetry (id uuid PRIMARY KEY, endpoint text CHECK (endpoint IN ('ai_search', 'routine_checkup')), cache_hit boolean, latency_ms int CHECK (latency_ms >= 0), tier_used text NULL CHECK (tier_used IS NULL OR tier_used IN ('groq', 'openrouter', 'gemini')), created_at timestamptz)` — RLS enabled, `service_role` only.
3. `service_role`-only `SECURITY DEFINER` RPCs:
   - `public.get_cached_ai_synthesis_server(p_cache_key text)`
   - `public.check_anon_ai_burst_limit(p_ip_hash text, p_max_per_min int DEFAULT 15)`
   - `public.get_anon_ai_quota_status(p_ip_hash text, p_limit int DEFAULT 3, p_window_hours int DEFAULT 24)`
   - `public.check_and_increment_anon_ai_quota(p_ip_hash text, p_limit int DEFAULT 3, p_window_hours int DEFAULT 24)`
   - `public.refund_anon_ai_quota(p_ip_hash text, p_limit int DEFAULT 3, p_window_hours int DEFAULT 24)`

## Task Checklist
- [ ] T001 Create and apply SQL migration `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql`.
- [ ] T002 [P] Create `web/src/lib/ai-search/anon-rate-limit.ts`, `web/src/lib/ai-search/starter-chips.ts`, and `web/src/lib/ai-search/timestamps.ts`; update `web/src/lib/ai-search/config.ts`, `web/src/lib/ai-search/quota-and-cache.ts`, and `web/.env.example`.
- [ ] T003 Update `web/src/app/api/ai-search/route.ts` for open cached answers + burst guard + 3/24h hashed-IP uncached quota + automatic refund + sanitized telemetry logging.
- [ ] T004 Update `web/src/components/feed/filter-bar.tsx`, `web/src/components/search/ai-search-workspace.tsx`, `web/src/components/search/ask-ai-oauth-prompt.tsx`, and `web/src/app/search/page.tsx` (starter chips, open anonymous Ask AI flow, non-blocking sign-in CTA at quota cap).
- [ ] T005 Update `web/src/lib/queries/projections.ts`, `web/src/lib/queries/studies.ts`, `web/src/lib/ai-search/context-builder.ts`, `web/src/components/search/ai-synthesis-panel.tsx`, `web/src/components/study/video-embed-player.tsx`, `web/src/components/study/metadata-breakdown.tsx`, and `web/src/lib/ingestion/manual-youtube-ingest.ts` for validated `start_seconds` timestamp jumps.
- [ ] T006 [P] Create idempotent cache-warming CLI `web/scripts/warm_ai_cache.ts`.
- [ ] T007 [P] Update `pipeline/ingest_apify.py`, `pipeline/src/models.py`, and `pipeline/src/extraction/gemini_extractor.py` for timestamped transcript formatting and optional clamped `start_seconds` on `ExtractedClaim`.
- [ ] T008 Update `web/tests/ai-search.test.ts` and add `web/tests/anon-ai-quota.test.ts`, `web/tests/timestamps.test.ts`, plus `pipeline/tests/` tests for `start_seconds` validation & legacy backward compatibility.
- [ ] T009 Run full verification gate (`tsc`, `eslint`, `vitest`, `next build`, `pytest`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 2.
