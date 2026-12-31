# UI Route & Navigation Contract: Guide & Attribution Disclaimer

**Feature**: `027-guide-disclaimer`  
**Scope**: Frontend routes and global layout navigation components (`/web` only; zero API Route Handler changes).

## 1. Static Page Route: `GET /guide`

- **File**: `web/src/app/guide/page.tsx`
- **Rendering Mode**: `export const dynamic = "force-static"` (zero runtime DB queries, zero AI calls, zero auth dependency).
- **Page Metadata**:
  - `title`: `"User Guide & Creator Attribution Disclaimer — SBL News"`
  - `description`: Plain-English guide to SBL News features and creator attribution & non-affiliation policy.
- **Required Landmarks & Anchors**:
  - Compact `Silkscreen` (`font-pixel`) `<h1>` page header inside a `max-w-4xl` reading column (no hero banner).
  - Active Features section listing all 6 core capabilities with plain-English explanations, practical "when to use it" guidance, and direct 1-click `<Link>` launch actions to `/`, `/search`, `/guidelines`, `/routine-checkup`, and `/profile?tab=saved`.
  - "Go Deeper" cross-links section linking directly to `/methodology` and `/architecture`.
  - Prominent **Creator Attribution & Non-Affiliation Disclaimer** `<section id="disclaimer" className="scroll-mt-28 md:scroll-mt-20 ...">` containing:
    - All 6 required statements (FR-009 a–f): independent aggregator/index, no affiliation/sponsorship/endorsement, zero ownership claim, official YouTube embeds & direct outbound links driving views to creators, zero public raw transcript exposure, and creator removal/opt-out/correction handling.
    - Direct outbound link to `https://github.com/xZept/SBLNews/issues` (`target="_blank" rel="noopener noreferrer"`) for creator contact/opt-out requests (FR-010).

## 2. Global Top Navigation Contract (`TopNav`)

- **File**: `web/src/components/layout/top-nav.tsx`
- **Desktop (`aria-label="Primary navigation"`) & Mobile (`aria-label="Mobile navigation"`)**:
  - Exact 5 links in order:
    1. `Feed` → `/`
    2. `Playbook` → `/guidelines`
    3. `Checkup` → `/routine-checkup`
    4. `Saved` → `/profile?tab=saved` (active match `/profile`)
    5. `Guide` → `/guide`
  - `Methodology` is removed from `TopNav` (remains in `SiteFooter` and `/guide`).
  - Active state: when `pathname` starts with `/guide`, the `Guide` link renders with `bg-accent text-accent-ink border-accent-ink shadow-control`.
  - Responsive invariant: Zero page-level horizontal overflow at `390×844`, `768×1024`, and `1440×900`.

## 3. Global Footer Contract (`SiteFooter`)

- **File**: `web/src/components/layout/site-footer.tsx`
- **Footer Navigation (`aria-label="Footer navigation"`)**:
  - Includes `Guide` (`/guide`) alongside `Training Playbook` (`/guidelines`), `Routine Checkup` (`/routine-checkup`), `Methodology` (`/methodology`), `System Status` (`/status`), and `For Recruiters / Architecture` (`/architecture`).
- **Global Non-Affiliation Notice**:
  - Rendered on every page inside `SiteFooter`.
  - Concise one-line plain-English statement confirming SBL News is an independent aggregator not affiliated with featured creators, paired with a direct `<Link href="/guide#disclaimer">` ("Creator Attribution & Disclaimer").
