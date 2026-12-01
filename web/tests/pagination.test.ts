import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ArcadePagination } from "../src/components/ui/arcade-pagination";
import {
  FEED_PAGE_SIZE,
  buildPageHrefFromConfig,
  clampPageNumber,
  getPaginationWindow,
  paginateItems,
  parsePageJumpInput,
} from "../src/lib/pagination";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe("FEED_PAGE_SIZE & clampPageNumber", () => {
  it("defaults FEED_PAGE_SIZE to 12", () => {
    expect(FEED_PAGE_SIZE).toBe(12);
  });

  it("clamps invalid, zero, negative, and non-numeric page numbers to 1", () => {
    expect(clampPageNumber(0, 30)).toBe(1);
    expect(clampPageNumber(-5, 30)).toBe(1);
    expect(clampPageNumber("abc", 30)).toBe(1);
    expect(clampPageNumber(undefined, 30)).toBe(1);
    expect(clampPageNumber(null, 30)).toBe(1);
    expect(clampPageNumber(NaN, 30)).toBe(1);
  });

  it("clamps out-of-bounds high page numbers to totalPages", () => {
    expect(clampPageNumber(999, 25)).toBe(3);
    expect(clampPageNumber("42", 12)).toBe(1);
    expect(clampPageNumber(2, 0)).toBe(1);
  });

  it("accepts valid in-range page numbers", () => {
    expect(clampPageNumber(2, 25)).toBe(2);
    expect(clampPageNumber("3", 25)).toBe(3);
  });
});

describe("paginateItems", () => {
  const items = Array.from({ length: 26 }, (_, i) => `study-${i + 1}`);

  it("slices 12 items per page and reports metadata accurately", () => {
    const page1 = paginateItems(items, 1);
    expect(page1.items).toHaveLength(12);
    expect(page1.items[0]).toBe("study-1");
    expect(page1.items[11]).toBe("study-12");
    expect(page1.currentPage).toBe(1);
    expect(page1.totalPages).toBe(3);
    expect(page1.hasPrevPage).toBe(false);
    expect(page1.hasNextPage).toBe(true);

    const page3 = paginateItems(items, 3);
    expect(page3.items).toEqual(["study-25", "study-26"]);
    expect(page3.currentPage).toBe(3);
    expect(page3.hasPrevPage).toBe(true);
    expect(page3.hasNextPage).toBe(false);
  });

  it("handles empty arrays without crashing", () => {
    const empty = paginateItems([], 5);
    expect(empty.items).toEqual([]);
    expect(empty.currentPage).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.hasPrevPage).toBe(false);
    expect(empty.hasNextPage).toBe(false);
  });
});

describe("getPaginationWindow", () => {
  it("returns empty array when totalPages <= 1", () => {
    expect(getPaginationWindow(1, 1)).toEqual([]);
    expect(getPaginationWindow(1, 0)).toEqual([]);
  });

  it("returns all pages when totalPages <= windowSize", () => {
    expect(getPaginationWindow(1, 3)).toEqual([1, 2, 3]);
    expect(getPaginationWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("centers the 5-page window and clamps cleanly at start and end", () => {
    expect(getPaginationWindow(1, 10)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationWindow(2, 10)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationWindow(5, 10)).toEqual([3, 4, 5, 6, 7]);
    expect(getPaginationWindow(9, 10)).toEqual([6, 7, 8, 9, 10]);
    expect(getPaginationWindow(10, 10)).toEqual([6, 7, 8, 9, 10]);
  });
});

describe("parsePageJumpInput", () => {
  it("returns null for empty, whitespace, or non-numeric inputs", () => {
    expect(parsePageJumpInput("", 10)).toBeNull();
    expect(parsePageJumpInput("   ", 10)).toBeNull();
    expect(parsePageJumpInput("abc", 10)).toBeNull();
    expect(parsePageJumpInput("2.5", 10)).toBeNull();
    expect(parsePageJumpInput("12a", 10)).toBeNull();
  });

  it("clamps numeric inputs to [1, totalPages]", () => {
    expect(parsePageJumpInput("0", 10)).toBe(1);
    expect(parsePageJumpInput("-4", 10)).toBe(1);
    expect(parsePageJumpInput("99", 10)).toBe(10);
    expect(parsePageJumpInput(" 6 ", 10)).toBe(6);
  });
});

describe("buildPageHrefFromConfig", () => {
  it("builds URLs omitting page <= 1 and preserving active query params", () => {
    const config = {
      pathname: "/search",
      query: {
        q: "hypertrophy",
        study_design: "RCT",
        min_duration_weeks: "8",
        trained_only: "true",
        empty: undefined,
      },
    };

    expect(buildPageHrefFromConfig(config, 1)).toBe(
      "/search?q=hypertrophy&study_design=RCT&min_duration_weeks=8&trained_only=true"
    );
    expect(buildPageHrefFromConfig(config, 3)).toBe(
      "/search?q=hypertrophy&study_design=RCT&min_duration_weeks=8&trained_only=true&page=3"
    );
  });

  it("returns bare pathname when no query params and page <= 1", () => {
    expect(buildPageHrefFromConfig({ pathname: "/search" }, 1)).toBe("/search");
    expect(buildPageHrefFromConfig({ pathname: "/search" }, 2)).toBe(
      "/search?page=2"
    );
  });
});

describe("ArcadePagination RSC boundary, window, & jump rendering", () => {
  it("returns null when totalPages <= 1", () => {
    const html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 1,
        totalPages: 1,
      })
    );
    expect(html).toBe("");
  });

  it("renders <<, < PREV, 5-page window, NEXT >, >>, and jump form with hrefConfig", () => {
    const html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 5,
        totalPages: 10,
        hrefConfig: {
          pathname: "/search",
          query: { q: "creatine", trained_only: "true" },
        },
      })
    );

    expect(html).toContain('aria-label="First page"');
    expect(html).toContain('aria-label="Previous page"');
    expect(html).toContain('aria-label="Next page"');
    expect(html).toContain('aria-label="Last page"');
    expect(html).toContain('aria-label="Jump to page"');
    expect(html).toContain(">GO<");
    expect(html).toContain("PAGE 5 / 10");

    // 5-page window [3, 4, 5, 6, 7]
    expect(html).toContain('aria-label="Page 3"');
    expect(html).toContain('aria-label="Page 4"');
    expect(html).toContain('aria-label="Page 5"');
    expect(html).toContain('aria-label="Page 6"');
    expect(html).toContain('aria-label="Page 7"');
    expect(html).not.toContain('aria-label="Page 2"');
    expect(html).not.toContain('aria-label="Page 8"');

    // Active page highlight & aria-current
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("bg-accent text-accent-ink");

    // Preserved query params in Links
    expect(html).toContain('href="/search?q=creatine&amp;trained_only=true"');
    expect(html).toContain(
      'href="/search?q=creatine&amp;trained_only=true&amp;page=10"'
    );
  });

  it("renders legacy prevHref and nextHref as Next.js Links without requiring a function prop", () => {
    const html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 2,
        totalPages: 4,
        prevHref: "/search?q=hypertrophy",
        nextHref: "/search?q=hypertrophy&page=3",
      })
    );

    expect(html).toContain('href="/search?q=hypertrophy"');
    expect(html).toContain('href="/search?q=hypertrophy&amp;page=3"');
    expect(html).toContain("PAGE 2 / 4");
  });

  it("disables First/PREV on page 1 and NEXT/Last on the last page", () => {
    const page1Html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 1,
        totalPages: 4,
        hrefConfig: { pathname: "/search" },
      })
    );
    expect(page1Html).toContain('aria-label="First page"');
    expect(page1Html).toContain('aria-label="Previous page"');
    expect(page1Html).toContain("disabled");
    expect(page1Html).toContain('href="/search?page=2"');
    expect(page1Html).toContain('href="/search?page=4"');

    const page4Html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 4,
        totalPages: 4,
        hrefConfig: { pathname: "/search" },
      })
    );
    expect(page4Html).toContain('href="/search?page=3"');
    expect(page4Html).toContain('aria-label="Next page"');
    expect(page4Html).toContain('aria-label="Last page"');
    expect(page4Html).toContain("disabled");
  });

  it("passes serializable hrefConfig and no function props from SearchPage to ArcadePagination", () => {
    const searchPageSource = readFileSync(
      path.resolve(process.cwd(), "src/app/search/page.tsx"),
      "utf8"
    );

    expect(searchPageSource).toContain("<ArcadePagination");
    expect(searchPageSource).toContain("hrefConfig={hrefConfig}");
    expect(searchPageSource).not.toMatch(/<ArcadePagination[\s\S]*?\bbuildHref=/);
    expect(searchPageSource).not.toMatch(/<ArcadePagination[\s\S]*?\bonPageChange=/);
  });
});
