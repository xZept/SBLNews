# Decision: Checkup Formatting Normalization & Quick-Form Refresh

- **Slug**: checkup-improvement
- **Decided**: 2026-12-31
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | `formatUserRoutineBlock` truncates raw pasted text at 1,400 chars without internal whitespace/formatting cleanup, and `QuickFormRoutineInputSchema` (`min(2).max(6)`) blocks 1-day maintenance and 7-day lifters while exposing outdated goal, muscle, and experience labels. |
| Evidence strength | adequate | Codebase audit provides high-confidence citations across `routine-checkup/*`, `copy.ts`, Supabase migrations, and Constitution v2.3.0; real-world user paste telemetry is unknown and explicitly flagged as an assumption in `research.md`. |
| Value vs. inaction | strong | Zero-token deterministic normalization protects the 1,400-char user-routine budget without extra LLM cost, and expanding quick-form options (`1–7` days/week, hypertrophy tiers, `Legs`, `Arms` with forearms, updated experience labels) removes hard validation blocks for valid schedules. |
| Feasibility / appetite | strong | Option A fits a `small` appetite (1–2 days) isolated to `/routine-checkup` UI, Zod schema, prompt builder, cache-key normalizer, and tests, with zero database migrations needed. |
| Strategic fit | strong | Fully compliant with Constitution v2.3.0 Principles I (`$0/mo` free-tier), III (preserves Principle III's `Intermediate+` feed/study-badge terminology on non-checkup surfaces), IV (`< 2,000`-token context defense & Zod validation), V (no new routes), and VI (Vitest + Playwright MCP gates). |
| Risk posture | strong | Key rabbit holes (extra LLM token spend, destructive workout parsing, and cross-app research-cohort mislabeling) are mitigated by Option A's deterministic cleanup and checkup-scoped experience labels; removal of the sample-split loader is explicitly accepted by the stakeholder. |

## Verdict & Rationale

**Go** with **Option A — Scoped Checkup Refresh + Deterministic Normalizer**, incorporating the stakeholder's refinement to include **`1 day / week (maintenance)`** in addition to **`7 days / week`** (expanding `daysPerWeek` to `1–7`). Problem validity, value vs. inaction, feasibility, strategic fit, and risk posture all rate `strong`, and evidence strength is `adequate` (backed by direct repository inspection, acknowledging the absence of production click/paste telemetry). Scoping the experience-level wording update to `/routine-checkup` also avoids conflicting with Constitution Principle III's `Intermediate+` / `Trained Population` study-cohort labels across the main feed and video breakdowns.

## If go — Handoff to `/speckit-specify`

- **Problem**: Messy pasted workout splits waste Routine Checkup's 1,400-character prompt budget (risking truncation before AI reading), while the 3-step quick form lacks `1 day/week (maintenance)` and `7 days/week` frequencies and uses outdated primary-goal, muscle-group, and experience-level options.
- **Chosen approach**: **Option A — Scoped Checkup Refresh + Deterministic Normalizer** (with `1–7` days/week):
  1. **Paste My Split tab**: Remove the `Load sample Upper/Lower split` button (`SAMPLE_PASTE_SPLIT`) and replace it with a deterministic, zero-token **`Normalize formatting`** button that cleans messy pasted text (collapsing redundant horizontal whitespace, excessive blank lines, noisy tabs/bullets/separators) into a compact, readable format in the textarea, AND apply the same deterministic normalization automatically in `formatUserRoutineBlock` / `normalizeRoutineCheckupCacheKey` so unclicked submissions still maximize token efficiency.
  2. **3-Step Quick Form updates** (synced across `routine-checkup-client.tsx`, `schema.ts`, `prompt-builder.ts`, `cache-key.ts`, and tests):
     - **Primary Goal**: Remove `strength`, `recomp`, and `time-efficient`; replace all options with **Maximalist Hypertrophy**, **Balanced Hypertrophy**, and **Minimalist Hypertrophy**.
     - **Days / Week**: Support **`1` to `7` days / week** (`min(1).max(7)`), displaying `1` as **`1 day / week (maintenance)`** and `2`–`7` as **`2 days / week` .. `7 days / week`** (including the newly added `7 days / week`).
     - **Priority Muscle**: Replace `Quads / Glutes / Hamstrings` display label with **`Legs`** (key `legs`), and update `Arms (Biceps & Triceps)` to include **`Forearms`** (e.g., `Arms (Biceps, Triceps & Forearms)`, key `arms`), ensuring prompt/retrieval context reflects forearms under arms where relevant.
     - **Experience Level** (scoped to `/routine-checkup`): Update `Beginner (< 1 yr)` to **`Beginner`** (removing parentheses) and replace the intermediate label `Intermediate+ (1+ yrs)` with **`3+ yrs. intelligent training`** (or `Intermediate (3+ yrs. intelligent training)` — finalize exact string in spec).
- **In scope / out of scope**:
  - *In scope*: `/routine-checkup` UI (`RoutineCheckupClient`), `RoutineCheckupRequestSchema` & enums (`schema.ts`), prompt construction & retrieval query (`prompt-builder.ts`), cache-key normalization (`cache-key.ts`), `WORKOUT_SIGNAL_PATTERN` check (ensuring `forearm(s)` / `maintenance` signals are recognized), unit tests (`routine-checkup.test.ts`), spec alignment, and Playwright MCP verification across Dark/Light & viewports.
  - *Out of scope*: Any LLM-based preprocessing call; Supabase SQL migrations; changes to Keep/Tweak/Cut output schema, failover, or quota RPCs; relabeling `Intermediate+` / `Trained Population` study-cohort badges/filters on Feed, Study Detail, or Ask AI pages.
- **Success metrics**:
  - Deterministic normalizer measurably compacts messy multi-space/multi-newline/bulleted splits at `0` LLM token cost both via the UI button and on prompt assembly.
  - 100% of updated quick-form values (`maximalist`/`balanced`/`minimalist` hypertrophy, `1–7` days/week including `1 day / week (maintenance)` and `7 days / week`, `Legs`, `Arms` with forearms, `Beginner`, and `(3+ yrs. intelligent training)`) pass Zod validation, cache-key hashing, prompt building, Vitest tests, and `npm run build`.
  - Zero regressions to non-checkup `Intermediate+` study-badge and filter tests (`filter-bar.test.ts`, `study-badges.test.ts`).
- **Carried-forward open questions**:
  - Confirm exact display string for the experienced option: `(3+ yrs. intelligent training)` / `3+ yrs. intelligent training` vs. keeping a leading noun, and whether `formatUserRoutineBlock` should pass descriptive human-readable goal/muscle/experience labels (e.g., `1 day/week (maintenance)`, `arms (biceps, triceps, forearms)`, `3+ yrs. intelligent training`) into `<user_routine>` so the LLM honors those nuances directly.
  - Confirm whether `Normalize formatting` should be disabled when the textarea is empty or already normalized (with subtle feedback such as `"Formatted"`).
