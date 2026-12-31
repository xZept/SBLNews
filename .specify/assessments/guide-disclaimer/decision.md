# Decision: Guide Section and Creator Attribution Disclaimer

- **Slug**: guide-disclaimer
- **Decided**: 2026-12-31
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | strong | SBL News exposes 6 distinct lifter workflows with zero consolidated plain-English user guide in-app, and indexes 570+ creator videos without a dedicated global non-affiliation/attribution disclaimer. |
| Evidence strength | adequate | Codebase audit verified with high confidence the absence of both a user guide and any disclaimer copy in `web/src`, though external demand signal is currently owner-stated rather than ticket-driven. |
| Value vs. inaction | strong | High trust and onboarding upside for a small static addition at $0 recurring cost, preventing avoidable creator attribution friction and helping visitors discover already-built features. |
| Feasibility / appetite | strong | Option A fits a `small` appetite by reusing the proven `force-static` page pattern already live on `/methodology` and `/architecture`, plus minor `TopNav` and `SiteFooter` updates. |
| Strategic fit | strong | Reinforces Constitution Principles I (`$0/month` static page), II (attribution-first, zero raw transcripts), and III (plain-English Gym-Floor clarity + Neo-Brutalist Sky Blue tokens); requires only a routine `MINOR` Principle V route-list amendment (`11 -> 12` pages to authorize `/guide`). |
| Risk posture | strong | Primary risks (top-nav crowding across breakpoints, overlap with `/methodology`, leaking disabled social features, and updating `top-nav.test.ts` + Constitution Principle V) are well-understood and easily bounded. |

## Verdict & Rationale

**Verdict: `go` (proceeding with Option A — Static `/guide` Page + Site-Wide Footer Attribution Notice).**

The problem is concrete and high-leverage: lifters need an approachable plain-English manual for the app's active features, and indexed YouTube creators deserve unmistakable attribution and non-affiliation clarity across the site. Evidence from the repository confirms neither exists today (`evidence strength: adequate`), while Option A delivers both with zero database queries, zero AI quota impact, and minimal maintenance overhead (`feasibility: strong`, `value vs. inaction: strong`). All identified risks are straightforward UI/governance details to lock down during specification and constitution alignment.

## If needs-clarification

- *Not applicable — verdict is `go`.*

## If go — Handoff to `/speckit-specify`

- **Problem**: Visitors lack a single plain-English in-app guide explaining what each active SBL News feature does and when to use it, and the site lacks an explicit global/dedicated disclaimer clarifying creator ownership, attribution, and non-affiliation.
- **Chosen approach**: **Option A — Static `/guide` Page + Site-Wide Footer Attribution Notice**:
  1. Create a static (`force-static`) `/guide` page accessible from the top navigation bar (`Guide`) and footer, styled in the Neo-Brutalist Sky Blue design system.
  2. Include plain-English walkthroughs and practical use cases (with direct links to try each) for all active core capabilities: Feed & Gym-Floor vs. Nerd Mode, Ask AI & Hybrid Search (including starter chips), Training Playbook & Creator Consensus Meter, Routine Checkup, Video Breakdowns & Timestamped Proof (`?t=`), and Guest/Synced Saved Library.
  3. Include a prominent **Creator Attribution & Non-Affiliation Disclaimer** section (`#disclaimer`) on `/guide` stating that SBL News is an independent aggregator/index, is not affiliated with or endorsed by the featured creators, claims zero ownership over creator videos, never exposes raw transcripts publicly, embeds/links directly to YouTube so views go to creators, and provides a clear contact/opt-out path for creator removal or attribution requests.
  4. Add a concise one-line non-affiliation notice in `SiteFooter` linking directly to `/guide#disclaimer` so attribution clarity is visible on every page.
- **In scope / out of scope**:
  - *In scope*: Static `/guide` route, `TopNav` entry (desktop + mobile) and updated `top-nav.test.ts`, `SiteFooter` one-line attribution notice + link, plain-English walkthroughs of active features, full creator attribution/non-affiliation disclaimer section, and multi-viewport Dark/Light verification.
  - *Out of scope*: Formal legal advice/ToS/Privacy Policy, interactive tooltip overlays or onboarding modals, dynamic Supabase queries or live creator directory on `/guide`, rewriting `/methodology` or `/architecture`, and documenting feature-flagged social features (`NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false`) as active features.
- **Success metrics**:
  - First-time visitors can identify all active core capabilities, their practical use cases, and direct launch links from `/guide`.
  - Creators and visitors can verify SBL News's non-affiliation and attribution policy both from the global footer on every page and in full detail at `/guide#disclaimer`.
  - Zero horizontal overflow or crowding across `390×844`, `768×1024`, and `1440×900` viewports in both Dark and Light themes; all Vitest and Next.js build checks pass.
- **Carried-forward open questions** (to resolve in `/speckit-specify` / `/speckit-clarify` and `/speckit-constitution`):
  1. **Top-nav layout**: Should `Guide` be added alongside `Methodology` in `TopNav` (6 links) or replace `Methodology` in `TopNav` while keeping `Methodology` linked in `SiteFooter` and inside `/guide` (keeping `TopNav` compact at 5 links)?
  2. **Creator contact / takedown channel**: What specific contact link or email (e.g., project GitHub issues URL, dedicated contact email, or configurable constant) should `/guide#disclaimer` display for creator opt-out or correction requests?
  3. **Constitution route alignment**: Amend Constitution Principle V (`2.3.0 -> 2.4.0`, `MINOR`) via `/speckit-constitution` prior to `/speckit-plan` so `/guide` is formally listed as the 12th approved user-facing page route.
