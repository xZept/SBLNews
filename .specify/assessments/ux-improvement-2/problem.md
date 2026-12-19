# Problem Definition: User & Admin UX Improvements (Round 2)

- **Slug**: ux-improvement-2
- **Created**: 2026-12-20T00:02:15+08:00
- **Inputs used**: intake.md | research.md

## Problem Statement

Site administrators face slow, sequential moderation workflows and cannot onboard or manage curated YouTube channels inside the web app without manual SQL edits—compounded by stale pipeline labels and a split between web and pipeline channel tables—while both end users and admins encounter inconsistent, sometimes un-editable variable names, missing SBL training topics, hardcoded variable counts, and friction when filtering or scanning the growing Living Evidence Matrix.

## Affected Users & Stakeholders

- **Users — Site Administrators**: Cannot review and approve multiple pending creator videos together; cannot add, name, or toggle curated YouTube channels from the admin UI; encounter misleading legacy terminology (`Supadata`, `Native Captions Only`, `Scheduled RSS`); cannot re-save an existing 87-character variable name without shortening it; and risk confusion from the dual `curated_channels` / `creators` table split.
- **Users — End Users (Lifters / Readers)**: Encounter inconsistent variable naming (questions, title-case phrases, slashes, mixed British/American spelling), stale/hardcoded `"19"` variable counts, raw slug-formatted labels that can diverge from canonical variable names, no one-click way to clear combined feed filters, and no quick way to filter or jump to specific variables on `/guidelines` as the matrix grows.
- **Stakeholders — Project Owner / Maintainer**: Decides scope, approves which SBL-principle variables to add or split, governs Constitution v2.2.0 alignment (route discipline, HITL review quality, `$0/month` free-tier guardrails), and prioritizes remediation of the dual-table divergence.

## Goals

- **Streamline admin moderation throughput** while preserving human-in-the-loop (HITL) review integrity and clear feedback when individual items fail.
- **Eliminate manual SQL workarounds for channel onboarding and management**, ensuring channels managed by admins are accurately reflected across both the web app and the active discovery pipeline.
- **Improve clarity, completeness, and consistency of the Living Evidence Matrix** so every variable is grounded strictly in SBL principles, follows a single standardized naming convention, and remains editable without artificial validation blockers.
- **Keep variable names, counts, and pipeline status labels accurate and consistent** across all end-user and admin surfaces as the matrix and ingestion pipeline evolve.
- **Reduce friction for end users discovering and scanning content** on both the main feed and the guidelines matrix without adding page sprawl or sacrificing ISR / `$0/month` performance.

## Non-Goals

- Adding new user-facing page routes or Next.js Route Handlers outside the Constitution's 8 approved pages and 2 internal handlers.
- Re-implementing Round 1 UX improvements already shipped (`ux-improvement` 2026-12-01: variable edit/delete, upgraded `ArcadePagination`, `/admin/review` queue pagination, and searchable `StudySearchSelector`).
- Removing or bypassing human-in-the-loop (HITL) review requirements for published guidelines or pending creator videos.
- Expanding guidelines beyond SBL (Science-Based Lifting) principles into general fitness, non-evidence-based trends, or uncurated influencer sources.
- Re-architecting the underlying ingestion cost model away from the `$0/month` free-tier stack.

## Success Metrics

- Admins can moderate multiple pending creator videos in a single review pass with clear per-item outcome reporting (baseline: 1 video per click/request).
- Admins can add and manage curated channels without manual SQL edits, and newly added active channels are recognized by the active discovery pipeline (baseline: 0 in-app channel controls; 2 of 6 seeded channels still named `Pending Resolve 5/6`; 1 of 6 active).
- 100% of active guideline variables follow a single consistent SBL naming convention and fit within form validation limits without errors (baseline: mixed formats and 1 variable at 87 chars exceeding the 80-char form limit).
- Zero hardcoded `"19"` variable counts or stale `Supadata` / `Scheduled RSS` labels remain on affected web app surfaces (baseline: hardcoded `"19"` in 3+ places; stale pipeline copy in `/admin/review`).
- End users can clear active feed filters in a single action and locate a specific guideline variable on `/guidelines` without manually scrolling the entire grid (baseline: manual per-control reset; no variable search/jump filter — qualitative usability metric).
- *[Qualitative]* Every newly added variable is reviewed by the project owner as strictly grounded in SBL principles without unnecessary overlap with existing variables (baseline: unknown until stakeholder selects additions).

## Cost of Inaction

- Onboarding or activating additional YouTube channels will continue to require error-prone manual SQL edits across two diverging channel tables, increasing the risk of silently un-ingested channels.
- As more channels are activated, sequential single-item approval in `/admin/review` will become an increasing moderation bottleneck.
- Adding variables without fixing hardcoded `"19"` counts, `formatGuidelineSlug()` display drift, and the 87-char validation mismatch will create visible UI inconsistencies and break editing for existing entries.
- Stale `Supadata` / `Scheduled RSS` labels will continue to mislead admins reviewing ingestion status.

## Open Questions

- [NEEDS CLARIFICATION: Should channel management in `/admin/review` target `public.curated_channels`, `public.creators`, or wait/coordinate with a reconciliation that unifies `/web` and `/pipeline` on one channel table?]
- [NEEDS CLARIFICATION: For bulk moderation in `/admin/review`, should admins be able to bulk-reject as well as bulk-approve, and should selection cover only the current page or all loaded pending items (up to 50)?]
- [NEEDS CLARIFICATION: Which specific SBL-principle variables should be added, and should any existing broad variables (such as `Nutrition, Sleep and Stress Management`) be split instead?]
- [NEEDS CLARIFICATION: What standardized naming rule should apply to variable names (e.g., concise American-English noun phrases <= 45 chars, no questions or slashes), while keeping slugs immutable?]
- [NEEDS CLARIFICATION: Should Constitution v2.2.0's "19 canonical training variables" wording be updated to stay aligned with an expanded variable count?]
- [NEEDS CLARIFICATION: Which of the codebase-evidenced UX improvements (dynamic counts, canonical `variable_name` display on badges/claims, `FilterBar` reset control, `/guidelines` search/jump bar, stale copy cleanup) should be included in this round?]
