# Idea Research: User & Admin UX Improvements (Round 2)

- **Slug**: ux-improvement-2
- **Created**: 2026-12-19T23:57:06+08:00
- **Evidence confidence (overall)**: high (for codebase facts and gaps); low (for live usage volume, user complaints, and SBL domain prioritization)

## Users & Demand

- **Site administrators lack bulk moderation in `/admin/review`**: `PendingStudiesTable` (`web/src/components/admin/pending-studies-table.tsx`) only supports per-row `Approve` / `Reject` buttons backed by single-item `moderateStudyAction({ studyId, decision })` and single `pendingId` loading state. When multiple videos are queued after a pipeline run, admins must click and wait sequentially for each row. — [source: `web/src/components/admin/pending-studies-table.tsx`, `web/src/lib/actions/moderation.ts`] (confidence: high)
- **Site administrators have no UI to add or manage curated channels**: Despite database RLS policies and grants already existing for admin CRUD on both `public.curated_channels` and `public.creators`, there is no admin form or table in `/web` to add a new YouTube channel, resolve placeholder names, or toggle `is_active`. — [source: `web/src/app/admin/review/page.tsx`, `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`] (confidence: high)
- **End-user and admin confusion from inconsistent variable naming & length**: Current variable names in `public.guidelines` mix question forms (`How Many Days Per Week Should You Train`), title-cased clickbait-style titles (`Best Training Split For Your Schedule`), short noun phrases (`Sets per Session`, `Supplementation`), slash-joined compound names (`Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency`), and mixed British/American spelling (`Prioritisation`, `Individualising`). One seeded name is **87 characters long**, which exceeds the `maxLength={80}` constraint in `GuidelineVariableForm` — meaning admins cannot even re-save that existing variable in the Edit form without shortening its name. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `web/src/components/guidelines/guideline-variable-form.tsx`] (confidence: high)
- **Hardcoded "19" variable count across UI surfaces**: Hardcoded references to `19` appear in `FilterBar` (`All 19 Variables`), `/guidelines` metadata and header description (`19-variable Living Evidence Matrix`), and `/admin/review` header (`19-variable Consensus Drift diffs`). Adding more variables will make these strings inaccurate immediately. — [source: `web/src/components/feed/filter-bar.tsx#L433`, `web/src/app/guidelines/page.tsx#L16-L36`, `web/src/app/admin/review/page.tsx#L58`] (confidence: high)
- **Stale pipeline terminology in `/admin/review` copy**: Although Constitution v2.2.0 migrated ingestion to YouTube Data API v3 + Two-Tier Apify Free-Tier Transcript Waterfall, `/admin/review` still displays `"Supadata Native-Only Monthly Budget"`, `"Native Captions Only"`, `"Native English captions only."`, and `"Scheduled RSS"` badges. — [source: `.specify/memory/constitution.md`, `web/src/app/admin/review/page.tsx#L74-L99`, `web/src/components/admin/manual-video-submission-form.tsx#L76`, `web/src/components/admin/pending-studies-table.tsx#L104`] (confidence: high)
- **End-user UX gaps observed in existing `/web` components**:
  - **No client-side search, hub filter, or jump bar on `/guidelines`**: All variable cards render in a 4-column grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4`); as the variable count grows past 19, scanning becomes progressively harder. — [source: `web/src/components/guidelines/variable-directory.tsx`] (confidence: high)
  - **No "Reset / Clear Filters" button in `FilterBar`**: When users combine hub pills, channel dropdown, variable dropdown, `Research Anchored`, and `Trained Focus` toggles, clearing them requires manually undoing each control. — [source: `web/src/components/feed/filter-bar.tsx`] (confidence: high)
  - **Raw slug formatting on cards and claims**: `formatGuidelineSlug(slug)` title-cases hyphenated slugs instead of displaying the canonical `variable_name`, so if variable names are rephrased/standardized while slugs remain immutable, feed cards and pending review claims would show the *old* slug wording instead of the standardized name. — [source: `web/src/lib/queries/study-badges.ts#L98-L104`, `web/src/components/feed/study-card.tsx#L93-L97`, `web/src/components/admin/pending-studies-table.tsx#L140-L144`] (confidence: high)
- **Actual user demand & prioritization of specific SBL variables**: No analytics, support tickets, or user survey data exist in the repository quantifying how often admins bulk-approve, how many channels are pending onboarding, or which end-user friction points hurt retention most. — [source: ASSUMPTION — no telemetry/analytics files present in repo] (confidence: low)

## Prior Art

- **Round 1 UX Assessment (`ux-improvement`, 2026-12-01)**: Previously completed and marked `go`, covering admin edit/delete of guideline variables, upgraded `ArcadePagination` (5-page window, start/end jumps, custom page input), `/admin/review` queue pagination, and searchable `StudySearchSelector`. All four items are already implemented in `/web`. — [source: `.specify/assessments/ux-improvement/decision.md`, `web/src/components/guidelines/guideline-variable-form.tsx`, `web/src/components/ui/arcade-pagination.tsx`, `web/src/components/ui/study-search-selector.tsx`] (confidence: high)
- **Creator-Video & 19-Variable Guidelines Pivot (`0015_creator_video_guidelines_pivot.sql`)**: Replaced the original 5 academic variables (`0005_seed_guidelines.sql`) with 19 canonical variables across 3 hubs (*Program Design & Volume*, *Execution, Selection & Intensity*, *Recovery, Nutrition & Progress*), and created `public.curated_channels` with full admin RLS policies (`INSERT`, `UPDATE`, `DELETE`) and `GRANT`s. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `supabase/migrations/0016_update_curated_channels.sql`] (confidence: high)
- **New YouTube Data API v3 + Apify Pipeline (`20261218162712_youtube_ingestion_pipeline.sql`)**: Introduced a separate set of tables (`public.creators`, `public.creator_videos`, `public.video_transcripts`, `public.guideline_diffs`, `public.pipeline_runs`) that `/pipeline/discover_youtube.py` actively reads from (`public.creators`), while `/web` still reads from `public.curated_channels` and `public.studies`. — [source: `pipeline/discover_youtube.py#L1-L40`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`, `web/src/lib/queries/studies.ts`] (confidence: high)

## Market & Context

- **Current workaround for adding channels**: Admins currently edit SQL migration files (`0016_update_curated_channels.sql`, `20261218162712_youtube_ingestion_pipeline.sql`) or manually insert rows in Supabase Table Editor. Two of the six seeded channels still have placeholder names (`Pending Resolve 5`, `Pending Resolve 6`) and only 1 of 6 (`Hypertrophy Academy`) is `is_active = true`. — [source: `supabase/migrations/0016_update_curated_channels.sql`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql#L198-L205`] (confidence: high)
- **Cost of doing nothing**:
  - Admins face manual SQL edits to onboard/activate channels (high error risk given the dual `curated_channels` / `creators` tables).
  - Variable names stay inconsistent, one variable cannot be saved as-is due to `maxLength={80}`, and feed/claim badges drift out of sync with standardized names.
  - Stale Supadata/RSS labels in `/admin/review` mislead admins during moderation.
- **Additional UX opportunities surfaced by the codebase audit** (informational evidence; not yet prioritized or designed):
  - Feed `FilterBar`: add a "Clear filters" reset control and replace hardcoded `All 19 Variables` with a dynamic count.
  - `/guidelines`: add a lightweight client-side filter/search or quick-jump anchor nav as variable count grows beyond 19.
  - Display canonical `variable_name` (looked up by `slug`) instead of `formatGuidelineSlug(slug)` on `StudyCard` and `PendingStudiesTable` claims.
  - Align `/admin/review` labels with the current YouTube Data API v3 + Apify pipeline (and surface `pipeline_runs` status if/when `/web` connects to the new tables).
  - Add optimistic/clear partial-failure reporting for bulk actions in `PendingStudiesTable`.

## Data & Constraints

- **Critical dual-table divergence (`curated_channels` vs. `creators`)**: `/web` reads `public.curated_channels`, `public.studies`, `public.consensus_drift_alerts`, and `public.video_ingestion_ledger`. `/pipeline/discover_youtube.py` reads `public.creators` and writes `public.creator_videos`. Adding a channel in `/web` without reconciling or writing to the table `/pipeline` actually polls will silently fail to discover videos from that channel. — [source: `pipeline/discover_youtube.py#L1-L40`, `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`] (confidence: high)
- **Constitution v2.2.0 — Route & Stack Limits**:
  - Scoped to 8 approved page routes (`/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, `/profile/[id]`) and 2 internal Route Handlers (`/auth/callback`, `/api/ai-search`). Channel management and bulk moderation must fit inside `/admin/review` (no new page route without a constitution amendment). — [source: `.specify/memory/constitution.md` Principle V] (confidence: high)
  - Public routes (`/`, `/guidelines`) must preserve ISR (`revalidate = 3600`) and `$0/month` free-tier egress guardrails (explicit column projections, no `SELECT *`). — [source: `.specify/memory/constitution.md` Principles I & IV] (confidence: high)
  - Neo-Brutalist Sky Blue Design System (no purple/violet/indigo, sharp corners, `Silkscreen` / `Space Grotesk` / `Inter` / `JetBrains Mono`, dark default + opt-in light). — [source: `.specify/memory/constitution.md` Principle III] (confidence: high)
- **Slug immutability & pipeline matching**: `GuidelineVariableForm` keeps `slug` immutable when editing an existing variable so `#var-<slug>` anchors, `studies.matched_guideline_slugs`, and pipeline slug matching do not break. — [source: `web/src/components/guidelines/guideline-variable-form.tsx#L156-L209`, `web/src/lib/actions/moderation.ts`] (confidence: high)
- **AI variable-to-video mapping (dynamic in `/web`, hardcoded to 19 in `/pipeline`)**: Manual video ingestion in `/web` (`manual-youtube-ingest.ts`) already queries all live rows from `public.guidelines` at runtime, passes their `slug`, `hub`, `practical_prescription`, and `consensus_summary` into the Gemini prompt, and accepts any slug in that live set—so newly added variables are mapped automatically for manually submitted videos. By contrast, scheduled ingestion in `/pipeline` (`ingest_apify.py` and `src/extraction/gemini_extractor.py`) fetches `public.guidelines` from Supabase but still enforces a hardcoded `CANONICAL_19_GUIDELINE_SLUGS` allowlist in `_format_guideline_baselines()` and Pydantic `@field_validator`s, meaning custom/new variables are currently dropped until `/pipeline` validates dynamically against the live `public.guidelines` rows. Existing (already-ingested) videos are not retroactively re-tagged when a new variable is added; admins can link an existing published video via the Anchor Study selector (`StudySearchSelector`). — [source: `web/src/lib/ingestion/manual-youtube-ingest.ts#L706-L780`, `pipeline/ingest_apify.py#L70-L241`, `pipeline/ingest_apify.py#L463-L473`, `pipeline/src/extraction/gemini_extractor.py#L20-L72`] (confidence: high)
- **Validation mismatch on `variable_name`**: DB allows arbitrary text, while `GuidelineVariableForm` enforces `maxLength={80}` — already violated by the 87-char `adjusting-frequency-experienced` variable name. — [source: `web/src/components/guidelines/guideline-variable-form.tsx#L183`, `supabase/migrations/0015_creator_video_guidelines_pivot.sql`] (confidence: high)
- **Preloaded queue cap**: `getPendingReviewQueue()` fetches at most `.limit(50)` pending studies and `.limit(50)` published studies. Bulk approve must account for this cap (e.g., selecting all on current page vs. all loaded items). — [source: `web/src/lib/queries/admin.ts#L154-L205`] (confidence: high)
- **SBL principles scope constraint**: The user specified *"adding more variables (based on SBL principles only)"*. Current 19 variables already cover frequency, split, days/week, sets/session, volume/experience, exercise order, minimalist vs. maximalist, exercise selection principles, rep ranges, intensity/RIR, failure, intra-session fatigue/rest, session length, fatigue/deloads, pain/injury, rates of progress, nutrition/sleep/stress, and supplementation. Notable SBL sub-topics *not* currently broken out as standalone variables include e.g. *range of motion / lengthened partials*, *tempo / eccentric control*, *progressive overload methods (double progression, etc.)*, *warm-up & ramp-up sets*, *split-out nutrition (protein/energy balance) vs. sleep & stress*, *periodization*, *autoregulation (RPE/RIR tracking)*, *mind-muscle connection / internal focus*, *unilateral vs. bilateral*, *advanced techniques (drop sets, rest-pause, myo-reps, supersets)*, *training age / beginner-to-advanced transitions*, and *hydration / cardio interference (concurrent training)*. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql` (existing 19) + ASSUMPTION (candidate SBL gaps require stakeholder selection)] (confidence: medium)

## Evidence Against the Idea

- **Risk of premature channel UI before table reconciliation**: Building an admin "Add Channel" form against `public.curated_channels` right now while `/pipeline/discover_youtube.py` polls `public.creators` risks creating a dead or split-brain feature where newly added channels are never ingested. — [source: `pipeline/discover_youtube.py`, `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`] (confidence: high)
- **Risk of over-fragmenting the variable matrix**: Adding too many fine-grained variables (beyond ~22–28) can dilute the Gemini extraction classifier's accuracy, create overlapping `Consensus Drift` alerts for a single video, and degrade scannability of the 4-column `/guidelines` grid and feed filter dropdown. — [source: `supabase/migrations/0015_creator_video_guidelines_pivot.sql`, `web/src/components/guidelines/variable-directory.tsx`, ASSUMPTION on LLM classification accuracy] (confidence: medium)
- **Constitution wording still references "19 canonical training variables"**: `.specify/memory/constitution.md` Principle II explicitly states *"19 canonical training variables grouped across 3 hubs"*. Expanding the variable count may warrant a minor/patch constitution wording update so specs stay aligned with governance. — [source: `.specify/memory/constitution.md` Principle II & V] (confidence: high)
- **Bulk approve vs. HITL quality risk**: One-click bulk approval reduces per-video verification friction, which could increase the chance of low-quality or misclassified summaries reaching the public feed if there is no clear preview or confirmation step. — [source: `.specify/memory/constitution.md` Principle II (HITL governance), ASSUMPTION] (confidence: medium)
- **Existing queue size may currently be small**: With only 1 of 6 channels active (`Hypertrophy Academy`), live pending queue volume may currently be low — making bulk approve a nice-to-have now rather than an urgent blocker, until more channels are activated. — [source: `supabase/migrations/0016_update_curated_channels.sql`, ASSUMPTION on live row count] (confidence: medium)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Should "Add New Channel" target `public.curated_channels`, `public.creators`, or wait/coordinate with a migration unifying `/web` and `/pipeline` on one channel table?]
- [NEEDS CLARIFICATION: For bulk approval in `/admin/review`, should it support only "Approve Selected" or also "Reject Selected", and should selection span only the current page or all loaded pending items?]
- [NEEDS CLARIFICATION: Which specific new SBL-principle variables should be added, and should any existing broad variables (like `Nutrition, Sleep and Stress Management`) be split instead of adding duplicates?]
- [NEEDS CLARIFICATION: What standardized naming convention should variable names follow (e.g., concise American-English Noun Phrases <= 45 chars, no questions or slashes), and should `slug` remain immutable so historical links and mappings do not break?]
- [NEEDS CLARIFICATION: Should the constitution's "19 canonical training variables" wording be updated to reflect a dynamic/updated variable count?]
- [NEEDS CLARIFICATION: Which of the additional codebase-evidenced UX improvements (dynamic counts instead of hardcoded "19", `variable_name` lookup instead of `formatGuidelineSlug`, `FilterBar` reset button, `/guidelines` search/hub jump bar, stale Supadata/RSS copy cleanup) are in scope for this round?]

## Sources

- Local repository inspection only (no external URLs fetched; URL Trust Policy not triggered).
- Key inspected files:
  - `.specify/memory/constitution.md`
  - `.specify/assessments/ux-improvement/decision.md`
  - `supabase/migrations/0005_seed_guidelines.sql`
  - `supabase/migrations/0015_creator_video_guidelines_pivot.sql`
  - `supabase/migrations/0016_update_curated_channels.sql`
  - `supabase/migrations/20261218162712_youtube_ingestion_pipeline.sql`
  - `pipeline/discover_youtube.py`
  - `web/src/app/page.tsx`
  - `web/src/app/guidelines/page.tsx`
  - `web/src/app/admin/review/page.tsx`
  - `web/src/components/admin/pending-studies-table.tsx`
  - `web/src/components/admin/manual-video-submission-form.tsx`
  - `web/src/components/feed/filter-bar.tsx`
  - `web/src/components/feed/study-card.tsx`
  - `web/src/components/guidelines/hub-grid.tsx`
  - `web/src/components/guidelines/variable-directory.tsx`
  - `web/src/components/guidelines/guideline-variable-form.tsx`
  - `web/src/components/layout/top-nav.tsx`
  - `web/src/lib/actions/moderation.ts`
  - `web/src/lib/queries/admin.ts`
  - `web/src/lib/queries/study-badges.ts`
  - `web/src/lib/validations/moderation.ts`
  - `web/src/lib/ingestion/manual-youtube-ingest.ts`
  - `pipeline/ingest_apify.py`
  - `pipeline/src/extraction/gemini_extractor.py`
