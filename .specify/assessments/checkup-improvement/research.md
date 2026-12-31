# Idea Research: Checkup Improvement (Formatting Normalization & Quick Form Updates)

- **Slug**: checkup-improvement
- **Created**: 2026-12-31
- **Evidence confidence (overall)**: medium

## Users & Demand

- Direct stakeholder request specifies replacing the sample-split loader with a "Normalize formatting" button to reduce errors when users paste messy text and maximize token efficiency, alongside four 3-step quick-form updates — [source: .specify/assessments/checkup-improvement/intake.md] (confidence: high, cited)
- No usage logs, support tickets, or telemetry showing how often users click "Load sample Upper/Lower split" vs. paste messy routines that fail validation or hit token truncation were found in the repository — [source: repo search; ASSUMPTION] (confidence: low, assumption)
- The current paste-mode input allows up to 2,500 characters in `PasteRoutineInputSchema` (`web/src/lib/routine-checkup/schema.ts`), while `formatUserRoutineBlock` (`web/src/lib/routine-checkup/prompt-builder.ts`) truncates pasted text to 1,400 characters when building the LLM prompt (`input.routineText.trim().slice(0, 1400)`). Extra whitespace/blank lines/decorative characters in pasted text consume that 1,400-character prompt budget directly — [source: web/src/lib/routine-checkup/schema.ts, web/src/lib/routine-checkup/prompt-builder.ts] (confidence: high, cited)

## Prior Art

- **Routine Checkup spec & implementation (`022-routine-checkup`)**: `specs/022-routine-checkup/spec.md` defines FR-001 with Paste Plain-Text Split (`20–2,500` chars) and 3-Step Quick Form (`Goal`, `Days/Week` `2–6`, `Priority Muscle`). All logic lives in `web/src/components/routine-checkup/routine-checkup-client.tsx`, `web/src/lib/routine-checkup/schema.ts`, `web/src/lib/routine-checkup/cache-key.ts`, `web/src/lib/routine-checkup/prompt-builder.ts`, and `web/src/app/api/routine-checkup/route.ts` — [source: specs/022-routine-checkup/spec.md, web/src/lib/routine-checkup/] (confidence: high, cited)
- **Existing whitespace normalization**: `normalizeRoutineCheckupCacheKey` (`web/src/lib/routine-checkup/cache-key.ts`) and `buildRoutineRetrievalQuery` (`web/src/lib/routine-checkup/prompt-builder.ts`) already collapse whitespace with `.replace(/\s+/g, " ").trim()`, whereas `formatUserRoutineBlock` preserves raw internal newlines/spacing up to 1,400 chars — [source: web/src/lib/routine-checkup/cache-key.ts, web/src/lib/routine-checkup/prompt-builder.ts] (confidence: high, cited)
- **Cross-app `Experience Level` terminology**: `Intermediate+` is used across multiple non-checkup surfaces — `web/src/lib/copy.ts` (`EXPERIENCE_LEVEL_OPTIONS`: `Beginner`, `Intermediate+`), `web/src/components/feed/filter-bar.tsx` (`Intermediate+ (Trained)`), `web/src/components/feed/study-card.tsx`, `web/src/components/search/ai-search-workspace.tsx`, `web/src/components/search/ai-synthesis-panel.tsx`, and `web/src/lib/queries/study-badges.ts` — with matching assertions in `web/tests/filter-bar.test.ts` and `web/tests/study-badges.test.ts` — [source: repo grep across web/src and web/tests] (confidence: high, cited)
- **Routine Checkup quick-form enums are isolated**: `RoutineGoalEnum`, `PriorityMuscleEnum`, `daysPerWeek` (`min(2).max(6)`), and `experienceLevel` (`"beginner" | "intermediate"`) in `web/src/lib/routine-checkup/schema.ts` are not stored as columns in Supabase migrations (only `endpoint IN ('ai_search', 'routine_checkup')` exists in `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql`) — [source: web/src/lib/routine-checkup/schema.ts, supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql] (confidence: high, cited)

## Market & Context

- Without normalization, users pasting notes from spreadsheets, PDFs, or messaging apps can waste part of the 1,400-character `formatUserRoutineBlock` budget on redundant spaces, bullets, or headers, potentially truncating lower-body/late-week days — [source: web/src/lib/routine-checkup/prompt-builder.ts; ASSUMPTION about user paste formats] (confidence: medium, cited code / assumption on user behavior)
- Removing `Load sample Upper/Lower split` removes the built-in one-click demo path for first-time visitors who want to preview `/routine-checkup` without typing a routine — [source: web/src/components/routine-checkup/routine-checkup-client.tsx] (confidence: high, cited)

## Data & Constraints

- **Prompt token budget**: `MAX_AI_CONTEXT_TOKENS = 1999` (`CHARS_PER_TOKEN = 3.5`) in `web/src/lib/ai-search/context-builder.ts` caps the `<training_playbook>` + `<retrieved_videos>` block; `formatUserRoutineBlock` independently caps pasted text at 1,400 chars (~400 tokens). Any AI-based normalizer would add latency, quota/failover complexity, and token cost before the main audit, whereas deterministic normalization costs 0 tokens — [source: web/src/lib/ai-search/context-builder.ts, web/src/lib/routine-checkup/prompt-builder.ts] (confidence: high, cited)
- **Cache key sensitivity**: `normalizeRoutineCheckupCacheKey` hashes `goal`, `days`, `muscle`, `exp`, and `notes` for `quick-form` and lowercased whitespace-collapsed `routineText` for `paste`. Changing enum values or normalizing pasted text changes cache keys for future requests; previously cached `ai_search_cache` rows under old keys will naturally miss and expire by TTL — [source: web/src/lib/routine-checkup/cache-key.ts] (confidence: high, cited)
- **Validation & tests**: `web/src/lib/routine-checkup/schema.ts` currently enforces `daysPerWeek: z.coerce.number().int().min(2).max(6)`. `web/tests/routine-checkup.test.ts` asserts quick-form schema with `goal: "hypertrophy"`, `daysPerWeek: 4`, `priorityMuscle: "chest"`, and rejects `daysPerWeek: 9` — [source: web/src/lib/routine-checkup/schema.ts, web/tests/routine-checkup.test.ts] (confidence: high, cited)
- **Cross-app label sync impact**: Only `/routine-checkup` currently uses `Beginner (< 1 yr)` and `Intermediate+ (1+ yrs)`. Elsewhere (`copy.ts`, `filter-bar.tsx`, `study-card.tsx`, `ai-search-workspace.tsx`, `ai-synthesis-panel.tsx`, `study-badges.ts`), `Beginner` already has no parentheses, and `Intermediate+` is a study-population badge/filter label (`Trained Population` in Nerd Mode). Changing `Intermediate+` app-wide to `3+ yrs. intelligent training` would alter how academic study filters/badges describe trained cohorts across the whole site — [source: web/src/lib/copy.ts, web/src/lib/queries/study-badges.ts, web/src/components/feed/filter-bar.tsx] (confidence: high, cited)

## Evidence Against the Idea

- **Onboarding friction**: Removing `Load sample Upper/Lower split` removes the zero-effort demo input for new visitors trying `/routine-checkup` for the first time — [source: web/src/components/routine-checkup/routine-checkup-client.tsx] (confidence: medium, cited UI)
- **Cross-app semantic mismatch for Experience Level**: Changing `Intermediate+` globally across study badges/filters (`study-badges.ts`, `filter-bar.tsx`, `study-card.tsx`, `ai-search-workspace.tsx`, `ai-synthesis-panel.tsx`) to `(3+ yrs. intelligent training)` could misrepresent research studies whose "trained population" inclusion criteria are often < 3 years (e.g., 1+ yr) — [source: web/src/lib/queries/study-badges.ts, web/src/lib/copy.ts; ASSUMPTION about study criteria] (confidence: medium, assumption)
- **Goal taxonomy narrowing**: Removing `strength`, `recomp`, and `time-efficient` from Primary Goal narrows the 3-step form strictly to hypertrophy styles (`maximalist`, `balanced`, `minimalist`), which may exclude users seeking pure strength or body recomposition guidance — [source: web/src/components/routine-checkup/routine-checkup-client.tsx, web/src/lib/routine-checkup/schema.ts] (confidence: medium, cited options)
- **Token-efficiency contradiction if normalizer uses an LLM**: If "Normalize formatting" calls an LLM pass, it *spends* additional tokens and quota rather than saving them; only deterministic client/server normalization guarantees zero extra token cost — [source: web/src/lib/ai-search/context-builder.ts, web/src/app/api/routine-checkup/route.ts] (confidence: high, cited)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Should "Normalize formatting" be purely deterministic (regex/rule-based whitespace, bullet, table, and line cleanup — 0 tokens, instant) rather than an LLM call?]
- [NEEDS CLARIFICATION: Should the `Experience Level` label change (`3+ yrs. intelligent training`) apply *only* to `/routine-checkup` or also replace `Intermediate+` across the feed filter, study cards, AI search workspace, and `study-badges.ts`?]
- [NEEDS CLARIFICATION: What exact internal enum IDs should replace `hypertrophy | strength | recomp | time-efficient` (e.g., `maximalist-hypertrophy | balanced-hypertrophy | minimalist-hypertrophy`)?]
- [NEEDS CLARIFICATION: Should `Priority Muscle` label `Quads / Glutes / Hamstrings` become `Legs` (keeping internal key `legs`) and `Arms (Biceps & Triceps)` become `Arms (Biceps, Triceps & Forearms)` (keeping internal key `arms`)?]
- [NEEDS CLARIFICATION: Should `formatUserRoutineBlock` in `prompt-builder.ts` also run the same normalization on submit so users who skip clicking the button still get token-efficient prompts?]
- [NEEDS CLARIFICATION: Should `specs/022-routine-checkup/spec.md` FR-001 be updated to reflect `Days/Week` `2–7` and the revised goal options?]

## Sources

- Local repository files (no external URLs fetched):
  - `web/src/components/routine-checkup/routine-checkup-client.tsx`
  - `web/src/lib/routine-checkup/schema.ts`
  - `web/src/lib/routine-checkup/cache-key.ts`
  - `web/src/lib/routine-checkup/prompt-builder.ts`
  - `web/src/app/api/routine-checkup/route.ts`
  - `web/src/lib/ai-search/context-builder.ts`
  - `web/src/lib/copy.ts`
  - `web/src/lib/queries/study-badges.ts`
  - `web/src/components/feed/filter-bar.tsx`
  - `web/src/components/feed/study-card.tsx`
  - `web/src/components/search/ai-search-workspace.tsx`
  - `web/src/components/search/ai-synthesis-panel.tsx`
  - `web/tests/routine-checkup.test.ts`
  - `web/tests/filter-bar.test.ts`
  - `web/tests/study-badges.test.ts`
  - `supabase/migrations/20261229020000_anon_ai_quota_and_cache_rpc.sql`
  - `specs/022-routine-checkup/spec.md`
  - `.specify/assessments/checkup-improvement/intake.md`
