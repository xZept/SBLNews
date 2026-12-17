# Data Model: Restore Home Page Hero UI

**Feature**: `014-restore-home-hero`  
**Date**: 2026-12-17  
**Spec**: [spec.md](./spec.md)

## Database & Schema Impact

**None.** This feature makes zero changes to PostgreSQL tables, RLS policies, RPC functions, storage buckets, or `/pipeline` ingestion schemas.

## Preserved Home Page View-Model Inputs

`web/src/app/page.tsx` remains an ISR Server Component (`export const revalidate = 3600`) that reads four existing, explicitly projected datasets in parallel via `Promise.all` and passes them unmodified to existing child components:

| View Model | Source Query | Consumer Component | Notes |
|------------|--------------|--------------------|-------|
| `Study[]` (feed projection) | `getFeedStudies()` | `FeedClient`, `FeedFilterProvider` (`initialTotalCount`) | Explicit column projection; excludes raw transcripts and `pgvector` embeddings. |
| `CuratedChannel[]` | `fetchCuratedChannels()` | `FeedFilterProvider`, `FeedClient` | Populates creator channel filter controls. |
| `GuidelineFilterOption[]` | `getLivingGuidelines()` mapped to `{ slug, variable_name, hub }` | `FeedFilterProvider`, `FeedClient` | Populates guideline variable filter pills. |
| `TopAuraUser[]` | `getTopAuraUsers(10)` | `TopUsersRail` | Populates the top contributors sidebar rail. |

## Static UI Configuration Values (Hero Section)

No persistent entity is introduced. The `/` hero section renders the following static presentation attributes:

| Field | Value | Constraint |
|-------|-------|------------|
| `backdropSrc` | `"/img/space.webp"` | Static asset under `web/public/img/space.webp`, size `<= 150 KB` (`144,920` bytes) |
| `backdropAlt` | `"SBL News pixel-art space research backdrop"` | Exact accessible `alt` text (FR-001, SC-001) |
| `bottomFadeClass` | `"pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas"` | Sole permitted CSS gradient in `/web` (Constitution Principle III, FR-002) |
| `heroTitle` | `"SBL NEWS"` | `Silkscreen` (`font-pixel`), `h1` |
| `heroSubtitle` | `"DAILY RESISTANCE-TRAINING RESEARCH"` | Exact restored tagline copy (FR-003, SC-001) |
| `revalidate` | `3600` | Hourly ISR revalidation preserved (FR-004) |
