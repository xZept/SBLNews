# Concept: Clickable Creators & Creator-Scoped Search

- **Slug**: clickable-creators
- **Created**: 2027-01-02
- **Recommended option**: Option B — Lightweight Dedicated Creator Pages

## Options

### Option A — Clickable Creator Links into Existing Filtered Feed & Search
- **Sketch**: Turn creator names on feed/search cards and video detail pages into clickable internal links that navigate to the existing `/feed` or `/search` page pre-filtered to that creator. Display an active creator indicator with a clear link to the creator's external YouTube channel, and let users use the existing search bar (standard hybrid search and Ask AI) while the creator filter remains active. On video detail pages, keep a separate explicit YouTube channel link alongside the internal creator link.
- **Appetite**: small (days)
- **Trade-offs**: Fastest to ship with minimal new UI surface and zero risk of empty/sparse standalone pages if only a few creators are active; reuses all existing pagination, sorting, hybrid search, and Ask AI flows. Sacrifices a dedicated, shareable creator-focused destination and clear "I am browsing Creator X" context, since users land on the generic feed/search chrome.
- **Rabbit holes**: Over-complicating filter-bar state synchronization between `/feed` and `/search`, or stuffing creator-specific header UI into the generic feed layout.

### Option B — Lightweight Dedicated Creator Pages
- **Sketch**: Turn creator names on cards and video detail pages into links to a dedicated, shareable creator page for each creator. The page shows a concise creator header (creator name, indexed video count, prominent external YouTube channel link, and non-affiliation attribution cue), a creator-scoped search box (running hybrid search within that creator's videos, with an option to hand off to creator-scoped Ask AI), and a paginated, filterable list of that creator's indexed videos. On video detail pages, keep an explicit external YouTube link so outbound watch credit is never hidden.
- **Appetite**: medium (1–2 weeks; closer to small if scoped strictly to reusing existing list and search primitives)
- **Trade-offs**: Delivers a clear, dedicated browsing and search experience per creator with clean, shareable URLs and strong outbound YouTube attribution in the page header; scales naturally as more creators are activated. Adds a new route and header surface to maintain, and can feel redundant with `/feed` if only 1 creator is currently active in production.
- **Rabbit holes**: Expanding into rich creator profiles (YouTube avatars, bios, subscriber stats, custom consensus analytics per creator), building a creators directory/discovery page prematurely, refactoring the dual `creators` vs. `curated_channels` tables as a prerequisite, or duplicating the full Ask AI workspace instead of reusing `/search`.

### Option C — Do Nothing (Rely on Existing Filters & Query Detection)
- **Sketch**: Keep creator names as plain text on cards and external YouTube links on video detail pages. Users who want a specific creator's videos continue using the creator dropdown on `/feed` or `/search`, or typing the creator's name into search.
- **Appetite**: small (no build effort)
- **Trade-offs**: Zero engineering or maintenance cost and preserves direct YouTube exits from detail pages. Leaves all stated goals unmet: creator names on cards remain dead text, and there is no 1-click path to browse or search a creator's catalog.
- **Rabbit holes**: None.

## Recommendation

Recommend **Option B — Lightweight Dedicated Creator Pages**, tightly bounded to reuse existing video list, pagination, and hybrid search capabilities.

It directly satisfies all three goals in `problem.md`—1-click navigation from any creator attribution, cohesive creator-specific browsing, and creator-scoped search without losing creator context—while giving each creator a shareable URL and a prominent outbound YouTube channel link that respects the `/guide` attribution policy.

*(Fallback note: If the live production database currently has only 1 active creator or appetite is strictly limited to 1–2 days, **Option A** is a viable minimal alternative that achieves 1-click filtering without adding a new page.)*

## Out of Scope (for the recommended option)

- Creator accounts, logins, messaging, or creator-managed profiles.
- Rich creator metadata synced from YouTube (bios, avatars, banner art, subscriber counts).
- Per-creator consensus scorecards or analytics dashboards.
- A standalone `/creators` directory page (unless explicitly added later once catalog size warrants it).
- Changes to video ingestion, transcription, or moderation pipelines.
- Exposing private or raw transcript chunk text to clients.
- Consolidating or migrating the existing `creators` / `curated_channels` database tables beyond what is minimally needed to resolve a creator safely.

## Assumptions to Validate

- Live production has (or will soon have) multiple active creators with enough indexed videos to make dedicated creator pages worthwhile.
- Every published video can be reliably mapped to a creator identifier/slug (including edge cases where a creator is inactive or exists only in `curated_channels`).
- Creator-scoped search should cover standard hybrid search (keyword + semantic), with clear decision on whether Ask AI is triggered inline or via a pre-filtered handoff to `/search`.
- Placing an explicit external YouTube channel link in the creator header (and keeping one on video detail pages) satisfies the `/guide` attribution and watch-credit policy.
