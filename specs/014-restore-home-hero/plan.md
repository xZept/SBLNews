# Implementation Plan: Restore Home Page Hero UI

**Branch**: `014-restore-home-hero` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/014-restore-home-hero/spec.md`

## Summary

Restore the home page (`/`) hero visual identity and copy in `web/src/app/page.tsx` while preserving all `013-creator-video-guidelines` feed, filter, `BrandLogo`, `TopUsersRail`, and hourly ISR (`revalidate = 3600`) behavior. Codebase inspection confirmed `web/public/img/space.webp` (`144,920` bytes, `<= 150 KB`) and the smooth bottom-edge fade (`h-24 bg-gradient-to-b from-transparent to-canvas`) are already in place; the remaining implementation changes are updating the hero image `alt` attribute to `"SBL News pixel-art space research backdrop"`, restoring the hero subtitle to `"DAILY RESISTANCE-TRAINING RESEARCH"`, updating the `ui-refactorization.test.ts` comment, adding deterministic Vitest contract tests for the `/` hero, and running Playwright MCP live browser verification across dark/light themes and desktop/mobile viewports.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2.4 (App Router)  
**Primary Dependencies**: Tailwind CSS v4 (`@tailwindcss/postcss`), shadcn/ui primitives (`@radix-ui/react-slot`, `@radix-ui/react-tabs`), `@supabase/ssr`, `@supabase/supabase-js`, `zod` (no new dependencies)  
**Storage**: N/A (read-only consumption of existing explicitly projected Supabase queries; zero database or storage changes)  
**Testing**: Vitest 3.0.8 (`npm test`), TypeScript compiler (`npm run typecheck`), ESLint (`npm run lint`), Playwright MCP (`playwright`) live browser verification  
**Target Platform**: Web (Vercel Hobby ISR deployment, responsive desktop & mobile viewports)  
**Project Type**: Monorepo web application (`/web` frontend + `/pipeline` Python worker; this feature touches `/web` only)  
**Performance Goals**: Preserve static ISR (`export const revalidate = 3600`) on `/`, keep static hero backdrop asset `<= 150 KB` (`144,920` bytes), zero additional client JS bundle weight  
**Constraints**: $0/month free-tier budget, Constitution v2.1.0 Principle III design tokens (Deep-Void Dark `#070A12` default + opt-in `[data-theme="light"]` `#F8FAFC`, sole permitted CSS gradient `h-24 bg-gradient-to-b from-transparent to-canvas` strictly on `/`, zero purple/violet/indigo hues, zero hero backdrop on secondary routes)  
**Scale/Scope**: Single page route (`web/src/app/page.tsx`) and Vitest test suite (`web/tests/`)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Research Gate (Phase 0 Entry)

| Principle | Status | Verification Notes |
|-----------|--------|--------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | `/web`-only Server Component edit; preserves ISR (`revalidate = 3600`), client-side `FilterBar`/`FeedClient` islands, zero new dependencies or services. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | No changes to `/pipeline`, `/api/ai-search`, transcripts, retrieval, or `/guidelines` HITL workflows. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | Uses authorized `/web/public/img/space.webp` (`<= 150 KB`, `144,920` bytes) on `/` only, preserves the sole permitted bottom-edge fade (`h-24 bg-gradient-to-b from-transparent to-canvas`), keeps `Silkscreen` wordmark/subtitle and `#070A12` / `#F8FAFC` theme tokens, and enforces zero backdrop/gradient leakage on secondary routes. |
| **IV. Performance, Egress & Security Guardrails** | PASS | No query changes (`SELECT *` remains banned), no RLS/auth/quota changes, no storage upload changes. |
| **V. Scoped Route Discipline** | PASS | Scoped strictly to existing `/` route (`web/src/app/page.tsx`); zero new pages or route handlers. |
| **VI. Verification & Deterministic Code Quality** | PASS | Plan includes `tsc --noEmit`, `next lint`, deterministic Vitest regression tests, and conditional Playwright MCP live browser verification across dark/light themes and mobile/desktop viewports. |

### Post-Design Re-Check (Phase 1 Exit)

- All Phase 0 research items resolved with zero `NEEDS CLARIFICATION` remaining ([research.md](./research.md)).
- [data-model.md](./data-model.md) confirms zero schema/migration impact and preserves all four existing explicit-projection queries on `/`.
- [contracts/home-hero-ui.md](./contracts/home-hero-ui.md) enforces exact DOM, accessibility (`alt="SBL News pixel-art space research backdrop"`), copy (`"DAILY RESISTANCE-TRAINING RESEARCH"`), theme-aware bottom fade (`to-canvas`), ISR (`revalidate = 3600`), and secondary-route isolation contracts.
- [quickstart.md](./quickstart.md) defines runnable static, Vitest, and Playwright MCP verification gates satisfying Principle VI and Development Workflow Gate #4.
- **Gate Result**: **PASS** — Zero violations, no Complexity Tracking exceptions required.

## Project Structure

### Documentation (this feature)

```text
specs/014-restore-home-hero/
├── plan.md                      # This file (/speckit-plan command output)
├── research.md                  # Phase 0 output (/speckit-plan command)
├── data-model.md                # Phase 1 output (/speckit-plan command)
├── quickstart.md                # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── home-hero-ui.md          # Phase 1 UI & route contract
└── tasks.md                     # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
web/
├── public/
│   └── img/
│       └── space.webp           # Existing optimized hero backdrop (144,920 bytes <= 150 KB)
├── src/
│   └── app/
│       └── page.tsx             # Home page ISR Server Component (update hero alt text & subtitle)
└── tests/
    ├── ui-refactorization.test.ts  # Update stale hero-lab.webp comment to space.webp
    └── home-hero.test.ts           # New deterministic contract tests for '/' hero & route isolation
```

**Structure Decision**: Existing monorepo `/web` Next.js App Router layout is preserved verbatim. Only `web/src/app/page.tsx`, `web/tests/ui-refactorization.test.ts`, and a new `web/tests/home-hero.test.ts` file are touched; `/pipeline` and `supabase/` remain untouched.

## Complexity Tracking

> No Constitution Check violations; table intentionally left empty.
