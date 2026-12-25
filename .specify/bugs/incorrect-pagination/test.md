# Bug Verification: Server-Side Pagination and Exact Counts for Pending Queue & Main Feed

- **Slug**: incorrect-pagination
- **Tested**: 2026-12-25T23:19:21+08:00
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All automated unit, contract, lint, and type-check validations passed with zero regressions, confirming that `getPendingReviewQueue()` and `getFeedStudiesPage()` use exact database counts and `.range(from, to)` pagination beyond the former 50/100 caps while keeping `/` ISR (`revalidate = 3600`) and Constitution Principle V route boundaries intact. The result is marked `partial` because live reproduction against a populated Supabase instance (> 50 pending videos and > 100 published videos) was not executed in this environment.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Live `/admin/review` (> 50 pending) and `/` (> 100 published) against Supabase | skipped | No live populated Supabase instance was exercised in this run. |
| New / updated tests | `Set-Location web; npm test` (`tests/server-pagination.test.ts`) | pass | All 7 tests in `tests/server-pagination.test.ts` passed. |
| Regression suite | `Set-Location web; npm test` | pass | 22/22 test files passed (`241 passed (241)`), including `tests/ai-search.test.ts` route-boundary contract and `tests/home-hero.test.ts` ISR contract. |
| Lint / type-check | `Set-Location web; npm run lint` & `npm run typecheck` | pass | `lint=0` (1 pre-existing `@next/next/no-img-element` warning in `src/app/page.tsx:46`), `typecheck=0` (`tsc --noEmit` clean). |

## Output Excerpts

```text
./src/app/page.tsx
46:11  Warning: Using `<img>` could result in slower LCP and higher bandwidth.  @next/next/no-img-element

 Test Files  22 passed (22)
      Tests  241 passed (241)
   Start at  23:19:16
   Duration  4.71s

EXIT_CODES lint=0 typecheck=0 test=0
```

## Residual Risks

- Live staging/production behavior with > 50 pending creator videos and > 100 published creator videos has not been manually verified end-to-end (including `router.refresh()` UX after approving/rejecting the last item on the final page of `/admin/review`).
- `/search` (capped at `limit: 48` / max `50`) and Consensus Drift Alerts (capped at `.limit(30)`) remain out of scope for this fix and can be tracked separately.

## Recommendation

Hold — automated verification, lint, and type-check all pass, but perform a quick manual smoke check in staging/production on `/admin/review` (verify exact pending badge and paging past page 5 if > 50 pending) and `/` (verify exact video count and paging past page 9 plus tab/filter updates if > 100 published) before closing the bug.
