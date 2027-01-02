# Problem Definition: Clickable Creators & Creator-Scoped Search

- **Slug**: clickable-creators
- **Created**: 2027-01-02
- **Inputs used**: intake.md | research.md

## Problem Statement

SBL News visitors who discover a helpful creator video cannot click the creator's name to stay within SBL News and explore that creator's body of work or search only within it. Today, creator names on feed/search cards are non-interactive text and creator names on detail pages exit directly to YouTube, forcing users who want more from a specific creator to manually navigate back to filters or retype the creator's name.

## Affected Users & Stakeholders

- **Users**: SBL News visitors (lifters browsing video breakdowns) — cannot move seamlessly from a video to that creator's other indexed videos or run a focused search within that creator's catalog without extra manual filtering.
- **Stakeholders**: Featured YouTube creators — affected by how attribution and outbound YouTube watch-credit links are preserved when users interact with creator names (per `/guide` non-affiliation and attribution policy).
- **Stakeholders**: Site owner / maintainer — responsible for balancing creator discoverability against Supabase egress limits, catalog size, and existing feed/search maintenance.

## Goals

- Enable users to navigate directly from a creator attribution to that creator's indexed videos without manual filter setup.
- Enable users to search within a single creator's videos so they can quickly locate what that creator has said on a topic.
- Preserve clear, direct attribution and outbound links to each creator's YouTube channel so watch credit and non-affiliation policy remain intact.

## Non-Goals

- Changing how creators or videos are ingested, transcribed, or approved.
- Exposing private or raw transcript text to clients.
- Creating creator-owned accounts, profiles, messaging, or social features inside SBL News.
- Implying affiliation, sponsorship, or endorsement by featured creators.

## Success Metrics

- **Creator-navigation friction**: Users can go from any video card or breakdown showing a creator to a creator-filtered video list in 1 click (baseline: non-clickable on cards; external exit only on detail pages).
- **Creator-scoped search completion**: Users viewing a creator's videos can execute a keyword/semantic search scoped strictly to that creator without losing creator context (baseline: requires manual filter selection or typing creator name).
- **Attribution preservation (qualitative)**: External YouTube channel links remain clearly accessible on creator attribution surfaces, consistent with the `/guide` attribution policy (baseline: external link on detail page only).
- **Usage adoption**: Click-through rate from creator names to creator-scoped browsing/search — [NEEDS CLARIFICATION: baseline unknown; no analytics currently tracked in repo].

## Cost of Inaction

Creator names on feed and search cards remain dead text, and detail-page creator clicks always leave SBL News for YouTube. Users who trust a specific creator's style or perspective continue to face unnecessary friction when trying to find related breakdowns by that creator inside SBL News, though they can still cope by manually using existing `channel_id` filters on `/feed` and `/search`.

## Open Questions

- [NEEDS CLARIFICATION: How many active creators and published videos exist in the live production database today?]
- [NEEDS CLARIFICATION: What triggered this request — user feedback, observed usage, or planned content growth?]
- [NEEDS CLARIFICATION: Should creator-scoped browsing/search be framed as a dedicated creator experience or an entry point into existing filtered feed/search views?]
- [NEEDS CLARIFICATION: Should creator-scoped search cover standard hybrid search only, Ask AI synthesis, or both?]
- [NEEDS CLARIFICATION: How should inactive creators who still have published videos be handled?]
- [NEEDS CLARIFICATION: On video detail pages, should the creator name remain an external YouTube link or become internal with a separate YouTube link?]
