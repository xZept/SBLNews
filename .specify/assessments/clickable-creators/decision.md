# Decision: Clickable Creators & Creator-Scoped Search

- **Slug**: clickable-creators
- **Decided**: 2027-01-02
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | Direct codebase inspection confirms creator names are dead `<span>` text on `StudyCard` (`study-card.tsx:76`) and external-only YouTube links on `MetadataBreakdown` (`metadata-breakdown.tsx:116-123`), giving users no 1-click path to browse or search a creator's catalog inside SBL News. |
| Evidence strength | adequate | High-confidence internal evidence confirms database indexes, `creator_slug`, `getFeedStudiesPage`, `searchStudiesHybrid`, `/search?channel_id=...`, and `match_video_transcript_chunks` already exist (`research.md` overall confidence: `medium`), though live production active-creator counts and usage telemetry are not recorded in the repo. |
| Value vs. inaction | strong | Curated SBL creators are the primary content unit of SBL News; unlocking 1-click creator browsing and creator-scoped search from every card and breakdown removes manual filter friction while preserving direct YouTube attribution. |
| Feasibility / appetite | strong | Option B fits a bounded `small–medium` appetite by reusing existing `channel_id` query/search functions, `STUDY_SUMMARY_COLUMNS` egress-safe projections, `StudyCard`, `ArcadePagination`, and `/search` Ask AI handoff without adding Route Handlers or third-party dependencies. |
| Strategic fit | adequate | Honors Principles I–IV (`$0/month` free-tier, attribution-first embeds & non-affiliation policy, zero raw transcript exposure, Neo-Brutalist Sky Blue tokens, explicit projections), while Principle V's 13-route cap requires an explicit `MINOR` constitution amendment (`13 -> 14` user-facing routes) to authorize a dedicated creator page route. |
| Risk posture | strong | Major risks—Principle V route governance, `public.creators` (`is_active = true` public RLS) vs. `public.curated_channels` (`studies.channel_id` FK) resolution, preserving outbound YouTube links per `/guide#disclaimer`, and avoiding duplicate Ask AI UI bloat—are all identified with clear mitigations. |

## Verdict & Rationale

**Verdict: `go`** with **Option B — Lightweight Dedicated Creator Pages**. Problem validity, value vs. inaction, feasibility/appetite, and risk posture all rate `strong`, and evidence strength and strategic fit rate `adequate`. Because the underlying PostgreSQL schema and query layer (`studies.channel_id`, `creators.creator_slug`, `getFeedStudiesPage`, `searchStudiesHybrid`, and `match_video_transcript_chunks`) already support creator-level filtering and hybrid search, a lightweight dedicated creator page delivers a clean, shareable destination for browsing and searching within a single creator's videos at modest engineering cost. The primary governance checkpoint—authorizing a 14th user-facing page route under Constitution Principle V via a `MINOR` constitution amendment (or selecting Option A if keeping strictly to 13 routes)—is explicitly flagged for the specification and planning gates.

## If needs-clarification

- N/A (Verdict is `go`; open design and governance items are carried forward below for `/speckit-specify` / `/speckit-clarify` and `/speckit-constitution`.)

## If go — Handoff to `/speckit-specify`

- **Problem**: SBL News visitors who discover a helpful creator video cannot click the creator's name to stay within SBL News and browse that creator's indexed videos or search strictly within them, because creator names are non-interactive text on feed/search cards and external-only YouTube links on video detail pages.
- **Chosen approach**: **Option B — Lightweight Dedicated Creator Pages**:
  1. **Clickable Creator Attribution Across Video Surfaces**: Convert creator names on feed/search cards (`StudyCard`, plus any compact preview/citation cards where appropriate) and video detail pages (`MetadataBreakdown`) into internal links to that creator's dedicated page, while keeping an explicit outbound YouTube channel link accessible on both video detail pages and the creator page header so watch credit and `/guide#disclaimer` attribution principles remain intact.
  2. **Dedicated Creator Page (Compact Neo-Brutalist Header + Paginated Videos)**: Render a dedicated, shareable creator route featuring a compact `Silkscreen` `h1` creator header (display name, indexed published video count, direct external YouTube channel CTA, and concise non-affiliation cue) followed by a paginated, filterable/sortable list of that creator's published video breakdowns inside the `max-w-4xl` reading column using `STUDY_SUMMARY_COLUMNS` and `StudyCard`.
  3. **Creator-Scoped Search**: Provide a search bar on the creator page scoped strictly to that creator (`channel_id`), supporting standard public hybrid keyword + `pgvector` search across that creator's published videos and clean handoff (e.g. `/search?channel_id=...&ai=1&q=...` or scoped `/search`) for `"Ask AI"` synthesis without duplicating the full `AiSearchWorkspace` implementation.
  4. **Resilient Creator Slug / Channel Resolution**: Resolve creators cleanly across `public.creators` (`creator_slug`, `youtube_channel_id`) and `public.curated_channels` (`channel_id`, `display_name`, `channel_url`) so published videos remain navigable even if a channel is inactive or lacks an active `public.creators` row.
- **In scope / out of scope**:
  - *In scope*: Clickable creator links on video cards and video detail pages; lightweight dedicated creator page route with outbound YouTube channel link, video count, creator-scoped standard hybrid search + `"Ask AI"` handoff, and paginated video breakdowns; resilient `creator_slug` / `channel_id` lookup respecting RLS and `STUDY_SUMMARY_COLUMNS` egress bounds; Neo-Brutalist Sky Blue Dark/Light & `Gym-Floor`/`Nerd` mode compliance; Vitest unit tests and Playwright MCP verification; `MINOR` constitution amendment (`2.5.0 -> 2.6.0`) expanding Principle V approved user-facing routes from `13 -> 14` (and updating `/guide` if warranted).
  - *Out of scope*: Creator accounts, logins, or social/messaging features; syncing YouTube avatars, banners, bios, or subscriber counts; per-creator consensus analytics dashboards; a separate `/creators` directory index page (unless explicitly added); changes to `/pipeline` ingestion, transcription, or `/admin/review` moderation; exposing raw transcripts or `chunk_text` to clients; new Next.js Route Handlers.
- **Success metrics**:
  - `1` click from any video card or video breakdown detail header showing a mapped creator to reach that creator's video listing inside SBL News.
  - `100%` of searches initiated from a creator's page execute scoped to that creator's `channel_id` without losing creator context.
  - Direct outbound YouTube channel links remain visible and 1-click accessible on both the creator page header and `/study/[id]`.
  - Zero `SELECT *`, zero raw transcript/chunk exposure, zero new Route Handlers, and clean `tsc --noEmit`, ESLint, Vitest, `npm run build`, and Playwright MCP verification across Dark/Light themes and `390x844` / `768x1024` / `1440x900` viewports.
- **Carried-forward open questions**:
  - Confirm owner approval for a `MINOR` Constitution Principle V amendment (`2.5.0 -> 2.6.0`, `13 -> 14` approved user-facing page routes) vs. falling back to Option A (pre-filtered `/feed` / `/search` with zero new routes).
  - Confirm canonical URL shape (e.g., `/creators/[slug]` vs. `/creator/[slug]`) and fallback behavior when a `studies.channel_id` row is inactive in `public.creators` (whose anon `SELECT` RLS policy requires `is_active = true`) or exists only in `public.curated_channels` (which has public `SELECT` RLS).
  - Confirm whether creator-scoped standard search renders inline on the creator page (via URL query param or client filter) or navigates to `/search?channel_id=...&q=...` alongside `"Ask AI"` handoff (`/search?channel_id=...&ai=1&q=...`).
  - Confirm caching strategy for the new creator route under Principle I (e.g., ISR `revalidate = 3600` with client-island search/filtering vs. dynamic rendering if `searchParams` are read on the server).
