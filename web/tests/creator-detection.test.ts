import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  detectSingleCreatorFromQuery,
  type CreatorDetectionRecord,
} from "@/lib/ai-search/creator-detection";
import { normalizeAiQueryKey } from "@/lib/ai-search/cache-key";

const mockGenerateQueryEmbedding = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/queries/embeddings", () => ({
  GEMINI_EMBEDDING_MODEL: "gemini-embedding-001",
  generateQueryEmbedding: (...args: unknown[]) =>
    mockGenerateQueryEmbedding(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createPublicClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  }),
  createClient: vi.fn(),
}));

import { searchStudiesHybrid } from "@/lib/queries/studies";

const SAMPLE_CREATORS: CreatorDetectionRecord[] = [
  {
    channelId: "UC1111111111111111111111",
    displayName: "Keenan Malloy",
    handle: "@keenanmalloy",
    creatorSlug: "keenan-malloy",
  },
  {
    channelId: "UC2222222222222222222222",
    displayName: "Hypertrophy Academy (dxklan)",
    handle: "@dxklan",
    creatorSlug: "hypertrophy-academy",
  },
  {
    channelId: "UC3333333333333333333333",
    displayName: "TNF",
    handle: "@tnf",
    creatorSlug: "tnf",
  },
  {
    channelId: "UC4444444444444444444444",
    displayName: "Jeff Nippard",
    handle: "@JeffNippard",
    creatorSlug: "jeff-nippard",
  },
];

describe("detectSingleCreatorFromQuery", () => {
  it("matches a single creator by display name, parenthetical alias, nickname override, handle, slug, and possessive", () => {
    const byDisplayName = detectSingleCreatorFromQuery(
      "What does Keenan Malloy recommend for chest?",
      SAMPLE_CREATORS
    );
    expect(byDisplayName).toEqual({
      channelId: "UC1111111111111111111111",
      displayName: "Keenan Malloy",
      matchedAlias: "keenan malloy",
      matchCount: 1,
      source: "auto",
    });

    const byParenthetical = detectSingleCreatorFromQuery(
      "dxklan lateral raise cues",
      SAMPLE_CREATORS
    );
    expect(byParenthetical.channelId).toBe("UC2222222222222222222222");
    expect(byParenthetical.source).toBe("auto");

    const byNickname = detectSingleCreatorFromQuery(
      "What is declan's take on weekly chest volume?",
      SAMPLE_CREATORS
    );
    expect(byNickname).toEqual({
      channelId: "UC2222222222222222222222",
      displayName: "Hypertrophy Academy (dxklan)",
      matchedAlias: "declan",
      matchCount: 1,
      source: "auto",
    });

    const byHandle = detectSingleCreatorFromQuery(
      "check @keenanmalloy upper body split",
      SAMPLE_CREATORS
    );
    expect(byHandle.channelId).toBe("UC1111111111111111111111");
    expect(byHandle.source).toBe("auto");

    const bySlug = detectSingleCreatorFromQuery(
      "hypertrophy academy back specialization",
      SAMPLE_CREATORS
    );
    expect(bySlug.channelId).toBe("UC2222222222222222222222");
    expect(bySlug.source).toBe("auto");

    const byPossessive = detectSingleCreatorFromQuery(
      "keenan’s hamstring training",
      SAMPLE_CREATORS
    );
    expect(byPossessive.channelId).toBe("UC1111111111111111111111");
    expect(byPossessive.matchedAlias).toBe("keenan");
    expect(byPossessive.source).toBe("auto");
  });

  it("returns source 'none' and matchCount 2 for multi-creator comparisons", () => {
    const result = detectSingleCreatorFromQuery(
      "Keenan vs TNF on mechanical tension",
      SAMPLE_CREATORS
    );
    expect(result).toEqual({
      channelId: null,
      displayName: null,
      matchedAlias: null,
      matchCount: 2,
      source: "none",
    });
  });

  it("does not false-positive on common fitness words or short substrings", () => {
    const queries = [
      "What is optimal hypertrophy training volume for chest?",
      "Best set and rep range for strength gains",
      "How to build muscle with full rom",
      "keenanism or atnfx typo should not match",
    ];

    for (const q of queries) {
      const result = detectSingleCreatorFromQuery(q, SAMPLE_CREATORS);
      expect(result).toEqual({
        channelId: null,
        displayName: null,
        matchedAlias: null,
        matchCount: 0,
        source: "none",
      });
    }
  });

  it("gives explicit manual channelId precedence over query text", () => {
    const result = detectSingleCreatorFromQuery(
      "What does Keenan Malloy say about chest?",
      SAMPLE_CREATORS,
      "UC9999999999999999999999"
    );
    expect(result).toEqual({
      channelId: "UC9999999999999999999999",
      displayName: null,
      matchedAlias: null,
      matchCount: 1,
      source: "explicit",
    });
  });

  it("produces identical normalizeAiQueryKey values for equivalent query variations", async () => {
    const first = await normalizeAiQueryKey({
      q: "What does keenan do for chest?",
    });
    const second = await normalizeAiQueryKey({
      q: "  what does keenan do for chest?!  ",
    });

    expect(first.normalizedQuery).toBe(second.normalizedQuery);
    expect(first.filterSignature).toBe(second.filterSignature);
    expect(first.cacheKey).toBe(second.cacheKey);
  });

  it("does not match ambiguous first-name tokens shared by two creators", () => {
    const sharedFirstNameCreators: CreatorDetectionRecord[] = [
      {
        channelId: "UCAAAAAAAAAAAAAAAAAAAAAA",
        displayName: "Jeff Nippard",
        handle: "@JeffNippard",
        creatorSlug: "jeff-nippard",
      },
      {
        channelId: "UCBBBBBBBBBBBBBBBBBBBBBB",
        displayName: "Jeff Cavaliere",
        handle: "@athleanx",
        creatorSlug: "athlean-x",
      },
    ];

    const result = detectSingleCreatorFromQuery(
      "What does Jeff say about pull-ups?",
      sharedFirstNameCreators
    );
    expect(result.source).toBe("none");
    expect(result.matchCount).toBe(0);
    expect(result.channelId).toBeNull();
  });
});

describe("searchStudiesHybrid automatic creator scoping and fallback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => {
          if (table === "creators") {
            return Promise.resolve({
              data: [
                {
                  youtube_channel_id: "UC1111111111111111111111",
                  display_name: "Keenan Malloy",
                  handle: "@keenanmalloy",
                  creator_slug: "keenan-malloy",
                },
              ],
              error: null,
            });
          }
          return Promise.resolve({ data: [], error: null });
        },
      }),
    }));
  });

  it("computes embedding once and falls back to unfiltered search when auto-scoped query returns 0 rows", async () => {
    mockGenerateQueryEmbedding.mockResolvedValue([0.1, 0.2, 0.3]);
    mockRpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [{ id: "study-1", title: "Chest Volume Guide", hybrid_score: 0.9 }],
        error: null,
      });

    const response = await searchStudiesHybrid({
      q: "What does keenan do for chest?",
      limit: 10,
    });

    expect(mockGenerateQueryEmbedding).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenNthCalledWith(
      1,
      "search_studies_hybrid",
      expect.objectContaining({
        filter_channel_id: "UC1111111111111111111111",
        query_embedding: "[0.1,0.2,0.3]",
      })
    );
    expect(mockRpc).toHaveBeenNthCalledWith(
      2,
      "search_studies_hybrid",
      expect.objectContaining({
        filter_channel_id: null,
        query_embedding: "[0.1,0.2,0.3]",
      })
    );
    expect(response.usedSemantic).toBe(true);
    expect(response.results).toHaveLength(1);
  });
});
