# Bug Fix: Next.js Server-to-Client Serialization Error (`buildHref` Function Prop)

- **Slug**: vercel-use-server
- **Fixed**: 2026-11-30
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Added serializable `prevHref?: string` and `nextHref?: string` props to the `"use client"` `ArcadePagination` component and precomputed both URLs on the server in `SearchPage`, eliminating the non-serializable `buildHref` function prop across the React Server Component (RSC) boundary.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `web/src/components/ui/arcade-pagination.tsx` | modified | Added `prevHref` / `nextHref` string props and resolved `href` for `PaginationControl` while preserving `buildHref` fallback for client-only callers |
| `web/src/app/search/page.tsx` | modified | Precomputed `prevHref` and `nextHref` strings on the server with `buildPageHref` and passed them to `<ArcadePagination />` instead of `buildHref={buildPageHref}` |
| `web/tests/pagination.test.ts` | updated tests | Added 3 tests covering string-href rendering, disabled boundary states, and static verification that `SearchPage` does not pass `buildHref` |

## Diff Highlights (optional)

```tsx
// web/src/app/search/page.tsx
  const prevHref = paginated.hasPrevPage
    ? buildPageHref(paginated.currentPage - 1)
    : undefined;
  const nextHref = paginated.hasNextPage
    ? buildPageHref(paginated.currentPage + 1)
    : undefined;
```

```tsx
// web/src/app/search/page.tsx
          <ArcadePagination
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            prevHref={prevHref}
            nextHref={nextHref}
          />
```

## Tests Added or Updated

- `web/tests/pagination.test.ts` (`ArcadePagination RSC boundary & link rendering`) — verifies `ArcadePagination` renders `<Link href="...">` from serializable `prevHref` / `nextHref` strings, disables `< PREV` on page 1 and `NEXT >` on the last page, and confirms `SearchPage` passes `prevHref` / `nextHref` without passing `buildHref`.

## Local Verification

- Commands run:
  - `cd web; npm run test -- tests/pagination.test.ts` → passed (`9` tests in `1` test file).
  - `cd web; npm run typecheck` → passed (`tsc --noEmit` exited with code 0).
  - `cd web; npm run test` → passed (`135` tests across `13` test files).

## Deviations from Assessment

None.

## Follow-ups

- Verify `/search` in a production build or preview deployment with `> 12` matching studies (`totalPages > 1`) during `/speckit-bug-test slug=vercel-use-server`.
