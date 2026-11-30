import { describe, expect, it } from "vitest";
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
