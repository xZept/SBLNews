# Quickstart Validation Guide: Future-Proofing Video Coverage & Creator-Specific Search

**Feature**: `018-future-proofing-coverage`  
**Date**: 2026-12-22

Use this guide to validate all three user stories end-to-end after implementation. See [data-model.md](./data-model.md) and [contracts/](./contracts/) for schema and interface details.

---

## Prerequisites

1. Database migration `supabase/migrations/20261222000000_ai_cache_invalidation_and_reanalysis.sql` applied to target Supabase project.
2. `/pipeline` environment variables configured (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`; note `APIFY_TOKEN` and `SUPADATA_API_KEY` are **not** required for `--reanalyze`).
3. `/web` environment variables configured (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and AI synthesis tier keys).
4. Python 3.12+ with `pipeline` installed (`pip install -e ./pipeline[dev]`) and Node.js 20+ with `web` dependencies installed (`npm ci` in `/web`).

---

## 1. Automated Verification Gates

### Pipeline Unit Tests (`/pipeline`)

```powershell
cd pipeline
pytest -v
```

**Expected outcome**: All existing and new tests pass, covering:
- `--reanalyze` batch bounding (`--max-videos`, `--creator`, `--status`), zero external transcript-fetch calls, `publication_status = 'published'` preservation, missing-transcript skipping, `GeminiDailyQuotaExhausted` graceful stop, HITL drift alert insertion without overwriting resolved alerts, and optional `--invalidate-cache` RPC invocation.

### Web Typecheck, Lint & Unit Tests (`/web`)

```powershell
cd web
npm run typecheck
npm run lint
npm test
```

**Expected outcome**: Zero TypeScript errors (`strict: true`), zero ESLint errors, and all Vitest unit tests pass, covering:
- Deterministic creator detection (single creator by display name/alias/handle/possessive, multi-creator comparison `"Keenan vs TNF"`, ambiguous/common words, explicit `channelId` precedence).
- Strict creator scoping with automatic fallback to unfiltered hybrid search when 0 creator videos match (reusing query embedding).
- Consistent `normalizeAiQueryKey` cache keys across equivalent query variations.
- `clearAiSearchCacheAction` RBAC enforcement (rejecting unauthenticated and non-admin callers, invoking `invalidate_ai_search_cache` for admins).

---

## 2. End-to-End Validation Scenarios

### Scenario A — On-Demand Re-Analysis (User Story 1)

Run a bounded re-analysis against 2 published videos for a specific creator with targeted cache invalidation:

```powershell
python pipeline/ingest_apify.py --reanalyze --max-videos 2 --creator hypertrophy-academy --invalidate-cache
```

**Verify**:
- Exit code is `0` and telemetry logs `run_mode: "reanalyze"`, `reanalyzed_count <= 2`, `supreme_coder_ok: 0`, `supadata_ok: 0`.
- Targeted videos in `public.studies` remain `publication_status = 'published'` and remain visible on `/`.
- Updated `matched_guideline_slugs`, `summary_takeaway`, `extracted_claims`, and `claims_search_text` reflect the current 25 canonical guideline variables.
- Any newly discovered guideline diffs appear as `pending` in `/admin/review`; `public.guidelines` rows are untouched.
- Any legacy/manual video without a `video_transcripts` row is counted in `skipped_no_transcript` and left unchanged.

### Scenario B — Deterministic Single-Creator Search Routing (User Story 2)

Start `/web` locally (`npm run dev` in `/web`) and test via `/search` and `/api/ai-search`:

1. **Single-creator natural-language query** (no manual channel filter): `"What does keenan do for chest?"`
   - **Expected**: Top 5 citations prioritize/scope to Keenan Malloy's published videos (or fall back cleanly to unfiltered hybrid search if 0 matching published videos exist for Keenan on that topic).
2. **Multi-creator comparison query** (no manual channel filter): `"Keenan vs TNF"`
   - **Expected**: Both creators remain eligible in standard unfiltered hybrid search.
3. **Explicit manual channel filter**: Query `"What does keenan do for chest?"` with manual channel filter set to another creator.
   - **Expected**: Explicit manual channel filter takes precedence over automatic detection.
4. **Cache-key consistency**: Query `"What does keenan do for chest?"` and `"  what does keenan do for chest?!  "` with no manual filters.
   - **Expected**: Second request hits `public.ai_search_cache` (`cached: true`, 0 quota deducted).

### Scenario C — Admin AI Cache Invalidation & Playwright MCP Verification (User Story 3)

1. Sign in as an admin and navigate to `/admin/review` in Playwright MCP (`browser_navigate`).
2. Inspect the `"AI SEARCH CACHE"` section via `browser_snapshot` and `browser_take_screenshot` in both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes.
   - **Verify**: Neo-Brutalist Sky Blue compliance (zero purple/violet/indigo hues, sharp corners, clean console/network logs via `browser_console_messages` and `browser_network_requests`).
3. Click `"CLEAR AI CACHE"` and confirm the success feedback and `0 Active Entries` counter.
4. Re-run a previously cached query in `/search` ("Ask AI") and verify a fresh synthesis is generated and re-cached.
5. Verify a non-admin or logged-out session cannot access `/admin/review` or invoke `clearAiSearchCacheAction`.
