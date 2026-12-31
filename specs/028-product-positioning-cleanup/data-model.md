# Phase 1 Data Model: Product Positioning Cleanup

**Feature**: `028-product-positioning-cleanup`  
**Date**: 2026-12-31

## Database & Persistence Impact

- **Database Tables**: None. Zero SQL migrations, zero RLS changes, zero runtime queries altered.
- **Environment Variables**: None added.

## Static Copy, Metadata & Navigation Models

### 1. User-Visible RPG Copy Replacements

| File | Current Copy | Replacement Copy |
|------|--------------|------------------|
| `web/src/app/admin/review/page.tsx` | `GUILD MODERATION • HITL QUEUE` | `EDITORIAL MODERATION • HITL QUEUE` |
| `web/src/app/profile/page.tsx` | `CHARACTER SHEET • PROFILE` | `ACCOUNT • PROFILE` |
| `web/src/app/profile/[id]/page.tsx` | `CHARACTER SHEET • LIFTER PROFILE` | `COMMUNITY • LIFTER PROFILE` |
| `web/src/components/feed/feed-client.tsx` | `QUEST LOG EMPTY` | `NO VIDEOS FOUND` |
| `web/src/components/feed/filter-bar.tsx` | `QUEST BOARD • FILTER &amp; SEARCH DECK` | `CREATOR FEED • FILTER &amp; SEARCH DECK` |

### 2. Root Metadata (`web/src/app/layout.tsx`)

| Metadata Field | Value |
|----------------|-------|
| `title` / `openGraph.title` / `twitter.title` | `"SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup"` |
| `description` / `openGraph.description` / `twitter.description` | `"Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup."` |

### 3. Footer & Guide Cross-Link Visibility

- **`SiteFooter` (`aria-label="Footer navigation"`)**:
  - Retained links: `Guide` (`/guide`), `Training Playbook` (`/guidelines`), `Routine Checkup` (`/routine-checkup`), `Methodology` (`/methodology`).
  - Retained global disclaimer bar: non-affiliation statement + `<Link href="/guide#disclaimer">`.
  - Removed links: `/status` (`System Status`), `/architecture` (`For Recruiters / Architecture`).
- **`GuidePage` (`GO_DEEPER_LINKS`)**:
  - Retained entry: `Methodology & Standards` (`/methodology`).
  - Removed entry: `Architecture & Stack` (`/architecture`).
