# SBLNews Pre-Launch Upgrade — Phase 0 Compatibility Assessment

**Date:** 2026-12-29  
**Branch:** `feat/prelaunch-yoonet-upgrade` (created from `main`)  
**Supabase Project Audited (Read-Only):** `SBLNews` (`mhmurlrxmrtzpctkqzae`, Postgres 17, `ACTIVE_HEALTHY`)  
**Current Constitution Version:** `2.2.2` (`.specify/memory/constitution.md`)  
**Status:** Ready for **Approval Gate 0** (no changes made to `constitution.md`, SQL migrations, or application code)

---

## 1. Repository & Branch Hygiene

- **Tracked files:** Clean (`0` modified or staged tracked files on `main`).
- **Untracked file detected:** `.agents/workflows/sblnews-prelaunch.md` (this workflow file). Left untouched in working tree on `feat/prelaunch-yoonet-upgrade`. **Decision needed at Gate 0:** commit it or add `.agents/workflows/` to `.gitignore`.
- **Sequential Spec IDs Assigned** (highest existing folder is `specs/019-legacy-cleanup`):
  - **Bundle 1 (`B1_ID`):** `020-ux-modes-terminology-and-bookmarks`
  - **Bundle 2 (`B2_ID`):** `021-open-ai-search-and-timestamps`
  - **Bundle 3 (`B3_ID`):** `022-routine-checkup`
  - **Bundle 4 (`B4_ID`):** `023-consensus-meter-and-public-telemetry`

---

## 2. Live Database & Codebase Baseline (Read-Only Audit)

### 2.1 Live Supabase Inventory (`public` schema — 20 tables)

| Area | Current State in Live DB (`mhmurlrxmrtzpctkqzae`) | Compatibility Finding |
|---|---|---|
| Indexed creator videos (`studies`) | **654** total (**570** published, **654** with 768-dim `pgvector` embeddings, **1,448,895s ≈ 402.5h** published duration) | Healthy dataset for `/status`, `/routine-checkup`, and Creator Consensus. `extracted_claims` JSONB currently stores `{ claim, variable_slug, evidence_context }` (no `start_seconds` or `stance` yet). |
| Training guidelines (`guidelines`) | **25 active variables** across 3 hubs (`Program Design & Volume`, `Execution, Selection & Intensity`, `Recovery, Nutrition & Progress`) | Migration `20261220000000` expanded the original 19 variables to 25 (added `periodization-training-blocks`, `range-of-motion-lengthened-partials`, `tempo-eccentric-control`, `progressive-overload-methods`, `warm-up-ramp-up-sets`, `sleep-stress-management`). Use active slugs/titles like *Training to Failure*, *Intra-Session Fatigue Management* (rest periods), and *Training Volume and Experience* / *Sets per Session*. |
| Curated channels (`curated_channels` & `creators`) | **16** active channels / creators; **6,698** `creator_videos` rows | Synced via `create_curated_channel_sync` / `update_curated_channel_sync`. |
| Private transcripts (`video_transcripts`) | RLS enabled, `REVOKE ALL` from `PUBLIC, anon, authenticated` (`service_role` only). `segments` JSONB keys: **`["start", "duration", "text"]`** | **Major win for Bundle 2:** Cached transcript segments already include `start` offsets! Pipeline can emit optional `start_seconds` on new extractions and backfill existing videos via `--reanalyze` at 0 Apify credits. |
| Bookmarks / Saved Library | **No table exists** (`votes`, `recent_study_views`, `study_shares` exist, but no bookmarks table) | Needs minimal non-destructive `public.user_bookmarks` table with `auth.uid()` RLS (Bundle 1). |
| User preferences (`profiles`) | 13 columns including `theme_preference` (`light`/`dark`), `aura_score`, `upvoted_studies_visibility`, `viewed_studies_visibility`. Column-level `GRANT SELECT` excludes private settings. | Needs additive private column `display_mode` (`'gym-floor' | 'nerd'`, default `'gym-floor'`) added to `GRANT UPDATE` and `get_my_account_profile()` RPC (NOT public `GRANT SELECT`). |
| AI cache & quota (`ai_search_cache`, `user_ai_daily_quotas`) | `ai_search_cache`: 4 active rows, `get_cached_ai_synthesis` requires `auth.uid()`, `put_cached_ai_synthesis` & quota RPCs are `service_role`-only (`0012`). **No anonymous IP quota table and no latency/hit-rate telemetry table.** | Needs `service_role`-only `public.anon_ai_rate_limits` (salted SHA-256 IP hash, zero raw IPs) + `service_role` cache read RPC (Bundle 2) and sanitized `public.ai_request_telemetry` (no query/IP/user_id) for `/status` (Bundle 2/4). |
| Pipeline telemetry (`pipeline_runs`) | **20** rows; admin-only RLS (`is_admin()`). Columns are strictly numeric counters + `run_mode`, `started_at`, `finished_at` (no raw error stacks or secrets). | Safe to expose via a read-only `SECURITY DEFINER` aggregate RPC `public.get_public_system_status()` granted to `anon, authenticated` (Bundle 4). |
| Consensus drift (`consensus_drift_alerts`, `guideline_diffs`) | **0 rows** in both tables right now. Meanwhile, top `guidelines` slugs already map to **7–9 distinct published creators** in `public.studies` (e.g., `principles-of-exercise-selection`: 9 creators / 305 videos; `training-to-failure-long-term`: 8 creators / 27 videos; `optimal-training-frequency`: 9 creators / 78 videos). | **Key finding for Bundle 4:** Relying solely on `consensus_drift_alerts` would show 0 consensus bars today. Consensus Meter should read strictly published `studies` claims + approved drift alerts, with optional `stance` (`agrees` \| `dissents` \| `nuanced`) added to `extracted_claims` (and honest `"Limited consensus data yet"` when `< 2` distinct creators have classified stances). |

### 2.2 Existing Application Architecture & Active Routes

- **Page Routes (8):** `/` (ISR 3600s), `/search` (`force-dynamic`), `/study/[id]` (`force-dynamic`), `/guidelines` (ISR 3600s), `/methodology` (`force-static`), `/profile` (`force-dynamic`), `/profile/[id]` (`force-dynamic`), `/admin/review` (`force-dynamic`, RBAC).
- **Route Handlers (2):** `/auth/callback`, `/api/ai-search` (`GET` quota + `POST` SSE streaming with 3-tier failover: Groq → OpenRouter `:free` → Gemini Free Tier).
- **Pipeline (`/pipeline`):** `discover_youtube.py`, `ingest_apify.py` (supports `--reanalyze`), `providers/apify_transcripts.py`, `src/models.py`, `src/extraction/gemini_extractor.py`, `src/extraction/embeddings.py`; scheduled daily via `.github/workflows/ingest-youtube.yml`.
- **Static Design-System Guardrail (`web/tests/ui-refactorization.test.ts`):**
  - Strictly forbids `lucide-react` imports anywhere in `web/src` (all icons MUST be `< 2 KB` `shape-rendering="crispEdges"` inline SVGs in `web/src/components/ui/pixel-icons.tsx`).
  - Strictly forbids `purple`, `violet`, `indigo`, `bg-gradient-*` (except `/` hero bottom fade), `backdrop-blur`, `blur-*`, `shadow-sm/md/lg/xl/2xl`, `drop-shadow`, `rounded-lg/xl/2xl/3xl/full`.
  - Strictly enforces `export const revalidate = 3600;` and zero `next/headers` / `cookies()` calls on `web/src/app/guidelines/page.tsx`.
  - `web/tests/home-hero.test.ts` asserts `page.tsx` preserves `revalidate = 3600`, `/img/space.webp`, `h-24 bg-gradient-to-b from-transparent to-canvas`, `BrandLogo`, `FilterBar`, `TopUsersRail`, `FeedClient`, `FeedFilterProvider`, and bans `/img/space.webp` & `bg-gradient-to-b` from all secondary pages.

---

## 3. Exact File Impact Map Per Bundle (`B1`–`B4`)

### Bundle 1 (`020-ux-modes-terminology-and-bookmarks`)
- **New files:**
  - `supabase/migrations/20261229010000_bookmarks_and_display_mode.sql` (pending Gate 0 approval)
  - `web/src/lib/features.ts` (`isSocialFeaturesEnabled()` reading `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES === "true"`, default `false`)
  - `web/src/lib/copy.ts` (central plain-English / Nerd Mode copy map: `Training Playbook`, `Video Breakdown`, `Key Takeaways`, `Experience Level`, `Strong Proof` / `Mixed Evidence` / `Early Debate` ↔ `GRADE A–D`)
  - `web/src/lib/display-mode.ts` (`DISPLAY_MODE_STORAGE_KEY = "sbl_display_mode"`, DOM sync helpers)
  - `web/src/components/layout/display-mode-provider.tsx` (`DisplayModeProvider` + `useDisplayMode`)
  - `web/src/components/layout/display-mode-toggle.tsx` (persistent top-bar `Gym-Floor` / `Nerd` switch)
  - `web/src/components/bookmarks/bookmark-button.tsx` (feed card & detail save toggle; DB-backed for signed-in users, localStorage guest save + sign-in sync prompt for guests)
  - `web/src/lib/actions/bookmarks.ts`, `web/src/lib/queries/bookmarks.ts`, `web/src/lib/validations/bookmarks.ts`
  - `web/tests/display-mode.test.ts`, `web/tests/bookmarks.test.ts`, `web/tests/features.test.ts`
- **Modified files:**
  - `web/src/app/layout.tsx` (add inline pre-paint `sbl_display_mode` script, wrap with `DisplayModeProvider`, gate `<FriendsChatDrawer />` behind `isSocialFeaturesEnabled()`)
  - `web/src/app/page.tsx` (gate `<TopUsersRail />` rendering & grid layout behind `isSocialFeaturesEnabled()` while retaining component import)
  - `web/src/components/layout/top-nav.tsx` (rename `Guidelines` → `Playbook`, add `Saved` / Bookmarks shortcut, add `DisplayModeToggle`, gate Friends/Chat drawer icon behind `isSocialFeaturesEnabled()`)
  - `web/src/components/ui/pixel-icons.tsx` (add crisp `< 2 KB` `Bookmark`, `Sliders`, `GraduationCap`/glasses icons)
  - `web/src/components/feed/filter-bar.tsx` & `web/src/lib/validations/search.ts` (remove `Past Hour` & `Past 24 Hours` from default options; rename `Past Week`/`Past Month`/`Past Year` → `This Week`/`This Month`/`This Year`; map legacy `?t=hour` & `?t=day` URLs to `"week"`; rename `Trained Focus` → `Experience Level` (`Beginner` / `Intermediate+`) with `Trained Population` tooltip in Nerd Mode; simplify filter bar in Gym-Floor Mode)
  - `web/src/components/feed/study-card.tsx` (Gym-Floor vs. Nerd density, add `BookmarkButton`, plain-English badges)
  - `web/src/components/study/metadata-breakdown.tsx` (rename `CREATOR VIDEO DOSSIER` → `VIDEO BREAKDOWN`, `Evidence Takeaway` / `Structured Claims` → `Key Takeaways`, Gym-Floor 3-bullet action view vs. Nerd citations/limitations/methodology, add `BookmarkButton`)
  - `web/src/app/guidelines/page.tsx`, `web/src/components/guidelines/hub-grid.tsx`, `web/src/components/guidelines/guidelines-directory-client.tsx` (rename `Living Evidence Matrix` → `Training Playbook`; plain-English confidence badges in Gym-Floor Mode, `GRADE A–D` on hover/click or in Nerd Mode)
  - `web/src/components/social/study-share-menu.tsx`, `web/src/components/social/profile-friend-actions.tsx` (hide friend DM/request controls when `isSocialFeaturesEnabled()` is `false`)
  - `web/src/app/profile/page.tsx`, `web/src/components/profile/profile-activity-lists.tsx`, `web/src/components/layout/account-profile-provider.tsx`, `web/src/lib/actions/profile.ts`, `web/src/lib/queries/projections.ts`, `web/src/lib/queries/study-badges.ts` (add `Saved Library` tab first on `/profile`, sync `display_mode`)
  - `web/.env.example` (document `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false`)
  - Coupled test updates: `web/tests/filter-bar.test.ts`, `web/tests/top-nav.test.ts`, `web/tests/study-badges.test.ts`, `web/tests/projections.test.ts`

### Bundle 2 (`021-open-ai-search-and-timestamps`)
- **New files:**
  - `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql` (pending Gate 0 approval)
  - `web/src/lib/ai-search/anon-rate-limit.ts` (Vercel IP extraction, salted SHA-256 IP hashing, burst + rolling 24h quota helpers)
  - `web/src/lib/ai-search/starter-chips.ts` (3–4 pre-warmed practical starter questions using active guideline topics)
  - `web/src/lib/ai-search/timestamps.ts` (`clampTimestampSeconds`, `formatTimestampLabel`, `buildYouTubeTimestampUrl`, embed seek helpers)
  - `web/scripts/warm_ai_cache.ts` (idempotent cache-warming CLI reusing `normalizeAiQueryKey` and `/api/ai-search` retrieval + synthesis pipeline)
  - `web/tests/anon-ai-quota.test.ts`, `web/tests/timestamps.test.ts`
- **Modified files:**
  - `web/src/app/api/ai-search/route.ts` (allow anonymous cache hits with burst guard; allow 3 free uncached queries/24h per salted IP hash with atomic increment + refund on 0 matches/error; return structured `ANON_QUOTA_EXCEEDED` with sign-in CTA once exhausted; record sanitized latency & cache-hit telemetry; zero raw transcripts in SSE)
  - `web/src/lib/ai-search/quota-and-cache.ts`, `web/src/lib/ai-search/config.ts`, `web/src/lib/ai-search/context-builder.ts`, `web/src/lib/ai-search/markdown-parser.ts` (server-side cache read, anon quota RPCs, pass optional `start_seconds` into citation context and parse timestamped citation tokens)
  - `web/src/components/feed/filter-bar.tsx` (render 3–4 clickable `"Try Ask AI"` starter chips below hero search bar; allow signed-out users to trigger Ask AI without OAuth wall)
  - `web/src/components/search/ai-search-workspace.tsx`, `web/src/components/search/ai-synthesis-panel.tsx`, `web/src/components/search/ask-ai-oauth-prompt.tsx` (remove blocking OAuth wall; show remaining free anonymous queries badge; render non-blocking sign-in CTA only at quota exhaustion; render clickable `?t=` timestamp jump pills)
  - `web/src/components/study/video-embed-player.tsx`, `web/src/components/study/metadata-breakdown.tsx` (accept optional `startSeconds` prop / state to seek embedded iframe `?start=<sec>&autoplay=1` + outbound `&t=<sec>s` pills on claims when `start_seconds` is present)
  - `web/src/lib/queries/projections.ts`, `web/src/lib/queries/studies.ts`, `web/src/lib/ingestion/manual-youtube-ingest.ts` (add optional `start_seconds?: number | null` to `ExtractedClaim` with range clamping)
  - `pipeline/ingest_apify.py`, `pipeline/src/models.py`, `pipeline/src/extraction/gemini_extractor.py` (format timestamped transcript lines `[125s]` for Gemini; add optional `start_seconds: int | None = Field(default=None, ge=0)` to `ExtractedClaim` + duration-bounded clamping; remain 100% backward-compatible with legacy payloads)
  - `web/.env.example` (document `AI_RATE_LIMIT_SALT`, `AI_ANON_DAILY_LIMIT=3`, `AI_ANON_BURST_PER_MIN=15`)
  - Coupled test updates: `web/tests/ai-search.test.ts`, `pipeline/tests/test_models.py`, `pipeline/tests/test_ingest_extraction.py`

### Bundle 3 (`022-routine-checkup`)
- **New files:**
  - `web/src/app/routine-checkup/page.tsx` (new approved route)
  - `web/src/app/api/routine-checkup/route.ts` (new Route Handler reusing Bundle 2 failover, normalized cache, anon hashed-IP / auth quota, refund, and sanitized telemetry)
  - `web/src/lib/routine-checkup/schema.ts` (Zod input schemas for paste-text & 3-step quick form, prompt-injection / non-workout guard, strict `keep` / `tweak` / `cut` output Zod schema)
  - `web/src/lib/routine-checkup/prompt-builder.ts` (grounds checkup against active 25 `Training Playbook` guidelines + top `pgvector` creator videos, `< 2,000` token context budget)
  - `web/src/lib/routine-checkup/cache-key.ts` (deterministic normalized input hash)
  - `web/src/components/routine-checkup/routine-checkup-client.tsx` (dual input tabs: Paste Split vs. 3-Step Quick Form; Keep/Tweak/Cut cards respecting `Gym-Floor` vs. `Nerd Mode`; one-click copy/export summary; direct `Video Breakdown` & `?t=` links)
  - `web/tests/routine-checkup.test.ts`
- **Modified files:**
  - `web/src/components/layout/top-nav.tsx` (add `Checkup` nav link)
  - `web/src/app/page.tsx` (add subtle secondary hero CTA linking to `/routine-checkup` without violating `home-hero.test.ts`)
  - `web/src/lib/ai-search/failover-client.ts` (extract shared non-streaming/JSON failover helper or reuse `synthesizeWithFailover` cleanly with zero duplicated HTTP/provider code)

### Bundle 4 (`023-consensus-meter-and-public-telemetry`)
- **New files:**
  - `supabase/migrations/20261229030000_public_telemetry_and_consensus_rpcs.sql` (pending Gate 0 approval)
  - `web/src/app/status/page.tsx` (ISR `revalidate = 300`, public system telemetry dashboard)
  - `web/src/app/architecture/page.tsx` (static/ISR read-only Recruiter & Architecture tour with illustrative sanitized Consensus Drift diff preview — zero write endpoints or mutations)
  - `web/src/components/layout/site-footer.tsx` (non-intrusive footer with `/status` and `"For Recruiters / Architecture"` link)
  - `web/src/components/guidelines/consensus-meter.tsx` (Agreement Bar + side-by-side 1-sentence creator quotes linking to `/study/[id]` + `?t=`; honest `"Limited consensus data yet"` when `< 2` distinct creators)
  - `web/src/components/architecture/read-only-drift-preview.tsx` (interactive read-only sample HITL diff viewer)
  - `web/src/lib/queries/telemetry.ts`, `web/src/lib/queries/consensus.ts`
  - `web/tests/consensus-meter.test.ts`, `web/tests/status-and-architecture.test.ts`
- **Modified files:**
  - `web/src/app/layout.tsx` (render `<SiteFooter />`)
  - `web/src/app/guidelines/page.tsx`, `web/src/components/guidelines/guidelines-directory-client.tsx` (embed Creator Consensus Meter per guideline variable)
  - `web/src/app/study/[id]/page.tsx`, `web/src/components/study/metadata-breakdown.tsx` (embed inline related Creator Consensus widget)
  - `pipeline/ingest_apify.py`, `pipeline/src/models.py`, `pipeline/src/extraction/gemini_extractor.py`, `web/src/lib/queries/projections.ts` (optional `stance?: "agrees" | "dissents" | "nuanced"` on `ExtractedClaim`, backward-compatible)

---

## 4. Proposed Non-Destructive SQL Migration Plan

All migrations are strictly **additive** (zero `DROP TABLE`, zero `DROP COLUMN`, zero destructive alterations to existing triggers or Aura logic). Migrations will **not** be created or applied until Gate 0 approval.

| Order | Migration File | Bundle | Objects Added / Updated | RLS & Privilege Guardrails |
|---|---|---|---|---|
| 1 | `20261229010000_bookmarks_and_display_mode.sql` | B1 (`020`) | 1. Create `public.user_bookmarks (user_id, study_id, created_at)` + composite index `(user_id, created_at DESC, study_id DESC)`.<br>2. Add `display_mode text NOT NULL DEFAULT 'gym-floor' CHECK (display_mode IN ('gym-floor', 'nerd'))` to `public.profiles`.<br>3. Extend `GRANT UPDATE (...)` on `public.profiles` with `display_mode` and recreate `public.get_my_account_profile()` returning `display_mode`. | `user_bookmarks`: RLS enabled; `authenticated` `SELECT`/`INSERT`/`DELETE` scoped to `(select auth.uid()) = user_id`; `INSERT` checks `studies.publication_status = 'published'`; `REVOKE ALL` from `PUBLIC, anon`.<br>`profiles.display_mode`: **omitted** from public `GRANT SELECT` so `/profile/[id]` never leaks private preference. |
| 2 | `20261229020000_anon_ai_quota_and_cache_rpc.sql` | B2 (`021`) | 1. Create `public.anon_ai_rate_limits (ip_hash char(64) PRIMARY KEY, window_started_at, uncached_count, burst_window_started_at, burst_count, updated_at)`.<br>2. Create `public.ai_request_telemetry (id, endpoint, cache_hit, latency_ms, tier_used, created_at)` + index `(created_at DESC)`.<br>3. Add `service_role`-only `SECURITY DEFINER` RPCs: `get_cached_ai_synthesis_server(p_cache_key)`, `check_anon_ai_burst_limit(...)`, `check_and_increment_anon_ai_quota(...)`, `refund_anon_ai_quota(...)`.<br>4. Add optional `ai_search_cache` check constraint allowance if Routine Checkup shares the cache table (or `cache_scope` column with default `'ai_search'`). | Both new tables: RLS enabled, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role`. Zero raw IPs, zero user queries, zero PII stored in either table. `anon` cannot directly read or enumerate `ai_search_cache`. |
| 3 | `20261229030000_public_telemetry_and_consensus_rpcs.sql` | B4 (`023`) | 1. Create `SECURITY DEFINER` read-only aggregate RPC `public.get_public_system_status()` returning only sanitized counts, last sync metadata, and 7-day rolling AI latency/hit-rate.<br>2. Create `SECURITY INVOKER` (or audited `SECURITY DEFINER`) read-only RPC `public.get_guideline_creator_consensus(p_guideline_slug text DEFAULT NULL)` aggregating strictly `studies.publication_status = 'published'` (and `consensus_drift_alerts.status = 'approved'`). | Explicit field allowlists only. Zero raw `pipeline_runs` internals/error strings, zero transcripts, zero pending/rejected studies or alerts, zero user emails/IDs, zero write privileges for `anon`/`authenticated`. |

---

## 5. Regression & Test Coupling Audit

| Test / File | Current Coupling | Required Action |
|---|---|---|
| `web/tests/filter-bar.test.ts` | Asserts `<option value="hour">Past Hour</option>`, `<option value="day">Past 24 Hours</option>`, `Past Week/Month/Year`, and `Trained Focus` / `✓ Trained Focus`. | Update assertions for `This Week`/`This Month`/`This Year`/`All Time`, legacy URL fallback (`hour`/`day` → `week`), and `Experience Level` (with Nerd Mode tooltip). |
| `web/tests/top-nav.test.ts` | Asserts `Open Friends and Chat` renders when signed in; asserts nav links are `Feed`, `Guidelines`, `Methodology`. | Update for `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` (`false` default hides Friends button, `true` shows it), `Playbook`, `Saved`, and `Checkup` links. |
| `web/tests/study-badges.test.ts` | Asserts `label: "Trained Focus"` for `is_trained_population`. | Update to plain-English / mode-aware label helper (`Intermediate+` / `Trained Population`). |
| `web/tests/ai-search.test.ts` | Asserts `GET` & `POST /api/ai-search` return `401 UNAUTHORIZED` when unauthenticated. | Update to verify: (a) anonymous cache hit returns `200` with `0` quota used; (b) anonymous miss allows up to `3`/24h per hashed IP + refunds on failure; (c) 4th uncached request returns `429 ANON_QUOTA_EXCEEDED` with sign-in CTA; (d) burst guard triggers cleanly. |
| `web/tests/home-hero.test.ts` | Asserts `page.tsx` contains `TopUsersRail`, `FilterBar`, `BrandLogo`, `revalidate = 3600`, and no secondary page uses `/img/space.webp` or `bg-gradient-to-b`. | Keep `TopUsersRail` imported & conditionally rendered via `isSocialFeaturesEnabled()` in `page.tsx`; never use `/img/space.webp` or `bg-gradient-to-b` in `/routine-checkup`, `/status`, or `/architecture`. |
| `web/tests/ui-refactorization.test.ts` | Scans all `web/src/**/*.{tsx,css}` for `lucide-react`, prohibited Tailwind classes (`rounded-lg/full`, `shadow-md`, `blur-`, `purple/indigo/violet`, `bg-gradient-`), and `guidelines/page.tsx` ISR contract. | Add all new icons to `pixel-icons.tsx` (`< 2 KB`, `crispEdges`). Strictly use `rounded-sm`/`rounded-md`, Neo-Brutalist tokens, and client-side `DisplayModeProvider` (no `cookies()` on `/guidelines` or `/`). |
| `web/tests/validations.test.ts` | Asserts admin moderation action messages containing `"Living Evidence Matrix"`. | Keep internal admin toast strings aligned or update `moderation.ts` + `validations.test.ts` together in Bundle 1. |
| `pipeline/tests/test_models.py` & `test_ingest_extraction.py` | Validates `ExtractedClaim` shape without `start_seconds` / `stance`. | Keep `start_seconds` and `stance` strictly optional with defaults `None` so existing fixtures pass unchanged; add dedicated unit tests for valid/missing/out-of-range `start_seconds` and `stance`. |

---

## 6. Risk Table & Mitigations

| Risk | Severity | Bundle(s) | Mitigation |
|---|---|---|---|
| **Opening `/api/ai-search` to anonymous visitors enables LLM token drain or `ai_search_cache` scraping** | **High** | B2, B3 | Never grant `anon` direct `SELECT` on `ai_search_cache`. Route all cache reads through `service_role` in Route Handlers, enforce per-IP-hash burst rate limit (`15 req/min`) before cache lookup, enforce atomic rolling 24h cap (`3` uncached requests) via `service_role` Postgres RPC, hash IPs with server-only `AI_RATE_LIMIT_SALT` (zero raw IPs stored), and refund only on verified upstream failure/0 matches. |
| **Hydration mismatch or accidental ISR opt-out (`revalidate = 3600` broken) from `DisplayModeProvider`** | **Medium** | B1 | Mirror the existing `sbl_theme` pattern: pre-paint inline script in `layout.tsx` sets `data-display-mode` from `localStorage`; never read `cookies()` inside `app/page.tsx` or `app/guidelines/page.tsx`. Render SSR-safe default (`"gym-floor"`) on initial server pass and hydrate client state in `useEffect` (suppressing flash via CSS attributes where needed). |
| **Consensus Meter shows empty or misleading data (0 rows in `consensus_drift_alerts` today)** | **Medium** | B4 | Do NOT fabricate agreement percentages from unclassified claims. Derive Consensus Meter strictly from published `studies` claims that have explicit `stance` classification (plus approved `consensus_drift_alerts`), and honestly show `"Limited consensus data yet"` when `< 2` distinct creators have classified stances for a topic (optionally backfill top topics via existing zero-credit `--reanalyze` workflow after Bundle 4). |
| **Routine Checkup prompt injection or non-workout spam / malformed LLM JSON** | **Medium** | B3 | Validate input length/structure with Zod, wrap user text in explicit `<user_routine>` delimiters with refusal instruction, enforce strict Zod schema validation on the LLM JSON response with deterministic retry/fallback error handling (refunding quota on parse/provider failure), and cap assembled prompt context `< 2,000` tokens. |
| **Vercel Hobby serverless timeout on SSE streaming or Routine Checkup** | **Medium** | B2, B3 | Retain existing per-tier TTFB timeouts (`6s/7s/8s` in `ai-search/config.ts`), stream tokens immediately in `/api/ai-search`, bound `max_tokens` (`<= 900`), and pre-warm starter chips via `web/scripts/warm_ai_cache.ts` so hero clicks return in `< 200ms` from cache. |
| **Mobile (`390px`) top-nav & Neo-Brutalist badge overflow** | **Low** | B1–B4 | Keep desktop/mobile nav items short (`Feed`, `Playbook`, `Checkup`, `Saved`, `Method`), place the compact `Gym-Floor / Nerd` pill in the utility group, use `flex-wrap` and `overflow-x-auto` mobile strip, and verify `390x844`, `768x1024`, and `1440x900` via Playwright MCP in Phase 6. |
| **Constitution Principle V route-count conflict** | **Low** | B3, B4 | Explicitly amend `.specify/memory/constitution.md` in Phase 1 (before any spec/plan) to approve the 3 new page routes (`/routine-checkup`, `/status`, `/architecture`) and 1 new Route Handler (`/api/routine-checkup`). |

---

## 7. Proposed `.specify/memory/constitution.md` Amendments (`v2.2.2` → `v2.3.0`, MINOR)

All amendments are **strictly additive** and preserve every existing stack pin, `$0/month` free-tier rule, zero-raw-transcript rule, HITL governance rule, and Neo-Brutalist Sky Blue token.

1. **Principle I & IV — Anonymous Cached AI Access & Privacy-Safe Rate Limiting:**
   - Amend `/api/ai-search` (and shared `/api/routine-checkup`) rules from hard `401` on all unauthenticated calls to:
     - Public read access to normalized cached syntheses (served through server-side `service_role` RPCs with burst protection; never direct `anon` table `SELECT`).
     - Bounded anonymous uncached syntheses (default `3` per rolling 24 hours per salted SHA-256 hashed IP via atomic `service_role` Postgres RPC; zero raw IP addresses persisted; zero external Redis; automatic refund on provider failure or 0 matches; non-blocking sign-in CTA once exhausted).
     - Authenticated daily quota (default `10`/day, admin unlimited) and `< 2,000`-token context cap remain unchanged.
2. **Principle II — Backward-Compatible Structured Claim Metadata:**
   - Allow optional, non-verbatim `start_seconds` (clamped `0 <= t <= duration_seconds`) and optional `stance` (`agrees` \| `dissents` \| `nuanced`) inside `extracted_claims` JSONB while maintaining zero public raw transcript exposure.
3. **Principle III — Gym-Floor / Nerd Mode, Plain-English Copy & Social Feature Flag:**
   - Permit a persistent `Gym-Floor Mode` (default) / `Nerd Mode` toggle in the top bar (hydration-safe `localStorage` + private `profiles.display_mode` sync).
   - Allow plain-English front-facing labels (`Training Playbook`, `Video Breakdown`, `Key Takeaways`, `Experience Level`, `Strong Proof` / `Mixed Evidence` / `Early Debate` confidence pills revealing `GRADE A–D` on hover/click or in `Nerd Mode`, and `This Week`–`All Time` default time filters).
   - Gate social surfaces (`Friends / DM Drawer`, `Top Users` leaderboard, friend-request/send-to-friend UI) behind typed `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` (default `false`) while preserving database triggers and Aura integrity.
4. **Principle IV — Public Read-Only Sanitized Telemetry & Consensus RPCs:**
   - Authorize least-privilege, read-only PostgreSQL RPCs/views returning strictly aggregate/sanitized operational metrics (`/status`) and published creator consensus summaries, explicitly prohibiting raw error stacks, PII/emails, raw transcripts, or pending/rejected moderation records.
5. **Principle V — Scoped Route Discipline Expansion (`8 → 11` pages, `2 → 3` Route Handlers):**
   - Add approved user-facing page routes:
     - **`/routine-checkup`**: Grounded personalized workout split audit (`Keep / Tweak / Cut`) backed by `Training Playbook` + `pgvector` retrieval.
     - **`/status`**: ISR-cached public system health & pipeline telemetry dashboard.
     - **`/architecture`**: Strictly read-only technical architecture & illustrative HITL governance tour for external evaluators.
   - Add approved internal Route Handler:
     - **`/api/routine-checkup`**: Validated, cached, quota-protected workout audit endpoint reusing the 3-tier AI failover infrastructure.
6. **Principle VI — Pre-Launch QA & Stakeholder Documentation:**
   - Require problem-first documentation (`README.md`) covering environment variables, feature flags, cache-warming procedures, and automated verification matrices alongside Playwright MCP dark/light and responsive checks.
