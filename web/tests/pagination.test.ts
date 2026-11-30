import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArcadePagination } from "../src/components/ui/arcade-pagination";
import {
  FEED_PAGE_SIZE,
  clampPageNumber,
  paginateItems,
} from "../src/lib/pagination";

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

describe("ArcadePagination RSC boundary & link rendering", () => {
  it("renders prevHref and nextHref as Next.js Links without requiring a function prop", () => {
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

  it("disables PREV on page 1 and NEXT on the last page when using string hrefs", () => {
    const page1Html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 1,
        totalPages: 4,
        nextHref: "/search?page=2",
      })
    );
    expect(page1Html).toContain('aria-label="Previous page"');
    expect(page1Html).toContain("disabled");
    expect(page1Html).toContain('href="/search?page=2"');

    const page4Html = renderToStaticMarkup(
      React.createElement(ArcadePagination, {
        currentPage: 4,
        totalPages: 4,
        prevHref: "/search?page=3",
      })
    );
    expect(page4Html).toContain('href="/search?page=3"');
    expect(page4Html).toContain('aria-label="Next page"');
    expect(page4Html).toContain("disabled");
  });

  it("does not pass non-serializable buildHref function prop from SearchPage to ArcadePagination", () => {
    const searchPageSource = readFileSync(
      path.resolve(process.cwd(), "src/app/search/page.tsx"),
      "utf8"
    );

    expect(searchPageSource).toContain("<ArcadePagination");
    expect(searchPageSource).toContain("prevHref={prevHref}");
    expect(searchPageSource).toContain("nextHref={nextHref}");
    expect(searchPageSource).not.toMatch(/<ArcadePagination[\s\S]*?\bbuildHref=/);
  });
});
