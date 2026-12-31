# Implementation Plan: Product Positioning Cleanup

**Branch**: `028-product-positioning-cleanup` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/028-product-positioning-cleanup/spec.md`

## Summary

Clean up all user-visible RPG jargon across `web/src` (`admin/review`, `profile`, `profile/[id]`, `feed-client`, `filter-bar`), unlist `/architecture` and `/status` from `SiteFooter` and `/guide` while keeping both routes live by direct URL, and update root `layout.tsx` metadata (`title`, `description`, `openGraph`, `twitter`) to match curated SBL creators, the 25-variable Training Playbook, and Routine Checkup—while preserving all Neo-Brutalist Sky Blue visual tokens, `.rpg-dialog-frame` / `--shadow-rpg-dialog` internal CSS hooks, `space.webp`, and `buggy-buttons` fixes.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19, Next.js 15.2 (App Router)  
**Primary Dependencies**: `next`, `react`, existing UI components (`SiteFooter`, `FilterBar`, `FeedClient`)  
**Storage**: N/A (zero database tables, migrations, or runtime queries changed)  
**Testing**: TypeScript (`npx tsc --noEmit`), Vitest (`npx vitest run tests/filter-bar.test.ts tests/guide-and-footer.test.ts tests/positioning-cleanup.test.ts tests/status-and-architecture.test.ts tests/ui-refactorization.test.ts tests/top-nav.test.ts`)  
**Target Platform**: Web (Vercel Hobby `$0/month`)  
**Project Type**: Monorepo web application (`/web` workspace only)  
**Performance Goals**: Zero runtime overhead; preserves `force-static` on `/guide` and `/architecture`, `revalidate = 300` on `/status`  
**Constraints**: Exclusive milestone file ownership; preserve `.rpg-dialog-frame`, `--shadow-rpg-dialog`, `space.webp`, `#070A12`/`#38BDF8` tokens, `buggy-buttons` `/profile` fix, and `top-nav.tsx` (owned by M5)  
**Scale/Scope**: 8 owned source files + 3 owned test files (`filter-bar.test.ts`, `guide-and-footer.test.ts`, `positioning-cleanup.test.ts`)

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated post-Phase 1 design against Constitution v2.5.0.*

| Principle | Pre-Research Status | Post-Design Status | Compliance Evidence |
|-----------|--------------------|--------------------|---------------------|
| **I. Architecture & $0/Month Free-Tier First** | PASS | PASS | Zero new dependencies, zero runtime DB/AI calls, preserves `force-static` on `/guide` and `/architecture` and `revalidate = 300` on `/status`. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | PASS | PASS | Preserves `SiteFooter` global non-affiliation notice linking to `/guide#disclaimer` and accurate creator-focused metadata in `layout.tsx`. |
| **III. Neo-Brutalist Sky Blue Design System** | PASS | PASS | Removes all user-visible RPG jargon (`CHARACTER SHEET`, `GUILD MODERATION`, `QUEST BOARD`, `QUEST LOG EMPTY`) while keeping `.rpg-dialog-frame`, `--shadow-rpg-dialog`, `#070A12`/`#38BDF8` tokens, and `space.webp` intact; unlists `/architecture` and `/status` from `SiteFooter` and `/guide` while keeping routes live. |
| **IV. Performance, Egress & Security Guardrails** | PASS | PASS | Zero database, RLS, egress, or API changes. |
| **V. Scoped Route Discipline** | PASS | PASS | Preserves all existing approved routes (zero routes added or removed; `/status` and `/architecture` explicitly unlisted direct-URL routes per Constitution v2.5.0). |
| **VI. Verification & Deterministic Code Quality** | PASS | PASS | Typecheck (`tsc --noEmit`) and targeted Vitest unit/contract tests (`filter-bar`, `guide-and-footer`, `positioning-cleanup`, `status-and-architecture`, `ui-refactorization`, `top-nav`) verify every invariant. |

**Gate Result**: ALL GATES PASS (zero violations; no Complexity Tracking exceptions required).

## Project Structure

### Documentation (this feature)

```text
specs/028-product-positioning-cleanup/
├── spec.md                              # Feature specification
├── plan.md                              # This file (/speckit-plan output)
├── research.md                          # Phase 0 research decisions
├── data-model.md                        # Phase 1 copy, metadata & nav models
├── quickstart.md                        # Phase 1 validation guide
├── tasks.md                             # Phase 2 task list
├── checklists/
│   └── requirements.md                  # Spec quality checklist
└── contracts/
    └── cleanup-contract.md              # Positioning cleanup & route visibility contract
```

### Source Code (repository root)

```text
web/
├── src/
│   ├── app/
│   │   ├── layout.tsx                   # EDIT: Update title, description, openGraph, twitter metadata
│   │   ├── guide/page.tsx               # EDIT: Remove /architecture from GO_DEEPER_LINKS (keep /methodology)
│   │   ├── admin/review/page.tsx        # EDIT: GUILD MODERATION -> EDITORIAL MODERATION
│   │   ├── profile/page.tsx             # EDIT: CHARACTER SHEET -> ACCOUNT
│   │   └── profile/[id]/page.tsx        # EDIT: CHARACTER SHEET -> COMMUNITY
│   └── components/
│       ├── layout/site-footer.tsx       # EDIT: Remove /status and /architecture links from footer nav
│       └── feed/
│           ├── feed-client.tsx          # EDIT: QUEST LOG EMPTY -> NO VIDEOS FOUND
│           └── filter-bar.tsx           # EDIT: QUEST BOARD -> CREATOR FEED
└── tests/
    ├── filter-bar.test.ts               # EDIT: Update QUEST BOARD -> CREATOR FEED assertions
    ├── guide-and-footer.test.ts         # EDIT: Assert /status and /architecture omitted from footer & /guide
    └── positioning-cleanup.test.ts      # NEW: Repo-wide RPG copy scan, metadata check & live route check
```

## Verification Plan

Run inside `web/`:
1. `npx tsc --noEmit`
2. `npx vitest run tests/filter-bar.test.ts tests/guide-and-footer.test.ts tests/positioning-cleanup.test.ts tests/status-and-architecture.test.ts tests/ui-refactorization.test.ts tests/top-nav.test.ts`

## Complexity Tracking

> No Constitution Check violations. No complexity exceptions required.
