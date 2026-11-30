# Bug Assessment: Next.js Server-to-Client Serialization Error (`buildHref` Function Prop)

- **Slug**: vercel-use-server
- **Created**: 2026-11-30
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: critical

## Report (verbatim or summarized)

> Bug: Next.js Server-to-Client Serialization Error (`buildHref` Function Prop)
>
> ## Summary
> Production runtime crash in SBL News (`digest: '1941144707'`): a Server Component passes a non-serializable `buildHref` function prop (`{currentPage: 1, totalPages: 4, buildHref: function buildHref}`) directly to a `"use client"` Pagination component, causing React Server Components (RSC) serialization to throw during `stringify`.
>
> ## Error Log
> ```text
> Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.
>   {currentPage: 1, totalPages: 4, buildHref: function buildHref}
>                                              ^^^^^^^^^^^^^^^^^^
>     at stringify (<anonymous>) {
>   digest: '1941144707'
> }
> ```

## Symptom

Navigating to `/search` when more than 12 matching studies are returned (`totalPages > 1`) crashes at runtime with a React Server Components (RSC) serialization error (`digest: '1941144707'`). Instead of rendering the paginated search results and `< PREV` / `NEXT >` navigation controls, Next.js throws because the Server Component `SearchPage` passes a non-serializable function (`buildPageHref`) via the `buildHref` prop into the `"use client"` component `ArcadePagination`.

## Reproduction

1. Open `/search` in a production or development deployment where the database contains more than 12 published studies matching the active query or default view (`totalPages > 1`, e.g., 37–48 studies yielding `totalPages: 4`).
2. `SearchPage` (`web/src/app/search/page.tsx`) executes on the server, paginates `results` via `paginateItems(results, rawPage)`, defines the closure `buildPageHref = (page: number) => ...`, and renders `<ArcadePagination currentPage={paginated.currentPage} totalPages={paginated.totalPages} buildHref={buildPageHref} />`.
3. During React Flight serialization across the Server-to-Client boundary (`web/src/components/ui/arcade-pagination.tsx` is marked `"use client"`), React fails to serialize `{ currentPage, totalPages, buildHref }` and throws `Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"`.

## Suspected Code Paths

- `web/src/app/search/page.tsx:67-78` — Server Component defines local closure `buildPageHref(page: number): string` to build `/search?...` URLs preserving active filters (`q`, `study_design`, `min_duration_weeks`, `trained_only`, `page`).
- `web/src/app/search/page.tsx:222-226` — Server Component passes `buildHref={buildPageHref}` across the RSC boundary into `<ArcadePagination />`.
- `web/src/components/ui/arcade-pagination.tsx:1-12` — Declares `"use client"` at the top of the module while accepting `buildHref?: (page: number) => string` in `ArcadePaginationProps`.
- `web/src/components/ui/arcade-pagination.tsx:51-61` — Calls `buildHref(targetPage)` only for the two target pages (`prevPage` and `nextPage`) inside `PaginationControl` to populate `<Link href={...}>`.

## Root Cause Hypothesis

`ArcadePagination` (`web/src/components/ui/arcade-pagination.tsx`) is marked with `"use client"` so it can support client-side state callbacks (`onPageChange?: (page: number) => void`) used by `FeedClient` (`web/src/components/feed/feed-client.tsx:163-168`). However, `ArcadePagination` also supports link-based pagination for the Server Component `SearchPage` (`web/src/app/search/page.tsx:222-226`) via a `buildHref?: (page: number) => string` callback prop. In Next.js App Router, props passed from a Server Component to a `"use client"` component must be React Flight serializable; plain JavaScript functions that are not Server Actions cannot cross the Server-to-Client boundary. Note that `ArcadePagination` only ever invokes `buildHref` for at most two values on any render: `prevPage` (`Math.max(1, currentPage - 1)`) and `nextPage` (`Math.min(totalPages, currentPage + 1)`). Confidence: **high**.

## Proposed Remediation

**Preferred**: Replace or supplement the function prop across the Server-to-Client boundary with precomputed serializable `prevHref?: string` and `nextHref?: string` string props on `ArcadePagination` (or precompute `prevHref` / `nextHref` in `SearchPage` using `buildPageHref(prevPage)` and `buildPageHref(nextPage)` and pass those strings to `ArcadePagination`). Inside `ArcadePagination`, each `PaginationControl` simply receives an optional `href?: string` (computed from `prevHref` / `nextHref`, or from `buildHref?.(targetPage)` when invoked purely on the client) and renders `<Link href={href}>` when `href` is provided and `!onPageChange`. Calling `buildPageHref` directly inside `SearchPage` on the server even matches React's error hint (*"Or maybe you meant to call this function rather than return it"*) and guarantees 100% serializable string props across the RSC boundary.

**Alternatives** (optional):
- **Remove `"use client"` from `ArcadePagination`**: Since `ArcadePagination` uses no React hooks (`useState`, `useEffect`, etc.) and only binds `onClick={() => onPageChange?.(targetPage)}` when `onPageChange` is passed from a Client Component (`FeedClient`), removing `"use client"` would allow `ArcadePagination` to be imported as a Server Component in `SearchPage` (where `buildHref` stays on the server) and as a Client Component when imported inside `FeedClient`. Trade-off: dual-environment components without `"use client"` that still include `onClick` handlers in their JSX tree can easily regress if someone passes `onPageChange` or renders the button branch from a Server Component, whereas passing serializable `prevHref` / `nextHref` strings enforces a clean RSC boundary contract.

**Files likely to change**:
- `web/src/components/ui/arcade-pagination.tsx`
- `web/src/app/search/page.tsx`
- `web/tests/pagination.test.ts`

**Tests to add or update**:
- Unit / component test in `web/tests/pagination.test.ts` (or a dedicated `arcade-pagination.test.ts`) verifying link-based pagination rendering with serializable `prevHref` / `nextHref` props (and ensuring `SearchPage` does not pass function props across the client boundary).

## Risks & Considerations

- **Filter Preservation on `/search`**: Precomputing `prevHref` and `nextHref` in `web/src/app/search/page.tsx` must use the clamped `paginated.currentPage` and `paginated.totalPages` (`prevPage = Math.max(1, paginated.currentPage - 1)`, `nextPage = Math.min(paginated.totalPages, paginated.currentPage + 1)`) so that `< PREV` and `NEXT >` links preserve all active search parameters (`q`, `study_design`, `min_duration_weeks`, `trained_only`, and `page` when `> 1`).
- **Client Feed Compatibility**: `FeedClient` (`web/src/components/feed/feed-client.tsx`) uses `onPageChange={setCurrentPage}` and must continue to work identically without regression.

## Open Questions

- None. The stack trace, RSC serialization rule, and call site in `web/src/app/search/page.tsx:222-226` are unambiguous.
