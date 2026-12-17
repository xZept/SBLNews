# Technical Research: Creator-Video-Driven Guideline Updates

**Feature**: `013-creator-video-guidelines`  
**Date**: 2026-12-17  
**Status**: Complete (all clarifications and technical decisions resolved)

---

## 1. YouTube Long-Form Channel Polling & Transient Retry Strategy

- **Decision**: Poll each active channel in the 6-channel curated allowlist via YouTube's long-form Atom RSS feed (`https://www.youtube.com/feeds/videos.xml?playlist_id=UULF{channel_suffix}`, derived deterministically by replacing the leading `UC` of each 24-character channel ID with `UULF`) using `httpx` + `feedparser` inside `/pipeline` on the daily GitHub Actions cron (`0 6 * * *`). Wrap each channel request in bounded exponential backoff (`3` attempts, `1.5s -> 3.0s -> 6.0s` jittered delays, `10s` timeout) with per-channel fault isolation so an intermittent `404`/`500` on one channel never aborts the batch for the remaining channels.
- **Rationale**:
  - Standard YouTube channel RSS (`feeds/videos.xml?channel_id=UC...`) mixes YouTube Shorts into the 15-item window, which would risk wasting native transcript credits on short-form clips and violates FR-002.
  - The `UULF` ("User Uploads Long-Form") playlist feed deterministically excludes YouTube Shorts at the feed layer with zero API key or quota cost, and requires no new Python dependencies (`httpx` and `feedparser` are already in `pipeline/pyproject.toml`).
  - Adding a lightweight secondary guard (rejecting URLs containing `/shorts/` or `duration_seconds < 120` when duration metadata is present) ensures short-form clips are excluded even if YouTube feed behavior shifts.
  - Given `< 100` combined long-form videos/month across 6 channels (~3–4 videos/channel/week), YouTube's 15-video RSS window easily spans multi-day catch-up if a single daily run encounters transient datacenter HTTP errors.
- **Alternatives Considered**:
  - *YouTube Data API v3 (`playlistItems.list` + `videos.list`)*: Adds Google Cloud project quota management overhead when `UULF` Atom XML already provides `yt:videoId`, `yt:channelId`, `title`, `author`, `published`, and `media:description` (for creator-cited DOI/PubMed extraction) for free.
  - *Paid residential proxies or headless browser scraping*: Rejected under Constitution Principle I (`$0/month` free-tier first, no extra scraper SDKs).

---

## 2. Native-Only Transcript Retrieval & `< 100` Credit/Month Budget Guard

- **Decision**: Retrieve video captions exclusively via direct HTTP `GET https://api.supadata.ai/v1/transcript?url={youtube_url}&mode=native&text=true&lang=en` authenticated with the `x-api-key: $SUPADATA_API_KEY` header using `httpx` in `/pipeline` and native `fetch` in `/web` (zero Supadata SDK dependencies). Gate every Supadata request behind an atomic PostgreSQL credit-reservation ledger (`public.video_ingestion_ledger` + `reserve_supadata_credit` RPC) capped at `SUPADATA_MONTHLY_CREDIT_CAP` (default `95`, hard ceiling `99` credits per UTC `YYYY-MM` billing month).
- **Rationale**:
  - Passing `mode=native` explicitly disables Supadata's `2 credits/minute` AI speech-to-text fallback (`mode=auto` / `mode=generate`), guaranteeing each successful caption fetch consumes at most `1` credit and missing-caption videos consume `0` fallback credits (FR-003, SC-002).
  - Recording `skipped_no_captions` and `deferred_quota_cap` outcomes in `public.video_ingestion_ledger` prevents daily cron runs from repeatedly re-polling Supadata for known uncaptioned videos and gives administrators clear status visibility in `/admin/review` (US4 Acceptance Scenario 2).
  - Using native HTTP requests rather than `@supadata/js` or `supadata` Python packages strictly complies with Constitution Principle I (*Stack & Dependency Discipline*: no extra scraper client SDKs).
- **Alternatives Considered**:
  - *`youtube-transcript-api` / direct `timedtext` scraping from GitHub Actions & Vercel IPs*: Frequently blocked by YouTube datacenter IP consent/bot challenges (`429` / Sign-in walls) without proxies.
  - *Supadata `mode=auto` (AI speech-to-text fallback)*: Rejected by FR-003 and Constitution Principle II because three 15-minute uncaptioned videos at `2 credits/min` (`90` credits) would exhaust the entire `100` credits/month free tier.

---

## 3. Zero Public Raw Transcript Architecture

- **Decision**: Hold raw transcript strings strictly in transient in-memory variables during structured claim extraction (`gemini-3.5-flash-lite`) and `768`-dim embedding generation (`gemini-embedding-001`), then discard them immediately. Neither `public.studies` nor `public.video_ingestion_ledger` will contain a `transcript` or `abstract_text` column, and legacy `abstract_text` will be dropped during migration.
- **Rationale**:
  - Eliminating any raw-transcript column from PostgreSQL makes public raw-transcript leakage structurally impossible across ISR pages (`/`, `/study/[id]`), hybrid search RPCs (`search_studies_hybrid`), `/api/ai-search` prompt context, and Supabase PostgREST/anon queries (FR-004, SC-003, Principle II & IV).
  - Also protects Supabase Free's `500 MB` database size limit and `5 GB/month` egress budget.
- **Alternatives Considered**:
  - *Storing raw transcripts in a private table or restricted column*: Rejected because raw transcripts are not needed after non-verbatim structured claims, summaries, and `768`-dim embeddings are persisted, and storing them creates unnecessary copyright/egress liability.

---

## 4. Database Evolution Strategy: Evolving `public.studies` In-Place vs. Separate `creator_videos` Table

- **Decision**: Permanently delete all legacy academic paper rows (`TRUNCATE TABLE public.ai_search_cache; DELETE FROM public.studies;` in sequential SQL migration `0015_creator_video_guidelines_pivot.sql`) and evolve `public.studies` in-place into the Creator Video Item table (keyed by `youtube_video_id UNIQUE NOT NULL`), paired with new tables `public.curated_channels` and `public.video_ingestion_ledger`.
- **Rationale**:
  - FR-001 mandates permanently deleting legacy academic paper records while preserving full commenting, sharing, and upvoting capabilities on the new creator-video feed items, and Principle V mandates retaining the `/study/[id]` detail/discussion route.
  - Across migrations `0002`–`0014`, `public.votes`, `public.comments`, `public.comment_endorsements`, `public.study_shares`, `public.recent_study_views`, `public.direct_messages`, `public.consensus_drift_alerts`, and `private.recompute_user_aura` are already wired with tested RLS policies, triggers, and foreign keys referencing `public.studies(id)`.
  - Deleting legacy academic rows and evolving `public.studies` columns in-place preserves 100% of social/community triggers, Aura scoring, DM attachments, and `/study/[id]` routing without duplicating tables or rewriting 1,100+ lines of socialization SQL.
  - Truncating `public.ai_search_cache` guarantees `/api/ai-search` never serves stale cached syntheses citing deleted academic papers (SC-005).
- **Alternatives Considered**:
  - *Creating a brand-new `public.creator_videos` table alongside or replacing `public.studies`*: Rejected because it would require rewriting every foreign key, RLS policy, and SECURITY DEFINER RPC in `votes`, `comments`, `study_shares`, `recent_study_views`, `direct_messages`, and `consensus_drift_alerts` for zero functional gain while the route remains `/study/[id]`.

---

## 5. Structured Claim Extraction, 19-Variable Mapping & False-Positive Diff Reduction (`<= 20%`)

- **Decision**: Expand `public.guidelines` from 5 variables to the 19 canonical training variables grouped under the 3 new `public.guideline_hub_type` enum values (`Program Design & Volume`, `Execution, Selection & Intensity`, `Recovery, Nutrition & Progress`). In Gemini extraction (`gemini-3.5-flash-lite` with Pydantic/JSON Schema validation at `temperature=0.1`), separate **topic tagging** (`matched_guideline_slugs`) from **guideline diff drafting** (`proposed_guideline_diffs`) by passing a compact snapshot (~1,100 tokens) of the 19 variables' current `practical_prescription` and `consensus_summary` into the extraction prompt.
- **Rationale**:
  - If every video that merely mentions "training volume" or "sets per session" generated a `Consensus Drift` alert, most diffs would be redundant restatements of existing guidance, breaching SC-004 (`<= 20%` false-positive diff rate) and violating the Zero-Diff Videos edge case.
  - Separating `matched_guideline_slugs` (all canonical variables discussed, used for feed badges and deterministic filtering) from `proposed_guideline_diffs` (emitted *only* when an extracted claim introduces a concrete update, boundary condition, or conflict against the current published guideline baseline) keeps feed/search tagging comprehensive while keeping `/admin/review` diffs high-signal.
  - Extracting creator-cited `research_anchors` (regex-validated DOI / PubMed URLs from the video description and transcript mentions) preserves optional peer-reviewed study grounding without polling PubMed/OpenAlex APIs (FR-005, US5).
- **Alternatives Considered**:
  - *Triggering a drift alert for every `matched_guideline_slugs` hit*: Rejected because routine educational videos restating settled prescriptions (e.g., `1.6–2.2 g/kg/day` protein) would flood `/admin/review` with >50% false-positive diffs.
  - *Two-pass LLM calls per video (one for claims, one for diff comparison)*: Unnecessary when the 19-variable baseline summary (~1,100 tokens) fits effortlessly inside a single `gemini-3.5-flash-lite` structured output call, saving 50% of daily Gemini Free Tier RPM/RPD requests.

---

## 6. Manual Creator Video URL Submission in `/admin/review` & Scoped Route Discipline

- **Decision**: Implement manual creator video URL submission as an RBAC-protected Next.js Server Action (`submitCreatorVideoUrlAction` in `web/src/lib/actions/moderation.ts`) invoked from a new `ManualVideoSubmissionForm` component inside `/admin/review` (replacing the retired academic-era `SecondaryCommentaryForm` as primary ingestion input while allowing optional research anchor links on items/guidelines). Use free YouTube oEmbed (`https://www.youtube.com/oembed?url=...&format=json`) for zero-credit title/channel resolution, native `fetch` to Supadata (`mode=native`) gated by `reserve_supadata_credit`, and native `fetch` to Gemini REST (`gemini-3.5-flash-lite` + `gemini-embedding-001`), plus expose `python -m src.cli ingest-url <youtube_url>` in `/pipeline` for CLI parity.
- **Rationale**:
  - Constitution Principle V strictly confines `/web` to the 8 user-facing page routes and 2 internal Route Handlers (`/auth/callback`, `/api/ai-search`), while Principle IV explicitly authorizes Zod-validated Next.js Server Actions for `/admin/review` mutations.
  - Executing single-URL ingestion synchronously via native `fetch` inside `submitCreatorVideoUrlAction` (4–8 seconds total wall time, well within Vercel Hobby's function timeout) gives the administrator immediate inline feedback—including instant notification when a submitted video lacks native captions (`skipped_no_captions`) without waiting minutes for an asynchronous GitHub Actions runner spin-up (US4 Acceptance Scenarios 1 & 2).
  - Manual submissions default to `publication_status = 'pending'` in the `/admin/review` Pending Videos Queue (and queue any `proposed_guideline_diffs` as pending `Consensus Drift` alerts) so administrators can verify attribution and optional research anchor links before publishing.
- **Alternatives Considered**:
  - *Adding a 3rd Next.js Route Handler (`/api/admin/ingest-url`)*: Rejected because Constitution Principle V strictly caps Route Handlers at 2 (`/auth/callback` and `/api/ai-search`).
  - *Triggering GitHub Actions `workflow_dispatch` asynchronously*: Rejected as the primary UX path because cold runner spin-up takes 45–90 seconds, preventing immediate missing-caption feedback in `/admin/review` and requiring a GitHub PAT secret inside Vercel.

---

## 7. Discord Webhook Review Notifications

- **Decision**: Dispatch concise Discord webhook embeds via standard HTTPS `POST $DISCORD_WEBHOOK_URL` (`httpx` in `/pipeline`, native `fetch` in `/web` Server Action) whenever a scheduled run or manual URL submission queues >= 1 pending creator video or >= 1 pending `Consensus Drift` guideline diff. Treat `DISCORD_WEBHOOK_URL` as non-fatal on transient delivery failure (log warning, `5s` timeout, single retry on `429`/`5xx`) so ingestion durability is never compromised by chat webhook hiccups.
- **Rationale**:
  - Discord webhooks are 100% free (`$0/month`), require zero bot hosting or SDK dependencies, and directly support the `< 48h` administrator review SLA (FR-010, SC-004).
- **Alternatives Considered**:
  - *Email alerts via Resend/SendGrid or Telegram bot webhooks*: Rejected to avoid third-party email quotas and because Telegram integration is explicitly deferred out of Phase 1 scope (FR-012).

---

## 8. Attribution-First YouTube Embeds & Design System Alignment

- **Decision**: Render creator videos on `/study/[id]` using the official YouTube privacy-enhanced iframe player (`https://www.youtube-nocookie.com/embed/{youtube_video_id}?rel=0`) inside a Neo-Brutalist `16:9` container paired with prominent channel attribution, publication date, direct outbound link (`Watch on YouTube`), structured non-verbatim claims, and optional peer-reviewed research anchor badges (`DOI` / `PubMed`). Map deterministic feed/search filters to the 3 Training Hubs, 19 Canonical Variables, 6 Curated Creator Channels, and `Research Anchored` flag while reusing the exact 5 Principle III semantic pastel badge tokens (`#A7F3D0`, `#BAE6FD`, `#FDE68A`, `#BBF7D0`, `#FED7AA`).
- **Rationale**:
  - Official `youtube-nocookie.com` embeds ensure views, watch-time attribution, and creator branding accrue directly to the creator while minimizing third-party tracking cookies on public `/study/[id]` loads (FR-006, Principle II).
  - Reusing existing Principle III semantic badge tokens and `max-w-4xl` (`896px`) canvas rules preserves visual continuity across all 8 routes with zero purple/gradient drift.
- **Alternatives Considered**:
  - *Custom video proxy or thumbnail-only display without official player*: Rejected by FR-006 and Principle II, which require the official embedded video player on detail pages alongside direct creator attribution.
