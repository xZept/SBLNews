# Phase 1 Data Model: Guide Section and Creator Attribution Disclaimer

**Feature**: `027-guide-disclaimer`  
**Date**: 2026-12-31

## Database & Persistence Impact

- **Database Tables**: None. Zero SQL migrations, zero RLS changes, zero Supabase queries.
- **Runtime Storage / Cache**: None. `/guide` is statically generated (`export const dynamic = "force-static"`).
- **Environment Variables**: None added.

## Static TypeScript Content Models

All `/guide` content is defined as static, strongly-typed readonly arrays in `web/src/app/guide/page.tsx` (or a co-located static module if shared with tests).

### 1. `GuideFeatureEntry`

Represents one of the 6 active core capabilities documented in plain English on `/guide`.

| Field | Type | Required | Description / Validation |
|-------|------|----------|--------------------------|
| `id` | `string` | Yes | Unique kebab-case identifier (e.g. `"feed-modes"`, `"ask-ai"`, `"playbook"`, `"routine-checkup"`, `"video-breakdowns"`, `"saved-library"`) |
| `step` | `string` | Yes | Zero-padded display index (`"01"` – `"06"`) rendered in `JetBrains Mono` |
| `title` | `string` | Yes | Plain-English feature title rendered in `Space Grotesk` (`700`) |
| `badgeLabel` | `string` | Yes | Short semantic tag (e.g. `"CORE FEED"`, `"OPEN AI"`, `"PLAYBOOK"`) |
| `badgeVariant` | `"meta" \| "rct" \| "trained" \| "fulltext" \| "abstract" \| "accent"` | Yes | Maps to Principle III `Badge` pastel/accent token |
| `emblemIcon` | `PixelEmblemIcon` | Yes | Inline `< 2 KB` pixel SVG icon name from `PixelEmblemTile` |
| `emblemBg` | `string` | Yes | Semantic pastel background utility class (e.g. `bg-badge-rct`) |
| `whatItDoes` | `string` | Yes | Plain-English explanation of what the feature does |
| `whenToUse` | `string` | Yes | Practical gym-floor / lifter use case ("When to use it") |
| `launchHref` | `string` | Yes | Direct internal route link (`/`, `/search`, `/guidelines`, `/routine-checkup`, `/profile?tab=saved`) |
| `launchLabel` | `string` | Yes | Action CTA text (e.g. `"Open Feed"`, `"Try Ask AI"`, `"Open Playbook"`) |
| `note` | `string` | No | Optional concise clarifier (e.g., guest vs. signed-in saved library behavior, or free cached answers + 3/24h anonymous / 10/day signed-in quota note) |

**Active Feature Coverage Invariant (FR-005, FR-006)**:
- Must contain exactly the 6 active core capabilities:
  1. Feed & Gym-Floor vs. Nerd Mode → `/`
  2. Ask AI & Hybrid Search (with starter chips & free cached / quota summary) → `/search` (and referencing `/` hero chips)
  3. Training Playbook & Creator Consensus Meter → `/guidelines`
  4. Routine Checkup → `/routine-checkup`
  5. Video Breakdowns & Timestamped Proof (`?t=`) → `/` (explaining how to open any breakdown card from the feed)
  6. Guest & Synced Saved Library → `/profile?tab=saved`
- Must NOT include disabled social surfaces (`Friends`, `Direct Messages`, `Leaderboard`, `Aura`) as active features while `NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES` is `false`.

### 2. `DisclaimerPolicyPoint`

Represents one of the 6 plain-English policy statements inside `/guide#disclaimer`.

| Field | Type | Required | Description / Validation |
|-------|------|----------|--------------------------|
| `id` | `string` | Yes | Unique policy key (`"independent"`, `"non-affiliated"`, `"zero-ownership"`, `"youtube-direct"`, `"no-transcripts"`, `"opt-out"`) |
| `label` | `string` | Yes | Concise uppercase policy label rendered in `JetBrains Mono` |
| `statement` | `string` | Yes | Plain-English policy statement fulfilling FR-009 (a)–(f) |

### 3. Navigation & Footer Link Models

- **`TopNav` (`NAV_LINKS`)**: 5 readonly entries:
  1. `{ href: "/", label: "Feed" }`
  2. `{ href: "/guidelines", label: APP_COPY.playbookNavLabel }` (`"Playbook"`)
  3. `{ href: "/routine-checkup", label: "Checkup" }`
  4. `{ href: "/profile?tab=saved", matchPath: "/profile", label: APP_COPY.savedNavLabel, icon: "bookmark" }` (`"Saved"`)
  5. `{ href: "/guide", label: "Guide" }`
- **`SiteFooter`**:
  - Footer nav links: `Guide` (`/guide`), `Training Playbook` (`/guidelines`), `Routine Checkup` (`/routine-checkup`), `Methodology` (`/methodology`), `System Status` (`/status`), `For Recruiters / Architecture` (`/architecture`).
  - Global non-affiliation notice: concise one-line text + direct `<Link href="/guide#disclaimer">` anchor.
- **Creator Contact / Opt-Out Constant**:
  - `CREATOR_CONTACT_ISSUES_URL = "https://github.com/xZept/SBLNews/issues"`
