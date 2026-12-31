# Cleanup Contract: Product Positioning, Unlisted Routes & Root Metadata

**Feature**: `028-product-positioning-cleanup`  
**Scope**: Copy replacements, footer/guide unlisting, and root metadata in `/web`.

## 1. User-Visible RPG Copy Contract

- `web/src/app/admin/review/page.tsx` renders `EDITORIAL MODERATION • HITL QUEUE`.
- `web/src/app/profile/page.tsx` renders `ACCOUNT • PROFILE`.
- `web/src/app/profile/[id]/page.tsx` renders `COMMUNITY • LIFTER PROFILE`.
- `web/src/components/feed/feed-client.tsx` renders `NO VIDEOS FOUND` in its empty state.
- `web/src/components/feed/filter-bar.tsx` renders `CREATOR FEED • FILTER &amp; SEARCH DECK`.
- No source file in `web/src/**` contains user-visible `CHARACTER SHEET`, `GUILD MODERATION`, `QUEST BOARD`, `QUEST LOG`, `LOOT`, or `DUNGEON`.
- Internal CSS tokens `--shadow-rpg-dialog` and `.rpg-dialog-frame` remain intact in `web/src/app/globals.css` and `web/src/components/ui/card.tsx`.

## 2. Unlisted Direct-URL Route Contract (`/status` & `/architecture`)

- `SiteFooter` (`web/src/components/layout/site-footer.tsx`) `<nav aria-label="Footer navigation">` MUST contain `/guide`, `/guidelines`, `/routine-checkup`, `/methodology`, and MUST NOT contain `/status` or `/architecture`.
- `SiteFooter` MUST preserve the global non-affiliation notice linking to `/guide#disclaimer`.
- `GuidePage` (`web/src/app/guide/page.tsx`) `GO_DEEPER_LINKS` MUST contain `/methodology` and MUST NOT contain `/architecture`.
- `web/src/app/status/page.tsx` (`export const revalidate = 300;`) and `web/src/app/architecture/page.tsx` (`export const dynamic = "force-static";`) MUST remain live routes accessible by direct URL.

## 3. Root Metadata Contract (`web/src/app/layout.tsx`)

- `metadata.title`, `metadata.openGraph.title`, and `metadata.twitter.title` MUST be `"SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup"`.
- `metadata.description`, `metadata.openGraph.description`, and `metadata.twitter.description` MUST be `"Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup."`.
- `metadataBase`, `icons`, `openGraph.siteName`, `openGraph.type`, `openGraph.images`, `twitter.card`, and `twitter.images` remain intact.
