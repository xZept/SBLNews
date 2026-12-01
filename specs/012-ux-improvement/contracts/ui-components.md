# Contract: Shared UI Components (`ArcadePagination` & `StudySearchSelector`)

**Feature Branch**: `012-ux-improvement`

## 1. `ArcadePagination` (`web/src/components/ui/arcade-pagination.tsx`)

### Serializable Href Configuration (`web/src/lib/pagination.ts`)

```ts
export interface PaginationHrefConfig {
  pathname: string;
  query?: Record<string, string | undefined>;
  pageParam?: string; // defaults to "page"; omitted when page <= 1
}
```

### Component Props

```ts
export interface ArcadePaginationProps {
  currentPage: number;
  totalPages: number;
  /** Client-state navigation callback (used on `/` and `/admin/review`) */
  onPageChange?: (page: number) => void;
  /** RSC-safe serializable URL config (used on `/search`) */
  hrefConfig?: PaginationHrefConfig;
  /** Optional legacy hrefs retained for backwards compatibility */
  prevHref?: string;
  nextHref?: string;
  className?: string;
}
```

### Behavioral Contract
- Returns `null` when `totalPages <= 1`.
- Renders `<nav aria-label="Pagination">` containing:
  1. First page (`<<`, `aria-label="First page"`, disabled when `currentPage <= 1`).
  2. Previous page (`< PREV`, `aria-label="Previous page"`, disabled when `currentPage <= 1`).
  3. Up to 5 page buttons from `getPaginationWindow(currentPage, totalPages, 5)` (`aria-current="page"` on active page, highlighted with `bg-accent text-accent-ink`).
  4. Next page (`NEXT >`, `aria-label="Next page"`, disabled when `currentPage >= totalPages`).
  5. Last page (`>>`, `aria-label="Last page"`, disabled when `currentPage >= totalPages`).
  6. Compact status & custom jump form (`PAGE {currentPage} / {totalPages}` + numeric `<input aria-label="Jump to page">` + `GO` button).
- On jump submit:
  - Uses `parsePageJumpInput(rawInput, totalPages)`.
  - If `null` (empty or non-numeric), resets input without navigating.
  - Otherwise clamps to `[1, totalPages]` and calls `onPageChange(target)` (client mode) or `router.push(buildPageHrefFromConfig(hrefConfig, target))` (URL mode).
- RSC Boundary Rule: Server Components (`web/src/app/search/page.tsx`) MUST pass serializable `hrefConfig` and MUST NEVER pass function props (`buildHref` / `onPageChange`).

---

## 2. `StudySearchSelector` (`web/src/components/ui/study-search-selector.tsx`)

### Unified Option Type (`web/src/lib/study-selector.ts`)

```ts
export interface StudySelectorOption {
  id: string;
  title: string;
  journal: string;
  publication_year: number;
}
```

### Component Props

```ts
export interface StudySearchSelectorProps {
  id: string;
  name?: string;
  options: readonly StudySelectorOption[];
  value: string;
  onChange: (studyId: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  emptyMessage?: string;
  ariaInvalid?: boolean;
}
```

### Behavioral & Accessibility Contract
- Real-time client-side filtering over `options` via `filterStudyOptions(options, query)` matching title, journal, and publication year (case-insensitive multi-token substring match).
- Full study title wraps cleanly (`whitespace-normal break-words`) with monospace `{journal} · {publication_year}` metadata — no awkward native `<select>` truncation.
- WAI-ARIA combobox keyboard support:
  - `ArrowDown` / `ArrowUp`: move highlighted option (`aria-activedescendant`).
  - `Home` / `End`: jump to first / last filtered option.
  - `Enter`: select highlighted option and close listbox.
  - `Escape`: close listbox and restore displayed label of current `value`.
- Optional clear behavior (`allowClear={true}` on `/guidelines` Add/Update Variable): renders a clear (`X`) button when `value` is non-empty and sets `value` to `""`.
- Empty state: displays `emptyMessage` (default `"No matching studies found"`) when `filteredOptions.length === 0`, leaving form state intact.
- Consumers:
  - `web/src/components/admin/secondary-commentary-form.tsx` (`allowClear={false}`)
  - `web/src/components/guidelines/guideline-variable-form.tsx` (`allowClear={true}`, shared by Add & Edit variable dialogs)
