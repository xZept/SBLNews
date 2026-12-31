# Problem Definition: Routine Checkup Input Fidelity, Token Waste & Transparency

- **Slug**: normalization-improvement
- **Created**: 2026-12-31
- **Inputs used**: intake.md | research.md

## Problem Statement

Lifters who paste workout routines exported from third-party training apps (e.g., Strong, Hevy), spreadsheets (Excel/Google Sheets), or freeform notes into Routine Checkup experience degraded critique accuracy and wasted free-tier LLM token budget because raw formatting noise inflates input size toward the 1,400-character truncation ceiling without ensuring the five critique-critical variables (muscle(s) trained, sets, reps, RIR/RPE, weekly frequency) are preserved. In addition, users currently receive no guidance on what constitutes clean input data and no transparent, criteria-backed score indicating how complete or well-defined their submitted routine is for assessment.

## Affected Users & Stakeholders

- **Users**: Lifters using `/routine-checkup` "Paste My Split" mode — affected when messy exports lose exercises to truncation, produce less accurate critiques due to missing/noisy fields, or leave users unsure why an assessment lacked specificity.
- **Stakeholders**: Product / Engineering owner — responsible for maintaining `$0/mo` free-tier LLM quota sustainability (Constitution Principle I & IV), keeping outputs evidence-grounded and free of arbitrary LLM scoring (Principle II), and staying within approved route scope (Principle V).

## Goals

- Preserve the five core critique variables (muscle(s) trained, sets, reps, proximity to failure via RIR/RPE, and weekly frequency) accurately when ingesting messy pastes from training apps, spreadsheets, and plain text notes.
- Minimize unnecessary LLM token spend and prompt truncation caused by non-essential formatting noise inside user-submitted routines.
- Give users clear upfront visibility into what constitutes "clean data" and why providing it leads to a more accurate assessment.
- Provide a transparent score with clearly discoverable criteria so users understand the basis of the score.

## Non-Goals

- Spending extra LLM calls or introducing paid recurring services/SDKs to preprocess or parse pasted workout text (violates Constitution Principle I `$0/mo` free-tier constraint).
- Arbitrary or opaque LLM scoring of creator authority or evidence quality (violates Constitution Principle II).
- Adding new page routes or API endpoints outside `/routine-checkup` and `/api/routine-checkup` (violates Constitution Principle V).
- Redesigning the 3-step quick form or the existing Keep/Tweak/Cut critique structure outside what is needed for clean-data clarity and the score display.

## Success Metrics

- Measurable reduction in prompt character/token count for messy Strong/Hevy/CSV/spreadsheet-style pastes without losing any of the five core domain variables (baseline: whitespace/bullet cleanup only via `normalizePastedRoutine`; structured export noise unstripped).
- Reduction in silent truncation of pasted splits past the 1,400-character prompt limit (baseline: unknown — no paste-length telemetry currently logged).
- Reduction in critique inaccuracy / JSON retry rate caused by malformed or noisy inputs (baseline: unknown — `ai_request_telemetry` logs only `endpoint`, `cacheHit`, `latencyMs`, `tierUsed`).
- Qualitative: Users can immediately see what "clean data" requires and inspect the scoring criteria via hover/focus help before or after receiving their critique (baseline: absent).

## Cost of Inaction

If nothing changes, users pasting real app exports or spreadsheet logs continue to burn free-tier prompt budget on formatting noise and risk silent truncation at 1,400 characters, leading to less accurate critiques. Users also remain uninformed about what data quality improves their assessment and lack an at-a-glance, criteria-backed score.

## Open Questions

- [NEEDS CLARIFICATION: What percentage of pasted inputs currently come from structured exports (Strong, Hevy, Excel/CSV) vs. freeform notes?]
- [NEEDS CLARIFICATION: What is the current average token cost, paste character length distribution, and critique failure/retry rate per submission?]
- [NEEDS CLARIFICATION: How often do users omit proximity-to-failure (RIR/RPE) data in their pastes?]
- [NEEDS CLARIFICATION: Will users tolerate a brief "Confirm your parsed split" step before receiving their critique, or should parsing remain one-click/inline?]
- [NEEDS CLARIFICATION: What exact definition of "clean data" should the disclaimer present?]
- [NEEDS CLARIFICATION: Should the score measure deterministic input completeness (e.g., coverage of the 5 core variables) or routine quality/Playbook adherence, and what exact scale and hover criteria should it use?]
