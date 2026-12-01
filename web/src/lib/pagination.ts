export const FEED_PAGE_SIZE = 12;

export interface PaginationHrefConfig {
  pathname: string;
  query?: Record<string, string | undefined>;
  pageParam?: string; // defaults to "page"; omitted when page <= 1
}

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

export function getPaginationWindow(
  currentPage: number,
  totalPages: number,
  windowSize = 5
): number[] {
  const safeTotalPages = Number.isFinite(totalPages) ? Math.trunc(totalPages) : 0;
  if (safeTotalPages <= 1) {
    return [];
  }

  const safeWindowSize =
    Number.isFinite(windowSize) && windowSize > 0 ? Math.trunc(windowSize) : 5;
  const safeCurrent = Number.isFinite(currentPage) ? Math.trunc(currentPage) : 1;
  const clampedCurrent = Math.max(1, Math.min(safeCurrent, safeTotalPages));
  const half = Math.floor(safeWindowSize / 2);
  const start = Math.max(
    1,
    Math.min(clampedCurrent - half, safeTotalPages - safeWindowSize + 1)
  );
  const end = Math.min(safeTotalPages, start + safeWindowSize - 1);

  const pages: number[] = [];
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  return pages;
}

export function parsePageJumpInput(
  rawValue: string,
  totalPages: number
): number | null {
  const trimmed = rawValue.trim();
  if (!trimmed || !/^[+-]?\d+$/.test(trimmed)) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  const maxPage = Math.max(
    1,
    Number.isFinite(totalPages) ? Math.trunc(totalPages) : 1
  );
  return Math.max(1, Math.min(parsed, maxPage));
}

export function buildPageHrefFromConfig(
  config: PaginationHrefConfig,
  targetPage: number
): string {
  const pageParam = config.pageParam || "page";
  const sp = new URLSearchParams();

  if (config.query) {
    for (const [key, value] of Object.entries(config.query)) {
      if (value !== undefined && value !== "") {
        sp.set(key, value);
      }
    }
  }

  const safePage = Number.isFinite(targetPage) ? Math.trunc(targetPage) : 1;
  if (safePage > 1) {
    sp.set(pageParam, String(safePage));
  } else {
    sp.delete(pageParam);
  }

  const qs = sp.toString();
  return qs ? `${config.pathname}?${qs}` : config.pathname;
}
