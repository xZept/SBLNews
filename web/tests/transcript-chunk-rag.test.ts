import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiSynthesisPanel } from "../src/components/search/ai-synthesis-panel";
import {
  MAX_AI_CONTEXT_TOKENS,
  MAX_CHUNK_EXCERPT_CHARS,
  buildAiStudyContext,
  estimateTokenCount,
} from "../src/lib/ai-search/context-builder";
import {
  attachRelevantTimestamps,
  matchVideoTranscriptChunks,
} from "../src/lib/queries/chunks";
import type {
  AiCitationStudy,
  AiQuotaStatus,
  TranscriptChunkMatch,
} from "../src/lib/queries/projections";

function makeStudy(
  index: number,
  overrides: Partial<AiCitationStudy> = {}
): AiCitationStudy {
  const labels = ["S1", "S2", "S3", "S4", "S5"] as const;
  return {
    citation_label: labels[index] ?? "S5",
    id: `11111111-1111-4111-8111-11111111111${index + 1}`,
    youtube_video_id: `vid0000000${index + 1}`,
    creator_name: "Jeff Nippard",
    title: `Creator Evidence Breakdown ${index + 1}`,
    publication_year: 2025,
    published_at: "2025-09-15T12:00:00.000Z",
    primary_url: `https://www.youtube.com/watch?v=vid0000000${index + 1}`,
    duration_seconds: 900,
    primary_hub: "Program Design & Volume",
    matched_guideline_slugs: ["sets-per-session", "weekly-set-volume"],
    summary_takeaway:
      "Resting 2-3 minutes on heavy compounds preserves mechanical tension and volume load.",
    extracted_claims: [
      {
        claim: "2 to 3 minute rest intervals maximize hypertrophy performance.",
        variable_slug: "managing-intra-session-fatigue",
        evidence_context: "Controlled rest interval trials",
      },
    ],
    limitations: ["Short 8-week trial duration"],
    research_anchors: [],
    is_trained_population: true,
    ...overrides,
  };
}

function makeChunk(
  studyId: string,
  chunkIndex: number,
  startSeconds: number,
  text = "Resting two to three minutes between heavy squats preserved rep performance across all four working sets."
): TranscriptChunkMatch {
  return {
    chunk_id: `22222222-2222-4222-8222-22222222220${chunkIndex}`,
    study_id: studyId,
    youtube_video_id: "vid00000001",
    chunk_index: chunkIndex,
    start_seconds: startSeconds,
    end_seconds: startSeconds + 45,
    chunk_text: text,
    hybrid_score: 0.032,
  };
}

describe("matchVideoTranscriptChunks RPC wrapper", () => {
  it("short-circuits immediately when studyIds is an empty array", async () => {
    const mockRpc = vi.fn();
    const fakeSupabase = { rpc: mockRpc } as never;

    const result = await matchVideoTranscriptChunks(fakeSupabase, {
      queryText: "rest intervals",
      queryEmbedding: Array(768).fill(0.02),
      studyIds: [],
    });

    expect(result).toEqual([]);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("clamps matchLimit to 1..12, formats halfvec literal, and filters out unscoped studies", async () => {
    const allowedStudyId = "11111111-1111-4111-8111-111111111111";
    const rogueStudyId = "99999999-9999-4999-8999-999999999999";

    const mockRpc = vi.fn(async () => ({
      data: [
        makeChunk(allowedStudyId, 0, 125, "Rest 2 to 3 minutes on compounds."),
        makeChunk(rogueStudyId, 1, 200, "Unscoped study chunk should be excluded."),
      ],
      error: null,
    }));
    const fakeSupabase = { rpc: mockRpc } as never;

    const embedding = Array(768).fill(0.05);
    const result = await matchVideoTranscriptChunks(fakeSupabase, {
      queryText: "  rest intervals  ",
      queryEmbedding: embedding,
      studyIds: [allowedStudyId],
      hub: "Execution, Selection & Intensity",
      matchLimit: 99,
    });

    expect(mockRpc).toHaveBeenCalledWith("match_video_transcript_chunks", {
      query_text: "rest intervals",
      query_embedding: `[${embedding.join(",")}]`,
      filter_study_ids: [allowedStudyId],
      filter_hub: "Execution, Selection & Intensity",
      filter_channel_id: null,
      filter_trained_only: null,
      match_limit: 12,
    });
    expect(result).toHaveLength(1);
    expect(result[0].study_id).toBe(allowedStudyId);
  });
});

describe("buildAiStudyContext with transcript chunks & attachRelevantTimestamps", () => {
  it("injects bounded [Sx @ MM:SS] chunk excerpts (<= 260 chars) while keeping 1-arg compatibility and <= 1999 tokens", () => {
    const studies = Array.from({ length: 5 }, (_, i) => makeStudy(i));
    const veryLongChunk = "VERBATIM_WORD ".repeat(120);
    const chunks = studies.map((s, idx) =>
      makeChunk(s.id, idx, 125 + idx * 30, veryLongChunk)
    );

    const built = buildAiStudyContext(studies, chunks);

    expect(built.estimatedTokens).toBeLessThanOrEqual(MAX_AI_CONTEXT_TOKENS);
    expect(estimateTokenCount(built.contextText)).toBeLessThan(2000);
    expect(built.contextText).toContain("[S1 @ 2:05]");
    expect(built.contextText).toContain("Transcript Excerpts:");

    // Every individual chunk excerpt line segment must remain <= MAX_CHUNK_EXCERPT_CHARS (260)
    const excerptMatches = built.contextText.match(/\[S\d+ @ \d+:\d{2}\] [^\n|]+/g) ?? [];
    expect(excerptMatches.length).toBeGreaterThan(0);
    for (const excerpt of excerptMatches) {
      expect(excerpt.trim().length).toBeLessThanOrEqual(MAX_CHUNK_EXCERPT_CHARS);
    }

    // 1-arg backward compatibility
    const metadataOnly = buildAiStudyContext(studies);
    expect(metadataOnly.includedStudies).toHaveLength(5);
    expect(metadataOnly.contextText).not.toContain("Transcript Excerpts:");
  });

  it("drops chunk excerpts cleanly when study metadata already crowds the <2,000-token cap", () => {
    const huge = "Detailed strength and hypertrophy commentary. ".repeat(80);
    const studies = Array.from({ length: 5 }, (_, i) =>
      makeStudy(i, {
        title: huge,
        summary_takeaway: huge,
        limitations: [huge, huge],
      })
    );
    const chunks = [makeChunk(studies[0].id, 0, 90, "Chunk excerpt text that must yield to token cap.")];

    const built = buildAiStudyContext(studies, chunks);
    expect(built.estimatedTokens).toBeLessThanOrEqual(MAX_AI_CONTEXT_TOKENS);
  });

  it("attaches sanitized, sorted, deduplicated relevant_timestamps without ever attaching chunk_text", () => {
    const s1 = makeStudy(0, { duration_seconds: 500 });
    const chunks: TranscriptChunkMatch[] = [
      makeChunk(s1.id, 0, 310, "SECRET_RAW_CHUNK_TEXT_1"),
      makeChunk(s1.id, 1, 95, "SECRET_RAW_CHUNK_TEXT_2"),
      makeChunk(s1.id, 2, 95, "DUPLICATE_TIMESTAMP"),
      makeChunk(s1.id, 3, 999, "OUT_OF_RANGE_CLAMPED_TO_500"),
      makeChunk(s1.id, 4, -20, "NEGATIVE_IGNORED"),
    ];

    const [enriched] = attachRelevantTimestamps([s1], chunks);
    expect(enriched.relevant_timestamps).toEqual([95, 310, 500]);
    expect(JSON.stringify(enriched)).not.toContain("SECRET_RAW_CHUNK_TEXT");
    expect(JSON.stringify(enriched)).not.toContain("chunk_text");
  });
});

describe("AiSynthesisPanel renders clickable ?t= jump links from relevant_timestamps", () => {
  it("renders /study/[id]?t= links and anchors outbound YouTube URL to earliest relevant timestamp", () => {
    const study = makeStudy(0, {
      duration_seconds: 900,
      relevant_timestamps: [145, 420],
    });

    const html = renderToStaticMarkup(
      React.createElement(AiSynthesisPanel, {
        query: "rest intervals",
        answerMarkdown: "### Consensus & Bottom Line\n- Rest 2-3 minutes [S1].",
        citations: [study],
        isStreaming: false,
      })
    );

    expect(html).toContain(`href="/study/${study.id}?t=145"`);
    expect(html).toContain(`href="/study/${study.id}?t=420"`);
    expect(html).toContain("2:25");
    expect(html).toContain("7:00");
    expect(html).toContain("https://www.youtube.com/watch?v=vid00000001&amp;t=145s");
  });
});

describe("/api/ai-search end-to-end chunk RAG wiring & zero chunk_text exposure", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.GROQ_API_KEY = "groq-key";
    process.env.GEMINI_API_KEY = "gemini-key";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  it("generates embedding once, scopes chunk RPC strictly to citedStudies, injects chunks into LLM prompt, and strips chunk_text from SSE & cache", async () => {
    const citedStudy = makeStudy(0, { duration_seconds: 800 });
    const secretChunkText = "PRIVATE_RAW_TRANSCRIPT_CHUNK_SHOULD_NEVER_REACH_CLIENT";
    const mockEmbedding = Array(768).fill(0.03);
    const mockGenerateEmbedding = vi.fn(async () => mockEmbedding);
    const mockGetAiCitationStudies = vi.fn(async () => [citedStudy]);
    const mockMatchChunks = vi.fn(async () => [
      makeChunk(citedStudy.id, 0, 185, secretChunkText),
    ]);
    const mockPutCache = vi.fn<
      (client: unknown, params: { citations: AiCitationStudy[] }) => Promise<void>
    >(async () => undefined);

    const quota: AiQuotaStatus = {
      allowed: true,
      isAdmin: false,
      dailyLimit: 10,
      usedToday: 1,
      remainingToday: 9,
      resetsAtUtc: "2026-12-31T00:00:00.000Z",
    };

    vi.doMock("@/lib/supabase/server", () => ({
      createClient: vi.fn(async () => ({
        auth: {
          getUser: vi.fn(async () => ({ data: { user: { id: "user-1" } }, error: null })),
        },
      })),
      createPublicClient: vi.fn(),
      createServiceRoleClient: vi.fn(() => ({ role: "service_role" })),
    }));
    vi.doMock("@/lib/queries/embeddings", () => ({
      GEMINI_EMBEDDING_MODEL: "gemini-embedding-001",
      generateQueryEmbedding: mockGenerateEmbedding,
    }));
    vi.doMock("@/lib/queries/studies", () => ({
      getAiCitationStudies: mockGetAiCitationStudies,
    }));
    vi.doMock("@/lib/queries/chunks", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("../src/lib/queries/chunks")>();
      return {
        ...actual,
        matchVideoTranscriptChunks: mockMatchChunks,
      };
    });
    vi.doMock("@/lib/ai-search/quota-and-cache", () => ({
      getMyAiQuotaStatus: vi.fn(async () => quota),
      checkAndIncrementAiQuota: vi.fn(async () => quota),
      refundAiQuota: vi.fn(async () => quota),
      getCachedAiSynthesisServer: vi.fn(async () => null),
      putCachedAiSynthesis: mockPutCache,
    }));
    vi.doMock("@/lib/ai-search/anon-rate-limit", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("../src/lib/ai-search/anon-rate-limit")>();
      return {
        ...actual,
        recordSanitizedAiTelemetry: vi.fn(async () => undefined),
      };
    });

    let capturedLlmUserPrompt = "";
    const encoder = new TextEncoder();
    globalThis.fetch = vi.fn(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: Array<{ role: string; content: string }>;
      };
      capturedLlmUserPrompt =
        parsed.messages?.find((m) => m.role === "user")?.content ?? "";
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              'data: {"choices":[{"delta":{"content":"### Consensus & Bottom Line\\n- Rest 2-3 min [S1]."}}]}\n\n'
            )
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    });

    const { POST } = await import("../src/app/api/ai-search/route");
    const response = await POST(
      new Request("http://localhost:3000/api/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: "How long should I rest between sets?" }),
      })
    );

    expect(response.status).toBe(200);
    const ssePayload = await response.text();

    // 1. Embedding generated once and passed to both study retrieval and chunk retrieval
    expect(mockGenerateEmbedding).toHaveBeenCalledTimes(1);
    expect(mockGetAiCitationStudies).toHaveBeenCalledWith(
      expect.objectContaining({ q: "How long should I rest between sets?" }),
      5,
      { precomputedEmbedding: mockEmbedding }
    );
    expect(mockMatchChunks).toHaveBeenCalledWith(
      { role: "service_role" },
      expect.objectContaining({
        queryText: "How long should I rest between sets?",
        queryEmbedding: mockEmbedding,
        studyIds: [citedStudy.id],
        matchLimit: 6,
      })
    );

    // 2. Chunk excerpt was injected into internal LLM prompt ONLY
    expect(capturedLlmUserPrompt).toContain(`[S1 @ 3:05] ${secretChunkText}`);

    // 3. SSE payload and cached citations NEVER contain raw chunk_text, and carry relevant_timestamps
    expect(ssePayload).not.toContain(secretChunkText);
    expect(ssePayload).not.toContain("chunk_text");
    expect(ssePayload).toContain('"relevant_timestamps":[185]');

    expect(mockPutCache).toHaveBeenCalledTimes(1);
    const cacheCallArg = mockPutCache.mock.calls[0]?.[1];
    expect(cacheCallArg).toBeDefined();
    expect(cacheCallArg!.citations[0].relevant_timestamps).toEqual([185]);
    expect(JSON.stringify(cacheCallArg!.citations)).not.toContain(secretChunkText);
    expect(JSON.stringify(cacheCallArg!.citations)).not.toContain("chunk_text");
  });

  it("migration enforces strict service_role-only RLS and halfvec(768) hybrid RPC", () => {
    const migrationSql = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/20261231020000_video_transcript_chunks.sql"
      ),
      "utf8"
    );

    expect(migrationSql).toContain("public.halfvec(768) NOT NULL");
    expect(migrationSql).toContain("public.halfvec_cosine_ops");
    expect(migrationSql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migrationSql).toContain(
      "REVOKE ALL ON TABLE public.video_transcript_chunks FROM PUBLIC, anon, authenticated"
    );
    expect(migrationSql).toContain(
      "GRANT ALL PRIVILEGES ON TABLE public.video_transcript_chunks TO service_role"
    );
    expect(migrationSql).toContain("SECURITY DEFINER");
    expect(migrationSql).toContain("SET search_path = public, extensions");
    expect(migrationSql).toContain("GRANT EXECUTE ON FUNCTION public.match_video_transcript_chunks");
    expect(migrationSql).toContain("TO service_role");
    expect(migrationSql).not.toMatch(/CREATE POLICY/i);
  });
});
