# Tasks: Consensus Meter, `/status` & `/architecture` (`023`)

- [x] T001 Create and apply SQL migration `supabase/migrations/20261229030000_public_telemetry_and_consensus_rpcs.sql`.
- [x] T002 Run mandatory `anon` RLS & exposure audit on live Supabase.
- [x] T003 [P] Create `web/src/lib/queries/telemetry.ts` and `web/src/lib/queries/consensus.ts`.
- [x] T004 [P] Create `web/src/components/guidelines/consensus-meter.tsx`, `web/src/components/architecture/read-only-drift-preview.tsx`, and `web/src/components/layout/site-footer.tsx`.
- [x] T005 Wire `ConsensusMeter` into `/guidelines` and `/study/[id]`, and `<SiteFooter />` into `layout.tsx`.
- [x] T006 Build `web/src/app/status/page.tsx` and `web/src/app/architecture/page.tsx`.
- [x] T007 Add `web/tests/consensus-meter.test.ts`, `web/tests/status-and-architecture.test.ts`, and update route-boundary tests in `web/tests/ai-search.test.ts` and `web/tests/social.test.ts`.
- [x] T008 Run full verification gate (`tsc`, `eslint`, `vitest`, `next build`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 4.
