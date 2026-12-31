# Idea Intake: Workout Split Ingestion & Normalization Pipeline

- **Slug**: normalization-improvement
- **Created**: 2026-12-31
- **Source**: pasted text
- **Type**: improvement

## Idea (as captured)

> ## Raw Idea
> Improve the existing AI workout-split critique feature so it can accurately ingest messy, inconsistently formatted workout data pasted from third-party training apps (e.g., Strong, Hevy), spreadsheets (Excel/Google Sheets), and plain text notes—without burning excessive LLM tokens on formatting and parsing.
>
> ## Core Domain Requirements
> The critique depends on five primary variables per exercise/program:
> 1. Muscle(s) trained
> 2. Sets
> 3. Reps
> 4. Proximity to failure (RIR / RPE)
> 5. Weekly frequency
>
> ## First-Glance Unknowns
> - What percentage of pasted inputs currently come from structured exports (Strong, Hevy, Excel/CSV) vs. freeform notes?
> - What is the current average token cost and critique failure/inaccuracy rate per submission?
> - How often do users omit proximity-to-failure (RIR/RPE) data in their pastes?
> - Will users tolerate a brief "Confirm your parsed split" step before receiving their critique?
>
> Then, add a disclaimer that a cleaner data (defines that clean data is) will provide a more accurate assessment.
>
> Finally, add a score (with question mark that displays a hover text showing the criteria).

## Restated

Improve the existing AI workout-split critique feature to reliably ingest and normalize inconsistently formatted workout data from third-party apps (e.g., Strong, Hevy), spreadsheets (Excel/Google Sheets), and plain text notes while reducing LLM token usage spent on parsing and formatting. The proposal also adds a disclaimer explaining that cleaner data (with a definition of what constitutes clean data) yields a more accurate assessment, and a score accompanied by a question-mark tooltip displaying the scoring criteria.

## Origin & Context

- **Raised by**: [NEEDS CLARIFICATION: Who raised this idea?]
- **Trigger**: [NEEDS CLARIFICATION: What specific user feedback, cost metric, or failure event prompted this?]

## First-Glance Unknowns

- [NEEDS CLARIFICATION: What percentage of pasted inputs currently come from structured exports (Strong, Hevy, Excel/CSV) vs. freeform notes?]
- [NEEDS CLARIFICATION: What is the current average token cost and critique failure/inaccuracy rate per submission?]
- [NEEDS CLARIFICATION: How often do users omit proximity-to-failure (RIR/RPE) data in their pastes?]
- [NEEDS CLARIFICATION: Will users tolerate a brief "Confirm your parsed split" step before receiving their critique?]
- [NEEDS CLARIFICATION: What exact definition of "clean data" should the disclaimer present?]
- [NEEDS CLARIFICATION: What criteria and scale should the score and its hover tooltip use?]
