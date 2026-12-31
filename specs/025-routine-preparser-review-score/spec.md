# Feature Specification: Workout Split Pre-Parser, Confirmation Step, Clean-Data Guidance & Criteria Score

**Feature Branch**: `025-routine-preparser-review-score`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "use the handoff summary in decision.md" (from `.specify/assessments/normalization-improvement/decision.md` — Option B: Deterministic Pre-Parser + "Confirm Your Parsed Split" Review Step + Disclaimer & Score)

## Clarifications

### Session 2026-12-31

- Q: What should the criteria-backed score measure, and on what exact scale should it be displayed? → A: Input data completeness / audit readiness on a 0–100 scale (20 points per core variable: Muscle(s) trained, Sets, Reps, RIR/RPE, and Weekly frequency), calculated deterministically with zero AI subjectivity.
- Q: When all five core variables are cleanly detected on a pasted routine, how should the "Confirm your parsed split" step behave? → A: Show a prominent single-click "Looks good — Run Checkup" button at the top of the review step so users can confirm in one tap while still glancing at the parsed split.
- Q: When a lifter omits RIR/RPE in their paste and leaves it blank during confirmation, how should it be passed to the audit? → A: Pass it explicitly as `RIR/RPE: unspecified` (prompting a targeted note/Tweak about tracking proximity to failure) rather than assuming a default intensity value.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pre-Parse Messy Workout Exports Into Five Core Variables (Priority: P1)

A lifter copies a workout routine directly from a tracking app (such as Strong or Hevy), a spreadsheet (Excel or Google Sheets pasted as comma- or tab-separated rows), or messy plain-text notes and pastes it into the Routine Checkup paste input. Instead of sending raw boilerplate (timestamps, dates, logged weights, rest timers, completion checkmarks, redundant column headers) toward the audit prompt limit, the system deterministically strips noise and structures the routine around the five core audit variables: **Muscle(s) trained**, **Sets**, **Reps**, **Proximity to failure (RIR / RPE)**, and **Weekly frequency**—at zero additional AI processing cost.

**Why this priority**: Preventing silent truncation of long pastes at the 1,400-character summary ceiling and preserving the five variables that actually drive a grounded Routine Checkup is the foundational problem this feature solves.

**Independent Test**: Can be fully tested by pasting representative fixtures from Strong, Hevy, CSV/TSV spreadsheets, and freeform notes and verifying that boilerplate is removed, each detected exercise maps to a muscle group (or a clear fallback label when unrecognized), and the resulting compact summary fits within 1,400 characters while preserving the five core variables.

**Acceptance Scenarios**:

1. **Given** a lifter pastes a Strong or Hevy workout export containing dates, timestamps, logged weights, rest timers, completion marks, and exercise rows, **When** the lifter submits the paste for parsing, **Then** the system removes export boilerplate and extracts the routine into structured entries preserving muscle(s) trained, sets, reps, RIR/RPE (when present), and weekly frequency.
2. **Given** a lifter pastes tabular spreadsheet rows (CSV or TSV) with redundant headers and weight/notes columns, **When** the paste is parsed, **Then** the system extracts the exercise rows and five core variables without losing trailing exercises due to boilerplate bloat.
3. **Given** a pasted routine includes an exercise name outside the built-in exercise-to-muscle map, **When** the paste is parsed, **Then** the system assigns a graceful fallback label rather than failing or dropping the exercise, allowing the lifter to correct the muscle group during confirmation.
4. **Given** a very long routine paste whose raw text exceeds 1,400 characters, **When** the system strips boilerplate and generates the compact summary, **Then** the resulting summary fits within 1,400 characters without exceeding the prompt budget and preserves the core variable data across the routine's days and exercises.
5. **Given** a lifter pastes non-workout or completely empty text, **When** the lifter attempts to parse it, **Then** the system displays a clear, helpful message explaining that no workout entries were detected and does not consume any daily audit quota.

---

### User Story 2 - Review and Confirm the Parsed Split Before Consuming Quota (Priority: P1)

After the system pre-parses the paste, the lifter sees a lightweight **"Confirm your parsed split"** review step before the audit request is sent and before any daily audit quota is deducted. The review step shows the detected training days and exercises organized around the five core variables, visually flags missing fields (such as omitted RIR/RPE or unrecognized muscle groups), and lets the lifter make quick inline edits, fill in missing details, or confirm to run the grounded Routine Checkup.

**Why this priority**: Lifters frequently omit RIR/RPE or paste slightly irregular export formats. Giving them one brief chance to verify and fix parsed data before spending a limited free-tier audit run prevents wasted quota and improves audit accuracy.

**Independent Test**: Can be fully tested by pasting a routine missing RIR/RPE, confirming the review screen appears without triggering an audit request or reducing quota, editing a flagged field inline, and clicking confirm to submit the compact summary for the audit.

**Acceptance Scenarios**:

1. **Given** a lifter pastes a valid workout routine and clicks the parse/review action, **When** parsing completes, **Then** the system opens the "Confirm your parsed split" view showing detected days/exercises and the five core variables without yet running the audit or consuming daily quota.
2. **Given** a parsed routine is missing one or more core variables (for example, RIR/RPE is omitted or a muscle group uses the fallback label), **When** the review step renders, **Then** those missing or uncertain fields are clearly flagged so the lifter can supply or adjust them inline before confirming.
3. **Given** a lifter edits a muscle group, set count, rep range, RIR/RPE, or weekly frequency on the review screen, **When** the lifter confirms, **Then** the audit receives the updated compact summary and normalizes it consistently for cache reuse.
4. **Given** a lifter clicks "Back to edit paste" from the review screen, **When** they return to the paste input, **Then** their original pasted text is preserved intact so nothing is lost.
5. **Given** all five core variables are cleanly detected on the parsed split, **When** the review step is displayed, **Then** a prominent single-click **"Looks good — Run Checkup"** button appears at the top of the review step so the lifter can confirm and proceed in one tap while still able to inspect or adjust any row first.
6. **Given** a lifter leaves RIR/RPE blank during paste and does not fill it in during confirmation, **When** the lifter confirms and runs the audit, **Then** the canonical summary explicitly records `RIR/RPE: unspecified` (never assuming a default intensity value) so the audit can surface a targeted note/Tweak about tracking proximity to failure.

---

### User Story 3 - Understand Clean-Data Expectations Upfront (Priority: P2)

On the Routine Checkup paste input deck, a lifter sees a concise **clean-data disclaimer** explaining that cleaner, more complete data produces a more accurate assessment—and explicitly defining what "clean data" means in terms of the five core variables (muscle/exercise, sets, reps, RIR/RPE, and weekly frequency).

**Why this priority**: Setting clear expectations before the lifter pastes reduces incomplete submissions and teaches lifters what details matter most for a science-based routine audit.

**Independent Test**: Can be fully tested by opening Routine Checkup, switching to the Paste tab, and confirming the disclaimer is visible, readable on mobile/tablet/desktop in both dark and light themes, and explicitly names all five variables.

**Acceptance Scenarios**:

1. **Given** a visitor opens the Routine Checkup paste input, **When** the paste deck renders, **Then** a clear disclaimer is visible stating that cleaner data produces a more accurate assessment and explicitly defining "clean data" as including muscle/exercise, sets, reps, RIR/RPE, and weekly frequency.
2. **Given** a visitor uses either Gym-Floor Mode or Nerd Mode, **When** viewing the disclaimer, **Then** the language remains plain, scannable, and free of internal technical jargon while preserving all five variables.

---

### User Story 4 - View a Transparent, Criteria-Backed Score With Accessible `?` Tooltip (Priority: P2)

A lifter views a clear **score** accompanied by a question-mark (`?`) trigger. Hovering over, focusing via keyboard, or tapping the `?` icon reveals the exact, transparent scoring criteria—never an arbitrary or unexplained AI judgment of creator authority or evidence quality.

**Why this priority**: A score without visible criteria creates distrust and conflicts with the project's scientific-transparency principle. Pairing the score with an accessible criteria breakdown gives lifters immediate, defensible feedback.

**Independent Test**: Can be fully tested by viewing the score badge, triggering the `?` control via mouse hover, keyboard focus, and mobile tap, and verifying the tooltip displays the exact rubric matching the displayed score value.

**Acceptance Scenarios**:

1. **Given** a score is displayed on Routine Checkup, **When** a user hovers over, focuses via keyboard, or taps the adjacent `?` trigger, **Then** a tooltip/popover reveals the exact scoring criteria used to calculate the score.
2. **Given** the underlying routine inputs change (for example, filling in missing variables or adjusting routine feedback), **When** the score recalculates, **Then** it follows the exact deterministic criteria defined in the tooltip with identical inputs always producing the same score.
3. **Given** a lifter visits on a touch device (390px wide) or using a keyboard only, **When** interacting with the `?` trigger, **Then** the criteria tooltip opens cleanly within the viewport without clipping, horizontal overflow, or requiring a hover-only pointer.
4. **Given** the score is rendered, **When** reviewed against scientific transparency standards, **Then** it measures **input data completeness / audit readiness** on a deterministic `0–100` scale (20 points for each of the five core variables present across the parsed split: Muscle(s) trained, Sets, Reps, RIR/RPE, and Weekly frequency), never arbitrary AI grading of creator authority or evidence quality.

---

### Edge Cases

- **Duplicate exercises or multiple sessions in one paste**: Repeated exercises across different days (e.g., Bench Press on Monday and Thursday) are preserved distinctly per day or accurately reflected in weekly frequency rather than silently discarded or double-counted as a single set total.
- **Mixed or ambiguous units and notations**: Entries like `3x8-10 @2 RIR`, `3 sets of 8–10 reps (RPE 8)`, `4 x 6`, or `12 reps x 3` parse consistently without confusing set counts, rep ranges, and weights.
- **Unrecognized exercises**: Exercises not present in the built-in heuristic muscle map receive a graceful fallback label (e.g., "Other / Unclassified") and are flagged in the review screen for quick user selection.
- **Extreme paste length exceeding 1,400 characters after boilerplate stripping**: Even after removing timestamps, weights, and notes, a very long full-body or 6-day program is compacted deterministically (e.g., grouping identical muscle volume or trimming redundant wording) so the canonical summary never silently overflows 1,400 characters; if compaction loses detail, the user is informed in the confirmation step.
- **Empty, whitespace-only, or non-workout paste**: The system rejects empty or non-workout inputs with an actionable message before reaching the confirmation step or consuming quota.
- **Equivalence across formatting styles for caching**: Two pastes representing the same underlying split formatted differently (e.g., one copied from Strong, one as plain text) normalize to equivalent canonical summaries so repeat checks can reuse cached results without extra AI calls.
- **Mobile viewport and keyboard accessibility**: On a 390px mobile screen, the confirmation step's inline controls and the `?` criteria tooltip remain usable without horizontal overflow, trapped focus, or hover-only interactions.
- **Zero quota waste on cancel or parse failure**: Parsing, editing, canceling, or failing validation in the confirmation step never consumes daily anonymous or signed-in audit quota.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST deterministically pre-parse pasted workout text from third-party app exports (Strong, Hevy), spreadsheet exports (CSV, TSV), and freeform plain-text notes at zero additional AI processing cost.
- **FR-002**: System MUST strip non-essential export boilerplate during pre-parsing, including timestamps, dates, logged weights/loads, rest timers, completion checkmarks, and redundant column headers.
- **FR-003**: System MUST extract an intermediate structured representation organized around the five core audit variables: **Muscle(s) trained**, **Sets**, **Reps**, **Proximity to failure (RIR / RPE)**, and **Weekly frequency**.
- **FR-004**: System MUST map detected exercise names to muscle groups using a finite, maintainable heuristic mapping and assign a graceful fallback label when an exercise is unrecognized, without dropping the row.
- **FR-005**: System MUST present a lightweight **"Confirm your parsed split"** review step after pre-parsing and before submitting the audit request or deducting any daily quota.
- **FR-006**: The confirmation step MUST display detected training days and exercises alongside the five core variables, visually flag missing or uncertain fields (such as omitted RIR/RPE or fallback muscle labels), and allow quick inline corrections.
- **FR-007**: The confirmation step MUST provide a way to return to the raw paste input with the user's original text preserved.
- **FR-008**: System MUST serialize the confirmed split into a compact canonical summary strictly within 1,400 characters while preserving the five core variables, and MUST notify the user if compaction occurred.
- **FR-009**: System MUST normalize the confirmed canonical summary deterministically so identical confirmed splits reuse cached audit results reliably.
- **FR-010**: System MUST validate pastes and reject empty, whitespace-only, or non-workout inputs with a clear error message before entering the confirmation step or consuming quota.
- **FR-011**: When all five core variables are cleanly detected, the "Confirm your parsed split" step MUST display a prominent single-click **"Looks good — Run Checkup"** button at the top of the review step (never auto-skipping silently), preserving one-tap speed while still letting users inspect or adjust parsed fields before consuming quota.
- **FR-012**: When RIR/RPE is omitted in both the raw paste and the confirmation step, the system MUST serialize it explicitly as `RIR/RPE: unspecified` in the canonical summary (never assuming a default intensity value), prompting a targeted note or Tweak on proximity to failure.
- **FR-013**: The Routine Checkup paste input deck MUST display a clear disclaimer stating that cleaner data produces a more accurate assessment and explicitly defining "clean data" in terms of the five core variables (muscle/exercise, sets, reps, RIR/RPE, and weekly frequency).
- **FR-014**: System MUST display a deterministic, criteria-backed score accompanied by a `?` trigger whose tooltip reveals the exact scoring criteria on hover, keyboard focus, and mobile tap.
- **FR-015**: The score MUST measure **input data completeness / audit readiness** on a deterministic `0–100` scale (20 points per core variable: Muscle(s) trained, Sets, Reps, RIR/RPE, and Weekly frequency), updating live during confirmation and never using arbitrary AI grading of creator authority or evidence quality.
- **FR-016**: All new UI elements (confirmation step, missing-field flags, clean-data disclaimer, score badge, and `?` criteria tooltip) MUST conform to the project's Neo-Brutalist Sky Blue design system across both Deep-Void Dark and Light themes, with sharp corners, high-contrast borders, zero prohibited hues/gradients/blur, and clean responsive layout on mobile (390px), tablet (768px), and desktop (1440px).
- **FR-017**: This feature MUST operate entirely within the existing `/routine-checkup` page and `/api/routine-checkup` endpoint without introducing new page routes, new server endpoints, database schema migrations, or external dependencies.
- **FR-018**: Changes MUST leave the existing 3-step quick form options and behavior unchanged.

### Key Entities

- **Raw Routine Paste**: The unmodified text pasted by the lifter from a workout tracking app (Strong, Hevy), spreadsheet (CSV/TSV), or plain-text note, retained so the user can return and edit it without loss.
- **Parsed Split Draft**: The intermediate structured representation produced by the deterministic pre-parser, containing detected training days, exercise rows, and status flags indicating which fields were detected, inferred via heuristic mapping, or missing/uncertain.
- **Parsed Exercise Entry**: A single exercise line within a parsed split draft, capturing exercise name, mapped or user-selected muscle group(s), set count, rep target/range, optional RIR/RPE value, and weekly frequency contribution (plus a fallback/uncertainty flag when needed).
- **Canonical Split Summary**: The compact, deterministically formatted summary (`<= 1,400` characters) produced from the confirmed split draft, used both as the grounded audit input and as the normalized basis for cache reuse.
- **Criteria-Backed Score**: A deterministic numeric or graded readout paired with an explicit list of scoring criteria surfaced through the `?` tooltip.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of representative test fixtures across Strong exports, Hevy exports, CSV/TSV spreadsheet rows, and freeform plain-text notes parse deterministically at zero AI processing cost into a canonical summary of 1,400 characters or fewer preserving all present core variables.
- **SC-002**: 100% of invalid, empty, or non-workout paste inputs are rejected before the confirmation step and consume zero audit quota.
- **SC-003**: Users can inspect, edit a flagged field (such as omitted RIR/RPE or an unrecognized muscle group), and confirm their parsed split in a single lightweight step taking under 30 seconds for a typical 4-to-6-exercise workout day before any audit request is sent.
- **SC-004**: Canceling, editing, or returning to the raw paste from the confirmation step consumes zero daily anonymous or signed-in audit quota.
- **SC-005**: The clean-data disclaimer (explicitly naming all five core variables) and the score with its `?` criteria tooltip are visible and operable via mouse hover, keyboard focus, and touch tap with zero horizontal overflow or clipping across 390px, 768px, and 1440px viewports in both Deep-Void Dark and Light themes.
- **SC-006**: Repeated submission of identical confirmed splits produces the exact same canonical summary and score every time (100% determinism).
- **SC-007**: All automated type checks, linting, unit tests for messy export fixtures and scoring rules, production build, and live multi-viewport visual verification pass with zero console or hydration errors.

## Assumptions

- Existing `/routine-checkup` page and `/api/routine-checkup` endpoint remain the sole user-facing and server boundaries for this feature; no database migrations or new routes are required.
- The five core variables (**Muscle(s) trained**, **Sets**, **Reps**, **Proximity to failure (RIR / RPE)**, and **Weekly frequency**) reflect the existing grounded Routine Checkup domain model.
- Because historical production paste-format telemetry is not yet logged, Strong, Hevy, CSV/TSV spreadsheet exports, and freeform plain-text notes represent the target initial formats.
- A finite, curated exercise-to-muscle heuristic dictionary (with graceful fallback and inline user override) covers common lifting movements without attempting to maintain an exhaustive multi-thousand-exercise database.
- The 3-step quick form workflow remains untouched and continues to work alongside the enhanced Paste tab.
- A full-featured workout-tracker spreadsheet builder, bespoke parsers for obscure apps, and any LLM-based preprocessing calls are explicitly out of scope.
- Existing free-tier quotas, caching TTL, and anonymous rate-limiting policies continue to apply unchanged once a user confirms their parsed split and triggers the audit.
