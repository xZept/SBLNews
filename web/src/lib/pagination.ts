export const FEED_PAGE_SIZE = 12;

export interface PaginatedResult<T> {
  items: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
}

function parseRawPage(rawPage: unknown): number {
  if (typeof rawPage === "number") {
    return Number.isFinite(rawPage) ? Math.trunc(rawPage) : 1;
  }

  if (typeof rawPage === "string") {
    const trimmed = rawPage.trim();
    if (!trimmed) {
      return 1;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : 1;
  }

  return 1;
}

export function clampPageNumber(
  rawPage: unknown,
  totalItems: number,
  pageSize = FEED_PAGE_SIZE
): number {
  const safePageSize =
    Number.isFinite(pageSize) && pageSize > 0
      ? Math.trunc(pageSize)
      : FEED_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalItems) / safePageSize));
  const parsed = parseRawPage(rawPage);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1;
  }

  return Math.min(totalPages, parsed);
}

export function paginateItems<T>(
  items: readonly T[],
  rawPage: unknown,
  pageSize = FEED_PAGE_SIZE
): PaginatedResult<T> {
  const safePageSize =
    Number.isFinite(pageSize) && pageSize > 0
      ? Math.trunc(pageSize)
      : FEED_PAGE_SIZE;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = clampPageNumber(rawPage, totalItems, safePageSize);
  const startIndex = (currentPage - 1) * safePageSize;

  return {
    items: items.slice(startIndex, startIndex + safePageSize),
    currentPage,
    totalPages,
    totalItems,
    hasPrevPage: currentPage > 1,
    hasNextPage: currentPage < totalPages,
  };
}
