# Navigation, Route & Component Contracts: `030-routine-checkup-home-pivot`

**Feature**: `030-routine-checkup-home-pivot`  
**Date**: 2026-12-31

## 1. Approved 13-Route Inventory (Constitution v2.5.0 Principle V)

User-facing page routes (`src/app/**/page.tsx`):
1. `/` (ISR `revalidate = 3600`) — Routine Checkup v2 flagship + compact 5-item creator preview
2. `/feed` (ISR `revalidate = 3600`) — Full paginated creator feed
3. `/study/[id]` (`force-dynamic`) — Video breakdown + back link to `/feed`
4. `/guidelines` (ISR `revalidate = 3600`) — Training Playbook
5. `/guide` (`force-static`) — Plain-English User Guide & Creator Attribution Disclaimer
6. `/search` (`force-dynamic`) — Hybrid + Ask AI search
7. `/routine-checkup` — Dedicated Routine Checkup v2 route (backwards-compatible alias)
8. `/status` (ISR `revalidate = 300`, unlisted) — System telemetry
9. `/architecture` (`force-static`, unlisted) — Architecture tour
10. `/methodology` (`force-static`) — Transparency Hub
11. `/admin/review` (RBAC) — Moderation & HITL drift queue
12. `/profile` — User profile & Saved Library
13. `/profile/[id]` — Public commenter profile

Internal Route Handlers (`src/app/**/route.ts`, unchanged at 3):
- `/auth/callback`
- `/api/ai-search`
- `/api/routine-checkup`

## 2. `TopNav` Contract (`web/src/components/layout/top-nav.tsx`)

- `NAV_LINKS`:
  - `{ href: "/", label: "Checkup" }`
  - `{ href: "/feed", label: "Feed" }`
  - `{ href: "/guidelines", label: APP_COPY.playbookNavLabel }` (`"Playbook"`)
  - `{ href: "/guide", label: "Guide" }`
- Active highlight rules:
  - `link.href === "/"`: `pathname === "/" || pathname?.startsWith("/routine-checkup")`
  - `link.href === "/feed"`: `pathname?.startsWith("/feed") || pathname?.startsWith("/study")`
  - All other links: `pathname?.startsWith(link.href)`
- Unlisted routes omitted: `/architecture`, `/status`, `/methodology`, `/search`, `/profile?tab=saved`.

## 3. `SiteFooter` Contract (`web/src/components/layout/site-footer.tsx`)

- Footer links:
  - `Checkup` (`href="/"`)
  - `Feed` (`href="/feed"`)
  - `Training Playbook` (`href="/guidelines"`)
  - `Guide` (`href="/guide"`)
  - `Methodology` (`href="/methodology"`)
  - Global non-affiliation notice linking to `/guide#disclaimer`
- Unlisted routes omitted: `/status`, `/architecture`.

## 4. `GuidePage` (`web/src/app/guide/page.tsx`) & `StudyDetailPage` (`web/src/app/study/[id]/page.tsx`)

- `GuidePage`:
  - `feed-modes.launchHref = "/feed"` (`Open Feed`)
  - `video-breakdowns.launchHref = "/feed"` (`Browse Breakdowns`)
  - `routine-checkup.launchHref = "/"` (`Run Checkup`)
  - `/architecture` remains omitted from `GO_DEEPER_LINKS`.
- `StudyDetailPage`:
  - Back link: `href="/feed"`, text `"Back to Creator Feed"`.
