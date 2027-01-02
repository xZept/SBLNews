import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockSearchStudiesHybrid, mockCreatePublicClient } = vi.hoisted(() => ({
  mockSearchStudiesHybrid: vi.fn(),
  mockCreatePublicClient: vi.fn(),
}));

vi.mock("@/lib/queries/studies", () => ({
  searchStudiesHybrid: mockSearchStudiesHybrid,
}));

vi.mock("@/lib/supabase/server", () => ({
  createPublicClient: mockCreatePublicClient,
}));

import { searchCreatorVideosAction } from "@/lib/actions/creators";
import {
  CreatorSlugParamSchema,
  buildCreatorHref,
  isPlaceholderCreatorName,
  toSafeYouTubeChannelUrl,
} from "@/lib/creators/links";
import { FEED_PAGE_SIZE } from "@/lib/pagination";
import {
  fetchCreatorSlugMap,
  resolvePublicCreator,
} from "@/lib/queries/creators";

const VALID_CHANNEL_ID = "UC1234567890abcdefghijkl";
const OTHER_CHANNEL_ID = "UCabcdefghijkl0123456789";

function makeRow(
  index: number,
  channelId: string | null | undefined = VALID_CHANNEL_ID
) {
  return {
    id: `video-${index}`,
    title: `Video ${index}`,
    channel_id: channelId,
  };
}

describe("CreatorSlugParamSchema", () => {
  it("accepts valid lowercase slugs and trims whitespace", () => {
    expect(CreatorSlugParamSchema.safeParse("jeff-nippard").success).toBe(true);
    expect(
      CreatorSlugParamSchema.safeParse("renaissance-periodization").success
    ).toBe(true);
    expect(CreatorSlugParamSchema.safeParse("channel123").success).toBe(true);
    expect(CreatorSlugParamSchema.parse("  jeff-nippard  ")).toBe(
      "jeff-nippard"
    );
  });

  it("accepts valid UC channel IDs", () => {
    expect(CreatorSlugParamSchema.safeParse(VALID_CHANNEL_ID).success).toBe(
      true
    );
    expect(
      CreatorSlugParamSchema.safeParse("UC_a-b0123456789ABCDEFGH").success
    ).toBe(true);
  });

  it("rejects uppercase slugs, spaces, slashes, too-short, and too-long strings", () => {
    expect(CreatorSlugParamSchema.safeParse("Jeff-Nippard").success).toBe(
      false
    );
    expect(CreatorSlugParamSchema.safeParse("jeff nippard").success).toBe(
      false
    );
    expect(CreatorSlugParamSchema.safeParse("jeff/nippard").success).toBe(
      false
    );
    expect(CreatorSlugParamSchema.safeParse("../etc").success).toBe(false);
    expect(CreatorSlugParamSchema.safeParse("").success).toBe(false);
    expect(CreatorSlugParamSchema.safeParse("   ").success).toBe(false);
    expect(CreatorSlugParamSchema.safeParse("UC123").success).toBe(false);
    expect(CreatorSlugParamSchema.safeParse("a".repeat(121)).success).toBe(
      false
    );
    expect(
      CreatorSlugParamSchema.safeParse("UC" + "a".repeat(25)).success
    ).toBe(false);
  });
});

describe("buildCreatorHref", () => {
  it("returns /creators/<slug> when mapped to a valid canonical slug", () => {
    expect(
      buildCreatorHref(VALID_CHANNEL_ID, {
        [VALID_CHANNEL_ID]: "jeff-nippard",
      })
    ).toBe("/creators/jeff-nippard");
  });

  it("returns /creators/<channelId> when channel is unmapped", () => {
    expect(buildCreatorHref(VALID_CHANNEL_ID, {})).toBe(
      `/creators/${VALID_CHANNEL_ID}`
    );
    expect(buildCreatorHref(VALID_CHANNEL_ID)).toBe(
      `/creators/${VALID_CHANNEL_ID}`
    );
  });

  it("returns null for null, undefined, empty, or invalid channel IDs", () => {
    expect(buildCreatorHref(null)).toBeNull();
    expect(buildCreatorHref(undefined)).toBeNull();
    expect(buildCreatorHref("")).toBeNull();
    expect(buildCreatorHref("   ")).toBeNull();
    expect(buildCreatorHref("not-a-channel-id")).toBeNull();
    expect(buildCreatorHref("XX1234567890abcdefghijkl")).toBeNull();
  });

  it("falls back to /creators/<channelId> when mapped slug is invalid", () => {
    expect(
      buildCreatorHref(VALID_CHANNEL_ID, {
        [VALID_CHANNEL_ID]: "Invalid Slug/Path",
      })
    ).toBe(`/creators/${VALID_CHANNEL_ID}`);
    expect(
      buildCreatorHref(VALID_CHANNEL_ID, {
        [VALID_CHANNEL_ID]: "   ",
      })
    ).toBe(`/creators/${VALID_CHANNEL_ID}`);
  });
});

describe("toSafeYouTubeChannelUrl", () => {
  it("accepts valid YouTube URLs", () => {
    expect(
      toSafeYouTubeChannelUrl(
        `https://www.youtube.com/channel/${VALID_CHANNEL_ID}`
      )
    ).toBe(`https://www.youtube.com/channel/${VALID_CHANNEL_ID}`);
    expect(toSafeYouTubeChannelUrl("https://youtube.com/@JeffNippard")).toBe(
      "https://youtube.com/@JeffNippard"
    );
    expect(toSafeYouTubeChannelUrl("https://m.youtube.com/@JeffNippard")).toBe(
      "https://m.youtube.com/@JeffNippard"
    );
    expect(toSafeYouTubeChannelUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://youtu.be/dQw4w9WgXcQ"
    );
  });

  it("rejects dangerous schemes, non-YouTube domains, malformed strings, and null/empty", () => {
    expect(toSafeYouTubeChannelUrl("javascript:alert(1)")).toBeNull();
    expect(
      toSafeYouTubeChannelUrl("data:text/html,<script>alert(1)</script>")
    ).toBeNull();
    expect(toSafeYouTubeChannelUrl("https://evil.example.com")).toBeNull();
    expect(
      toSafeYouTubeChannelUrl("https://youtube.com.evil.example.com/@fake")
    ).toBeNull();
    expect(toSafeYouTubeChannelUrl("not a url")).toBeNull();
    expect(toSafeYouTubeChannelUrl(null)).toBeNull();
    expect(toSafeYouTubeChannelUrl(undefined)).toBeNull();
    expect(toSafeYouTubeChannelUrl("")).toBeNull();
    expect(toSafeYouTubeChannelUrl("   ")).toBeNull();
  });
});

describe("isPlaceholderCreatorName", () => {
  it("returns true for null, undefined, empty, whitespace, and placeholder strings", () => {
    expect(isPlaceholderCreatorName(null)).toBe(true);
    expect(isPlaceholderCreatorName(undefined)).toBe(true);
    expect(isPlaceholderCreatorName("")).toBe(true);
    expect(isPlaceholderCreatorName("   ")).toBe(true);
    expect(isPlaceholderCreatorName("Pending Resolve...")).toBe(true);
    expect(isPlaceholderCreatorName("Curated Creator (UC...)")).toBe(true);
  });

  it("returns false for real creator names", () => {
    expect(isPlaceholderCreatorName("Jeff Nippard")).toBe(false);
    expect(isPlaceholderCreatorName("Renaissance Periodization")).toBe(false);
  });
});

describe("searchCreatorVideosAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns empty result and never calls searchStudiesHybrid for invalid channelId or empty q", async () => {
    const emptyExpected = {
      items: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      usedSemantic: false,
    };

    expect(
      await searchCreatorVideosAction({
        channelId: "invalid-id",
        q: "hypertrophy",
      })
    ).toEqual(emptyExpected);

    expect(
      await searchCreatorVideosAction({
        channelId: VALID_CHANNEL_ID,
        q: "   ",
      })
    ).toEqual(emptyExpected);

    expect(
      await searchCreatorVideosAction({
        channelId: VALID_CHANNEL_ID,
        q: "",
      })
    ).toEqual(emptyExpected);

    expect(mockSearchStudiesHybrid).not.toHaveBeenCalled();
  });

  it("always passes explicit channelId to searchStudiesHybrid", async () => {
    mockSearchStudiesHybrid.mockResolvedValueOnce({
      results: [makeRow(1)],
      usedSemantic: true,
    });

    const result = await searchCreatorVideosAction({
      channelId: `  ${VALID_CHANNEL_ID}  `,
      q: "  bench press  ",
      hub: null,
      guidelineSlug: null,
      researchAnchoredOnly: true,
      trainedOnly: false,
      page: 1,
    });

    expect(mockSearchStudiesHybrid).toHaveBeenCalledTimes(1);
    expect(mockSearchStudiesHybrid).toHaveBeenCalledWith({
      q: "bench press",
      channelId: VALID_CHANNEL_ID,
      hub: undefined,
      guidelineSlug: undefined,
      researchAnchoredOnly: true,
      trainedOnly: false,
      limit: 50,
    });
    expect(result).toEqual({
      items: [makeRow(1)],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
      usedSemantic: true,
    });
  });

  it("defensively filters out rows whose channel_id does not match requested channelId (including null and undefined)", async () => {
    mockSearchStudiesHybrid.mockResolvedValueOnce({
      results: [
        makeRow(1, VALID_CHANNEL_ID),
        makeRow(2, OTHER_CHANNEL_ID),
        makeRow(3, VALID_CHANNEL_ID),
        makeRow(4, "UCwrongchannel0000000000"),
        makeRow(5, null),
        { id: "video-6", title: "Video 6", channel_id: undefined },
      ],
      usedSemantic: false,
    });

    const result = await searchCreatorVideosAction({
      channelId: VALID_CHANNEL_ID,
      q: "volume",
      page: 1,
    });

    expect(result.totalCount).toBe(2);
    expect(result.items).toEqual([
      makeRow(1, VALID_CHANNEL_ID),
      makeRow(3, VALID_CHANNEL_ID),
    ]);
  });

  it("paginates results to FEED_PAGE_SIZE (12)", async () => {
    const rows = Array.from({ length: 15 }, (_, i) =>
      makeRow(i + 1, VALID_CHANNEL_ID)
    );
    mockSearchStudiesHybrid.mockResolvedValue({
      results: rows,
      usedSemantic: true,
    });

    const page1 = await searchCreatorVideosAction({
      channelId: VALID_CHANNEL_ID,
      q: "squat",
      page: 1,
    });
    expect(FEED_PAGE_SIZE).toBe(12);
    expect(page1.totalCount).toBe(15);
    expect(page1.currentPage).toBe(1);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(12);
    expect(page1.items[0]).toEqual(makeRow(1, VALID_CHANNEL_ID));
    expect(page1.items[11]).toEqual(makeRow(12, VALID_CHANNEL_ID));

    const page2 = await searchCreatorVideosAction({
      channelId: VALID_CHANNEL_ID,
      q: "squat",
      page: 2,
    });
    expect(page2.totalCount).toBe(15);
    expect(page2.currentPage).toBe(2);
    expect(page2.totalPages).toBe(2);
    expect(page2.items).toHaveLength(3);
    expect(page2.items[0]).toEqual(makeRow(13, VALID_CHANNEL_ID));
    expect(page2.items[2]).toEqual(makeRow(15, VALID_CHANNEL_ID));
  });
});

interface MockTableData {
  creators?: Array<Record<string, unknown>>;
  curated_channels?: Array<Record<string, unknown>>;
  studies?: Array<Record<string, unknown>>;
}

function createMockSupabase(tables: MockTableData) {
  return {
    from(table: keyof MockTableData) {
      let rows = [...(tables[table] ?? [])];
      const chain = {
        select() {
          return chain;
        },
        eq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] === value);
          return chain;
        },
        order() {
          return chain;
        },
        limit(count: number) {
          rows = rows.slice(0, count);
          return chain;
        },
        maybeSingle: async () => ({
          data: rows[0] ?? null,
          error: null,
        }),
        then<TResult1 = { data: Array<Record<string, unknown>>; error: null }>(
          onfulfilled?:
            | ((value: {
                data: Array<Record<string, unknown>>;
                error: null;
              }) => TResult1 | PromiseLike<TResult1>)
            | null
        ) {
          return Promise.resolve({ data: rows, error: null }).then(onfulfilled);
        },
      };
      return chain;
    },
  };
}

describe("fetchCreatorSlugMap and resolvePublicCreator", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";
  });

  afterAll(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
    }
  });

  it("fetchCreatorSlugMap returns only valid active creator channel->slug mappings", async () => {
    mockCreatePublicClient.mockReturnValue(
      createMockSupabase({
        creators: [
          {
            youtube_channel_id: VALID_CHANNEL_ID,
            creator_slug: "jeff-nippard",
            is_active: true,
          },
          {
            youtube_channel_id: OTHER_CHANNEL_ID,
            creator_slug: "inactive-creator",
            is_active: false,
          },
          {
            youtube_channel_id: "invalid-id",
            creator_slug: "bad-channel",
            is_active: true,
          },
          {
            youtube_channel_id: "UCvalid00000000000000001",
            creator_slug: "Bad Slug",
            is_active: true,
          },
        ],
      })
    );

    const map = await fetchCreatorSlugMap();
    expect(map).toEqual({
      [VALID_CHANNEL_ID]: "jeff-nippard",
    });
  });

  it("resolvePublicCreator resolves an active creator by canonical slug", async () => {
    mockCreatePublicClient.mockReturnValue(
      createMockSupabase({
        creators: [
          {
            youtube_channel_id: VALID_CHANNEL_ID,
            creator_slug: "jeff-nippard",
            display_name: "Jeff Nippard",
            handle: "@JeffNippard",
            is_active: true,
          },
        ],
        curated_channels: [
          {
            channel_id: VALID_CHANNEL_ID,
            display_name: "Jeff Nippard",
            channel_url: `https://www.youtube.com/channel/${VALID_CHANNEL_ID}`,
            is_active: true,
          },
        ],
      })
    );

    const profile = await resolvePublicCreator("jeff-nippard");
    expect(profile).toEqual({
      channelId: VALID_CHANNEL_ID,
      canonicalSlug: "jeff-nippard",
      displayName: "Jeff Nippard",
      channelUrl: `https://www.youtube.com/channel/${VALID_CHANNEL_ID}`,
      isActive: true,
      resolutionSource: "creators",
    });
  });

  it("resolvePublicCreator falls back to curated_channels for inactive/channel-only creator IDs", async () => {
    mockCreatePublicClient.mockReturnValue(
      createMockSupabase({
        creators: [],
        curated_channels: [
          {
            channel_id: OTHER_CHANNEL_ID,
            display_name: "Archive Channel",
            channel_url: `https://www.youtube.com/channel/${OTHER_CHANNEL_ID}`,
            is_active: false,
          },
        ],
      })
    );

    const profile = await resolvePublicCreator(OTHER_CHANNEL_ID);
    expect(profile).toEqual({
      channelId: OTHER_CHANNEL_ID,
      canonicalSlug: OTHER_CHANNEL_ID,
      displayName: "Archive Channel",
      channelUrl: `https://www.youtube.com/channel/${OTHER_CHANNEL_ID}`,
      isActive: false,
      resolutionSource: "curated_channels",
    });
  });

  it("resolvePublicCreator resolves placeholder display names via curated_channels then studies fallback", async () => {
    mockCreatePublicClient.mockReturnValue(
      createMockSupabase({
        creators: [
          {
            youtube_channel_id: VALID_CHANNEL_ID,
            creator_slug: "pending-creator",
            display_name: "Pending Resolve...",
            handle: "@pending",
            is_active: true,
          },
        ],
        curated_channels: [
          {
            channel_id: VALID_CHANNEL_ID,
            display_name: "Curated Creator (UC...)",
            channel_url: "javascript:alert(1)",
            is_active: true,
          },
        ],
        studies: [
          {
            publication_status: "published",
            channel_id: VALID_CHANNEL_ID,
            creator_name: "Real Creator Name",
            channel_url: `https://www.youtube.com/@RealCreatorName`,
          },
        ],
      })
    );

    const profile = await resolvePublicCreator("pending-creator");
    expect(profile).toEqual({
      channelId: VALID_CHANNEL_ID,
      canonicalSlug: "pending-creator",
      displayName: "Real Creator Name",
      channelUrl: "https://www.youtube.com/@RealCreatorName",
      isActive: true,
      resolutionSource: "creators",
    });
  });

  it("resolvePublicCreator returns null for unknown slug or unknown channel ID", async () => {
    mockCreatePublicClient.mockReturnValue(
      createMockSupabase({
        creators: [],
        curated_channels: [],
      })
    );

    expect(await resolvePublicCreator("nonexistent-creator")).toBeNull();
    expect(await resolvePublicCreator(OTHER_CHANNEL_ID)).toBeNull();
    expect(await resolvePublicCreator("Invalid/Slug")).toBeNull();
  });
});
