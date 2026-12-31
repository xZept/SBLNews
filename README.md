# SBL News — Plain-English Science-Based Lifting Intelligence

> **Evidence-based resistance training without the jargon, conflicting TikTok takes, or 40-minute video scrubs.**

Lifters trying to follow exercise science face two daily problems: hours of nuanced YouTube breakdowns are hard to turn into sets and reps on the gym floor, and conflicting creator takes make it difficult to know where real consensus exists. **SBL News** indexes **570+ long-form videos (400+ hours)** from curated science-based lifting creators, distills every video into scannable **Gym-Floor takeaways** backed by **timestamped video jumps**, maps creator agreement across a **25-variable Training Playbook**, and lets any lifter run an instant, evidence-backed **Routine Checkup**—all running on a **$0/month free-tier architecture**.

---

## Key User-Facing Capabilities

- **Gym-Floor Mode vs. Nerd Mode** – Defaults to fast, scannable plain-English takeaways, 3-bullet action lists, and readable confidence labels (`Strong Proof`, `Mixed Evidence`, `Early Debate`). Flip to **Nerd Mode** in the top nav to expose GRADE A–D ratings, detailed claims, peer-reviewed DOI/PubMed anchors, and methodological limitations.
- **Routine Checkup (`/routine-checkup`)** – Paste any weekly workout split or load a sample routine to receive a structured audit (**KEEP**, **TWEAK**, and **CUT** recommendation cards, weekly set guidance, and cited creator videos & Playbook anchors). Non-workout text and prompt injections are deterministically refused before hitting any LLM quota.
- **Zero-Friction Ask AI & Starter Chips (`/`, `/search`)** – Signed-out visitors can immediately click 4 curated **"Try Ask AI"** starter chips (served instantaneously from shared PostgreSQL cache) or ask up to **3 free live AI questions per 24 hours** before an optional Google sign-in prompt—no empty-room sign-in walls.
- **Timestamped Proof & Inline Jump Links (`/study/[id]?t=`)** – AI synthesis citations and video breakdown claims link directly to the relevant moment in the embedded YouTube player.
- **Creator Consensus Meter (`/guidelines`, `/study/[id]`)** – Every Training Playbook variable shows a segmented agreement bar across distinct curated creators (`X of Y creators agree`) with linked breakdown quotes, falling back honestly to *"Limited consensus data yet"* when fewer than 2 creators cover a topic.
- **Bookmark / Save-for-Later Library (`/profile`)** – Works immediately for guests via `localStorage` and auto-merges into Supabase (`public.user_bookmarks`, RLS-scoped to `auth.uid()`) upon sign-in.
- **Feature-Flagged Social Layer** – Friends, DMs, Leaderboard, and Aura badges default to **off** (`NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false`) at pre-launch to eliminate empty-room friction, with full schema and code preserved behind a single env flag.
- **Public System Status (`/status`) & Read-Only Architecture Tour (`/architecture`)** – Live 5-minute ISR pipeline telemetry and a read-only interactive walkthrough of the human-in-the-loop (HITL) Consensus Drift governance workflow for reviewers and recruiters.

---

## AI-Assisted Engineering & Guardrails

SBL News was engineered using **Spec-Driven Development (Spec Kit + Antigravity)** with deterministic safety rails around every AI and database boundary:

| Layer | Engineering Guardrail |
|---|---|
| **Schema Validation** | Strict **Zod** schemas on all Next.js Route Handlers and Server Actions; strict **Pydantic v2** models on all Python Gemini extractions and ingestion transforms. |
| **Defense-in-Depth RLS** | Every PostgreSQL table enforces Row-Level Security with explicit column projections (zero `SELECT *`). Raw transcripts (`video_transcripts`), hashed-IP rate limits (`anon_ai_rate_limits`), and AI telemetry (`ai_request_telemetry`) are locked strictly to `service_role`. Public `/status` and Creator Consensus use audited, field-allowlisted `SECURITY DEFINER` aggregate RPCs. |
| **3-Tier AI Failover** | `/api/ai-search` and `/api/routine-checkup` check normalized SHA-256 cache keys first, then fail over automatically across **Groq → OpenRouter `:free` → Gemini**, with atomic quota refunds on upstream failure or malformed output. |
| **Privacy-First Anon Quotas** | Anonymous burst (`15/min`) and rolling daily (`3/24h`) limits use **salted SHA-256 IP hashes** inside PostgreSQL—zero raw IP addresses stored, zero Redis infrastructure required. |
| **HITL Editorial Governance** | Automated ingestion pipelines can propose **Consensus Drift Alerts** and Playbook diffs, but can never directly mutate `/guidelines` without human admin approval in `/admin/review`. |
| **Design-System Contract** | Automated Vitest static checks enforce Neo-Brutalist Sky Blue tokens, `< 2 KB` inline `crispEdges` pixel SVGs (zero `lucide-react` runtime overhead), ISR preservation on `/`, `/guidelines`, and `/status`, and exact approved route boundaries. |

---

## Live Architecture & Routes

SBL News runs on a three-tier serverless stack (`Next.js 15` on Vercel + `Supabase PostgreSQL 17 / pgvector` + daily `Python 3.12` GitHub Actions ingestion):

| Route | Caching / Mode | Purpose |
|---|---|---|
| `/` | ISR (`1h`) | Main creator-video feed, Gym-Floor takeaways, 4 starter AI chips, Routine Checkup CTA |
| `/search` | Dynamic | Hybrid PostgreSQL FTS + `pgvector` HNSW search + cached/live Ask AI synthesis |
| `/guidelines` | ISR (`1h`) | 25-variable Training Playbook across 3 hubs + live Creator Consensus meters |
| `/routine-checkup` | Dynamic | Evidence-backed workout split audit powered by shared AI failover & cache |
| `/study/[id]` | Dynamic | Video breakdown, privacy-enhanced YouTube embed with `?t=` jump, consensus widget, bookmarks |
| `/methodology` | Static | Evidence grading standards (GRADE A–D) and ingestion criteria |
| `/status` | ISR (`5m`) | Public operational telemetry (indexed videos/hours, embeddings, sync health, 7d AI cache metrics) |
| `/architecture` | Static (`force-static`) | Read-only engineering tour & interactive HITL Consensus Drift preview |
| `/profile` & `/profile/[id]` | Dynamic | Guest & authenticated Saved Library, Gym-Floor/Nerd preference, optional social controls |
| `/admin/review` | Dynamic (Admin RBAC) | Human-in-the-loop review queue for videos, Playbook variables, and drift alerts |
| `/api/ai-search` | Route Handler | Hybrid search + 3-tier AI synthesis + hashed-IP/user quota + cache |
| `/api/routine-checkup` | Route Handler | Structured workout audit + non-workout/injection refusal + shared quota + cache |
| `/auth/callback` | Route Handler | Supabase Google OAuth PKCE callback |

---

## Tech Stack

- **Web (`web/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Zod, custom inline pixel SVGs (`crispEdges`), Vitest
- **Database (`supabase/`)**: Supabase PostgreSQL 17, Row-Level Security, `pgvector` (768-dim HNSW), atomic PL/pgSQL RPCs, Supabase Auth (Google OAuth)
- **Ingestion Pipeline (`pipeline/`)**: Python 3.12+, Pydantic v2, Requests, YouTube Data API v3, two-tier transcript waterfall, Google Gemini API (`gemini-3.5-flash-lite` + `gemini-embedding-001`), Pytest

---

## Setup, Environment Variables & Cache Warming

### 1. Frontend Setup (`web/`)

```bash
cd web
npm install
npm run dev
```

#### Required & Pre-Launch Environment Variables (Vercel / `web/.env.local`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | — | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | — | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (server-only) | — | Used strictly inside server Route Handlers for shared AI cache, anon hashed-IP quota RPCs, and telemetry |
| `GROQ_API_KEY` | Recommended | — | Tier 1 fast inference provider for Ask AI & Routine Checkup |
| `OPENROUTER_API_KEY` | Recommended | — | Tier 2 `:free` failover provider |
| `GEMINI_API_KEY` | Yes | — | Tier 3 failover + `gemini-embedding-001` query embeddings |
| `AI_RATE_LIMIT_SALT` | Yes (prod) | Required in prod | Secret salt for SHA-256 hashing of anonymous client IPs (never store raw IPs) |
| `AI_ANON_DAILY_LIMIT` | Optional | `3` | Rolling 24-hour live AI call limit per hashed IP |
| `AI_ANON_BURST_PER_MIN` | Optional | `15` (clamped `3–120`) | Per-minute burst cap per hashed IP (checked before cache lookup) |
| `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` | Optional | `false` | Set `"true"` only when ready to unhide Friends, DMs, Leaderboard, and Aura UI |

### 2. Warm the Starter AI Cache (Post-Deploy Step)

Run once after deploying migrations so all 4 homepage **"Try Ask AI"** starter chips return instantaneous cache hits for visitors:

```bash
cd web
npx tsx --env-file=.env.local scripts/warm_ai_cache.ts
```

### 3. Python Pipeline Setup (`pipeline/`)

```bash
cd pipeline
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
```

Daily scheduled ingestion runs via `.github/workflows/ingest-youtube.yml` (`10:00 UTC`) using GitHub Actions Secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `APIFY_TOKEN`, `GEMINI_API_KEY`, `DISCORD_WEBHOOK_URL`).

---

## Testing & Verification Matrix

| Suite | Command | Verified Result |
|---|---|---|
| TypeScript Strict Check | `cd web && npx tsc --noEmit` | 0 errors |
| ESLint | `cd web && npm run lint` | 0 errors |
| Frontend Unit & Contract Tests | `cd web && npm test` | **30 files / 315 tests passed** |
| Production Next.js Build | `cd web && npm run build` | Compiled cleanly; ISR preserved on `/` (`1h`), `/guidelines` (`1h`), `/status` (`5m`); static `/architecture` |
| Python Pipeline Tests | `cd pipeline && pytest` | **125 tests passed** |
| Live Supabase `anon` RLS Audit | SQL privilege & RPC exposure verification | 0 leaks on restricted tables (`video_transcripts`, `anon_ai_rate_limits`, `ai_request_telemetry`, `user_bookmarks`, `pipeline_runs`, private profile columns) |
| Playwright Multi-Viewport Audit | `390×844`, `768×1024`, `1440×900` across 8 public routes | 0 console errors, 0 horizontal overflow, Gym-Floor/Nerd & Dark/Light verified |
