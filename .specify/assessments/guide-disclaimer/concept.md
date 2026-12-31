# Concept: Guide Section and Creator Attribution Disclaimer

- **Slug**: guide-disclaimer
- **Created**: 2026-12-31
- **Recommended option**: Option A — Static `/guide` Page + Site-Wide Footer Attribution Notice

## Options

### Option A — Static `/guide` Page + Site-Wide Footer Attribution Notice
- **Sketch**: Add a dedicated, static `GUIDE` page accessible from the top navigation bar (and footer) written strictly in plain English for lifters. The page has two clear halves: (1) a task-oriented walkthrough of every active major feature and its practical use cases (Feed + Gym-Floor/Nerd Mode, Ask AI & Starter Chips, Training Playbook + Creator Consensus, Routine Checkup, Timestamped Video Jumps, and Guest/Synced Saved Library) with direct links to try each feature; and (2) a prominent **Creator Attribution & Non-Affiliation Disclaimer** explaining that SBL News is an independent index/aggregator, is not affiliated with or endorsed by any creator, claims zero ownership of creator videos, never exposes raw transcripts, embeds/links directly to YouTube so creators keep views, and provides a clear contact/opt-out path for creators. A concise one-line attribution notice in the global site footer links directly to that disclaimer section from every page.
- **Appetite**: small
- **Trade-offs**:
  - *Wins*: Directly satisfies both halves of the user's request (`GUIDE` in top nav + unmistakable creator disclaimer); cleanly separates user-facing help (`/guide`) from technical pipeline standards (`/methodology`) and engineering tour (`/architecture`); zero runtime DB or AI cost.
  - *Sacrifices / Risks*: Adds a 6th item to `TopNav` (or requires moving `Methodology` to footer-only to keep `TopNav` at 5 items — a decision to settle in spec); static copy must be updated when major features or quotas change.
- **Rabbit holes**: Turning `/guide` into a dynamic creator directory backed by Supabase queries; documenting disabled/feature-flagged social features; over-engineering interactive tooltips or onboarding modals; attempting to write formal legalese/DMCA policy instead of a clear plain-English attribution disclaimer.

### Option B — Minimal: Fold Guide & Disclaimer into `/methodology` + Footer Notice
- **Sketch**: Keep the existing 5-item top navigation bar unchanged (or relabel `Methodology`) and add a "How to Use SBL News" section and a "Creator Disclaimer" section to the top of `/methodology`, paired with a one-line attribution notice in the global footer.
- **Appetite**: small
- **Trade-offs**:
  - *Wins*: Smallest possible footprint; zero risk of top-nav crowding on mobile or tablet; no new route to maintain.
  - *Sacrifices / Risks*: Does not provide a dedicated `GUIDE` entry in the top nav; mixes plain-English lifter onboarding with dense technical pipeline/grading specs (GRADE A–D, RRF, HITL), making it less approachable for casual lifters.
- **Rabbit holes**: Rewriting `/methodology` so heavily that it loses its concise technical-standards focus or breaks existing cross-links from `/architecture`.

### Option C — Interactive Walkthrough Hub + Dynamic Creator Directory
- **Sketch**: Build a rich `/guide` experience with interactive in-app product tours (step-by-step highlights/popovers across `/`, `/guidelines`, and `/routine-checkup`), a live database-queried directory of every indexed YouTube creator with video counts and direct channel cards, and a standalone disclaimer modal/page.
- **Appetite**: medium
- **Trade-offs**:
  - *Wins*: Highest visual polish and direct per-creator showcase; hands-on onboarding for new users.
  - *Sacrifices / Risks*: Breaks the zero-cost static-page pattern; adds client state, DB queries/RLS review, and significant UI/test maintenance across multiple routes; far exceeds the problem's current evidence signal (owner-stated need, no observed user drop-off data yet).
- **Rabbit holes**: Building tour state persistence (guest vs. signed-in), mobile popover positioning bugs, and maintaining tour selectors as UI components evolve.

## Recommendation

Recommend **Option A — Static `/guide` Page + Site-Wide Footer Attribution Notice**.

It directly meets both goals in `problem.md` within a `small` appetite:
1. Lifters get one approachable, plain-English `GUIDE` page reachable from the top nav that teaches every active feature and links straight into it — keeping `/methodology` focused on evidence/pipeline standards and `/architecture` focused on engineering.
2. Creators and visitors get both a site-wide one-line non-affiliation notice in the footer and a thorough, transparent Creator Attribution & Disclaimer section on `/guide` explaining how SBL News credits creators, drives traffic to YouTube, protects transcripts, and handles removal requests.

## Out of Scope (for the recommended option)

- Formal legal advice, Terms of Service, Privacy Policy, or DMCA legal counsel.
- Interactive tooltip tours, first-visit popups/modals, or tutorial completion tracking.
- Dynamic database-backed creator directory or live telemetry widgets inside `/guide` (keep `/guide` static).
- Documenting feature-flagged social features (Friends, DMs, Leaderboard, Aura) as currently active while `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` defaults to `false`.
- Rewriting `/methodology` or `/architecture` (only light cross-links if helpful).

## Assumptions to Validate

- **Top-nav slot strategy**: Whether `TopNav` should hold 6 items (`Feed`, `Playbook`, `Checkup`, `Saved`, `Guide`, `Methodology`) or stay at 5 items by keeping `Methodology` in the footer (and linking to it from `/guide`).
- **Creator contact / opt-out channel**: Which exact contact method (email address, GitHub repo issues link, or placeholder/env-configured contact) the project owner wants published in the disclaimer for creator removal or correction requests.
- **Exact v1 feature list**: Confirmation that the guide should cover the 6 active core capabilities (Feed + Gym-Floor/Nerd Mode, Ask AI & Search, Training Playbook + Creator Consensus, Routine Checkup, Video Breakdowns & Timestamps, Saved Library) and omit disabled social features.
- **Site-wide footer notice**: Confirmation that a concise one-line non-affiliation disclaimer in `SiteFooter` linking to `/guide#disclaimer` is desired alongside the full section on `/guide`.
