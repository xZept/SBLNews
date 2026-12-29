# SBLNews Pre-Launch Upgrade Progress Tracker

**Branch:** `feat/prelaunch-yoonet-upgrade`  
**Assessment Artifact:** `specs/prelaunch-assessment.md`

| Phase | Spec ID / Scope | Status | Commit | Notes |
|---|---|---|---|---|
| Phase 0 | Compatibility Gate (`specs/prelaunch-assessment.md`) | Done | — | Read-only codebase + live Supabase (`mhmurlrxmrtzpctkqzae`) audit complete and approved at Gate 0. |
| Phase 1 | Constitution Alignment (`v2.2.2` → `v2.3.0`) | Done | `docs(constitution): add pre-launch UX, public-view RLS, and anonymous AI guardrails` | `.specify/memory/constitution.md` amended to v2.3.0; `.agents/workflows/sblnews-prelaunch.md` added to `.gitignore`. |
| Phase 2 | Bundle 1 (`020-ux-modes-terminology-and-bookmarks`) | Done | `feat(ux): add gym-floor/nerd mode, plain-english copy, bookmarks, and social flag` | Migration 1 applied; 25 Vitest suites (289 tests), tsc, lint, and Next.js build green; ISR preserved on `/` and `/guidelines`. |
| Phase 3 | Bundle 2 (`021-open-ai-search-and-timestamps`) | Done | `feat(ai): open cached ask-ai, add starter chips, and timestamped citations` | Migration 2 applied; 125 pytest + 296 Vitest tests, tsc, lint, and Next.js build green. |
| Phase 4 | Bundle 3 (`022-routine-checkup`) | Done | `feat(checkup): add routine checkup workout audit workflow` | 28 Vitest suites (303 tests), tsc, lint, and Next.js build green. |
| Phase 5 | Bundle 4 (`023-consensus-meter-and-public-telemetry`) | In Progress | — | Starting `/speckit-specify` + Migration 3 for Creator Consensus, `/status`, and `/architecture`. |
| Phase 6 | Launch QA, Playwright Audit & Yoonet Packaging | Pending | — | — |
