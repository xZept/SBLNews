# Bug Verification: Next.js Server-to-Client Serialization Error (`buildHref` Function Prop)

- **Slug**: vercel-use-server
- **Tested**: 2026-11-30
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

All automated unit tests, TypeScript type checks, and ESLint checks pass after the fix, confirming `ArcadePagination` renders with serializable `prevHref` / `nextHref` string props and `SearchPage` no longer passes `buildHref` across the Server-to-Client boundary. Result is marked `partial` because live `/search` rendering against a populated database with `> 12` matching studies (`totalPages > 1`) was not exercised in this environment.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Open `/search` with `> 12` matching studies in live deployment | not-run | No live Next.js server / populated Supabase instance exercised here |
| New / updated tests | `cd web; npm run test -- tests/pagination.test.ts` (included in `npm run test`) | pass | `tests/pagination.test.ts` (9 tests) passed, including RSC boundary & string-href tests |
| Regression suite | `cd web; npm run test` | pass | 13 test files, 135 tests passed |
| Lint / type-check | `cd web; npm run typecheck; npm run lint` | pass | `tsc --noEmit` exited 0; `next lint` exited 0 (1 pre-existing `<img>` warning in `src/app/page.tsx`) |

## Output Excerpts

```text
 Test Files  13 passed (13)
      Tests  135 passed (135)
```

```text
> sbl-news-web@0.1.0 typecheck
> tsc --noEmit
```

## Residual Risks

- Live Next.js Flight serialization on `/search` with `totalPages > 1` should be smoke-tested in a preview or production deployment with `> 12` matching studies.

## Recommendation

Hold — local unit tests, typecheck, and lint all pass without regressions; confirm `/search` renders paginated results (`totalPages > 1`) in a preview or production deployment before closing.
