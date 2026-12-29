# Tasks: Routine Checkup (`022`)

- [x] T001 Extend `web/src/lib/ai-search/failover-client.ts` with optional `systemPrompt` and `userPrompt` parameters.
- [x] T002 [P] Create `web/src/lib/routine-checkup/schema.ts` (Zod input/output schemas, non-workout & prompt-injection guard, JSON parser/validator, Markdown summary formatter).
- [x] T003 [P] Create `web/src/lib/routine-checkup/cache-key.ts` and `web/src/lib/routine-checkup/prompt-builder.ts`.
- [x] T004 Implement `web/src/app/api/routine-checkup/route.ts`.
- [x] T005 Build `web/src/components/routine-checkup/routine-checkup-client.tsx`, `web/src/app/routine-checkup/page.tsx`, and add links in `web/src/components/layout/top-nav.tsx` and `web/src/app/page.tsx`.
- [x] T006 Add `web/tests/routine-checkup.test.ts` and update `web/tests/top-nav.test.ts`.
- [x] T007 Run verification gate (`tsc`, `eslint`, `vitest`, `next build`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 3.
