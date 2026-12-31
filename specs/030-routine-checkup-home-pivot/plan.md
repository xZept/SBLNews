# Implementation Plan: Routine Checkup Flagship Home Pivot

**Branch**: `030-routine-checkup-home-pivot` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Pivot `/` (`web/src/app/page.tsx`) to feature Routine Checkup v2 (`<RoutineCheckupClient />`) as the primary flagship workspace below the preserved `/img/space.webp` hero banner, paired with a compact 5-item **Latest Creator Breakdowns** preview linking to `/feed`. Create `/feed` (`web/src/app/feed/page.tsx`) as the dedicated ISR (`revalidate = 3600`) full paginated creator feed. Align `TopNav`, `SiteFooter`, `/guide`, `/study/[id]`, and all Principle V route-boundary and navigation tests to the 13-route Constitution `v2.5.0` architecture.

## Technical Context

- **Framework**: Next.js App Router, TypeScript (`strict: true`), Tailwind CSS v4
- **Rendering Mode**: ISR (`revalidate = 3600`) on `/` and `/feed` using cookie-free `createPublicClient()`
- **Design System**: Constitution v2.5.0 Principle III (Deep-Void Dark default, Sky Blue `#38BDF8` accent, `Silkscreen` pixel headers, zero purple/gradients except `/` hero `h-24 bg-gradient-to-b from-transparent to-canvas`, single `<h1>` per page)
- **Testing**: Vitest (`npm --prefix web test`) + TypeScript (`npm --prefix web run typecheck`)

## Project Structure (Owned Files)

- `specs/030-routine-checkup-home-pivot/**` — Spec Kit SDD artifacts
- `web/src/app/page.tsx` — Flagship `/` (Hero + `<RoutineCheckupClient />` + 5-item preview + `/feed` CTA)
- `web/src/app/feed/page.tsx` — Dedicated `/feed` (Compact `CREATOR FEED` header + `FilterBar` + `FeedClient` + conditional `TopUsersRail`)
- `web/src/components/layout/top-nav.tsx` — Updated `NAV_LINKS` and active highlight logic
- `web/src/components/layout/site-footer.tsx` — Updated footer links (`Checkup` `/`, `Feed` `/feed`, etc.)
- `web/src/app/guide/page.tsx` — Updated `launchHref` targets (`/feed` & `/`)
- `web/src/app/study/[id]/page.tsx` — Updated back link (`href="/feed"`, `"Back to Creator Feed"`)
- `web/tests/{home-hero,top-nav,guide-and-footer,home-pivot}.test.ts` & `web/tests/{ai-search,social}.test.ts` (Principle V 13-route assertions)

## Verification Plan

1. Run `npm --prefix web run typecheck`.
2. Run `npm --prefix web test` (specifically verifying `home-hero.test.ts`, `top-nav.test.ts`, `guide-and-footer.test.ts`, `home-pivot.test.ts`, `ai-search.test.ts`, `social.test.ts`, `ui-refactorization.test.ts`, and `routine-checkup.test.ts`).
3. Flag any out-of-scope legacy test files referencing the pre-pivot `/` feed structure (`server-pagination.test.ts`, `positioning-cleanup.test.ts`) to the orchestrator if they assert pre-M5 links/props.
