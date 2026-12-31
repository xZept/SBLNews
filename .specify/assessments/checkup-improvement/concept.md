# Concept: Checkup Formatting Normalization & Quick-Form Refresh

- **Slug**: checkup-improvement
- **Created**: 2026-12-31
- **Recommended option**: Option A — Scoped Checkup Refresh + Deterministic Normalizer

## Options

### Option A — Scoped Checkup Refresh + Deterministic Normalizer
- **Sketch**: Replace the "Load sample Upper/Lower split" button in `/routine-checkup` with a zero-token, instant "Normalize formatting" button that cleans messy pasted text (redundant spaces, blank lines, decorative bullets/tabs, noisy line breaks) into a compact, readable layout users can review before submitting — and apply the same normalization automatically during prompt assembly so even users who skip clicking the button stay within the 1,400-char prompt budget efficiently. Update the 3-step quick form to the three hypertrophy goals (`Maximalist Hypertrophy`, `Balanced Hypertrophy`, `Minimalist Hypertrophy`), `2–7` days/week, `Legs` (replacing `Quads / Glutes / Hamstrings`), `Arms` including forearms, `Beginner` (no parentheses), and `(3+ yrs. intelligent training)` for the experienced tier, keeping all checkup validation, prompt context, cache keys, tests, and specs in sync. Leave academic study-population badges/filters (`Intermediate+` / `Trained Population`) on non-checkup pages unchanged to avoid mislabeling research cohorts.
- **Appetite**: small (1–2 days)
- **Trade-offs**: Wins maximum token efficiency (zero extra LLM calls or quota spent), instant feedback on messy pasted splits, full consistency across the Routine Checkup pipeline, and zero semantic drift on research study badges. Sacrifices the one-click sample split demo button for first-time visitors, removes non-hypertrophy goals (`strength`, `recomp`, `time-efficient`) from the quick form, and keeps `Intermediate+` on non-checkup study filters/badges rather than unifying the wording site-wide.
- **Rabbit holes**: Over-engineering the formatter into a full workout-DSL parser (trying to infer missing sets/reps or fix arbitrary typos), which risks corrupting valid user routines; or adding an LLM preprocessing pass that wastes tokens and quota.

### Option B — Full Cross-App Terminology Sync + Deterministic Normalizer
- **Sketch**: Everything in Option A, plus propagate the `3+ yrs. intelligent training` experience-level label across the rest of the app wherever `Intermediate+` appears (feed filter bar, study cards, AI Search workspace, synthesis panel, study badges, and shared copy/tests).
- **Appetite**: small (2–3 days)
- **Trade-offs**: Wins uniform experience-level wording across every page in SBL News. Sacrifices research accuracy on non-checkup surfaces, because academic studies tagged as "trained population" often use shorter training-age thresholds (e.g., 1+ yr) rather than 3+ years of intelligent training, and widens the test/copy blast radius beyond Routine Checkup.
- **Rabbit holes**: Re-evaluating how Nerd Mode (`Trained Population`) vs. Gym-Floor Mode labels map to study inclusion criteria across the catalog.

### Option C — Minimal Quick-Form Update + Silent Cleanup Only
- **Sketch**: Keep the existing "Load sample Upper/Lower split" button intact for onboarding, run lightweight whitespace/formatting cleanup silently behind the scenes before sending pasted text to the AI, and apply only the four 3-step quick form updates.
- **Appetite**: small (< 1 day)
- **Trade-offs**: Wins the smallest change surface and preserves the one-click demo path for new visitors. Sacrifices the explicit user-requested "Normalize formatting" button and gives users no visible preview or control over how their messy pasted split is cleaned before the AI reads it.
- **Rabbit holes**: Low scope risk, though users pasting messy text may still wonder whether their input will be parsed cleanly.

## Recommendation

Recommend **Option A — Scoped Checkup Refresh + Deterministic Normalizer**. It directly satisfies every requirement in the request — replacing the sample button with a token-efficient "Normalize formatting" action and updating all four 3-step quick-form controls — while staying strictly deterministic (0 extra tokens, instant UX) and avoiding the semantic mismatch of relabeling academic `Trained Population` study badges across unrelated pages. If the product owner explicitly wants `Intermediate+` replaced site-wide despite the study-cohort distinction, Option B is a straightforward incremental extension.

## Out of Scope (for the recommended option)

- Any LLM-powered preprocessing or secondary AI call for formatting normalization.
- Database schema migrations or storing quick-form selections in Supabase.
- Changes to Keep/Tweak/Cut output structure, citation pipeline, failover tiers, or rate-limit/quota rules.
- Relabeling study-population badges/filters (`Intermediate+` / `Trained Population`) on Feed, Study Detail, or Ask AI pages (unless explicitly opted into via Option B).
- Building a full workout-syntax parser that rewrites exercise names or infers missing sets/reps.

## Assumptions to Validate

- Deterministic formatting cleanup (whitespace, blank lines, bullets/tabs, line compaction) is sufficient for "Normalize formatting" without calling an AI model.
- Removing the "Load sample Upper/Lower split" button is an intentional trade-off against first-time visitor demo convenience.
- Scoping the `(3+ yrs. intelligent training)` label change to Routine Checkup (rather than site-wide study badges) matches the intent of "in sync with other features/mechanisms within the app" — or needs explicit confirmation if site-wide sync is wanted.
- Exact UI display text and internal identifiers for the three hypertrophy goals, `Legs`, `Arms` (with forearms), `Beginner`, and `(3+ yrs. intelligent training)` will be finalized before implementation.
- Cache misses on previously cached quick-form entries (due to updated goal values) are acceptable and require no manual cache migration.
