# Problem Definition: Checkup Input Efficiency & Quick-Form Alignment

- **Slug**: checkup-improvement
- **Created**: 2026-12-31
- **Inputs used**: intake.md | research.md

## Problem Statement

Lifters pasting messy or loosely formatted workout splits into Routine Checkup risk wasting the 1,400-character prompt budget (causing truncation or noisy reads before analysis), while the 3-step quick form offers goal, frequency, muscle-group, and experience-level options that do not match the desired hypertrophy-focused taxonomy and training-age labels. If these options are updated without keeping dependent app surfaces, validation, and tests aligned, users experience inconsistent terminology, stale cache behavior, or rejected inputs.

## Affected Users & Stakeholders

- **Users**: Lifters using `/routine-checkup` (both Paste My Split and 3-Step Quick Form modes) — affected by messy pasted text truncation/readability and by whether quick-form options reflect their actual hypertrophy style, weekly frequency (including 7 days/week), muscle grouping (`Legs`, `Arms` including forearms), and experience tier.
- **Users**: Visitors browsing the feed, study cards, and AI Search — potentially affected if the `Experience Level` label change (`Intermediate+` → `3+ yrs. intelligent training`) is applied app-wide rather than scoped to `/routine-checkup`.
- **Stakeholders**: Product owner / maintainer — decides scope of cross-app label alignment, token-efficiency approach, and whether to remove the one-click sample split loader.

## Goals

- Reduce wasted characters/tokens from messy pasted workout splits before the AI reads them, improving input reliability within the existing prompt budget.
- Align the 3-step quick form options with the requested hypertrophy-focused goals, `2–7` days/week frequency, simplified `Legs` and expanded `Arms` muscle groupings, and updated `Beginner` / `3+ yrs. intelligent training` experience labels.
- Keep all dependent mechanisms (input validation, prompt building, cache keys, UI labels, specs, and automated tests) internally consistent so no option is broken or out of sync.

## Non-Goals

- Changing database schemas or adding persistent columns for quick-form selections (none currently exist in Supabase migrations).
- Redesigning the Keep/Tweak/Cut output format, citation pipeline, failover tiers, or rate-limit/quota mechanics.
- Adding a separate paid/quota-consuming AI call just to reformat user text (would contradict the goal of maximizing token efficiency).

## Success Metrics

- Reduction in redundant whitespace/formatting characters on messy pasted splits prior to hitting the 1,400-char prompt cap (baseline: raw `.trim().slice(0, 1400)` with no internal whitespace/formatting normalization).
- 100% of quick-form options accepted end-to-end by validation, cache-key generation, prompt formatting, and automated tests with zero mismatches (baseline: `daysPerWeek` rejects `7`; old goal/muscle/experience labels in use).
- Zero unintended terminology regressions on non-checkup study badges/filters (qualitative/test-verified; baseline: `filter-bar.test.ts` and `study-badges.test.ts` assert `Intermediate+`).

## Cost of Inaction

Messy pasted splits continue to burn part of the 1,400-character prompt budget on redundant formatting and risk truncating late-week training days. Users training 7 days/week or selecting hypertrophy-style goals (`maximalist`, `balanced`, `minimalist`) cannot accurately represent their routine in the 3-step quick form, and experience-level/muscle-group wording remains inconsistent with the owner's intended taxonomy.

## Open Questions

- [NEEDS CLARIFICATION: Should "Normalize formatting" be purely deterministic (0 tokens, instant) and also run automatically on submit inside `formatUserRoutineBlock`, or only via button click?]
- [NEEDS CLARIFICATION: Should the `Experience Level` label change (`3+ yrs. intelligent training`) apply *only* to `/routine-checkup`, or also replace `Intermediate+` across the feed filter, study cards, AI search workspace, and `study-badges.ts`?]
- [NEEDS CLARIFICATION: What exact internal IDs should replace `hypertrophy | strength | recomp | time-efficient` (e.g., `maximalist-hypertrophy | balanced-hypertrophy | minimalist-hypertrophy`)?]
- [NEEDS CLARIFICATION: Confirm exact display labels for `Legs` (replacing `Quads / Glutes / Hamstrings`), `Arms` with forearms (e.g., `Arms (Biceps, Triceps & Forearms)`), `Beginner` (without parentheses), and the intermediate option (e.g., `Intermediate (3+ yrs. intelligent training)` vs `3+ yrs. intelligent training`).]
- [NEEDS CLARIFICATION: Is removing the `Load sample Upper/Lower split` button acceptable given it removes the one-click demo path for first-time visitors?]
- [NEEDS CLARIFICATION: Should `specs/022-routine-checkup/spec.md` FR-001 be updated to reflect `Days/Week` `2–7` and the revised goal options?]
