import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockAssertAdmin, mockCreatePublicClient } = vi.hoisted(() => ({
  mockAssertAdmin: vi.fn(),
  mockCreatePublicClient: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/lib/supabase/admin-guard", () => ({
  assertAdmin: mockAssertAdmin,
}));

vi.mock("@/lib/supabase/server", () => ({
  createPublicClient: mockCreatePublicClient,
  createClient: vi.fn(),
}));

import { PendingStudiesTable } from "../src/components/admin/pending-studies-table";
import { getPendingReviewQueue, type PendingStudyItem } from "../src/lib/queries/admin";
import { STUDY_SUMMARY_COLUMNS } from "../src/lib/queries/projections";
import {
  computeFeedHotScore,
  getFeedStudiesPage,
  resolveTimeRangeCutoffIso,
  sortFeedStudies,
} from "../src/lib/queries/studies";

function makeFakeStudy(index: number): PendingStudyItem {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    youtube_video_id: `vid_${String(index).padStart(7, "0")}`,
    channel_id: "UC123",
    channel_url: "https://youtube.com/channel/UC123",
    creator_name: "Test Creator",
    title: `Video ${index}`,
    publication_year: 2026,
    published_at: "2026-12-01T00:00:00.000Z",
    primary_url: `https://youtube.com/watch?v=vid_${String(index).padStart(7, "0")}`,
    video_embed_url: `https://www.youtube.com/embed/vid_${String(index).padStart(7, "0")}`,
    duration_seconds: 600,
    primary_hub: "Program Design & Volume",
    matched_guideline_slugs: ["weekly-set-volume"],
    summary_takeaway: "Summary",
    has_research_anchor: false,
    cites_meta_analysis: false,
    cites_human_rct: false,
    research_anchors: [],
    is_trained_population: true,
    upvote_count: index,
    comment_count: 0,
    extracted_claims: [],
    limitations: [],
    ingestion_source: "scheduled_rss",
    created_at: "2026-12-01T00:00:00.000Z",
  };
}

function createRangeTrackingClient(options: {
  totalCount: number;
  rows: unknown[];
}) {
  const calls: Array<{
    table: string;
    selectCols?: string;
    selectOpts?: unknown;
    eqs: Array<[string, unknown]>;
    contains: Array<[string, unknown]>;
    gtes: Array<[string, unknown]>;
    orders: Array<[string, unknown]>;
    range?: [number, number];
  }> = [];

  const client = {
    from(table: string) {
      const record: (typeof calls)[number] = {
        table,
        eqs: [],
        contains: [],
        gtes: [],
        orders: [],
      };
      calls.push(record);

      const builder = {
        select(cols?: string, opts?: { head?: boolean; count?: string }) {
          record.selectCols = cols;
          record.selectOpts = opts;
          return builder;
        },
        eq(col: string, val: unknown) {
          record.eqs.push([col, val]);
          return builder;
        },
        contains(col: string, val: unknown) {
          record.contains.push([col, val]);
          return builder;
        },
        gte(col: string, val: unknown) {
          record.gtes.push([col, val]);
          return builder;
        },
        order(col: string, opts?: unknown) {
          record.orders.push([col, opts]);
          return builder;
        },
        limit() {
          return Promise.resolve({ data: [], error: null });
        },
        range(from: number, to: number) {
          record.range = [from, to];
          return Promise.resolve({
            data: options.rows,
            count: options.totalCount,
            error: null,
          });
        },
        then(
          onFulfilled: (value: {
            count: number | null;
            data: unknown[] | null;
            error: null;
          }) => unknown
        ) {
          return Promise.resolve({
            count: options.totalCount,
            data: null,
            error: null,
          }).then(onFulfilled);
        },
      };
      return builder;
    },
  };

  return { client, calls };
}

describe("getPendingReviewQueue server pagination & exact counts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns exact totalPendingCount > 50 and fetches the requested range", async () => {
    const pageRows = [makeFakeStudy(61), makeFakeStudy(62)];
    const { client, calls } = createRangeTrackingClient({
      totalCount: 73,
      rows: pageRows,
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: client,
    });

    const queue = await getPendingReviewQueue({ page: 6, pageSize: 12 });

    expect(queue.totalPendingCount).toBe(73);
    expect(queue.currentPage).toBe(6);
    expect(queue.totalPages).toBe(7);
    expect(queue.pendingStudies).toHaveLength(2);

    const rangeCall = calls.find((c) => c.table === "studies" && c.range);
    expect(rangeCall?.range).toEqual([60, 71]);
    expect(rangeCall?.eqs).toContainEqual(["publication_status", "pending"]);
  });

  it("clamps out-of-range page numbers using the exact DB count", async () => {
    const { client, calls } = createRangeTrackingClient({
      totalCount: 60,
      rows: [],
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: client,
    });

    const queue = await getPendingReviewQueue({ page: 99, pageSize: 12 });

    expect(queue.totalPendingCount).toBe(60);
    expect(queue.totalPages).toBe(5);
    expect(queue.currentPage).toBe(5);

    const rangeCall = calls.find((c) => c.table === "studies" && c.range);
    expect(rangeCall?.range).toEqual([48, 59]);
  });
});

describe("getFeedStudiesPage server pagination & exact counts", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it("returns exact totalCount > 100 in a single query and fetches the requested range with filters", async () => {
    const pageRows = [makeFakeStudy(121)];
    const { client, calls } = createRangeTrackingClient({
      totalCount: 145,
      rows: pageRows,
    });
    mockCreatePublicClient.mockReturnValueOnce(client);

    const result = await getFeedStudiesPage({
      sort: "top",
      timeRange: "week",
      hub: "Program Design & Volume",
      guidelineSlug: "weekly-set-volume",
      channelId: "UC123",
      researchAnchoredOnly: true,
      trainedOnly: true,
      page: 11,
      pageSize: 12,
    });

    expect(result.totalCount).toBe(145);
    expect(result.currentPage).toBe(11);
    expect(result.totalPages).toBe(13);
    expect(result.items).toHaveLength(1);

    // Single PostgREST query using STUDY_SUMMARY_COLUMNS + exact count
    expect(calls).toHaveLength(1);
    const rangeCall = calls[0];
    expect(rangeCall.table).toBe("studies");
    expect(rangeCall.selectCols).toBe(STUDY_SUMMARY_COLUMNS);
    expect(rangeCall.selectOpts).toEqual({ count: "exact" });
    expect(rangeCall.range).toEqual([120, 131]);
    expect(rangeCall.eqs).toContainEqual(["publication_status", "published"]);
    expect(rangeCall.eqs).toContainEqual([
      "primary_hub",
      "Program Design & Volume",
    ]);
    expect(rangeCall.eqs).toContainEqual(["channel_id", "UC123"]);
    expect(rangeCall.eqs).toContainEqual(["has_research_anchor", true]);
    expect(rangeCall.eqs).toContainEqual(["is_trained_population", true]);
    expect(rangeCall.contains).toContainEqual([
      "matched_guideline_slugs",
      ["weekly-set-volume"],
    ]);
    expect(rangeCall.gtes.some(([col]) => col === "published_at")).toBe(true);
    expect(rangeCall.orders[0]?.[0]).toBe("upvote_count");
  });

  it("clamps out-of-range page numbers against totalCount with a second query", async () => {
    const { client, calls } = createRangeTrackingClient({
      totalCount: 130,
      rows: [],
    });
    mockCreatePublicClient.mockReturnValueOnce(client);

    const result = await getFeedStudiesPage({
      sort: "top",
      timeRange: "all",
      page: 999,
      pageSize: 12,
    });

    expect(result.totalCount).toBe(130);
    expect(result.totalPages).toBe(11);
    expect(result.currentPage).toBe(11);

    // First query detects requestedPage > totalPages, second fetches the clamped page
    expect(calls).toHaveLength(2);
    expect(calls[0].selectCols).toBe(STUDY_SUMMARY_COLUMNS);
    expect(calls[0].selectOpts).toEqual({ count: "exact" });
    expect(calls[1].selectCols).toBe(STUDY_SUMMARY_COLUMNS);
    expect(calls[1].selectOpts).toBeUndefined();
    expect(calls[1].range).toEqual([120, 131]);
    expect(calls[1].orders.map(([col]) => col)).toEqual([
      "upvote_count",
      "comment_count",
      "published_at",
      "id",
    ]);
  });

  it("does not run a second query when totalCount is 0", async () => {
    const { client, calls } = createRangeTrackingClient({
      totalCount: 0,
      rows: [],
    });
    mockCreatePublicClient.mockReturnValueOnce(client);

    const result = await getFeedStudiesPage({
      sort: "new",
      timeRange: "day",
      page: 5,
      pageSize: 12,
    });

    expect(result.totalCount).toBe(0);
    expect(result.totalPages).toBe(1);
    expect(result.currentPage).toBe(1);
    expect(result.items).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});

describe("Feed ordering & time-range helpers", () => {
  it("resolveTimeRangeCutoffIso handles all 6 time ranges with a fixed nowMs", () => {
    const nowMs = Date.UTC(2026, 11, 27, 14, 30, 0);

    expect(resolveTimeRangeCutoffIso("all", nowMs)).toBeNull();
    expect(resolveTimeRangeCutoffIso("hour", nowMs)).toBe(
      new Date(nowMs - 3_600_000).toISOString()
    );
    expect(resolveTimeRangeCutoffIso("day", nowMs)).toBe(
      new Date(nowMs - 86_400_000).toISOString()
    );
    expect(resolveTimeRangeCutoffIso("week", nowMs)).toBe(
      new Date(nowMs - 7 * 86_400_000).toISOString()
    );
    expect(resolveTimeRangeCutoffIso("month", nowMs)).toBe(
      new Date(nowMs - 30 * 86_400_000).toISOString()
    );
    expect(resolveTimeRangeCutoffIso("year", nowMs)).toBe(
      new Date(nowMs - 365 * 86_400_000).toISOString()
    );
  });

  it("computeFeedHotScore quantizes referenceMs to the UTC hour for stability", () => {
    const study = {
      upvote_count: 15,
      comment_count: 4,
      published_at: "2026-12-27T10:00:00.000Z",
    };

    const startOfHour = Date.UTC(2026, 11, 27, 14, 0, 0);
    const lateInHour = Date.UTC(2026, 11, 27, 14, 59, 59, 999);
    const nextHour = Date.UTC(2026, 11, 27, 15, 0, 0);

    const scoreA = computeFeedHotScore(study, startOfHour);
    const scoreB = computeFeedHotScore(study, lateInHour);
    const scoreNextHour = computeFeedHotScore(study, nextHour);

    expect(scoreA).toBe(scoreB);
    expect(scoreNextHour).toBeLessThan(scoreA);
  });

  it("sortFeedStudies sorts deterministically across all 5 sort modes without mutating input", () => {
    const refMs = Date.UTC(2026, 11, 27, 14, 0, 0);
    const items = [
      {
        ...makeFakeStudy(1),
        id: "id-a",
        published_at: "2026-12-20T12:00:00.000Z",
        upvote_count: 10,
        comment_count: 1,
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
      },
      {
        ...makeFakeStudy(2),
        id: "id-b",
        published_at: "2026-12-27T12:00:00.000Z",
        upvote_count: 5,
        comment_count: 2,
        has_research_anchor: true,
        cites_meta_analysis: false,
        cites_human_rct: true,
      },
      {
        ...makeFakeStudy(3),
        id: "id-c",
        published_at: "2026-12-25T12:00:00.000Z",
        upvote_count: 20,
        comment_count: 0,
        has_research_anchor: true,
        cites_meta_analysis: true,
        cites_human_rct: false,
      },
      {
        ...makeFakeStudy(4),
        id: "id-d",
        published_at: "2026-12-22T12:00:00.000Z",
        upvote_count: 8,
        comment_count: 12,
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
      },
    ];
    const originalOrder = items.map((item) => item.id);

    expect(sortFeedStudies(items, "relevance", refMs).map((i) => i.id)).toEqual([
      "id-c",
      "id-b",
      "id-a",
      "id-d",
    ]);
    expect(sortFeedStudies(items, "top", refMs).map((i) => i.id)).toEqual([
      "id-c",
      "id-a",
      "id-d",
      "id-b",
    ]);
    expect(sortFeedStudies(items, "new", refMs).map((i) => i.id)).toEqual([
      "id-b",
      "id-c",
      "id-d",
      "id-a",
    ]);
    expect(sortFeedStudies(items, "comments", refMs).map((i) => i.id)).toEqual([
      "id-d",
      "id-b",
      "id-a",
      "id-c",
    ]);

    const hotIds = sortFeedStudies(items, "hot", refMs).map((i) => i.id);
    expect(hotIds).toEqual(["id-b", "id-c", "id-d", "id-a"]);
    // Calling again with another timestamp in the same UTC hour stays identical
    expect(
      sortFeedStudies(items, "hot", refMs + 45 * 60_000).map((i) => i.id)
    ).toEqual(hotIds);

    // Input array was not mutated
    expect(items.map((item) => item.id)).toEqual(originalOrder);
  });
});

describe("Server pagination wiring contracts", () => {
  it("renders URL-driven pagination links in PendingStudiesTable when server-paginated", () => {
    const html = renderToStaticMarkup(
      React.createElement(PendingStudiesTable, {
        studies: [makeFakeStudy(1)],
        totalPendingCount: 73,
        currentPage: 2,
        totalPages: 7,
      })
    );

    expect(html).toContain("PAGE 2 / 7");
    expect(html).toContain('href="/admin/review?page=3"');
    expect(html).toContain('href="/admin/review?page=7"');
  });

  it("wires totalPendingCount in AdminReviewPage instead of pendingStudies.length", () => {
    const src = readFileSync(
      path.resolve(process.cwd(), "src/app/admin/review/page.tsx"),
      "utf8"
    );

    expect(src).toContain("{totalPendingCount} Pending");
    expect(src).not.toContain("{pendingStudies.length} Pending");
    expect(src).toContain("totalPendingCount={totalPendingCount}");
    expect(src).toContain("currentPage={currentPage}");
    expect(src).toContain("totalPages={totalPages}");
  });

  it("wires getFeedStudiesPage and totalCount in FeedPage and HomePage while keeping ISR", () => {
    const feedSrc = readFileSync(
      path.resolve(process.cwd(), "src/app/feed/page.tsx"),
      "utf8"
    );

    expect(feedSrc).toContain("export const revalidate = 3600;");
    expect(feedSrc).toContain("getFeedStudiesPage");
    expect(feedSrc).toContain("initialTotalCount={feedPage.totalCount}");
    expect(feedSrc).toContain("initialTotalPages={feedPage.totalPages}");
    expect(feedSrc).not.toContain("initialTotalCount={studies.length}");

    const homeSrc = readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8"
    );

    expect(homeSrc).toContain("export const revalidate = 3600;");
    expect(homeSrc).toContain("getFeedStudiesPage");
    expect(homeSrc).not.toContain("initialTotalCount={studies.length}");
  });
});

describe("Admin review legacy caption meter removal contracts (T005)", () => {
  it("removes monthly caption credit meter markup, calls, and copy from AdminReviewPage while keeping moderation sections", () => {
    const src = readFileSync(
      path.resolve(process.cwd(), "src/app/admin/review/page.tsx"),
      "utf8"
    );

    expect(src).not.toContain("MONTHLY CAPTION CREDIT METER");
    expect(src).not.toContain("fetchMonthlyCaptionCreditUsage");
    expect(src).not.toContain("monitor monthly transcript credits");

    expect(src).toContain("requireAdminPage()");
    expect(src).toContain("MANUAL CREATOR VIDEO SUBMISSION");
    expect(src).toContain("CURATED CHANNELS");
    expect(src).toContain("AI SEARCH CACHE");
    expect(src).toContain("CONSENSUS DRIFT ALERTS");
    expect(src).toContain("PENDING CREATOR VIDEOS QUEUE");
  });

  it("removes monthly caption credit copy from ManualVideoSubmissionForm", () => {
    const src = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/admin/manual-video-submission-form.tsx"
      ),
      "utf8"
    );

    expect(src).not.toContain("Credits used this month");
    expect(src).not.toContain("Monthly Transcript Budget Reached");
  });
});
