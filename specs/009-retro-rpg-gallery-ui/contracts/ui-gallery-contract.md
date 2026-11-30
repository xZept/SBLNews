# UI & Route Contract: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Feature Branch**: `009-retro-rpg-gallery-ui`  
**Date**: 2026-11-30  
**Spec**: [spec.md](../spec.md)

## 1. Scope & Route Preservation Contract

All 8 approved user-facing routes and 2 internal Next.js Route Handlers MUST maintain 100% functional parity while implementing the Constitution v1.4.0 design tokens and layout rules:

| Route | Rendering Mode | Hero Backdrop | Container / Surface Contract | Primary Heading Font |
|-------|---------------|---------------|------------------------------|----------------------|
| `/` | ISR (`revalidate = 3600`) | **YES** (`/img/hero-lab.webp` `<= 150 KB`, stacked `SBL NEWS` wordmark + lower-hero Search HUD) | `max-w-4xl` (`896px`) reading column; borderless study rows with `1px solid` `#1E293B` dividers; 12 studies/page client pagination | `Silkscreen` (`font-pixel`) wordmark + HUD headers |
| `/search` | Dynamic (`force-dynamic`) | **NO** (Compact page header) | `max-w-4xl` (`896px`) reading column; `2px solid #38BDF8` Search Deck & double-frame `"Ask AI"` RPG dialog; borderless study rows; 12 studies/page pagination | `Silkscreen` (`font-pixel`) `h1` |
| `/guidelines` | ISR (`revalidate = 3600`) | **NO** (Compact page header) | 3-column `CORE EVIDENCE HUBS` & 4-column `INDEXED VARIABLES` borderless gallery tiles topped with `112px–120px` flat-colored pixel emblem blocks | `Silkscreen` (`font-pixel`) `h1` & section headers |
| `/methodology` | Static (`force-static`) | **NO** (Compact page header) | `max-w-4xl` column; `PILLAR 01`–`PILLAR 05` sections separated by `1px solid #1E293B` dividers with `32x32` colored pixel icon tiles & monospace tables | `Silkscreen` (`font-pixel`) `h1` & `PILLAR 01–05` |
| `/study/[id]` | Dynamic (`force-dynamic`) | **NO** (Compact header) | `max-w-4xl` column; double-framed RPG Study Detail header + RPG stat grid + `#FED7AA` Limitations callout; subordinate creator video shelf; nested discussion | `Silkscreen` (`font-pixel`) dossier header; `Space Grotesk` (`700`) study title |
| `/profile` | Dynamic (`force-dynamic`) | **NO** (Compact page header) | Double-framed RPG character sheet card; avatar upload (`<= 256x256`); Dark/Light theme toggle; borderless activity history lists | `Silkscreen` (`font-pixel`) `h1` |
| `/profile/[id]` | Dynamic (`force-dynamic`) | **NO** (Compact page header) | Double-framed RPG public character sheet card; read-only bio/role/aura; borderless public activity lists | `Silkscreen` (`font-pixel`) `h1` |
| `/admin/review` | Dynamic (`force-dynamic`, RBAC) | **NO** (Compact page header) | Double-framed RPG `CONSENSUS DRIFT` alert cards; clean deep-void rows for pending studies moderation queue | `Silkscreen` (`font-pixel`) `h1` & section headers |
| `/auth/callback` | Route Handler | N/A | Unchanged OAuth code exchange and safe internal redirect | N/A |
| `/api/ai-search` | Route Handler | N/A | Unchanged server-authenticated 7/30d cache, atomic quota RPC, `<2,000`-token context, 3-tier failover | N/A |

---

## 2. CSS Custom Properties & Token Contract (`web/src/app/globals.css`)

```css
@theme {
  --color-*: initial;
  --color-transparent: transparent;
  --color-current: currentColor;

  /* Default Deep-Void Dark Theme Tokens */
  --color-canvas: #070A12;
  --color-surface: #0F172A;
  --color-divider: #1E293B;
  --color-ink: #F8FAFC;
  --color-body: #CBD5E1;
  --color-muted: #94A3B8;
  --color-accent: #38BDF8;
  --color-accent-ink: #0F172A;
  --color-border: #38BDF8;
  --color-hud-border: #38BDF8;
  --color-shadow: #020617;

  /* Unchanged Solid Pastel Semantic Badges (always paired with #0F172A ink) */
  --color-badge-meta: #A7F3D0;
  --color-badge-rct: #BAE6FD;
  --color-badge-trained: #FDE68A;
  --color-badge-fulltext: #BBF7D0;
  --color-badge-abstract: #FED7AA;
  --color-badge-neutral: #E2E8F0;
}
```

### Opt-In Light Theme Override (`:root[data-theme="light"]`)
- `--color-canvas: #F8FAFC`
- `--color-surface: #FFFFFF`
- `--color-divider: #E2E8F0`
- `--color-ink: #0F172A`
- `--color-body: #0F172A`
- `--color-muted: #475569`
- `--color-border: #0F172A`
- `--color-hud-border: #0F172A`
- `--color-shadow: #0F172A`

---

## 3. URL & Query Parameter Contract for Pagination

### `/` (Main Research Feed)
- **Server Render**: Static/ISR (`revalidate = 3600`), no server dependency on `searchParams`.
- **Client Pagination (`FeedClient`)**:
  - Default page size: `12` studies per page.
  - Supports optional `?page=N` synchronization on the client; out-of-bounds values (`?page=0`, `?page=-5`, `?page=999`, `?page=abc`) clamp safely to `[1, totalPages]`.
  - Controls: `< PREV`, `PAGE {currentPage} / {totalPages}`, `NEXT >`.

### `/search` (Hybrid & AI-Assisted Search)
- **Query Schema (`HybridSearchSchema`)**:
  - `q`: string (`0..300` chars)
  - `study_design`: optional `StudyDesignEnum`
  - `min_duration_weeks`: optional int (`0..520`)
  - `trained_only`: optional boolean
  - `page`: optional coerced integer (defaults to `1`; values `< 1` or non-numeric clamp to `1`, values `> totalPages` clamp to `totalPages` without triggering a validation error banner)
  - `limit`: optional int (`1..50`, default `48` so multiple 12-item pages are available from a single bounded RPC call)
