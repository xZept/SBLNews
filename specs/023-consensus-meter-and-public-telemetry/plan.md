# Implementation Plan & Tasks: Consensus Meter, `/status` & `/architecture` (`023`)

**Branch**: `feat/prelaunch-yoonet-upgrade` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Constitution Check
- **Principle I & IV**: PASS — ISR `revalidate = 300` on `/status`; static `/architecture`; strictly field-allowlisted read-only RPCs (`get_public_system_status`, `get_guideline_creator_consensus`); zero PII, zero raw transcripts, zero pending/rejected rows, zero raw error stacks.
- **Principle III**: PASS — Neo-Brutalist Sky Blue cards, zero `lucide-react`, zero prohibited CSS utilities.
- **Principle V & VI**: PASS — Completes Constitution v2.3.0 approved routes (11 pages, 3 Route Handlers); mandatory `anon` RLS exposure audit + Vitest suite.

## Task Checklist
- [ ] T001 Create and apply SQL migration `supabase/migrations/20261229030000_public_telemetry_and_consensus_rpcs.sql`.
- [ ] T002 Run mandatory `anon` RLS & exposure audit via Supabase MCP verifying zero PII, zero transcripts, zero pending/rejected rows, and zero write permissions.
- [ ] T003 [P] Create `web/src/lib/queries/telemetry.ts` and `web/src/lib/queries/consensus.ts`.
- [ ] T004 [P] Create `web/src/components/guidelines/consensus-meter.tsx`, `web/src/components/architecture/read-only-drift-preview.tsx`, and `web/src/components/layout/site-footer.tsx`.
- [ ] T005 Wire `ConsensusMeter` into `web/src/app/guidelines/page.tsx`, `web/src/components/guidelines/variable-directory.tsx`, `web/src/components/guidelines/guidelines-directory-client.tsx`, `web/src/app/study/[id]/page.tsx`, and `web/src/components/study/metadata-breakdown.tsx`; wire `<SiteFooter />` into `web/src/app/layout.tsx`.
- [ ] T006 Build `web/src/app/status/page.tsx` (`revalidate = 300`) and `web/src/app/architecture/page.tsx` (strictly read-only).
- [ ] T007 Add `web/tests/consensus-meter.test.ts` and `web/tests/status-and-architecture.test.ts`; update route-boundary assertions in `web/tests/ai-search.test.ts` and `web/tests/social.test.ts` to full Constitution v2.3.0 11-route list.
- [ ] T008 Run full verification gate (`tsc`, `eslint`, `vitest`, `next build`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 4.
