# Feature Specification: Checkup Formatting Normalization & Quick-Form Refresh

**Feature Branch**: `024-checkup-refresh-normalizer`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Handoff summary from .specify/assessments/checkup-improvement/decision.md — Option A: Scoped Checkup Refresh + Deterministic Normalizer (with 1–7 days/week)."

## Clarifications

### Session 2026-12-31

- Q: What exact display label should the experienced option show in Routine Checkup's Experience Level selector? (FR-011) → A: `Intermediate (3+ yrs. intelligent training)`
- Q: What confirmation feedback should appear after a user clicks **Normalize formatting** and the text changes? (FR-005) → A: Simple `"Formatted"` label only

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Normalize Messy Pasted Workout Splits (Priority: P1)

A lifter copies a messy workout routine from a notes app, spreadsheet, PDF, or chat message—containing excessive spaces, tabs, repeated blank lines, decorative bullets, or separator lines—and pastes it into the Routine Checkup **Paste My Split** input. Instead of loading a sample split, the lifter clicks **Normalize formatting** to instantly clean the routine into a compact, readable layout directly inside the input box before submitting it for review. If the lifter forgets to click the button and submits immediately, the system automatically applies the same deterministic cleanup behind the scenes so late-week training days are not wasted on whitespace before hitting the 1,400-character routine budget.

**Why this priority**: Messy pasted text directly wastes the 1,400-character analysis budget and risks truncating parts of a user's routine before the checkup reads it. Deterministic normalization protects input quality and token efficiency at zero extra AI cost.

**Independent Test**: Paste a routine with multiple spaces, tabs, excessive blank lines, decorative bullets, and horizontal divider lines into **Paste My Split**. Verify the **Normalize formatting** button compacts the text cleanly in place, shows subtle confirmation feedback, disables once already normalized, and produces identical normalized input when submitted directly without clicking the button first.

**Acceptance Scenarios**:

1. **Given** a user is on the Routine Checkup **Paste My Split** tab, **When** they inspect the helper controls, **Then** the previous "Load sample Upper/Lower split" button is gone and a **Normalize formatting** button is present in its place.
2. **Given** the pasted routine text area is empty, **When** the user views the **Normalize formatting** button, **Then** the button is disabled.
3. **Given** the user pastes messy routine text containing repeated spaces, tabs, excessive blank lines, trailing spaces, or decorative bullet/separator lines, **When** they click **Normalize formatting**, **Then** the text area updates instantly in place with compact, readable formatting (without altering exercise names, sets, reps, or numbers), displays subtle `"Formatted"` confirmation feedback, and disables the button until the text changes again.
4. **Given** the user pastes messy routine text and submits the checkup directly without clicking **Normalize formatting**, **When** the system prepares the routine for analysis and cache lookup, **Then** it automatically applies the same deterministic normalization before enforcing the 1,400-character prompt budget so identical messy and cleaned routines share the same normalized form.
5. **Given** the user enters a valid maintenance or forearm-focused routine (for example, mentioning `"maintenance"` or `"forearm"` / `"forearms"`), **When** they submit it for review, **Then** it is recognized as workout-related input rather than rejected as off-topic.
6. **Given** the user clicks **Normalize formatting**, **When** cleanup runs, **Then** zero external AI requests or user quota units are consumed.

---

### User Story 2 - Configure Updated 3-Step Quick Form Options (Priority: P2)

A lifter who prefers guided setup uses the **3-Step Quick Form** in Routine Checkup to describe their training accurately. They choose from three hypertrophy-focused primary goals (**Maximalist Hypertrophy**, **Balanced Hypertrophy**, or **Minimalist Hypertrophy**), select any weekly training frequency from **1 to 7 days / week** (including **`1 day / week (maintenance)`** and **`7 days / week`**), pick a priority muscle group with simplified **`Legs`** and expanded **`Arms (Biceps, Triceps & Forearms)`**, and select their experience level (**`Beginner`** or **`Intermediate (3+ yrs. intelligent training)`**). Submitting the form passes these descriptive labels directly into the checkup analysis so recommendations honor the user's actual schedule, volume style, muscle priority, and training age.

**Why this priority**: Previously, users training 1 day/week (maintenance) or 7 days/week were blocked by validation, and the goal, muscle-group, and experience labels did not match the intended hypertrophy-focused taxonomy.

**Independent Test**: Step through the 3-step quick form selecting every new option combination—especially `1 day / week (maintenance)`, `7 days / week`, each hypertrophy goal, `Legs`, `Arms (Biceps, Triceps & Forearms)`, `Beginner`, and `Intermediate (3+ yrs. intelligent training)`—and verify each is accepted end-to-end with descriptive labels reflected in the submitted analysis context and cache-key derivation.

**Acceptance Scenarios**:

1. **Given** a user opens the **3-Step Quick Form**, **When** they view **Primary Goal**, **Then** the only available options are **Maximalist Hypertrophy**, **Balanced Hypertrophy**, and **Minimalist Hypertrophy** (previous options `strength`, `recomp`, and `time-efficient` are removed).
2. **Given** a user opens the **3-Step Quick Form**, **When** they view **Days / Week**, **Then** values `1` through `7` are all selectable, with `1` displayed as **`1 day / week (maintenance)`** and `2` through `7` displayed as **`2 days / week`** through **`7 days / week`**.
3. **Given** a user selects **`1 day / week (maintenance)`** or **`7 days / week`**, **When** they submit the quick form, **Then** the input is accepted as valid and the descriptive label is included in the analysis context.
4. **Given** a user views **Priority Muscle**, **When** they review the list, **Then** the former `Quads / Glutes / Hamstrings` option is displayed as **`Legs`**, and the arms option is displayed as **`Arms (Biceps, Triceps & Forearms)`**.
5. **Given** a user selects **`Arms (Biceps, Triceps & Forearms)`**, **When** the checkup builds its retrieval and analysis context, **Then** forearms are represented alongside biceps and triceps.
6. **Given** a user views **Experience Level** in Routine Checkup, **When** they review the options, **Then** they see **`Beginner`** (without parentheses) and **`Intermediate (3+ yrs. intelligent training)`**.
7. **Given** a user completes and submits the quick form, **When** the system prepares the routine context for analysis, **Then** it includes descriptive human-readable values for goal, weekly frequency, priority muscle, and experience level.

---

### User Story 3 - Preserve Cross-App Study-Cohort Terminology & Existing Guardrails (Priority: P3)

A visitor browsing the main feed, study breakdown pages, or AI Search continues to see accurate research-cohort labels (`Intermediate+` / `Trained Population`) on indexed studies and filters without unintended wording drift, while Routine Checkup maintains its existing Keep / Tweak / Cut output format, citation grounding, quota rules, and Neo-Brutalist Sky Blue presentation across Dark/Light themes and mobile/tablet/desktop viewports.

**Why this priority**: Academic studies frequently define "trained" cohorts using thresholds shorter than 3 years. Keeping the experience-level wording change scoped strictly to Routine Checkup avoids mislabeling research evidence while preserving overall product consistency.

**Independent Test**: Navigate to the main feed, a study breakdown page, and AI Search alongside Routine Checkup. Confirm `Intermediate+` / `Trained Population` labels remain unchanged outside Routine Checkup, and verify Routine Checkup renders cleanly across mobile (`390x844`), tablet (`768x1024`), and desktop (`1440x900`) viewports in both Dark and Light themes.

**Acceptance Scenarios**:

1. **Given** a visitor views the main feed filters, study cards, or AI Search pages, **When** experience-level or population badges/filters appear, **Then** they continue displaying `Intermediate+` (and `Trained Population` in Nerd Mode) unchanged.
2. **Given** a user submits a valid routine on Routine Checkup after these updates, **When** results return, **Then** the existing Keep / Tweak / Cut structure, citation links, quota/refund behavior, and caching behavior continue working without regression.
3. **Given** a user opens Routine Checkup on mobile, tablet, or desktop in Dark or Light theme, **When** they interact with **Normalize formatting** and all updated 3-step quick form controls, **Then** there is zero horizontal overflow, clean contrast, and zero console or hydration errors.

---

### Edge Cases

- **Whitespace-only or punctuation-only input**: When pasted text contains only spaces, newlines, or decorative separators, clicking **Normalize formatting** either stays disabled or clears to empty without leaving stray whitespace, and submission continues rejecting input below the 20-character minimum.
- **Already-normalized routine**: If a pasted routine is already in compact normalized form, **Normalize formatting** is disabled and does not perform redundant rewrites.
- **Text longer than 1,400 characters before normalization, shorter after**: Messy routines that previously exceeded 1,400 raw characters due to redundant formatting fit within the 1,400-character prompt budget after normalization without losing late-week days.
- **Preservation of meaningful routine syntax**: Normalization MUST NOT remove or alter exercise names, sets/reps patterns (e.g., `3x8-10`), weights, RPE/RIR notations, rest periods, superset labels, or slash/dash delimiters within an exercise line.
- **Out-of-range frequency**: Values below `1` or above `7` (e.g., `0`, `8`, `9`) and non-integer frequencies continue to be rejected by input validation.
- **Legacy cached quick-form entries**: Cached results stored under old goal or option values naturally miss under the new normalized cache keys and expire according to existing TTL rules without requiring manual cache migration.
- **User edits after normalizing**: Once normalized, if the user types new messy whitespace back into the textarea, **Normalize formatting** re-enables automatically and clears any stale `"Formatted"` indicator.
- **Forearm/maintenance workout signals**: Short routines mentioning `"forearm"`, `"forearms"`, or `"maintenance"` pass workout-content detection reliably.
- **Two visually different messy pastes representing the same routine**: Submitting a messy copy and an already-normalized copy of the same routine produces the same normalized cache key and shares cached results.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Routine Checkup's **Paste My Split** tab MUST remove the `"Load sample Upper/Lower split"` button and replace it with a **`Normalize formatting`** button.
- **FR-002**: The **`Normalize formatting`** action MUST operate strictly deterministically with zero external AI calls, zero network round-trips, and zero quota consumption.
- **FR-003**: Deterministic formatting normalization MUST clean pasted workout text by converting Windows/Mac line endings to standard newlines, collapsing repeated horizontal whitespace/tabs into single spaces, trimming leading/trailing spaces on each line, converting noisy decorative bullet markers and separator lines (e.g., repeated dashes, equals signs, underscores, or asterisks used as dividers) into clean compact formatting, collapsing excessive consecutive blank lines (at most one blank line between sections), and trimming leading/trailing outer whitespace.
- **FR-004**: Deterministic formatting normalization MUST preserve all meaningful workout content including exercise names, numbers, sets/reps notation (e.g., `3x8-10`), RPE/RIR cues, weights, rest intervals, and meaningful inline punctuation.
- **FR-005**: The **`Normalize formatting`** button MUST be disabled when the text area is empty or when the current text already matches its normalized output; when clicked and text changes, it MUST update the text area in place and display a simple **`"Formatted"`** confirmation label (without extra character-count metadata). Editing the text so it is no longer normalized MUST re-enable the button and clear the confirmation state.
- **FR-006**: The system MUST automatically run the same deterministic normalization on pasted routines during prompt assembly (prior to enforcing the 1,400-character routine budget) and during cache-key normalization so users who skip clicking **`Normalize formatting`** receive the same compact, deduplicated input.
- **FR-007**: Workout-content validation MUST recognize `forearm`, `forearms`, and `maintenance` as valid workout-related signals.
- **FR-008**: Routine Checkup's **3-Step Quick Form** **Primary Goal** options MUST consist exclusively of **Maximalist Hypertrophy**, **Balanced Hypertrophy**, and **Minimalist Hypertrophy**, removing `strength`, `recomp`, and `time-efficient`.
- **FR-009**: Routine Checkup's **3-Step Quick Form** **Days / Week** MUST accept integer values from `1` through `7` inclusive (rejecting values `< 1` or `> 7`), displaying `1` as **`1 day / week (maintenance)`** and `2` through `7` as **`2 days / week`** through **`7 days / week`**.
- **FR-010**: Routine Checkup's **3-Step Quick Form** **Priority Muscle** options MUST display **`Legs`** in place of `Quads / Glutes / Hamstrings` and **`Arms (Biceps, Triceps & Forearms)`** in place of `Arms (Biceps & Triceps)`, with retrieval and analysis context reflecting forearms under the arms selection.
- **FR-011**: Routine Checkup's **3-Step Quick Form** **Experience Level** options (scoped strictly to `/routine-checkup`) MUST display **`Beginner`** (removing parenthetical text) and **`Intermediate (3+ yrs. intelligent training)`** (replacing `Intermediate+ (1+ yrs)`).
- **FR-012**: When building the analysis prompt for a quick-form submission, the system MUST include descriptive human-readable values for goal, weekly frequency (including `maintenance` for 1 day/week), priority muscle (including `biceps, triceps, forearms` for arms), and experience level (`Beginner` or `Intermediate (3+ yrs. intelligent training)`).
- **FR-013**: Cache-key generation, input validation, prompt assembly, retrieval queries, and automated tests MUST stay strictly synchronized with the updated quick-form option values and normalized paste text.
- **FR-014**: Non-checkup surfaces (main feed filters, study cards, study breakdown pages, and AI Search) MUST retain existing `Intermediate+` / `Trained Population` study-cohort terminology without modification.
- **FR-015**: All updated Routine Checkup controls MUST comply with the existing Neo-Brutalist Sky Blue design system across Dark and Light themes, Gym-Floor and Nerd modes, and mobile, tablet, and desktop viewports with zero horizontal overflow.

### Key Entities *(include if feature involves data)*

- **Pasted Routine Input**: Raw user-provided workout split text along with its deterministically normalized compact form (used for display preview, 1,400-character prompt budgeting, workout-signal checking, and cache-key equivalence).
- **Quick-Form Routine Selection**: Structured checkup parameters consisting of **Primary Goal** (`Maximalist Hypertrophy` | `Balanced Hypertrophy` | `Minimalist Hypertrophy`), **Days / Week** (integer `1`–`7`, where `1` represents maintenance), **Priority Muscle** (including `Legs` and `Arms` covering biceps, triceps, and forearms), **Experience Level** (`Beginner` | `Intermediate (3+ yrs. intelligent training)`), and optional notes.
- **Checkup Cache Key**: Deterministic normalized representation derived from either the normalized pasted text or the updated quick-form selection so equivalent inputs share cached checkup analyses.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Deterministic formatting normalization reduces character count on messy pasted routines containing redundant spaces, tabs, repeated blank lines, and separator lines by at least 20% in representative test fixtures while preserving 100% of exercise names, sets, reps, and numeric values—all at `0` external AI tokens.
- **SC-002**: 100% of valid new quick-form combinations (all 3 hypertrophy goals, every frequency from `1` to `7` days/week, `Legs`, `Arms` with forearms, `Beginner`, and `Intermediate (3+ yrs. intelligent training)`) pass input validation, cache-key generation, and analysis-context formatting with zero rejected valid entries, while out-of-range frequencies (`0`, `8`, `9`) are rejected 100% of the time.
- **SC-003**: Submitting a messy pasted routine and its pre-normalized equivalent yields identical normalized analysis text and identical cache-key equivalence 100% of the time.
- **SC-004**: 100% of existing non-checkup study-cohort terminology assertions (`Intermediate+` / `Trained Population`) continue passing with zero unintended wording regressions.
- **SC-005**: Interactive verification across mobile (`390x844`), tablet (`768x1024`), and desktop (`1440x900`) viewports in both Dark and Light themes confirms zero horizontal overflow, zero console/hydration errors, and full usability of the **Normalize formatting** button and updated 3-step quick form.

## Assumptions

- Removing the `"Load sample Upper/Lower split"` button is an intentional stakeholder-accepted trade-off in favor of the **`Normalize formatting`** button.
- The exact displayed string for the experienced option in Routine Checkup is **`Intermediate (3+ yrs. intelligent training)`**.
- Passing human-readable descriptive labels into the routine analysis context (e.g., `1 day/week (maintenance)`, `arms (biceps, triceps, forearms)`, `Intermediate (3+ yrs. intelligent training)`) ensures the analysis honors those nuances directly.
- Disabling **`Normalize formatting`** when the text area is empty or already normalized, with a simple **`"Formatted"`** label after formatting changes occur, provides clear, low-noise UX.
- No database migrations are required because quick-form option values are not persisted as database columns.
- Previously cached quick-form results under deprecated goal names may safely miss the cache and expire naturally under existing TTL rules.
- Existing Routine Checkup output structure (Keep / Tweak / Cut), citation grounding, 3-tier failover, and anonymous/authenticated quota rules remain unchanged.
