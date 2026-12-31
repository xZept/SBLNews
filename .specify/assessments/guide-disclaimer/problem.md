# Problem Definition: Feature Discoverability and Creator Attribution Clarity

- **Slug**: guide-disclaimer
- **Created**: 2026-12-31
- **Inputs used**: intake.md | research.md

## Problem Statement

First-time and returning SBL News visitors lack a single plain-English place in the live app to understand what each major capability does, how to use it, and how it fits together — forcing them to rely on terse navigation labels or technical docs (`/methodology`, `/architecture`). At the same time, the app lacks a clear, prominent non-affiliation and creator-attribution disclaimer, leaving an unnecessary risk that visitors or the indexed YouTube creators perceive SBL News as claiming ownership of or taking credit from creators' original work.

## Affected Users & Stakeholders

- **Users**: New and casual lifters visiting SBL News — may overlook or misunderstand capabilities (e.g., Gym-Floor vs. Nerd Mode, Training Playbook consensus meters, Routine Checkup, Ask AI starter chips, timestamped video jumps, Saved Library) when there is no consolidated plain-English orientation.
- **Users**: Returning lifters exploring features — currently have no in-app task-oriented reference separate from technical pipeline docs.
- **Stakeholders**: Indexed science-based lifting YouTube creators — need unmistakable assurance that SBL News is an independent aggregator/index that credits their channels, drives traffic back to YouTube, and does not claim authorship of their work.
- **Stakeholders**: Project owner / maintainer — wants to avoid reputational or attribution friction with creators while helping users get full value from the app.

## Goals

- Give visitors one easy-to-find, plain-English place in the live app to learn what each major capability is, when to use it, and how it works from a user's perspective.
- Make creator attribution, non-affiliation, and respect for original creator ownership unmistakable to both users and creators discovering the app.
- Keep documentation responsibilities cleanly separated from existing technical/engineering pages (`/methodology` and `/architecture`) without introducing unnecessary clutter.

## Non-Goals

- Formal legal advice or drafting a binding Terms of Service / DMCA legal framework.
- Replacing or rewriting the technical pipeline standards in `/methodology` or the recruiter/engineering tour in `/architecture`.
- Building a dynamic CMS, interactive onboarding tour overlay, or account-specific tutorial progress tracker.
- Documenting feature-flagged capabilities (social layer: Friends, DMs, Leaderboard, Aura) as active features while they remain disabled by default.

## Success Metrics

- **Qualitative — User comprehension**: A first-time visitor can identify at least 4 core SBL News capabilities and their intended use case without leaving the app or reading `README.md` (baseline: 0 consolidated in-app user guides exist today).
- **Qualitative — Attribution clarity**: A creator or visitor landing on the app can immediately confirm that SBL News is independent, non-affiliated, credits original YouTube creators, and does not redistribute raw transcripts or claim ownership (baseline: attribution exists per-video on `/study/[id]` only, with no global or dedicated disclaimer).
- **Navigation usability**: Top navigation remains clean and free of horizontal overflow across mobile (`390×844`), tablet (`768×1024`), and desktop (`1440×900`) viewports, and existing nav contract tests pass (baseline: 5 items currently in `TopNav`).

## Cost of Inaction

Visitors will continue to rely on terse nav labels and miss high-value workflows like Gym-Floor/Nerd Mode or Routine Checkup, reducing engagement with features already built. Creators who discover their videos indexed on SBL News will see no explicit non-affiliation or attribution disclaimer, creating avoidable trust and reputational risk for the project.

## Open Questions

- [NEEDS CLARIFICATION: Should the new navigation entry sit alongside `Methodology` in `TopNav` (6 items) or reorganize/replace an existing slot to avoid horizontal crowding?]
- [NEEDS CLARIFICATION: What contact method (e.g., email address, GitHub issue link, or form) should the disclaimer provide for creators who want to request removal or attribution updates?]
- [NEEDS CLARIFICATION: Should a brief disclaimer notice also be visible site-wide (e.g., in `SiteFooter`), in addition to the full disclaimer section?]
- [NEEDS CLARIFICATION: Should the creator list remain referenced generally/statically or link directly to a dynamic list of indexed channels?]
- [NEEDS CLARIFICATION: Which exact set of features is in scope for v1, and should disabled social features be omitted completely or briefly noted as optional/not yet enabled?]
