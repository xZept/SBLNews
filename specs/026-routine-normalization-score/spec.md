# Feature Specification: Workout Split Pre-Parser, Confirmation Step, Clean-Data Guidance & Criteria Score

**Feature Branch**: `026-routine-normalization-score`  
**Created**: 2026-12-31  
**Status**: Draft  
**Input**: User description: "/speckit-specify using the handoff summary in decision.md (normalization-improvement)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Deterministic Pre-Parsing & Confirmation of Messy Workout Pastes (Priority: P1)

A lifter copies their workout routine from a third-party tracking app (such as Strong or Hevy), a spreadsheet (Excel or Google Sheets), or plain-text notes and pastes it into the Routine Checkup paste input. Before spending a daily AI quota credit or submitting the text for critique, the system deterministically strips export boilerplate (such as dates, timestamps, lifted weights, rest timers, completed checkmarks, and redundant column headers) at zero AI cost and presents a lightweight "Confirm Your Parsed Split" review step. In this step, the lifter sees their detected training days/exercises organized around the five core critique variables—**Muscle(s) trained**, **Sets**, **Reps**, **Proximity to failure (RIR/RPE)**, and **Weekly frequency**—with any missing or ambiguous fields clearly flagged so they can make quick inline corrections before confirming and running the checkup.

**Why this priority**: Messy exports currently consume character budget with non-essential metadata and risk silent truncation at the 1,400-character limit, wasting free-tier quota and degrading critique accuracy. Pre-parsing with a brief confirmation step directly protects prompt quality and user quota.

**Independent Test**: Can be tested by pasting representative exports from Strong, Hevy, CSV/TSV spreadsheets, and freeform text into the Paste input, triggering the confirmation step without initiating an AI audit, verifying that boilerplate is stripped and the 5 core variables are displayed with missing fields flagged, editing a missing RIR/RPE or muscle group inline, and confirming to see the compact canonical routine submitted.

**Acceptance Scenarios**:

1. **Given** a lifter pastes a Strong or Hevy app export containing dates, weights, rest timers, and set checkmarks, **When** they proceed from the Paste input, **Then** the system deterministically parses the paste at zero AI cost, removes non-essential export noise, and displays the "Confirm Your Parsed Split" review step without consuming a checkup quota credit.
2. **Given** a lifter pastes a spreadsheet (CSV or tab-separated) or freeform text routine that omits RIR/RPE or weekly frequency, **When** the confirmation step renders, **Then** the missing variable(s) are visually flagged so the lifter can supply or adjust them inline before submission.
3. **Given** a lifter has reviewed and optionally edited their parsed split in the confirmation step, **When** they confirm, **Then** the system serializes a compact canonical summary preserving all five core variables within the 1,400-character limit and submits it for the Routine Checkup critique.
4. **Given** a lifter realizes their paste was wrong or incomplete during the confirmation step, **When** they choose to return to the raw paste, **Then** they can edit their original pasted text without having spent a quota credit.

---

### User Story 2 - Upfront Clean-Data Guidance & Definition (Priority: P2)

Before pasting or submitting a routine, a lifter viewing the Routine Checkup Paste input sees a clear, concise disclaimer explaining that cleaner, more complete input produces a more accurate assessment, along with an explicit definition of "clean data" framed around the five core variables: muscle(s) trained (or recognizable exercise names), sets, reps, proximity to failure (RIR/RPE), and weekly frequency.

**Why this priority**: Lifters often do not know which details matter for an evidence-based volume and intensity audit (especially RIR/RPE and weekly frequency) versus which details add noise (such as exact poundage or rest-timer logs). Setting expectations upfront reduces messy pastes and missing fields.

**Independent Test**: Can be tested by opening the Routine Checkup Paste input in both default and alternate display modes and themes, verifying the disclaimer is visible before submission and explicitly names all five clean-data variables.

**Acceptance Scenarios**:

1. **Given** a visitor opens the Routine Checkup Paste tab, **When** they view the input deck, **Then** a clean-data disclaimer is clearly visible stating that cleaner input yields a more accurate checkup.
2. **Given** a visitor reads the clean-data disclaimer, **When** checking what constitutes clean data, **Then** it explicitly lists the five core variables: muscle(s) trained (or exercises), sets, reps, proximity to failure (RIR/RPE), and weekly frequency.

---

### User Story 3 - Transparent Score with Accessible Criteria Tooltip (`?`) (Priority: P3)

When viewing Routine Checkup results (and/or the parsed split), the lifter sees a clearly labeled score paired with a question-mark (`?`) trigger. Hovering over, focusing with a keyboard, or tapping the `?` trigger on mobile reveals the exact, transparent scoring criteria—never an arbitrary or opaque AI judgment of creator authority or evidence quality.

**Why this priority**: Users benefit from a quick, scannable summary signal alongside Keep / Tweak / Cut recommendations, provided the score is 100% transparent, deterministic or strictly rubric-bounded, and inspectable on demand.

**Independent Test**: Can be tested by viewing a completed Routine Checkup result (or parsed split preview), verifying the score badge and `?` trigger are rendered, and triggering the tooltip via mouse hover, keyboard focus, and mobile tap to verify the exact scoring rubric is readable without clipping or overflow.

**Acceptance Scenarios**:

1. **Given** a Routine Checkup score is displayed, **When** a user hovers over, focuses on, or taps the adjacent `?` icon, **Then** a tooltip or popover appears explaining the exact scoring criteria and scale.
2. **Given** the `?` criteria tooltip is open on mobile, tablet, or desktop in either Dark or Light theme, **When** the user inspects it, **Then** the text is legible, fits within the viewport without horizontal overflow, and can be dismissed cleanly.

---

### Edge Cases

- What happens when a user pastes non-workout text, gibberish, or an empty string into the Paste input? The system should reject empty/non-workout input with clear, actionable guidance before entering the confirmation step or spending quota.
- What happens when a pasted routine contains an unrecognized or niche exercise name not in the built-in heuristic muscle map? The system should preserve the exercise name and assign a graceful fallback (e.g., "Other / Unmapped" or allow quick inline muscle selection) rather than dropping the exercise.
- What happens when a very large multi-day routine still approaches the 1,400-character canonical ceiling after boilerplate stripping? The system should compactly group or summarize sets/reps/RIR/frequency per day/muscle so the five core variables remain intact within 1,400 characters without mid-word silent truncation.
- What happens when two lifters paste the same routine in slightly different export formats (e.g., extra whitespace, dates, or weights)? Canonical serialization should normalize them to the same deterministic representation so equivalent routines benefit from shared caching.
- What happens when a user navigates directly via the 3-step quick form instead of the Paste tab? The 3-step quick form continues to work seamlessly without forcing an unnecessary paste-parsing confirmation step.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST deterministically pre-parse pasted workout text (supporting Strong, Hevy, CSV/TSV spreadsheets, and freeform text) at zero additional AI inference cost, stripping non-essential export noise such as dates, timestamps, lifted weights, rest timers, completed set checkmarks, and redundant headers.
- **FR-002**: System MUST extract pasted routines into a structured intermediate representation organized around the five core domain variables: **Muscle(s) trained**, **Sets**, **Reps**, **Proximity to failure (RIR/RPE)**, and **Weekly frequency**, using a finite heuristic exercise-to-muscle mapping with graceful fallback for unrecognized exercises.
- **FR-003**: System MUST present a lightweight "Confirm Your Parsed Split" review step after parsing a paste and *before* invoking the Routine Checkup audit or deducting a user/guest quota credit.
- **FR-004**: Users MUST be able to inspect detected exercises/days and the five core variables in the confirmation step, see missing or ambiguous fields clearly flagged, make quick inline edits (such as selecting a muscle group or filling in RIR/RPE and weekly frequency), or return to edit the raw paste.
- **FR-005**: System MUST support [NEEDS CLARIFICATION: When all 5 core variables are cleanly detected in a paste, should the confirmation step still always appear with a single-click "Confirm & Run Checkup" action, or should there also be an option to skip confirmation and run directly?].
- **FR-006**: When a user omits RIR/RPE in their paste and leaves it blank during confirmation, the system MUST [NEEDS CLARIFICATION: Should omitted RIR/RPE be serialized explicitly as "RIR/RPE: unspecified" (prompting a targeted note/tweak) or default to a standard assumption such as 2 RIR?].
- **FR-007**: System MUST serialize the confirmed split into a compact canonical routine block of at most 1,400 characters that preserves all five core variables and produces a deterministic normalized representation for shared caching.
- **FR-008**: System MUST display a clean-data disclaimer on the Routine Checkup Paste input deck stating that cleaner data produces a more accurate assessment and explicitly defining clean data in terms of the five core variables (muscle/exercise, sets, reps, RIR/RPE, and weekly frequency).
- **FR-009**: System MUST display a transparent, deterministic or strictly rubric-bounded score [NEEDS CLARIFICATION: Should the score measure input data completeness / audit readiness across the 5 core variables, routine quality / Playbook alignment derived from Keep/Tweak/Cut, or both—and on what exact scale (e.g., 0–100, X/5, or letter grade)?].
- **FR-010**: System MUST display an accessible `?` trigger next to the score that reveals the exact scoring criteria on mouse hover, keyboard focus, and mobile tap, following the application's Neo-Brutalist Sky Blue visual design system across both Deep-Void Dark and Light themes.
- **FR-011**: System MUST confine all changes to the existing Routine Checkup page and its audit endpoint without adding new pages, external dependencies, or database migrations.

### Key Entities *(include if feature involves data)*

- **Parsed Split**: Intermediate structured representation of a pasted workout routine, containing detected training days/frequency, exercise entries, mapped muscle group(s), set counts, rep ranges, RIR/RPE values, and flags indicating missing or fallback fields.
- **Canonical Routine Summary**: Compact, normalized plain-text representation (`<= 1,400` characters) serialized from the confirmed Parsed Split, used both as the Routine Checkup prompt input and as the deterministic basis for cache normalization.
- **Checkup Score & Criteria**: A deterministic/rubric-bounded numeric or graded score paired with human-readable scoring criteria exposed via the `?` trigger.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Representative messy workout exports from Strong, Hevy, CSV/TSV spreadsheets, and freeform text parse deterministically at zero AI inference cost into a compact canonical summary preserving all five core variables within the 1,400-character ceiling.
- **SC-002**: 100% of pasted routines pass through the pre-submission validation/confirmation flow without consuming an AI quota credit if the user cancels or edits before confirming.
- **SC-003**: Users can review, fix a missing or misparsed variable (such as omitted RIR/RPE), and confirm their parsed split in a single lightweight step.
- **SC-004**: The clean-data disclaimer, score badge, and `?` criteria tooltip render cleanly with zero horizontal overflow and zero console or hydration errors across mobile (`390px`), tablet (`768px`), and desktop (`1440px`) viewports in both Dark and Light themes.

## Assumptions

- Existing Routine Checkup rate limiting, caching, and 3-step quick form behavior remain intact and are reused without database schema changes.
- Exercise-to-muscle mapping relies on a finite, maintainable heuristic dictionary covering common resistance-training movements, with an explicit fallback rather than an exhaustive multi-thousand-exercise database.
- Users pasting routines may omit RIR/RPE or weekly frequency more often than sets/reps, making those the highest-value fields to flag in the confirmation step.
