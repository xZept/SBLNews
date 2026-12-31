# Concept: Workout Split Normalization, Clean-Data Guidance & Criteria Score

- **Slug**: normalization-improvement
- **Created**: 2026-12-31
- **Recommended option**: Option A — Enhanced Zero-Token Deterministic Normalization + Clean-Data Disclaimer + Criteria Score

## Options

### Option A — Enhanced Zero-Token Deterministic Normalization + Clean-Data Disclaimer + Criteria Score
- **Sketch**: Extend the existing deterministic, zero-token normalization on `/routine-checkup` (both via the `Normalize formatting` button and automatically on submission) to strip common third-party export noise from Strong, Hevy, and Excel/Google Sheets (e.g., timestamps, weights, rest timers, CSV/TSV column boilerplate, redundant headers) while preserving the five core critique variables (muscle(s) trained, sets, reps, RIR/RPE, weekly frequency) within the 1,400-character prompt budget. Add an inline disclaimer on the Paste tab explaining that cleaner data yields a more accurate assessment and explicitly defining what "clean data" means. Add a visible score badge accompanied by a `?` icon whose hover/focus tooltip displays the exact scoring criteria.
- **Appetite**: small (2–3 days)
- **Trade-offs**: Wins zero additional LLM token spend, zero added latency, zero extra confirmation-step friction, and full compliance with Constitution Principles I–V (`$0/mo` free-tier, no arbitrary LLM scoring, no new routes). Sacrifices automated recovery of highly cryptic freeform notes that deterministic rules cannot parse, and does not give users a structured table to edit before submission.
- **Rabbit holes**: Over-engineering bespoke parsers for dozens of minor fitness apps instead of targeting common CSV/TSV and Strong/Hevy patterns; accidentally stripping meaningful exercise context (e.g., drop sets, superset labels, or rep ranges); letting the score drift into opaque LLM-generated grading instead of a transparent, bounded rubric.

### Option B — Deterministic Pre-Parser + "Confirm Your Parsed Split" Review Step + Disclaimer & Score
- **Sketch**: Parse pasted text deterministically into an intermediate structured summary (grouped by day/exercise showing detected muscle, sets, reps, RIR/RPE, and weekly frequency) and present a brief "Confirm your parsed split" step where users can correct misread values or fill in missing RIR/RPE before triggering the AI critique. Include the clean-data disclaimer on the input screen and the score with its `?` hover/focus criteria tooltip on the result.
- **Appetite**: medium (1–2 weeks)
- **Trade-offs**: Wins higher data fidelity when users paste messy logs or omit RIR/RPE, and makes parsing errors visible before spending an AI quota credit. Sacrifices one-click simplicity by inserting a mandatory or extra review step that may increase drop-off (especially on mobile), and introduces significantly more UI and parser-maintenance surface.
- **Rabbit holes**: Turning the confirmation step into a full-blown workout-tracker editor; maintaining an exhaustive exercise-to-muscle-group dictionary for hundreds of movement aliases and abbreviations.

### Option C — Status-Quo Normalizer + Clean-Data Disclaimer & Score Only (Minimal / Near-Do-Nothing)
- **Sketch**: Keep the existing whitespace/bullet normalizer (`normalizePastedRoutine`) unchanged until production telemetry confirms how often users paste messy app/spreadsheet exports, and add only the clean-data disclaimer (defining the five core variables) and the score with its `?` hover/focus criteria tooltip.
- **Appetite**: small (1 day)
- **Trade-offs**: Wins minimal engineering effort and zero risk of destructive text stripping, while giving users upfront guidance on how to paste clean data themselves. Sacrifices the primary goal of automatically compacting messy Strong/Hevy/spreadsheet pastes and reducing silent truncation at 1,400 characters.
- **Rabbit holes**: Failing to solve the core friction for users who paste directly from Strong, Hevy, or spreadsheets; still requires finalizing the exact score definition and criteria.

## Recommendation

Recommend **Option A — Enhanced Zero-Token Deterministic Normalization + Clean-Data Disclaimer + Criteria Score**.

It directly satisfies all four goals in `problem.md` within a `small` appetite while staying strictly aligned with the SBL News Constitution:
- **Preserves core variables & reduces token waste**: Deterministic export-noise stripping compacts Strong/Hevy/spreadsheet pastes at `0` LLM token cost, protecting the 1,400-character prompt budget and Groq's 8,000 TPM free-tier ceiling.
- **Upfront clean-data clarity**: The inline disclaimer sets clear expectations around the five core variables before submission.
- **Transparent scoring**: A deterministic or strictly rubric-bounded score paired with a `?` hover/focus tooltip gives users an at-a-glance signal with verifiable criteria, avoiding Constitution Principle II's ban on arbitrary LLM scoring.
- **Low UX friction**: Preserves the existing one-click workflow rather than gambling on an unvalidated confirmation step (Option B) while delivering materially more value than doing nothing on normalization (Option C).

## Out of Scope (for the recommended option)

- Any LLM-based preprocessing or second-pass parsing call.
- A multi-step "Confirm your parsed split" editable table workflow (deferred unless future user feedback shows deterministic inline normalization is insufficient).
- A full exercise-to-muscle taxonomy database or bespoke parsers for long-tail fitness apps beyond common Strong, Hevy, and tabular CSV/TSV/spreadsheet patterns.
- Changes to the 3-step quick form, existing Keep/Tweak/Cut recommendation structure, or new routes outside `/routine-checkup` and `/api/routine-checkup`.
- Arbitrary LLM scoring of creator authority or evidence quality.

## Assumptions to Validate

- Users pasting from Strong, Hevy, or Excel/Google Sheets share recognizable, strip-safe boilerplate (timestamps, dates, weight columns, rest timers, CSV/TSV delimiters) that can be deterministically compacted without deleting muscle/exercise names, sets, reps, RIR/RPE, or weekly frequency.
- Users prefer immediate one-click normalization/submission over an extra "Confirm your parsed split" confirmation screen.
- The stakeholder will confirm the exact meaning and scale of the score (e.g., deterministic **Data Completeness / Audit Readiness Score** based on the 5 core variables vs. a strictly rubric-bounded **Split Score**) and the exact wording of the clean-data disclaimer during `/speckit-specify`.
- Mobile/touch users can inspect the `?` criteria tooltip via tap/focus as well as desktop hover (accessibility parity).
