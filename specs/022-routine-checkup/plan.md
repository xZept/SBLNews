# Implementation Plan & Tasks: Routine Checkup (`022`)

**Branch**: `feat/prelaunch-yoonet-upgrade` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Constitution Check
- **Principle I & IV**: PASS — Zero new dependencies, zero Redis, reuses `failover-client.ts`, `ai_search_cache`, `anon_ai_rate_limits`, `user_ai_daily_quotas`, and `< 2,000`-token context cap.
- **Principle II**: PASS — Strictly grounded in published `Training Playbook` guidelines + retrieved `studies` (zero raw transcripts, zero fabricated citations).
- **Principle III**: PASS — Neo-Brutalist Sky Blue double-framed RPG deck (`rpg-dialog-frame`), zero `lucide-react`, zero prohibited CSS utilities.
- **Principle V & VI**: PASS — Approved routes `/routine-checkup` and `/api/routine-checkup` (Constitution v2.3.0); covered by Vitest.

## Task Checklist
- [ ] T001 Extend `web/src/lib/ai-search/failover-client.ts` with optional `systemPrompt` and `userPrompt` overrides so `/api/routine-checkup` reuses 100% of 3-tier failover with zero duplicated provider code.
- [ ] T002 [P] Create `web/src/lib/routine-checkup/schema.ts` (Zod input schemas, deterministic prompt-injection/non-workout detector, strict `Keep`/`Tweak`/`Cut` output Zod schema, safe JSON extractor & Markdown exporter).
- [ ] T003 [P] Create `web/src/lib/routine-checkup/cache-key.ts` and `web/src/lib/routine-checkup/prompt-builder.ts` (`< 2,000`-token Training Playbook + creator-video context builder).
- [ ] T004 Implement `web/src/app/api/routine-checkup/route.ts` reusing Bundle 2 burst guard, server cache read/write, anon hashed-IP / auth quota + failure refund, and sanitized telemetry (`routine_checkup`).
- [ ] T005 Build `web/src/components/routine-checkup/routine-checkup-client.tsx` and `web/src/app/routine-checkup/page.tsx`, and wire links in `web/src/components/layout/top-nav.tsx` and `web/src/app/page.tsx`.
- [ ] T006 Add `web/tests/routine-checkup.test.ts` (and update `web/tests/top-nav.test.ts` for `Checkup` nav link).
- [ ] T007 Run verification gate (`tsc`, `eslint`, `vitest`, `next build`), converge, update `specs/prelaunch-progress.md`, and commit Bundle 3.
