# Idea Research: Guide Section and Creator Attribution Disclaimer

- **Slug**: guide-disclaimer
- **Created**: 2026-12-31
- **Evidence confidence (overall)**: medium

## Users & Demand

- New and returning visitors land on an app with multiple specialized features (Gym-Floor vs. Nerd Mode, Training Playbook with Creator Consensus Meter, Routine Checkup, Ask AI / Hybrid Search with starter chips, Timestamped Video Jump links, and Guest/Synced Saved Library) without a single page explaining how they fit together — [source: `README.md`, `web/src/components/layout/top-nav.tsx`] (confidence: high, cited)
- Visitors have no dedicated disclaimer explaining that SBL News is an independent aggregator/index of public YouTube videos and is not affiliated with, endorsed by, or claiming ownership of the creators' work — [source: repository search of `web/src` for `disclaimer|attribution|affiliated|copyright|fair use`] (confidence: high, cited)
- No direct user complaints, support tickets, or creator takedown notices are recorded in the repository; the demand signal is currently owner-stated rather than externally observed — [source: `.specify/assessments/guide-disclaimer/intake.md`] (confidence: medium, cited)
- First-time users may miss key features like the Gym-Floor/Nerd toggle or Routine Checkup pre-parser rules if they rely only on terse top-nav labels (`Feed`, `Playbook`, `Checkup`, `Saved`, `Methodology`) — ASSUMPTION (confidence: medium, assumption)

## Prior Art

- **Per-video creator attribution already exists on `/study/[id]`** via `VideoEmbedPlayer`, which renders a privacy-enhanced YouTube embed, a `CREATOR` label linking to the creator's channel (`safeChannelUrl`), and a `"Watch on YouTube"` / `"Watch at [timestamp]"` button linking to `primaryUrl` — [source: `web/src/components/study/video-embed-player.tsx`] (confidence: high, cited)
- **Methodology page (`/methodology`)** already documents the curation and copyright-safe pipeline rules (owner-curated YouTube allowlist, Shorts exclusion, internal-only transcripts with zero public exposure, deterministic RRF search, HITL governance, and Aura rubric) using static `force-static` rendering — [source: `web/src/app/methodology/page.tsx`] (confidence: high, cited)
- **Architecture Tour (`/architecture`)** already establishes a repo pattern for a static (`force-static`), read-only, multi-section walkthrough page linked from the footer — [source: `web/src/app/architecture/page.tsx`, `web/src/components/layout/site-footer.tsx`] (confidence: high, cited)
- **Top navigation (`TopNav`)** currently holds 5 links (`Feed`, `Playbook`, `Checkup`, `Saved`, `Methodology`) plus the `DisplayModeToggle` and auth/social controls. Adding a 6th link directly impacts horizontal crowding on both desktop (`md:flex`) and mobile (`overflow-x-auto`) bars — [source: `web/src/components/layout/top-nav.tsx`, `web/tests/top-nav.test.ts`] (confidence: high, cited)
- **Footer (`SiteFooter`)** currently holds 5 links (`Training Playbook`, `Routine Checkup`, `Methodology`, `System Status`, `For Recruiters / Architecture`) and has no disclaimer notice or link — [source: `web/src/components/layout/site-footer.tsx`] (confidence: high, cited)
- **Existing creator-video model / policy**: SBL News already avoids storing/exposing raw transcripts publicly (in-memory/service_role-locked only) and drives traffic back to creators via embedded YouTube players and outbound links — [source: `README.md`, `web/src/app/methodology/page.tsx`, `web/src/app/architecture/page.tsx`] (confidence: high, cited)

## Market & Context

- Today, users who want to understand how SBL News works must piece together information across `README.md` (not visible in the live app), `/methodology` (technical standards focus, not user task walkthroughs), and `/architecture` (recruiter/engineering focus) — [source: `README.md`, `web/src/app/methodology/page.tsx`, `web/src/app/architecture/page.tsx`] (confidence: high, cited)
- For content-aggregation and curation apps indexing YouTube creators, a plain-English non-affiliation/attribution disclaimer (plus direct creator links and a clear removal/contact path) is standard practice to clarify fair/transformative indexing intent and prevent misunderstanding with creators — ASSUMPTION (confidence: medium, assumption)
- Cost of doing nothing: users may overlook features (lower engagement with Playbook, Checkup, or Nerd Mode), and creators discovering their videos indexed on SBL News may not immediately see an explicit non-affiliation notice or opt-out/contact notice — ASSUMPTION (confidence: medium, assumption)

## Data & Constraints

- **Scale of indexed creator content**: `README.md` cites **570+ long-form videos (400+ hours)** across curated science-based lifting creators (example test row cites 16 active creators and 25 active guideline variables) — [source: `README.md`, `web/tests/status-and-architecture.test.ts`] (confidence: high, cited)
- **Existing top-nav contract test**: `web/tests/top-nav.test.ts` explicitly asserts exact navigation links on both desktop and mobile navs (`Feed`, `Playbook`, `Checkup`, `Saved`, `Methodology`, and omission of `/search`). Any top-nav change will require updating that test — [source: `web/tests/top-nav.test.ts`] (confidence: high, cited)
- **Feature-flag constraint**: Social features (Friends, DMs, Leaderboard, Aura) default to `false` (`NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES=false`). Any Guide section must avoid promising disabled features as currently live, or clearly reflect the flag state — [source: `README.md`, `web/src/components/layout/top-nav.tsx`] (confidence: high, cited)
- **Zero-cost / static preference**: Static informational pages (`/methodology`, `/architecture`) use `export const dynamic = "force-static"` so they add zero runtime database queries or AI quota cost — [source: `web/src/app/methodology/page.tsx`, `web/src/app/architecture/page.tsx`] (confidence: high, cited)
- **Legal caveat**: Disclaimer wording written in-app clarifies intent and attribution, but is not a substitute for formal legal advice on copyright/YouTube Terms of Service — ASSUMPTION (confidence: high, assumption)

## Evidence Against the Idea

- **Partial overlap with existing pages**: `/methodology` already explains ingestion rules, creator allowlists, and zero raw transcript exposure, and `/architecture` explains the system flow. Adding another top-level doc page risks fragmenting documentation if responsibilities are not sharply separated — [source: `web/src/app/methodology/page.tsx`, `web/src/app/architecture/page.tsx`] (confidence: high, cited)
- **Top-nav crowding**: `TopNav` already has 5 links plus brand logo, `DisplayModeToggle`, optional social icon, and OAuth sign-in buttons (`max-w-6xl`). Adding a 6th link (`Guide`) increases horizontal pressure, especially on medium breakpoints (`md` to `lg`) and mobile — [source: `web/src/components/layout/top-nav.tsx`] (confidence: high, cited)
- **Maintenance drift**: Static user guides go stale as features evolve (e.g., changes to AI quota limits like `3/24h`, Routine Checkup behavior, or social feature flag state) unless kept synchronized with code — [source: `README.md`, `web/src/lib/copy.ts`] (confidence: medium, cited)
- **Disclaimer alone does not resolve legal/IP rights**: A disclaimer establishes good-faith transparency and attribution, but it does not legally grant permission to redistribute copyrighted content if any creator objects; contact/removal expectations matter too — ASSUMPTION (confidence: medium, assumption)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Should `GUIDE` replace or sit alongside `Methodology` in the top navigation bar (to avoid crowding 6 items)?]
- [NEEDS CLARIFICATION: What specific contact email, GitHub repo link, or takedown/opt-out channel should the disclaimer list for creators who want their channel removed or corrected?]
- [NEEDS CLARIFICATION: Should the disclaimer also appear as a concise one-line notice in `SiteFooter` (visible on every page), in addition to a full section inside `/guide`?]
- [NEEDS CLARIFICATION: Should `/guide` list the dynamic creator roster (from the database) or keep the page 100% static (`force-static`) and point creators/users to the existing feed/channel links?]
- [NEEDS CLARIFICATION: Which exact features should be taught in v1 of `/guide`, and should feature-flagged social features be omitted or marked as optional/coming later?]

## Sources

- Local repository: `README.md`
- Local repository: `web/src/components/layout/top-nav.tsx`
- Local repository: `web/src/components/layout/site-footer.tsx`
- Local repository: `web/src/app/methodology/page.tsx`
- Local repository: `web/src/app/architecture/page.tsx`
- Local repository: `web/src/components/study/video-embed-player.tsx`
- Local repository: `web/src/lib/copy.ts`
- Local repository: `web/tests/top-nav.test.ts`
- Local repository: `web/tests/status-and-architecture.test.ts`
- Local repository: `.specify/assessments/guide-disclaimer/intake.md`
