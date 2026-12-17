import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateServiceRoleClient,
  mockAssertAdmin,
  mockRevalidatePath,
  mockFetch,
} = vi.hoisted(() => ({
  mockCreateServiceRoleClient: vi.fn(),
  mockAssertAdmin: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockFetch: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: mockCreateServiceRoleClient,
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-guard", () => {
  class AdminAuthError extends Error {
    readonly statusCode: 401 | 403;
    constructor(message: string, statusCode: 401 | 403) {
      super(message);
      this.name = "AdminAuthError";
      this.statusCode = statusCode;
    }
  }
  return {
    AdminAuthError,
    assertAdmin: mockAssertAdmin,
  };
});

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import { ingestManualCreatorVideoUrl } from "@/lib/ingestion/manual-youtube-ingest";
import { submitCreatorVideoUrlAction } from "@/lib/actions/moderation";
import { AdminAuthError } from "@/lib/supabase/admin-guard";

const RAW_TRANSCRIPT_SENTINEL =
  "SECRET_RAW_TRANSCRIPT_SENTINEL_MUST_NEVER_BE_PERSISTED";

function createFakeSupabaseAdmin(options?: {
  existingStudy?: { id: string; title: string } | null;
  reserveAllowed?: boolean;
  usedThisMonth?: number;
  monthlyCap?: number;
}) {
  const insertedStudyPayloads: Array<Record<string, unknown>> = [];
  const insertedAlertPayloads: Array<Record<string, unknown>[]> = [];
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];

  const client = {
    from(table: string) {
      if (table === "studies") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: options?.existingStudy ?? null,
                    error: null,
                  }),
                };
              },
            };
          },
          insert(payload: Record<string, unknown>) {
            insertedStudyPayloads.push(payload);
            return {
              select() {
                return {
                  single: async () => ({
                    data: { id: "study-uuid-manual-1" },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }

      if (table === "curated_channels") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({ data: null, error: null }),
                };
              },
            };
          },
        };
      }

      if (table === "guidelines") {
        return {
          select() {
            return {
              order: async () => ({
                data: [
                  {
                    id: "guideline-uuid-sets",
                    slug: "sets-per-session",
                    hub: "Program Design & Volume",
                    variable_name: "Sets per Session",
                    evidence_grade: "A",
                    practical_prescription: "3-8 hard sets / muscle / session",
                    consensus_summary: "Baseline consensus summary.",
                  },
                ],
                error: null,
              }),
            };
          },
        };
      }

      if (table === "consensus_drift_alerts") {
        return {
          insert: async (rows: Record<string, unknown>[]) => {
            insertedAlertPayloads.push(rows);
            return { error: null };
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: async (fn: string, params: Record<string, unknown>) => {
      rpcCalls.push({ fn, params });
      if (fn === "reserve_supadata_credit") {
        const allowed = options?.reserveAllowed ?? true;
        return {
          data: [
            {
              allowed,
              ledger_id: "ledger-uuid-1",
              used_this_month: options?.usedThisMonth ?? (allowed ? 12 : 95),
              monthly_cap: options?.monthlyCap ?? 95,
              reason: allowed
                ? null
                : "Monthly Supadata native-caption cap (95) reached.",
            },
          ],
          error: null,
        };
      }
      if (fn === "finalize_supadata_credit") {
        return { data: null, error: null };
      }
      throw new Error(`Unexpected RPC: ${fn}`);
    },
  };

  return {
    client,
    insertedStudyPayloads,
    insertedAlertPayloads,
    rpcCalls,
  };
}

describe("ingestManualCreatorVideoUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    process.env.SUPADATA_API_KEY = "test-supadata-key";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.SUPADATA_MONTHLY_CREDIT_CAP = "95";
    delete process.env.DISCORD_WEBHOOK_URL;
  });

  it("short-circuits duplicate videos before reserving Supadata credits", async () => {
    const fakeDb = createFakeSupabaseAdmin({
      existingStudy: { id: "existing-study-1", title: "Already Indexed Video" },
    });
    mockCreateServiceRoleClient.mockReturnValue(fakeDb.client);

    const result = await ingestManualCreatorVideoUrl({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      submittedBy: "admin-user-1",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("DUPLICATE_VIDEO");
      expect(result.studyId).toBe("existing-study-1");
    }
    expect(fakeDb.rpcCalls).toHaveLength(0);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns QUOTA_DEFERRED when monthly native-caption cap is reached", async () => {
    const fakeDb = createFakeSupabaseAdmin({
      reserveAllowed: false,
      usedThisMonth: 95,
      monthlyCap: 95,
    });
    mockCreateServiceRoleClient.mockReturnValue(fakeDb.client);

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: "Optimal Sets Per Session",
          author_name: "Jeff Nippard",
          author_url: "https://www.youtube.com/@JeffNippard",
        }),
        { status: 200 }
      )
    );

    const result = await ingestManualCreatorVideoUrl({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      submittedBy: "admin-user-1",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("QUOTA_DEFERRED");
      expect(result.creditsUsedThisMonth).toBe(95);
    }
    // Only oEmbed was called; Supadata was never called
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain(
      "youtube.com/oembed"
    );
  });

  it("enforces mode=native and returns NO_NATIVE_CAPTIONS without fallback on HTTP 206", async () => {
    const fakeDb = createFakeSupabaseAdmin({
      reserveAllowed: true,
      usedThisMonth: 12,
    });
    mockCreateServiceRoleClient.mockReturnValue(fakeDb.client);

    mockFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: "Uncaptioned Training Video",
            author_name: "Creator Name",
            author_url: "https://www.youtube.com/@CreatorName",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "No native transcript" }), {
          status: 206,
        })
      );

    const result = await ingestManualCreatorVideoUrl({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      submittedBy: "admin-user-1",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("NO_NATIVE_CAPTIONS");
    }

    const supadataCallUrl = String(mockFetch.mock.calls[1]?.[0]);
    expect(supadataCallUrl).toContain("https://api.supadata.ai/v1/transcript");
    expect(supadataCallUrl).toContain("mode=native");
    expect(supadataCallUrl).not.toContain("mode=auto");
    expect(supadataCallUrl).not.toContain("mode=generate");

    const finalizeCall = fakeDb.rpcCalls.find(
      (c) => c.fn === "finalize_supadata_credit"
    );
    expect(finalizeCall?.params.p_status).toBe("skipped_no_captions");
    expect(finalizeCall?.params.p_credits_charged).toBe(0);
    expect(fakeDb.insertedStudyPayloads).toHaveLength(0);
  });

  it("ingests with mode=native and never persists raw transcript text", async () => {
    const fakeDb = createFakeSupabaseAdmin({
      reserveAllowed: true,
      usedThisMonth: 13,
    });
    mockCreateServiceRoleClient.mockReturnValue(fakeDb.client);

    const extractionPayload = {
      primary_hub: "Program Design & Volume",
      summary_takeaway:
        "Per-session hypertrophy plateaus around 6 to 8 hard sets per muscle group.",
      extracted_claims: [
        {
          claim: "Cap per-session volume around 6-8 hard sets per muscle.",
          variable_slug: "sets-per-session",
          evidence_context: "Synthesizes dose-response hypertrophy data.",
        },
      ],
      limitations: ["Most trials lasted 8-12 weeks."],
      matched_guideline_slugs: ["sets-per-session"],
      cites_meta_analysis: true,
      cites_human_rct: true,
      is_trained_population: true,
      referenced_dois_or_pmids: ["10.1007/s40279-024-02000-1"],
      proposed_guideline_diffs: [
        {
          guideline_slug: "sets-per-session",
          drift_type: "update_proposal",
          drift_rationale:
            "Refines upper per-session set threshold based on newer dose-response data.",
          supporting_claims: [
            "Cap per-session volume around 6-8 hard sets per muscle.",
          ],
          proposed_practical_prescription: "3-8 hard sets / muscle / session",
          proposed_consensus_summary: "Updated consensus summary.",
          proposed_evidence_grade: "A",
        },
      ],
    };

    mockFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: "Optimal Sets Per Session",
            author_name: "Jeff Nippard",
            author_url: "https://www.youtube.com/@JeffNippard",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ content: RAW_TRANSCRIPT_SENTINEL }), {
          status: 200,
          headers: { "x-credits-used": "1" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify(extractionPayload) }],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            embedding: { values: new Array(768).fill(0.01) },
          }),
          { status: 200 }
        )
      );

    const result = await ingestManualCreatorVideoUrl({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      submittedBy: "admin-user-1",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.studyId).toBe("study-uuid-manual-1");
      expect(result.diffsQueued).toBe(1);
    }

    const supadataCallUrl = String(mockFetch.mock.calls[1]?.[0]);
    expect(supadataCallUrl).toContain("mode=native");

    expect(fakeDb.insertedStudyPayloads).toHaveLength(1);
    const persistedStudyJson = JSON.stringify(fakeDb.insertedStudyPayloads[0]);
    expect(persistedStudyJson).not.toContain(RAW_TRANSCRIPT_SENTINEL);
    expect(fakeDb.insertedStudyPayloads[0]).not.toHaveProperty("transcript");
    expect(fakeDb.insertedStudyPayloads[0]).not.toHaveProperty(
      "transcript_text"
    );

    const persistedAlertJson = JSON.stringify(fakeDb.insertedAlertPayloads);
    expect(persistedAlertJson).not.toContain(RAW_TRANSCRIPT_SENTINEL);
  });
});

describe("submitCreatorVideoUrlAction RBAC and validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
  });

  it("returns UNAUTHORIZED when assertAdmin rejects with 401", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new AdminAuthError("Authentication required", 401)
    );

    const result = await submitCreatorVideoUrlAction({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("UNAUTHORIZED");
    }
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN when assertAdmin rejects with 403", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new AdminAuthError("Admin role required", 403)
    );

    const result = await submitCreatorVideoUrlAction({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("FORBIDDEN");
    }
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects YouTube Shorts URLs with VALIDATION_ERROR", async () => {
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-user-1" },
    });

    const result = await submitCreatorVideoUrlAction({
      videoUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("VALIDATION_ERROR");
    }
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
  });
});
