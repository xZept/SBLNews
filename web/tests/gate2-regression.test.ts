import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_AI_CONTEXT_TOKENS,
  buildAiStudyContext,
  estimateTokenCount,
} from "../src/lib/ai-search/context-builder";
import type {
  AiCitationStudy,
  AiQuotaStatus,
  TranscriptChunkMatch,
} from "../src/lib/queries/projections";
import {
  exportToGenericCsv,
  exportToHevyCsv,
  exportToStrongCsv,
} from "../src/lib/routine-checkup/exporters";
import {
  MAX_GUEST_ROUTINES,
  clearGuestRoutines,
  readGuestRoutines,
  removeGuestRoutinesByIds,
  saveGuestRoutine,
} from "../src/lib/routine-checkup/guest-routines";
import {
  type ParsedSplitDraft,
  parseRoutinePaste,
} from "../src/lib/routine-checkup/pre-parser";
import { generateDeterministicV2Split } from "../src/lib/routine-checkup/v2-generator";
import { computeVolumeAnalytics } from "../src/lib/routine-checkup/volume-analytics";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockUsePathname = vi.fn(() => "/");
const mockGetFeedStudiesPage = vi.fn();
const mockFetchCuratedChannels = vi.fn();
const mockGetLivingGuidelines = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
  createPublicClient: vi.fn(),
  createServiceRoleClient: vi.fn(() => ({ role: "service_role" })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/lib/queries/studies", () => ({
  getFeedStudiesPage: (...args: unknown[]) => mockGetFeedStudiesPage(...args),
  fetchCuratedChannels: (...args: unknown[]) =>
    mockFetchCuratedChannels(...args),
  getAiCitationStudies: vi.fn(),
}));

vi.mock("@/lib/queries/guidelines", () => ({
  getLivingGuidelines: (...args: unknown[]) => mockGetLivingGuidelines(...args),
}));

vi.mock("@/components/layout/account-profile-provider", () => ({
  useAccountProfile: () => ({
    profile: null,
    email: null,
    loading: false,
    theme: "dark" as const,
    setThemeLocalAndPersist: async () => {},
    refreshAccountProfile: async () => {},
    signOutAndResetTheme: async () => {},
  }),
  useOptionalAccountProfile: () => null,
}));

vi.mock("@/components/layout/display-mode-provider", () => ({
  useDisplayMode: () => ({
    mode: "gym-floor" as const,
    isNerdMode: false,
    setMode: async () => {},
    toggleMode: async () => {},
  }),
}));

import HomePage from "../src/app/page";

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("Gate 2 Regression: 029 Direct-Sets Analytics, v2 Generator, CSV Safety & Overflow Sync", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("attributes 0% indirect/synergist sets for Bench Press, Barbell Row, and Squat", () => {
    const parsed = parseRoutinePaste(
      [
        "Upper/Lower 4 days/week",
        "Day 1 - Upper",
        "Bench Press 4x8 @ 2 RIR",
        "Barbell Row 4x10 @ 2 RIR",
        "Day 2 - Lower",
        "Squat 5x5 @ 2 RIR",
      ].join("\n")
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const analytics = computeVolumeAnalytics(parsed.draft, "intermediate");
    const byMuscle = new Map(
      analytics.muscleBreakdown.map((m) => [m.muscleGroup, m])
    );

    expect(byMuscle.get("Chest")?.weeklyDirectSets).toBe(4);
    expect(byMuscle.get("Back")?.weeklyDirectSets).toBe(4);
    expect(byMuscle.get("Quads")?.weeklyDirectSets).toBe(5);

    // Zero synergist leakage
    expect(byMuscle.get("Triceps")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Shoulders")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Biceps")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Glutes")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Hamstrings")?.weeklyDirectSets).toBe(0);
    expect(analytics.totalWeeklyDirectSets).toBe(13);
  });

  it("scales 1-day template x3 while keeping per-session (>8) vs weekly (>20) junk detection accurate", () => {
    const sevenSetOneDay: ParsedSplitDraft = {
      detectedFormat: "freeform",
      weeklyFrequency: 3,
      days: [
        {
          id: "day-0",
          dayLabel: "Full Body",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Barbell Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 7,
              reps: "8",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
      strippedBoilerplateCount: 0,
    };

    const sevenAnalytics = computeVolumeAnalytics(sevenSetOneDay, "intermediate");
    const chest7 = sevenAnalytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Chest"
    )!;
    expect(chest7.weeklyDirectSets).toBe(21);
    expect(chest7.sessionsPerWeek).toBe(3);
    expect(chest7.maxSetsInSingleSession).toBe(7);
    expect(
      sevenAnalytics.junkVolumeFlags.some((f) => f.scope === "session")
    ).toBe(false);
    expect(
      sevenAnalytics.junkVolumeFlags.some(
        (f) => f.scope === "weekly" && f.sets === 21
      )
    ).toBe(true);

    const nineSetOneDay: ParsedSplitDraft = {
      ...sevenSetOneDay,
      days: [
        {
          id: "day-0",
          dayLabel: "Full Body",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Barbell Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 9,
              reps: "8",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
    };

    const nineAnalytics = computeVolumeAnalytics(nineSetOneDay, "intermediate");
    expect(
      nineAnalytics.junkVolumeFlags.some(
        (f) => f.scope === "session" && f.sets === 9
      )
    ).toBe(true);
    expect(
      nineAnalytics.junkVolumeFlags.some(
        (f) => f.scope === "weekly" && f.sets === 27
      )
    ).toBe(true);

    // v2 generator caps session (9->8) and weekly (24->18 via 6/session * 3)
    const { v2Draft } = generateDeterministicV2Split(
      nineSetOneDay,
      nineAnalytics
    );
    const v2Analytics = computeVolumeAnalytics(v2Draft, "intermediate");
    const chestAfter = v2Analytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Chest"
    )!;
    expect(chestAfter.maxSetsInSingleSession).toBeLessThanOrEqual(8);
    expect(chestAfter.weeklyDirectSets).toBeLessThanOrEqual(20);
    expect(chestAfter.weeklyDirectSets).toBe(18);
  });

  it("quotes commas/quotes and neutralizes (=, +, -, @, tab, CR) formula injection across all CSV exporters", () => {
    const injectionDraft: ParsedSplitDraft = {
      detectedFormat: "freeform",
      weeklyFrequency: 2,
      days: [
        {
          id: "day-0",
          dayLabel: '@Day, "A"',
          exercises: [
            {
              id: "d0-e0",
              exerciseName: '=HYPERLINK("https://evil.test","Bench, Press")',
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 1,
              reps: "+8-10",
              rirRpe: "-2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "\t=cmd|' /C calc'!A0",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 1,
              reps: "\r=1+1",
              rirRpe: "@RPE 8",
            },
          ],
        },
      ],
      strippedBoilerplateCount: 0,
    };

    const hevy = exportToHevyCsv(injectionDraft, "=EvilTitle");
    const strong = exportToStrongCsv(injectionDraft, "+EvilTitle", "2026-12-31");
    const generic = exportToGenericCsv(injectionDraft, "-EvilTitle");
    const crGeneric = exportToGenericCsv(injectionDraft, "\r=EvilTitle");

    for (const csv of [hevy, strong, generic]) {
      expect(csv).toContain("'=HYPERLINK(\"\"https://evil.test\"\",\"\"Bench, Press\"\")");
      expect(csv).toContain("'\t=cmd|' /C calc'!A0");
    }

    expect(hevy).toContain("'=EvilTitle - @Day, \"\"A\"\"");
    expect(hevy).toContain(",'+8-10,");
    expect(hevy).toContain(",'=1+1,");
    expect(strong).toContain("'+EvilTitle - @Day, \"\"A\"\"");
    expect(strong).toContain(",'-2 RIR,");
    expect(strong).toContain(",'@RPE 8,");
    expect(generic).toContain("'-EvilTitle");
    expect(generic).toContain("'@Day, \"\"A\"\"");
    expect(generic).toContain("'+8-10");
    expect(generic).toContain("'-2 RIR");
    expect(generic).toContain("'@RPE 8");
    expect(generic).toContain("\"'\r=1+1\"");
    expect(crGeneric).toContain("'=EvilTitle");
  });

  it("preserves 1 overflow guest routine locally when 8/10 cloud slots exist and 3 guest routines sync", async () => {
    const ls = makeLocalStorageMock();
    vi.stubGlobal("window", {
      localStorage: ls,
      dispatchEvent: vi.fn(),
    });
    clearGuestRoutines();

    const sampleDraft: ParsedSplitDraft = {
      detectedFormat: "freeform",
      weeklyFrequency: 3,
      days: [
        {
          id: "day-0",
          dayLabel: "Full Body",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Squat",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 3,
              reps: "8",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
      strippedBoilerplateCount: 0,
    };

    for (let i = 1; i <= MAX_GUEST_ROUTINES; i++) {
      const saved = saveGuestRoutine({
        title: `Guest Routine ${i}`,
        sourceMode: "paste",
        rawText: `Squat ${i}x8`,
        parsedDraft: sampleDraft,
        v2Draft: null,
        weeklyFrequency: 3,
        experienceLevel: "intermediate",
        lastAudit: null,
      });
      expect(saved.ok).toBe(true);
    }

    const fourth = saveGuestRoutine({
      title: "Guest Routine 4",
      sourceMode: "paste",
      rawText: "Bench 3x8",
      parsedDraft: sampleDraft,
      v2Draft: null,
      weeklyFrequency: 3,
      experienceLevel: "intermediate",
      lastAudit: null,
    });
    expect(fourth.ok).toBe(false);

    const guestStored = readGuestRoutines();
    expect(guestStored).toHaveLength(3);

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-overflow-test" } },
      error: null,
    });

    const existingEight = Array.from({ length: 8 }, (_, idx) => ({
      id: `cloud-${idx + 1}`,
      title: `Cloud Routine ${idx + 1}`,
      source_mode: "paste",
      raw_text: `Bench ${idx + 1}x8`,
    }));

    let insertSeq = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === "user_routines") {
        return {
          select: vi.fn((cols: string) => {
            if (cols.includes("raw_text") && !cols.includes("parsed_draft")) {
              return {
                eq: vi.fn(() => ({
                  limit: vi.fn(async () => ({
                    data: existingEight,
                    error: null,
                  })),
                })),
              };
            }
            return {
              eq: vi.fn(() => ({
                order: vi.fn(() => ({
                  order: vi.fn(() => ({
                    limit: vi.fn(async () => ({ data: [], error: null })),
                  })),
                })),
              })),
            };
          }),
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => ({
                data: { id: `new-cloud-${++insertSeq}` },
                error: null,
              })),
            })),
          })),
        };
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            in: vi.fn(() => ({
              order: vi.fn(() => ({
                limit: vi.fn(async () => ({ data: [], error: null })),
              })),
            })),
          })),
        })),
        insert: vi.fn(async () => ({ error: null })),
      };
    });

    const { syncGuestRoutinesAction } = await import(
      "../src/lib/actions/routines"
    );
    const syncRes = await syncGuestRoutinesAction({
      routines: guestStored.map((r) => ({
        id: r.id,
        title: r.title,
        sourceMode: r.sourceMode,
        rawText: r.rawText,
        parsedDraft: r.parsedDraft,
        v2Draft: r.v2Draft,
        weeklyFrequency: r.weeklyFrequency,
        experienceLevel: r.experienceLevel,
        lastAudit: null,
      })),
    });

    expect(syncRes.ok).toBe(true);
    if (!syncRes.ok) return;

    expect(syncRes.importedIds).toHaveLength(2);
    expect(syncRes.skippedDuplicateIds).toHaveLength(0);
    expect(syncRes.overflowIds).toHaveLength(1);

    const remainingLocal = removeGuestRoutinesByIds([
      ...syncRes.importedIds,
      ...syncRes.skippedDuplicateIds,
    ]);
    expect(remainingLocal).toHaveLength(1);
    expect(remainingLocal[0].id).toBe(syncRes.overflowIds[0]);
  });
});

describe("Gate 2 Regression: 031 Token Budget & Zero chunk_text/chunk_id Exposure", () => {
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

  it("caps buildAiStudyContext strictly <= 1999 tokens across 5 huge studies + 6 3,000-char chunks", () => {
    const hugeText = "HYPERTROPHY_VOLUME_SIGNAL ".repeat(140); // > 3,000 chars
    const studies: AiCitationStudy[] = Array.from({ length: 5 }, (_, idx) => {
      const labels = ["S1", "S2", "S3", "S4", "S5"] as const;
      return {
        citation_label: labels[idx]!,
        id: `11111111-1111-4111-8111-11111111111${idx + 1}`,
        youtube_video_id: `vid0000000${idx + 1}`,
        creator_name: "Very Long Creator Channel Display Name ".repeat(4),
        title: hugeText,
        publication_year: 2026,
        published_at: "2026-10-01T00:00:00.000Z",
        primary_url: `https://www.youtube.com/watch?v=vid0000000${idx + 1}`,
        duration_seconds: 1200,
        primary_hub: "Program Design & Volume",
        matched_guideline_slugs: ["weekly-set-volume"],
        summary_takeaway: hugeText,
        extracted_claims: [
          {
            claim: hugeText,
            variable_slug: "weekly-set-volume",
            evidence_context: hugeText,
            start_seconds: 120,
          },
          {
            claim: hugeText,
            variable_slug: "sets-per-session",
            evidence_context: hugeText,
            start_seconds: 240,
          },
          {
            claim: hugeText,
            variable_slug: "training-frequency",
            evidence_context: hugeText,
            start_seconds: 360,
          },
        ],
        limitations: [hugeText, hugeText, hugeText],
        research_anchors: [
          {
            label: hugeText,
            url: "https://pubmed.ncbi.nlm.nih.gov/12345678/",
            doi: "10.1000/test",
            pubmed_id: "12345678",
          },
        ],
        is_trained_population: true,
      };
    });

    const sixLargeChunks: TranscriptChunkMatch[] = Array.from(
      { length: 6 },
      (_, idx) => ({
        chunk_id: `22222222-2222-4222-8222-22222222220${idx}`,
        study_id: studies[idx % 5]!.id,
        youtube_video_id: studies[idx % 5]!.youtube_video_id,
        chunk_index: idx,
        start_seconds: 60 + idx * 60,
        end_seconds: 110 + idx * 60,
        chunk_text: "X".repeat(3000),
        hybrid_score: 0.03,
      })
    );

    const built = buildAiStudyContext(studies, sixLargeChunks);
    expect(built.estimatedTokens).toBeLessThanOrEqual(MAX_AI_CONTEXT_TOKENS);
    expect(estimateTokenCount(built.contextText)).toBeLessThanOrEqual(1999);
    expect(built.includedStudies.length).toBeGreaterThanOrEqual(3);
  });

  it("excludes chunk_text, chunk_id, and raw segments from both /api/ai-search cached JSON and SSE payloads", async () => {
    const citedStudy: AiCitationStudy = {
      citation_label: "S1",
      id: "11111111-1111-4111-8111-111111111111",
      youtube_video_id: "vid00000001",
      creator_name: "Jeff Nippard",
      title: "Rest Intervals Evidence",
      publication_year: 2026,
      published_at: "2026-10-01T00:00:00.000Z",
      primary_url: "https://www.youtube.com/watch?v=vid00000001",
      duration_seconds: 600,
      primary_hub: "Execution, Selection & Intensity",
      matched_guideline_slugs: ["managing-intra-session-fatigue"],
      summary_takeaway: "2-3 minutes rest preserves rep performance.",
      extracted_claims: [],
      limitations: [],
      research_anchors: [],
      is_trained_population: true,
    };
    const secretChunkText = "PRIVATE_TRANSCRIPT_RAW_SEGMENT_TEXT_999";
    const secretChunkId = "99999999-9999-4999-8999-999999999999";
    const quota: AiQuotaStatus = {
      allowed: true,
      isAdmin: false,
      dailyLimit: 10,
      usedToday: 1,
      remainingToday: 9,
      resetsAtUtc: "2026-12-31T00:00:00.000Z",
    };

    let storedCacheCitations: AiCitationStudy[] = [];
    let storedCacheAnswer = "";

    vi.doMock("@/lib/supabase/server", () => ({
      createClient: vi.fn(async () => ({
        auth: {
          getUser: vi.fn(async () => ({
            data: { user: { id: "user-privacy-1" } },
            error: null,
          })),
        },
      })),
      createPublicClient: vi.fn(),
      createServiceRoleClient: vi.fn(() => ({ role: "service_role" })),
    }));
    vi.doMock("@/lib/queries/embeddings", () => ({
      GEMINI_EMBEDDING_MODEL: "gemini-embedding-001",
      generateQueryEmbedding: vi.fn(async () => Array(768).fill(0.01)),
    }));
    vi.doMock("@/lib/queries/studies", () => ({
      getAiCitationStudies: vi.fn(async () => [citedStudy]),
    }));
    vi.doMock("@/lib/queries/chunks", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("../src/lib/queries/chunks")>();
      return {
        ...actual,
        matchVideoTranscriptChunks: vi.fn(async () => [
          {
            chunk_id: secretChunkId,
            study_id: citedStudy.id,
            youtube_video_id: citedStudy.youtube_video_id,
            chunk_index: 0,
            start_seconds: 120,
            end_seconds: 165,
            chunk_text: secretChunkText,
            hybrid_score: 0.032,
          },
        ]),
      };
    });
    vi.doMock("@/lib/ai-search/quota-and-cache", () => ({
      getMyAiQuotaStatus: vi.fn(async () => quota),
      checkAndIncrementAiQuota: vi.fn(async () => quota),
      refundAiQuota: vi.fn(async () => quota),
      getCachedAiSynthesisServer: vi.fn(async () =>
        storedCacheAnswer
          ? {
              cacheKey: "k1",
              normalizedQuery: "rest intervals",
              filterSignature: "none",
              answerMarkdown: storedCacheAnswer,
              citations: storedCacheCitations,
              tierUsed: "groq",
              createdAt: "2026-12-31T00:00:00.000Z",
              expiresAt: "2027-01-07T00:00:00.000Z",
            }
          : null
      ),
      putCachedAiSynthesis: vi.fn(
        async (
          _client: unknown,
          params: { answerMarkdown: string; citations: AiCitationStudy[] }
        ) => {
          storedCacheAnswer = params.answerMarkdown;
          storedCacheCitations = params.citations;
        }
      ),
    }));
    vi.doMock("@/lib/ai-search/anon-rate-limit", async (importOriginal) => {
      const actual =
        await importOriginal<
          typeof import("../src/lib/ai-search/anon-rate-limit")
        >();
      return {
        ...actual,
        recordSanitizedAiTelemetry: vi.fn(async () => undefined),
      };
    });

    const encoder = new TextEncoder();
    globalThis.fetch = vi.fn(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              'data: {"choices":[{"delta":{"content":"### Consensus & Bottom Line\\n- Rest 2-3 minutes [S1]."}}]}\n\n'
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

    // 1. Streaming SSE response
    const sseRes = await POST(
      new Request("http://localhost:3000/api/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: "rest intervals" }),
      })
    );
    expect(sseRes.status).toBe(200);
    const sseText = await sseRes.text();
    expect(sseText).toContain('"relevant_timestamps":[120]');
    expect(sseText).not.toContain(secretChunkText);
    expect(sseText).not.toContain(secretChunkId);
    expect(sseText).not.toContain("chunk_text");
    expect(sseText).not.toContain("chunk_id");
    expect(sseText).not.toContain("segments");

    // 2. Cached JSON response
    const cachedRes = await POST(
      new Request("http://localhost:3000/api/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: "rest intervals" }),
      })
    );
    expect(cachedRes.status).toBe(200);
    const cachedJsonText = await cachedRes.text();
    expect(cachedJsonText).toContain('"mode":"cached"');
    expect(cachedJsonText).toContain('"relevant_timestamps":[120]');
    expect(cachedJsonText).not.toContain(secretChunkText);
    expect(cachedJsonText).not.toContain(secretChunkId);
    expect(cachedJsonText).not.toContain("chunk_text");
    expect(cachedJsonText).not.toContain("chunk_id");
    expect(cachedJsonText).not.toContain("segments");
  });
});

describe("Gate 2 Regression: 030 Home Pivot & ISR Static Guarantees", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("enforces static ISR guarantees on / and /feed and renders RoutineCheckupClient before feed preview with exactly one <h1>", async () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    for (const rel of ["app/page.tsx", "app/feed/page.tsx"]) {
      const src = fs.readFileSync(path.join(srcRoot, rel), "utf8");
      expect(src).toContain("export const revalidate = 3600;");
      expect(src).not.toContain("next/headers");
      expect(src).not.toMatch(/\bcookies\s*\(/);
      expect(src).not.toMatch(/\bheaders\s*\(/);
      expect(src).not.toContain("searchParams");
    }

    mockGetFeedStudiesPage.mockResolvedValueOnce({
      items: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
    });
    mockFetchCuratedChannels.mockResolvedValueOnce([]);
    mockGetLivingGuidelines.mockResolvedValueOnce([]);

    const html = renderToStaticMarkup(await HomePage());
    const h1Tags = html.match(/<h1\b[^>]*>/g) ?? [];
    expect(h1Tags).toHaveLength(1);
    expect(html.indexOf("ROUTINE CHECKUP • INPUT DECK")).toBeGreaterThan(-1);
    expect(html.indexOf("LATEST CREATOR BREAKDOWNS")).toBeGreaterThan(
      html.indexOf("ROUTINE CHECKUP • INPUT DECK")
    );
  });
});
