# Feature Specification: Open Ask AI, Starter Chips & Timestamped Video Jumps

**Feature Branch**: `feat/prelaunch-yoonet-upgrade`

**Created**: 2026-12-29

**Status**: Approved

**Input**: Bundle 2 (`021-open-ai-search-and-timestamps`) — Remove hard OAuth wall on Ask AI (open normalized cached answers with burst protection + 3 free uncached queries per rolling 24h per salted SHA-256 hashed IP with refund on failure and non-blocking sign-in CTA at cap), add 4 practical "Try Ask AI" starter chips under the hero search bar with an idempotent cache-warming script reusing exact query normalization, and add optional validated `start_seconds` timestamped YouTube jumps (`?t=<seconds>`) across `pipeline/` and `/web`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Anonymous Visitors Get Instant Cached & Free Trial Ask AI Answers (Priority: P1)

A first-time lifter lands on `/` without an account and clicks a practical starter chip or types a training question into Ask AI. If a normalized cached synthesis exists, it renders immediately with zero sign-in wall and zero quota deducted (guarded by burst protection against scraping). If the question is uncached, the visitor receives up to 3 free streamed, citation-grounded syntheses per rolling 24-hour window (tracked via salted SHA-256 IP hash with zero raw IPs stored). If upstream providers fail or 0 videos match, their free credit is refunded automatically. Once all 3 free uncached queries are used, a clear non-blocking sign-in CTA invites them to sign in for higher daily quota and synced bookmarks while cached queries remain open.

**Why this priority**: Removing the hard OAuth wall eliminates the #1 pre-launch bounce barrier while preserving $0/month cost safety.

**Independent Test**: Call `GET` and `POST /api/ai-search` unauthenticated: confirm cache hit returns `200` with `0` quota used; confirm 3 uncached requests succeed, failures refund quota, and the 4th uncached request returns `429 ANON_QUOTA_EXCEEDED` with sign-in metadata.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor submits a question whose normalized key is cached, **When** `POST /api/ai-search` runs, **Then** the cached synthesis streams/returns immediately with `cached: true` and does not consume any of their 3 anonymous uncached credits.
2. **Given** an unauthenticated visitor submits an uncached question and has remaining 24-hour allowance, **When** `POST /api/ai-search` runs, **Then** the hashed-IP counter increments atomically, SSE synthesis streams with citations (zero raw transcripts), and the result is cached for subsequent visitors.
3. **Given** an unauthenticated visitor exhausts 3 uncached queries in 24 hours, **When** they submit a 4th uncached query, **Then** `/api/ai-search` returns `429` (`ANON_QUOTA_EXCEEDED`) and the UI shows a non-blocking sign-in CTA explaining signed-in benefits.
4. **Given** all 3 LLM tiers fail or 0 videos match an uncached query, **When** `/api/ai-search` handles the failure, **Then** the visitor's anonymous or authenticated quota credit is refunded atomically.

---

### User Story 2 - Hero "Try Ask AI" Starter Chips & Pre-Warmed Cache (Priority: P1)

Below the hero search bar on `/`, 4 practical one-click starter chips (*"How many sets per week for muscle growth?"*, *"Are drop sets worth the fatigue?"*, *"How long should I rest between sets?"*, *"Should I train every set to failure?"*) let visitors experience Ask AI in a single tap. An idempotent cache-warming CLI (`web/scripts/warm_ai_cache.ts`) uses the exact same `normalizeAiQueryKey` helper as `/api/ai-search` so clicking any starter chip serves fast from cache.

**Why this priority**: Makes Ask AI immediately discoverable and fast on first visit without burning live LLM tokens on repeated demo clicks.

**Independent Test**: Click a starter chip on `/` as a signed-out visitor and verify navigation to `/search?ai=1&q=...` triggers Ask AI automatically; run `warm_ai_cache` dry-run/test verifying exact cache-key parity with `normalizeAiQueryKey`.

---

### User Story 3 - Timestamped YouTube Jumps (`?t=<seconds>`) Across Pipeline & Web (Priority: P2)

During ingestion (`pipeline/` and manual admin ingestion), Gemini optionally extracts `start_seconds` (anchored to `[125s]` transcript segments) for each training claim, clamped deterministically to `0 <= start_seconds <= video_duration_seconds` (or `null` when absent). On `Video Breakdown` (`/study/[id]`) and in Ask AI citation cards, claims with valid `start_seconds` render clickable timestamp pills (e.g., `▶ 04:12`) that seek the embedded YouTube player or open `https://www.youtube.com/watch?v=...&t=252s`. Legacy videos without `start_seconds` continue rendering cleanly without broken chips.

**Why this priority**: Turns video breakdowns and AI citations into instant, verifiable proof at the exact moment a creator makes a claim.

**Independent Test**: Validate `ExtractedClaim` with valid, missing, negative, and over-duration `start_seconds` in both Vitest and pytest; verify clicking a timestamp pill updates the embed `src` with `start=<sec>&autoplay=1` and outbound YouTube links append `&t=<sec>s`.

---

### Edge Cases

- **Missing/spoofed IP headers**: Extract first valid IP from `x-vercel-forwarded-for`, `x-real-ip`, or `x-forwarded-for`, falling back to `"unknown-anon"` bucket so missing headers never bypass rate limits.
- **Burst scraping**: Enforce a per-IP-hash sliding 60-second burst cap (`AI_ANON_BURST_PER_MIN`, default `15`) before cache lookup so scrapers cannot hammer cached endpoints.
- **Out-of-range timestamps**: Negative numbers, NaN, or timestamps exceeding `duration_seconds` are clamped or discarded (`null`) deterministically in both Python and TypeScript.
- **Zero raw transcript leakage**: SSE `meta`, `delta`, `done`, and `error` events contain strictly structured summaries, claims, and optional `start_seconds`—never raw transcript segments.

## Requirements *(mandatory)*

- **FR-001**: `/api/ai-search` MUST allow unauthenticated visitors to receive normalized cached syntheses via server-side `service_role` lookup guarded by per-IP-hash burst protection (`anon` MUST NOT have direct table `SELECT` on `public.ai_search_cache`).
- **FR-002**: `/api/ai-search` MUST allow unauthenticated visitors up to `3` free uncached queries per rolling 24-hour window per salted SHA-256 hashed IP (`AI_RATE_LIMIT_SALT`), enforced atomically via `service_role` PostgreSQL RPCs with zero raw IP addresses stored or logged, and automatic refund on 0 matches or upstream provider failure.
- **FR-003**: Exhausting anonymous uncached quota MUST return `429` (`ANON_QUOTA_EXCEEDED`) and render a non-blocking OAuth sign-in CTA in the UI; authenticated users MUST retain existing daily quota and admin-unlimited semantics.
- **FR-004**: `/api/ai-search` MUST log sanitized latency and cache-hit metrics (`endpoint`, `cache_hit`, `latency_ms`, `tier_used`) to `public.ai_request_telemetry` (zero query text, zero IP, zero user ID) to power `/status` in Bundle 4.
- **FR-005**: Hero search bar on `/` MUST render 4 practical `"Try Ask AI"` starter chips wired to `/search?ai=1&q=...` without blocking signed-out users, paired with an idempotent `web/scripts/warm_ai_cache.ts` CLI reusing `normalizeAiQueryKey`.
- **FR-006**: `pipeline/` (`ingest_apify.py`, `src/models.py`, `src/extraction/gemini_extractor.py`) and `web/src/lib/ingestion/manual-youtube-ingest.ts` MUST support optional `start_seconds?: number | null` on `ExtractedClaim`, clamped to `0 <= t <= duration_seconds` and 100% backward-compatible with legacy records.
- **FR-007**: `VideoEmbedPlayer`, `MetadataBreakdown`, and `AiSynthesisPanel` MUST render clickable formatted timestamp jump pills (`MM:SS` / `H:MM:SS`) whenever valid `start_seconds` is present, seeking the embedded player or linking to `youtube.com/watch?v=<id>&t=<seconds>s`.

## Success Criteria *(mandatory)*

- **SC-001**: Signed-out visitors receive cached Ask AI answers immediately and up to 3 uncached answers per 24h without seeing a hard OAuth wall.
- **SC-002**: Zero raw IP addresses and zero raw transcripts appear in Supabase tables, logs, or SSE payloads.
- **SC-003**: Cache-warming script generates identical `cache_key` SHA-256 hashes to `/api/ai-search` for all 4 starter chips.
- **SC-004**: Both legacy claims (without `start_seconds`) and timestamped claims (with `start_seconds`) validate and render cleanly across Vitest and pytest suites.
