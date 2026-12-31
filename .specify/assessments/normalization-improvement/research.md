# Idea Research: Workout Split Ingestion & Normalization Pipeline

- **Slug**: normalization-improvement
- **Created**: 2026-12-31
- **Evidence confidence (overall)**: medium

## Users & Demand

- No production telemetry, support tickets, or user-interview records exist in the repository quantifying what percentage of Routine Checkup pastes come from Strong/Hevy exports vs. Excel/Google Sheets vs. freeform notes — [source: repo audit; no analytics dataset in repo] (confidence: low, ASSUMPTION)
- No recorded metrics exist in the repository for per-submission token cost, truncation frequency, critique inaccuracy rate, or how often users omit RIR/RPE in pasted splits — [source: repo audit; `ai_request_telemetry` logs only `endpoint`, `cacheHit`, `latencyMs`, `tierUsed` in `web/src/app/api/routine-checkup/route.ts#L168-L173` and `#L299-L304`] (confidence: high)
- Users already have a "Paste My Split" mode accepting up to 2,500 raw characters (`PasteRoutineInputSchema`) while the prompt builder truncates normalized input to 1,400 characters (`formatUserRoutineBlock`), meaning long/messy pastes (e.g., spreadsheet rows or multi-day app exports) can silently lose tail exercises before reaching the LLM — [source: `web/src/lib/routine-checkup/schema.ts#L49-L59`, `web/src/lib/routine-checkup/prompt-builder.ts#L76`] (confidence: high)
- Whether users will tolerate an extra "Confirm your parsed split" step before receiving a critique is untested — [source: ASSUMPTION] (confidence: low)

## Prior Art

- **Existing deterministic normalizer (`normalizePastedRoutine`)**: Already implemented in `web/src/lib/routine-checkup/normalizer.ts` as a pure, zero-token, synchronous function that normalizes line endings, replaces `\u00A0` and strips zero-width/BOM chars, removes separator-only and bare bullet lines, converts decorative bullets to `- `, collapses horizontal whitespace, and collapses 3+ blank lines to 1 blank line — [source: `web/src/lib/routine-checkup/normalizer.ts#L1-L53`] (confidence: high)
- **Prior assessment `checkup-improvement` (decided `go`)**: Scoped the first-generation deterministic normalizer + "Normalize formatting" UI button and 3-step quick-form refresh specifically to avoid extra LLM preprocessing token spend and remain within `$0/mo` free-tier constraints — [source: `.specify/assessments/checkup-improvement/decision.md#L1-L42`] (confidence: high)
- **Existing UI integration**: `RoutineCheckupClient` already exposes a `Normalize formatting` button wired to `normalizePastedRoutine` with a `"Formatted"` status indicator, and `normalizeRoutineCheckupCacheKey` hashes lowercased, whitespace-collapsed normalized text for cache reuse — [source: `web/src/components/routine-checkup/routine-checkup-client.tsx#L256-L286`, `web/src/lib/routine-checkup/cache-key.ts#L34-L47`] (confidence: high)
- **Existing output schema & prompt**: `RoutineCheckupOutputSchema` currently returns only `{ headline, weeklySetGuidance, items: [{ category: "keep" | "tweak" | "cut", title, gymFloorAction, nerdRationale, guidelineSlug, citationLabels }] }` — there is currently no numeric/letter score field, no tooltip criteria metadata, and no clean-data disclaimer in the schema or UI — [source: `web/src/lib/routine-checkup/schema.ts#L81-L97`, `web/src/lib/routine-checkup/prompt-builder.ts#L16-L37`] (confidence: high)
- **Existing safety & retrieval guards**: `assessWorkoutTextSafety` performs deterministic regex prompt-injection detection and a `WORKOUT_SIGNAL_PATTERN` check; `buildRoutineRetrievalQuery` uses the first 260 characters of normalized pasted text for hybrid `pgvector` retrieval — [source: `web/src/lib/routine-checkup/schema.ts#L105-L143`, `web/src/lib/routine-checkup/prompt-builder.ts#L53-L57`] (confidence: high)

## Market & Context

- **Status quo / cost of doing nothing**: Currently, `normalizePastedRoutine` handles only whitespace, line endings, bullets, and separator lines. It does **not** strip redundant metadata commonly present in Strong/Hevy/CSV/spreadsheet exports (e.g., timestamps, exact weights, rest timers, completed checkboxes, column headers) or normalize inconsistent sets/reps/RIR/frequency notation, and it silently slices past 1,400 characters. It also does not tell users what "clean data" looks like or expose a quality/program score — [source: `web/src/lib/routine-checkup/normalizer.ts#L1-L53`, `web/src/lib/routine-checkup/prompt-builder.ts#L76`] (confidence: high)
- **Third-party export formats**: Common training apps (Strong, Hevy) and spreadsheets (Excel/Google Sheets) export multi-line or CSV/TSV logs with repeated exercise headers, weights, notes, and timestamps that inflate character count without adding value for the 5 critique variables (muscle(s) trained, sets, reps, RIR/RPE, weekly frequency) — [source: ASSUMPTION; external app export schemas not fetched or verified in this repo] (confidence: medium)

## Data & Constraints

- **Token & egress budget (Constitution Principle IV)**: `/api/routine-checkup` must cap assembled `<training_playbook>` + `<retrieved_videos>` context strictly below **2,000 tokens** (`MAX_AI_CONTEXT_TOKENS = 1999`, ~3.5 chars/token), protecting Groq's 8,000 TPM free-tier limit. Note that `formatUserRoutineBlock` (`<user_routine>`, up to 1,400 chars ≈ 400 tokens) is added *on top of* `built.contextText` in `route.ts#L244` — [source: `.specify/memory/constitution.md#L112`, `web/src/lib/ai-search/context-builder.ts#L7-L9`, `web/src/app/api/routine-checkup/route.ts#L243-L244`] (confidence: high)
- **3-Tier `$0/mo` Failover & Output Budget (Constitution Principle I)**: Inference runs via native `fetch` (zero extra LLM SDKs) across Groq (`openai/gpt-oss-20b`), OpenRouter `:free`, and Gemini Free Tier, with 1 automatic JSON retry before quota refund — [source: `.specify/memory/constitution.md#L33-L37`, `web/src/app/api/routine-checkup/route.ts#L250-L273`] (confidence: high)
- **Cache size limit**: Cached JSON outputs are stored in Supabase only when `serializedJson.length <= 7900` — [source: `web/src/app/api/routine-checkup/route.ts#L287-L297`] (confidence: high)
- **No arbitrary LLM scoring (Constitution Principle II)**: *"Across both `/pipeline` and `/web`, an LLM MUST NEVER arbitrarily judge, rank, or score creator authority or evidence quality."* Any new score added to Routine Checkup must be carefully scrutinized against Principle II so its criteria are transparent, deterministic, or explicitly bounded to routine-completeness/split-adherence rather than creator authority or evidence quality — [source: `.specify/memory/constitution.md#L50`] (confidence: high)
- **Design system constraints (Constitution Principle III)**: Any new disclaimer or score/tooltip UI must follow Neo-Brutalist Sky Blue tokens, sharp radii (`<= 6px`), `JetBrains Mono` for metrics/badges, no purple/violet/indigo hues, no glassmorphism, and work in both Deep-Void Dark (`#070A12`) and Light (`[data-theme="light"]`) modes — [source: `.specify/memory/constitution.md#L61-L82`] (confidence: high)
- **Approved routes (Constitution Principle V)**: Changes must stay within `/routine-checkup` and `/api/routine-checkup`; no new routes — [source: `.specify/memory/constitution.md#L127-L141`] (confidence: high)

## Evidence Against the Idea

- **Prior deterministic normalization already shipped**: The repo already has `normalizePastedRoutine` plus a `Normalize formatting` button from `checkup-improvement`, so incremental whitespace/bullet cleanup has already been captured; further gains depend on whether real users actually paste messy Strong/Hevy/spreadsheet formats that break or truncate under the current 1,400-char limit — [source: `web/src/lib/routine-checkup/normalizer.ts`, `.specify/assessments/checkup-improvement/decision.md`] (confidence: high)
- **Silent truncation may already be rare for typical splits**: Most weekly splits described in plain text fit under 1,400 characters (~300–350 words). Without paste-length or truncation telemetry, it is unverified how often real submissions hit the 1,400-character ceiling — [source: ASSUMPTION] (confidence: low)
- **Adding a "Confirm your parsed split" step adds UX friction**: Requiring an intermediate confirmation screen could reduce completion rates compared to one-click submission, especially on mobile — [source: ASSUMPTION] (confidence: medium)
- **Free-tier budget limits LLM-based parsing**: Using an extra LLM call to parse messy input doubles request latency and consumes scarce Groq/OpenRouter/Gemini free-tier quota — [source: `.specify/memory/constitution.md#L33-L37`, `#L112`] (confidence: high)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: What percentage of pasted inputs come from structured exports (Strong, Hevy, Excel/CSV) vs. freeform notes?]
- [NEEDS CLARIFICATION: What is the current average token cost, paste character length distribution, and critique failure/retry rate per submission?]
- [NEEDS CLARIFICATION: How often do users omit proximity-to-failure (RIR/RPE) data in pasted splits?]
- [NEEDS CLARIFICATION: Will users tolerate a brief "Confirm your parsed split" step before receiving their critique, or should parsing remain inline/one-click?]
- [NEEDS CLARIFICATION: What exact definition of "clean data" should the disclaimer communicate (e.g., all 5 variables present: muscle, sets, reps, RIR/RPE, weekly frequency)?]
- [NEEDS CLARIFICATION: Should the new score measure **input data completeness** (deterministic, 0 LLM tokens, e.g., how many of the 5 variables are present) or **routine quality / adherence to Playbook guidelines** (and if the latter, how to keep it deterministic/grounded per Constitution Principle II)?]

## Sources

- Repository files inspected read-only (no external URLs fetched):
  - `web/src/lib/routine-checkup/normalizer.ts`
  - `web/src/lib/routine-checkup/prompt-builder.ts`
  - `web/src/lib/routine-checkup/schema.ts`
  - `web/src/lib/routine-checkup/cache-key.ts`
  - `web/src/app/api/routine-checkup/route.ts`
  - `web/src/components/routine-checkup/routine-checkup-client.tsx`
  - `web/src/lib/ai-search/context-builder.ts`
  - `.specify/assessments/checkup-improvement/decision.md`
  - `.specify/memory/constitution.md`
