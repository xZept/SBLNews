# SBLNews Pre-Launch & Yoonet Upgrade — Final Summary

**Branch:** `feat/prelaunch-yoonet-upgrade`  
**Target Live Supabase Project:** `mhmurlrxmrtzpctkqzae` (`SBLNews`, PostgreSQL 17)  
**Constitution Version:** `v2.3.0`  
**Status:** Ready for Approval Gate Final (NOT pushed; PR NOT opened yet)

---

## 1. Commits on `feat/prelaunch-yoonet-upgrade`

1. `aeb017b` — `docs(constitution): add pre-launch UX, public-view RLS, and anonymous AI guardrails`
   - Phase 0 live assessment (`specs/prelaunch-assessment.md`), Constitution `v2.2.2` → `v2.3.0`, added `.agents/workflows/sblnews-prelaunch.md` to `.gitignore`.
2. `5f805cb` — `feat(ux): add gym-floor/nerd mode, plain-english copy, bookmarks, and social flag`
   - Bundle 1 (`020-ux-modes-terminology-and-bookmarks`): Gym-Floor vs. Nerd mode toggle, plain-English `Training Playbook` & `ConfidenceBadge` copy, guest (`localStorage`) + authenticated (`public.user_bookmarks`) bookmarks with auto-merge, `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` default `false`.
3. `724abbc` — `feat(ai): open cached ask-ai, add starter chips, and timestamped citations`
   - Bundle 2 (`021-open-ai-search-and-timestamps`): Open cached Ask AI + 3/24h salted-SHA-256 IP quota + 15/min burst protection, 4 hero `"Try Ask AI"` starter chips, timestamped `?t=` video jumps, `warm_ai_cache.ts`, Python pipeline optional `start_seconds` + `stance` extraction.
4. `a0e8569` — `feat(checkup): add routine checkup workout audit workflow`
   - Bundle 3 (`022-routine-checkup`): `/routine-checkup` page + `/api/routine-checkup` route reusing `failover-client.ts`, Zod validation, deterministic non-workout & prompt-injection refusal (`422`), normalized caching, shared quota + atomic refunds.
5. `5276f28` — `feat(trust): add creator consensus meter, public status telemetry, and architecture tour`
   - Bundle 4 (`023-consensus-meter-and-public-telemetry`): `ConsensusMeter` across all 25 `/guidelines` variables and `/study/[id]`, live 5-min ISR `/status`, static read-only `/architecture` tour + interactive HITL preview, global `<SiteFooter />`.
6. `2d18e7b` — `docs(launch): finalize Yoonet README, prelaunch summary, and QA fixes`
7. *(Pre-merge audit fixes)* — `fix(security,docs): fail closed on missing AI_RATE_LIMIT_SALT in prod and reconcile prelaunch docs`

---

## 2. Database Migrations (Non-Destructive, Apply in Exact Order)

All 3 migrations have **already been applied and RLS-audited** on live Supabase project `mhmurlrxmrtzpctkqzae`. For any staging/replica environment, apply in order:

1. `supabase/migrations/20261229010000_bookmarks_and_display_mode.sql`
   - Creates `public.user_bookmarks` with strict `auth.uid()` RLS policies.
   - Adds private `public.profiles.display_mode` (`'gym-floor' | 'nerd'`, excluded from public `GRANT SELECT`) and updates `get_my_account_profile()`.
2. `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql`
   - Creates `service_role`-only `public.anon_ai_rate_limits` (salted SHA-256 IP hashes only) and `public.ai_request_telemetry`.
   - Adds atomic burst, 3/24h quota, refund, and server cache RPCs; relaxes `ai_search_cache` citation count check to `0..5`.
3. `supabase/migrations/20261229030000_public_telemetry_and_consensus_rpcs.sql`
   - Creates field-allowlisted, read-only `public.get_public_system_status()` and `public.get_guideline_creator_consensus(p_guideline_slug)`.

---

## 3. Environment Variables for Production (Vercel & GitHub Actions)

### New / Updated Vercel Frontend Variables
- `AI_RATE_LIMIT_SALT` *(required in prod — generate a random 32+ byte secret)*
- `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false` *(optional — defaults to `false` when unset)*
- `AI_ANON_DAILY_LIMIT=3` *(optional override)*
- `AI_ANON_BURST_PER_MIN=15` *(optional override)*

*(Existing required variables remain unchanged: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `NEXT_PUBLIC_SITE_URL`.)*

### GitHub Actions Ingestion Secrets
No new secrets required; existing `.github/workflows/ingest-youtube.yml` secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `APIFY_TOKEN`, `GEMINI_API_KEY`, `DISCORD_WEBHOOK_URL`) continue working seamlessly with optional `start_seconds` and `stance` extraction.

---

## 4. Post-Deploy Manual Step (One-Time Cache Warming)

Immediately after deploying to production (or against your production `.env.local`), run the cache-warming script once so all 4 homepage **"Try Ask AI"** starter chips return instant cache hits for visitors without consuming live inference quota:

```bash
cd web
npx tsx --env-file=.env.local scripts/warm_ai_cache.ts
```

---

## 5. Verification & QA Audit Results

- **TypeScript (`npx tsc --noEmit`):** 0 errors
- **ESLint (`npm run lint`):** 0 errors (1 pre-existing `@next/next/no-img-element` warning in `src/app/page.tsx`)
- **Frontend Unit & Contract Tests (`npm test`):** **30 files / 315 tests passed**
- **Python Pipeline Tests (`pipeline/.venv/Scripts/pytest.exe`):** **125 tests passed**
- **Next.js Production Build (`npm run build`):** Passed cleanly; `/` (`1h` ISR), `/guidelines` (`1h` ISR), `/status` (`5m` ISR), `/architecture` (`force-static`), 11 approved page routes + 3 Route Handlers.
- **Live Supabase `anon` RLS & Exposure Audit:** Passed on `mhmurlrxmrtzpctkqzae` — zero `SELECT`/`INSERT`/`UPDATE`/`DELETE` privileges for `anon` on restricted tables (`ai_request_telemetry`, `ai_search_cache`, `anon_ai_rate_limits`, `consensus_drift_alerts`, `guideline_diffs`, `pipeline_runs`, `user_ai_daily_quotas`, `user_bookmarks`, `video_transcripts`) and private `profiles.display_mode` / `profiles.theme_preference`.
- **Playwright Live Multi-Viewport Audit (`next start` on `http://localhost:3000`):**
  - Routes checked: `/`, `/guidelines`, `/study/[id]`, `/routine-checkup`, `/search`, `/status`, `/architecture`, `/profile`
  - Viewports checked: `390×844` (mobile), `768×1024` (tablet), `1440×900` (desktop)
  - Results: **0 console errors**, **0 horizontal overflow**, live `/status` metrics verified (`570` videos, `402.5h`, `654` embeddings, `25` Playbook variables, `HEALTHY • PASS`, 0 PII leaks), all 25 `/guidelines` variables show live Creator Consensus bars, `/architecture` interactive read-only HITL preview verified, `Gym-Floor`/`Nerd` and `Dark`/`Light` transitions verified, social UI hidden by default (`NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false`).
