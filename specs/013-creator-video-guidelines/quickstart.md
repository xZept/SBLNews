# Quickstart & End-to-End Validation Guide: Creator-Video-Driven Guideline Updates

**Feature**: `013-creator-video-guidelines`  
**References**: [data-model.md](./data-model.md) | [pipeline-cli-and-upstream.md](./contracts/pipeline-cli-and-upstream.md) | [web-routes-actions-and-search.md](./contracts/web-routes-actions-and-search.md)

---

## 1. Prerequisites & Environment Configuration

1. **Tooling**:
   - Node.js `>= 20.x` & `npm` (for `/web`)
   - Python `>= 3.12` (for `/pipeline`)
   - Supabase CLI (or linked local/staging Supabase project)

2. **Environment Variables**:
   - In `pipeline/.env` (and GitHub Actions repository secrets):
     - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
     - `GEMINI_API_KEY` (`gemini-3.5-flash-lite` + `gemini-embedding-001`)
     - `SUPADATA_API_KEY` (Supadata Free tier — `100` credits/month, `mode=native` only)
     - `SUPADATA_MONTHLY_CREDIT_CAP=95` (strictly `< 100`)
     - `DISCORD_WEBHOOK_URL` (optional Discord channel webhook for review queue notifications)
     - *(Retired)* Remove `PUBMED_EMAIL`, `NCBI_API_KEY`, `OPENALEX_MAILTO` from active workflow requirements.
   - In `web/.env.local` (and Vercel Hobby project settings):
     - Existing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`
     - Add `SUPADATA_API_KEY`, `SUPADATA_MONTHLY_CREDIT_CAP=95`, and optional `DISCORD_WEBHOOK_URL` (used by `/admin/review` `submitCreatorVideoUrlAction`).

---

## 2. Database Migration & Seed Verification

Apply sequential migration `supabase/migrations/0015_creator_video_guidelines_pivot.sql`:

```powershell
supabase db push
```

**Expected Database Outcomes** (see [data-model.md](./data-model.md)):
1. `SELECT count(*) FROM public.studies;` returns `0` immediately after migration (all legacy academic paper records permanently deleted per FR-001) and `SELECT count(*) FROM public.ai_search_cache;` returns `0`.
2. `SELECT count(*) FROM public.curated_channels WHERE is_active = true;` returns `6` matching the Phase 1 YouTube channel allowlist.
3. `SELECT hub, count(*) FROM public.guidelines GROUP BY hub;` returns `7` under `Program Design & Volume`, `7` under `Execution, Selection & Intensity`, and `5` under `Recovery, Nutrition & Progress` (`19` total canonical variables).
4. Inspecting `information_schema.columns` for `public.studies` and `public.video_ingestion_ledger` confirms **zero** raw transcript or `abstract_text` columns exist.

---

## 3. Pipeline Verification (`/pipeline`)

### 3.1 Deterministic Unit & Schema Tests
```powershell
cd pipeline
pytest -v
```
**Expected Outcome**: All unit tests pass, verifying:
- `UULF` feed URL derivation for the 6 curated channels, `/shorts/` exclusion, and per-channel bounded retry isolation;
- Mandatory `mode=native` enforcement on Supadata requests (zero fallback to `mode=auto` / `mode=generate`) and `< 100` monthly credit reservation guard;
- `CreatorVideoExtractionSchema` validation, 19-variable slug filtering, zero raw-transcript persistence, and read-only `public.guidelines` HITL safety;
- Complete removal of PubMed, OpenAlex, and journal RSS polling from `cli.py`.

### 3.2 Dry-Run Scheduled Allowlist Poll
```powershell
cd pipeline
python -m src.cli ingest --lookback-days 14 --max-videos 5 --dry-run
```
**Expected Outcome**: Polls only the 6 curated YouTube `UULF` feeds, prints discovered long-form videos, makes `0` requests to PubMed/OpenAlex/journal RSS, and consumes `0` Supadata credits.

---

## 4. Web Static, Lint & Unit Verification (`/web`)

```powershell
cd web
npm run typecheck
npm run lint
npm test
```

**Expected Outcome**:
- `tsc --noEmit` passes under `strict: true` across updated projections, server actions, and all 8 routes.
- ESLint exits cleanly.
- Vitest unit tests verify `/api/ai-search` creator-video query normalization, `< 2,000`-token context truncation, zero raw-transcript exposure, `401`/quota/cache-hit rules, 3-tier failover, and Zod validation for `submitCreatorVideoUrlAction` (including `/shorts/` rejection and `NO_NATIVE_CAPTIONS` handling).

---

## 5. Live Browser Verification via Playwright MCP (`/web`)

Start the local web server (`cd web; npm run dev`) and verify affected UI flows using the `playwright` MCP server across both default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes (Constitution Principle VI):

1. **Main Feed (`/`) & Attribution-First Detail (`/study/[id]`)**:
   - Confirm curated creator video cards display creator attribution, publication date, concise non-verbatim takeaway, Training Hub / variable badges, upvote & discussion triggers, and direct YouTube attribution link inside the `max-w-4xl` column.
   - Open `/study/[id]` and confirm the official `youtube-nocookie.com/embed/...` player renders alongside structured claims, optional `DOI`/`PubMed` research anchor links, and nested comments—with **zero** raw transcript text anywhere in the DOM or network payload.
2. **19-Variable Living Guidelines (`/guidelines`)**:
   - Confirm all 3 Core Evidence Hubs and all 19 Canonical Training Variables render with pixel emblem header tiles, evidence grade badges, practical prescriptions, optional research anchors, and changelog entries.
3. **Public Search & Authenticated `"Ask AI"` (`/search` & `/`)**:
   - Run deterministic Hub / Variable / Channel / `Research Anchored` filter queries publicly without login.
   - Verify authenticated `"Ask AI"` synthesis cites only indexed creator videos (`[S1]`..`[S5]`) with zero raw transcripts and zero retired academic-only citations.
4. **Admin HITL Review & Manual URL Submission (`/admin/review`)**:
   - Confirm unauthenticated/member access is blocked, while admin access renders the Monthly Caption Credit counter, Manual Creator Video URL submission form, Consensus Drift 19-variable diff cards, and Pending Videos queue.
   - Verify approving a `Consensus Drift` diff updates `/guidelines` and changelog, while dismissing leaves `/guidelines` untouched.
   - Check `browser_console_messages` and `browser_network_requests` for zero unexpected runtime errors and audit `browser_take_screenshot` in dark and light themes for strict Principle III Neo-Brutalist Sky Blue compliance.
