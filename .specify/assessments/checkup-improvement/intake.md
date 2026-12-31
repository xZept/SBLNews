# Idea Intake: Checkup Improvement (Formatting Normalization & Quick Form Updates)

- **Slug**: checkup-improvement
- **Created**: 2026-12-31
- **Source**: pasted text
- **Type**: improvement

## Idea (as captured)

> "I want to remove the 'Load sample Upper/Lower split' button and replace it with a 'Normalize formatting' so the AI has a room for error before reading the split if a user pasted a messy formatted text (I want it to maximize token usage and be as efficient as possible).
>
> Then, on the 3-step quick form:
> 1. Remove the other options on primary goal and put maximalist hypertrophy, balanced hypertrophy, and minimalist hypertrophy."
> 2. Add 7 days / week.
> 3. Replace quads, hamstrings, and glutes with legs then add forearms to arms.
> 4. Replace intermediate in experience level with (3+ yrs. intelligent training) then remove the parenthesis inside the beginner.
>
> Make sure all replacement is in sync with other features/mechanisms within the app."

## Restated

Replace the "Load sample Upper/Lower split" button in the checkup flow with a "Normalize formatting" action intended to clean up messy user-pasted split text for more efficient AI token usage before analysis. Additionally, update the 3-step quick form options for primary goal, training days per week, muscle groups, and experience level, keeping all dependent app features and mechanisms in sync.

## Origin & Context

- **Raised by**: [NEEDS CLARIFICATION: user/stakeholder role not specified beyond direct request]
- **Trigger**: [NEEDS CLARIFICATION: what prompted these specific UX/option changes and formatting concerns]

## First-Glance Unknowns

- [NEEDS CLARIFICATION: Should "Normalize formatting" run deterministically on the client/server, use a lightweight AI pass, or combine both — and what messy input formats must it handle?]
- [NEEDS CLARIFICATION: Should "Normalize formatting" be a manual button click only, or also auto-prompt/run before submitting?]
- [NEEDS CLARIFICATION: What exact display labels and internal IDs/values should be used for `maximalist hypertrophy`, `balanced hypertrophy`, and `minimalist hypertrophy`, and what happens to any existing stored profiles/history referencing old goals?]
- [NEEDS CLARIFICATION: What exact label should be used for the replaced intermediate experience level (e.g., `Intermediate (3+ yrs. intelligent training)` vs `3+ yrs. intelligent training`), and for `Beginner` without parentheses?]
- [NEEDS CLARIFICATION: How should existing references to `quads`, `hamstrings`, `glutes`, and `arms`/`forearms` be mapped or migrated across prompts, scoring, analytics, and saved data?]
- [NEEDS CLARIFICATION: What downstream features/mechanisms in the app consume these quick-form values and the split input (e.g., checkup prompts, rate limits, persistence, UI summaries, validation schemas)?]
