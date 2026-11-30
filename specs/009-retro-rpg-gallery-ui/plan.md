# Implementation Plan: Wizardshock 16-Bit Retro-RPG Gallery UI Redesign

**Branch**: `009-retro-rpg-gallery-ui` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-retro-rpg-gallery-ui/spec.md`

## Summary

Redesign `/web` to implement the **Wizardshock-inspired 16-Bit Retro-RPG Gallery** aesthetic codified in **Constitution v1.4.0** (Principle III) while preserving 100% of existing features, routes, ISR caching, OAuth flows, and `/api/ai-search` functionality. Key changes include:
1. Setting **Deep-Void Dark Mode** (`#070A12` canvas, `#0F172A` surface, `#1E293B` hairline dividers, `#F8FAFC` titles, `#CBD5E1` body prose, `#38BDF8` Sky Blue accent) as the default theme for new and unauthenticated visitors, while keeping Light Mode (`[data-theme="light"]`, `#F8FAFC` / `#FFFFFF`) as an opt-in toggle in the account menu and `/profile`.
2. Converting and optimizing `web/public/img/hero-lab.jpg` to `/web/public/img/hero-lab.webp` (`<= 150 KB`) and rendering the static pixel-art Research Lab hero backdrop **exclusively on `/`** with the stacked `SBL NEWS` pixel wordmark (`Silkscreen`, `6px 6px 0px #000000` shadow) and the lower-hero 3-tier Search & Filter HUD (`2px solid #38BDF8`) transitioning seamlessly into `#070A12` and becoming sticky on scroll.
3. Eliminating box-inside-a-box `2px` `#E2E8F0` card borders on standard feed items, guideline cards, methodology pillars, and pending study rows in favor of a centered `max-w-4xl` (`896px`) reading column on `#070A12` with `1px solid #1E293B` hairline dividers, while reserving `2px solid` `#38BDF8` borders and double-frame RPG dialog inset shadows strictly for focal interactive HUDs (Search Deck, `"Ask AI"` Synthesis Panel & OAuth Prompt, Study Detail Header & `#FED7AA` Limitations callout, Profile Character Sheet, and `Consensus Drift` alerts).
4. Introducing flat-colored **Pixel Emblem Tiles** (`56x56`–`64x64` on study feed items paired with the upvote trigger; `112px–120px` header blocks on `/guidelines` Core Hubs and Indexed Variables; `32x32` tiles on `/methodology` `PILLAR 01–05`) using `< 2 KB` inline `shape-rendering="crispEdges"` SVGs.
5. Implementing 12-studies-per-page retro arcade pagination (`< PREV`, `PAGE X / Y`, `NEXT >`) on `/` and `/search` while preserving Incremental Static Regeneration (`revalidate = 3600`) on `/` and `/guidelines`.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`) on Node.js 20+ (Next.js 15.2.4 App Router, React 19)

**Primary Dependencies**: Next.js 15.2.4, React 19, Tailwind CSS v4 (`@tailwindcss/postcss` 4.0.9), `@radix-ui/react-slot`, `@radix-ui/react-tabs`, `@supabase/ssr`, `@supabase/supabase-js`, `class-variance-authority`, `clsx`, `tailwind-merge`, `zod` (zero new external UI, icon, or animation libraries)

**Storage**: Supabase Free PostgreSQL + `pgvector` + Supabase Storage (`avatars` bucket) + browser `localStorage` (`sbl_theme`) — zero database schema changes required

**Testing**: Vitest 3.0.8 (`npm test`), TypeScript strict typecheck (`npm run typecheck`), Next.js ESLint (`npm run lint`)

**Target Platform**: Vercel Hobby ($0/month recurring) web application supporting desktop and mobile viewports (`375px` to `1440px+`)

**Project Type**: Monorepo web application (`/web`) paired with existing Python ingestion worker (`/pipeline`)

**Performance Goals**: Static/ISR delivery (`revalidate = 3600`) preserved on `/` and `/guidelines`; `/web/public/img/hero-lab.webp` `<= 150 KB`; inline pixel SVGs `< 2 KB` each; zero layout shift (CLS) on hero load or theme hydration; 12 studies per page pagination

**Constraints**: $0/month recurring spend; zero purple/violet/indigo hues; zero smooth decorative CSS gradients, mesh backgrounds, glassmorphism (`backdrop-blur`), blurry drop-shadows, parallax effects, or GIFs; WCAG AA (`>= 4.5:1`) contrast across both default Dark and opt-in Light themes; solid pastel semantic badges (`#A7F3D0`, `#BAE6FD`, `#FDE68A`, `#BBF7D0`, `#FED7AA`) always paired with `#0F172A` dark ink text

**Scale/Scope**: 8 approved user-facing page routes (`/`, `/study/[id]`, `/guidelines`, `/search`, `/methodology`, `/admin/review`, `/profile`, `/profile/[id]`) and 2 internal Route Handlers (`/auth/callback`, `/api/ai-search`)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Research Gate Evaluation

- **Principle I (Architecture & $0/Month Free-Tier First)**: **PASS**. All changes are confined to `/web` (Next.js App Router, TypeScript strict, Tailwind CSS v4, shadcn/ui primitives, inline pixel SVGs). ISR (`revalidate = 3600`) is preserved on `/` and `/guidelines` by executing `/` pagination and filter interactions inside the `FeedClient` island. Zero new npm dependencies, paid services, external Redis, ORMs, or LLM SDKs are introduced.
- **Principle II (Scientific Integrity & Deterministic AI Pipeline)**: **PASS**. Deterministic evidence scoring, tier-to-emblem mapping, `Full-Text` vs. `Abstract-Only` transparency badges, citation-grounded `/api/ai-search` synthesis, and HITL `/admin/review` `Consensus Drift` workflows remain 100% deterministic and intact.
- **Principle III (Neo-Brutalist Sky Blue Design System — Constitution v1.4.0)**: **PASS**. Directly implements the Wizardshock-inspired 16-Bit Retro-RPG Gallery aesthetic: default `#070A12` Deep-Void Dark Theme with opt-in `[data-theme="light"]`, scoped `/web/public/img/hero-lab.webp` (`<= 150 KB`) hero backdrop on `/` only, compact `Silkscreen` `h1` headers on secondary routes, `max-w-4xl` (`896px`) reading column with borderless study rows and `1px solid #1E293B` dividers, double-frame RPG dialog borders reserved for focal interactive HUDs, `56x56` and `112px–120px` flat-colored pixel emblem tiles with `< 2 KB` `crispEdges` SVGs, 12-studies/page arcade pagination, and the 4-font typography hierarchy (`Silkscreen`, `Space Grotesk`, `Inter`, `JetBrains Mono`).
- **Principle IV (Performance, Egress & Security Guardrails)**: **PASS**. Explicit column projections (`STUDY_SUMMARY_COLUMNS`, `AI_CITATION_STUDY_COLUMNS`), `<2,000`-token `/api/ai-search` prompt budget, 7/30-day shared cache lookup, atomic `check_and_increment_ai_quota` RPC, RLS policies, and Zod boundary validation (`HybridSearchSchema`) are preserved.
- **Principle V (Scoped Route Discipline)**: **PASS**. Strictly confined to the 8 approved user-facing routes and 2 approved Route Handlers; zero unapproved routes or endpoints added.
- **Principle VI (Verification & Deterministic Code Quality)**: **PASS**. Enforces `tsc --noEmit`, `next lint`, and Vitest unit tests covering theme initialization/toggling, 12-per-page pagination clamping, and deterministic pixel emblem tier mapping.

### Post-Design Gate Re-Evaluation (Phase 1 Complete)

- **All Principles (I–VI)**: **PASS**. Phase 1 artifacts ([research.md](./research.md), [data-model.md](./data-model.md), [contracts/ui-gallery-contract.md](./contracts/ui-gallery-contract.md), [quickstart.md](./quickstart.md)) introduce zero constitutional violations and require zero Complexity Tracking exceptions.

## Project Structure

### Documentation (this feature)

```text
specs/009-retro-rpg-gallery-ui/
├── plan.md                          # This file (/speckit-plan command output)
├── research.md                      # Phase 0 output (/speckit-plan command)
├── data-model.md                    # Phase 1 output (/speckit-plan command)
├── quickstart.md                    # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── ui-gallery-contract.md       # Phase 1 UI, token, and pagination contract
└── tasks.md                         # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
web/
├── public/
│   └── img/
│       ├── hero-lab.webp                        # Optimized <= 150 KB static pixel-art hero backdrop (/ only)
│       └── logo.png                             # Brand emblem asset
└── src/
    ├── app/
    │   ├── globals.css                          # Tailwind v4 reset + Deep-Void Dark default & [data-theme="light"] tokens
    │   ├── layout.tsx                           # Font variables, dark-default pre-paint script, TopNav + main container
    │   ├── page.tsx                             # / (ISR): Research Lab hero backdrop, stacked SBL NEWS wordmark, lower-hero HUD + max-w-4xl feed
    │   ├── guidelines/
    │   │   └── page.tsx                         # /guidelines (ISR): Compact Silkscreen h1, 3 Core Hubs & 4-col Variables with 112-120px emblem tiles
    │   ├── search/
    │   │   └── page.tsx                         # /search: Compact Silkscreen h1, max-w-4xl feed, 12/page ArcadePagination
    │   ├── methodology/
    │   │   └── page.tsx                         # /methodology: Compact Silkscreen h1, PILLAR 01-05 sections with 1px dividers & 32x32 pixel tiles
    │   ├── study/[id]/
    │   │   └── page.tsx                         # /study/[id]: max-w-4xl column, double-frame RPG header, stat grid, #FED7AA limitations, discussion
    │   ├── profile/
    │   │   ├── page.tsx                         # /profile: Compact Silkscreen h1, double-frame RPG character sheet, theme toggle, activity tabs
    │   │   └── [id]/
    │   │       └── page.tsx                     # /profile/[id]: Compact Silkscreen h1, double-frame public character sheet, activity history
    │   └── admin/review/
    │       └── page.tsx                         # /admin/review: Compact Silkscreen h1, double-frame CONSENSUS DRIFT cards, deep-void pending rows
    ├── components/
    │   ├── layout/
    │   │   ├── top-nav.tsx                      # Minimal unobtrusive top nav (Feed, Guidelines, Methodology, 32x32 square avatar/account control)
    │   │   ├── account-bubble.tsx               # Double-frame RPG account menu with Dark (default) / Light toggle
    │   │   └── account-profile-provider.tsx     # Dark-default theme hydration & persistence
    │   ├── feed/
    │   │   ├── feed-client.tsx                  # 12-studies/page client pagination, filter state, borderless deep-void empty state
    │   │   ├── filter-bar.tsx                   # 3-tier Search & Filter HUD (2px solid #38BDF8, lower-hero slot -> sticky on scroll)
    │   │   ├── study-card.tsx                   # Borderless deep-void study item with 1px #1E293B divider, 56x56 pixel emblem tile & arcade buttons
    │   │   └── upvote-button.tsx                # Rectangular arcade upvote button (#38BDF8 active state)
    │   ├── guidelines/
    │   │   ├── hub-grid.tsx                     # 3 Core Evidence Hubs borderless gallery tiles with 112px-120px pixel emblem header blocks
    │   │   └── variable-directory.tsx           # 4-col Indexed Training Variables borderless gallery tiles with 112px-120px pixel emblem blocks
    │   ├── search/
    │   │   ├── ai-search-workspace.tsx          # Search Deck HUD + double-frame Ask AI Synthesis & OAuth triggers
    │   │   ├── ai-synthesis-panel.tsx           # 2px solid #38BDF8 double-frame RPG dialog with #38BDF8 header strip, quota HUD & #BAE6FD citations
    │   │   └── ask-ai-oauth-prompt.tsx          # Double-frame RPG dialog OAuth sign-in teaser
    │   ├── study/
    │   │   ├── metadata-breakdown.tsx           # Double-frame Study Detail header, RPG stat grid, #FED7AA Limitations callout
    │   │   ├── secondary-commentary-list.tsx    # Visually subordinate creator video shelf
    │   │   └── discussion-thread.tsx            # Deep-void stepped nested discussion thread
    │   ├── profile/
    │   │   ├── profile-settings-form.tsx        # Deep-void form + Dark/Light theme toggle
    │   │   └── profile-activity-lists.tsx       # Borderless deep-void activity history lists
    │   ├── admin/
    │   │   ├── consensus-drift-card.tsx         # Focal double-frame RPG CONSENSUS DRIFT diff alert card
    │   │   └── pending-studies-table.tsx        # Clean borderless deep-void pending study moderation rows
    │   └── ui/
    │       ├── pixel-icons.tsx                  # < 2 KB inline shape-rendering="crispEdges" pixel SVGs
    │       ├── pixel-emblem-tile.tsx            # Reusable 56x56, 112-120px, and 32x32 flat-colored pixel emblem tiles
    │       ├── arcade-pagination.tsx            # Chunky retro arcade pagination bar (< PREV | PAGE X / Y | NEXT >)
    │       ├── badge.tsx                        # 1.5px solid #0F172A pastel & mono badges
    │       ├── button.tsx                       # Sharp rectangular arcade buttons with Silkscreen/Mono variants
    │       ├── card.tsx                         # Primitive overrides for clean surface vs focal dialog/HUD framing
    │       ├── input.tsx                        # Sharp retro-framed inputs
    │       └── tabs.tsx                         # Sharp arcade timeframe/activity tabs
    └── lib/
        ├── theme.ts                             # Dark-default theme helpers (applyThemeToDocument, clearStoredThemeAndResetToDefault)
        ├── pagination.ts                        # Deterministic 12-per-page slicing and out-of-bounds clamping utility
        ├── queries/
        │   └── study-badges.ts                  # Deterministic study tier -> PixelEmblemTile color & icon mapping
        └── validations/
            └── search.ts                        # HybridSearchSchema with graceful page clamping
```

**Structure Decision**: The feature modifies only the `/web` workspace in the existing `/web` + `/pipeline` monorepo, adding two lightweight UI primitives (`pixel-emblem-tile.tsx`, `arcade-pagination.tsx`), a deterministic pagination helper (`lib/pagination.ts`), and the optimized static hero asset (`web/public/img/hero-lab.webp` `<= 150 KB`).

## Complexity Tracking

> **No Constitution Check violations exist. This table is intentionally empty.**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |
