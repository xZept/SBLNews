import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAssertAdmin, mockRevalidatePath, MockAdminAuthError } = vi.hoisted(
  () => {
    class HoistedAdminAuthError extends Error {
      readonly statusCode: 401 | 403;
      constructor(message: string, statusCode: 401 | 403) {
        super(message);
        this.name = "AdminAuthError";
        this.statusCode = statusCode;
      }
    }
    return {
      mockAssertAdmin: vi.fn(),
      mockRevalidatePath: vi.fn(),
      MockAdminAuthError: HoistedAdminAuthError,
    };
  }
);

vi.mock("@/lib/supabase/admin-guard", () => ({
  AdminAuthError: MockAdminAuthError,
  assertAdmin: mockAssertAdmin,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import {
  createGuidelineVariableAction,
  deleteGuidelineVariableAction,
  updateGuidelineVariableAction,
} from "../src/lib/actions/moderation";
import {
  CreateGuidelineVariableSchema,
  DeleteGuidelineVariableSchema,
  ModerateStudySchema,
  ResolveConsensusDriftSchema,
  SubmitCreatorVideoUrlSchema,
  UpdateGuidelineVariableSchema,
  mergePrimaryAnchorStudy,
  slugifyGuidelineVariableName,
} from "../src/lib/validations/moderation";
import {
  CreateCommentSchema,
  ToggleVoteSchema,
} from "../src/lib/validations/mutations";
import {
  FeedFilterSchema,
  FeedSortEnum,
  FeedTimeRangeEnum,
  HybridSearchSchema,
  parseFeedUrlParams,
} from "../src/lib/validations/search";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("FeedSortEnum", () => {
  it.each(["relevance", "hot", "top", "new", "comments"])(
    "accepts valid sort value %s",
    (value) => {
      expect(FeedSortEnum.safeParse(value).success).toBe(true);
    }
  );

  it.each(["daily", "bogus", "", "trending"])(
    "rejects invalid sort value %s",
    (value) => {
      expect(FeedSortEnum.safeParse(value).success).toBe(false);
    }
  );
});

describe("FeedTimeRangeEnum", () => {
  it.each(["hour", "day", "week", "month", "year", "all"])(
    "accepts valid timeRange value %s",
    (value) => {
      expect(FeedTimeRangeEnum.safeParse(value).success).toBe(true);
    }
  );

  it.each(["century", "daily", "", "invalid"])(
    "rejects invalid timeRange value %s",
    (value) => {
      expect(FeedTimeRangeEnum.safeParse(value).success).toBe(false);
    }
  );
});

describe("FeedFilterSchema", () => {
  it("applies default sort and timeRange and strips deprecated tab key", () => {
    const parsed = FeedFilterSchema.parse({ tab: "daily" });
    expect(parsed.sort).toBe("new");
    expect(parsed.timeRange).toBe("all");
    expect(parsed).not.toHaveProperty("tab");
  });

  it("accepts valid sort and timeRange values", () => {
    const parsed = FeedFilterSchema.parse({
      sort: "hot",
      timeRange: "week",
    });
    expect(parsed.sort).toBe("hot");
    expect(parsed.timeRange).toBe("week");
  });
});

describe("parseFeedUrlParams", () => {
  it("returns defaults for empty string", () => {
    expect(parseFeedUrlParams("")).toEqual({ sort: "new", timeRange: "all" });
  });

  it("parses valid deep link with leading question mark", () => {
    expect(parseFeedUrlParams("?sort=hot&t=week")).toEqual({
      sort: "hot",
      timeRange: "week",
    });
  });

  it("parses valid deep link without leading question mark", () => {
    expect(parseFeedUrlParams("sort=comments&t=month")).toEqual({
      sort: "comments",
      timeRange: "month",
    });
  });

  it("ignores legacy deprecated tab param", () => {
    expect(parseFeedUrlParams("?tab=daily")).toEqual({
      sort: "new",
      timeRange: "all",
    });
  });

  it("falls back to defaults for invalid and unrelated params", () => {
    expect(
      parseFeedUrlParams("?tab=daily&sort=bogus&t=century&trainedOnly=true")
    ).toEqual({ sort: "new", timeRange: "all" });
  });

  it("preserves valid param when paired with invalid param", () => {
    expect(parseFeedUrlParams("?sort=top&t=invalid")).toEqual({
      sort: "top",
      timeRange: "all",
    });
  });
});

describe("HybridSearchSchema", () => {
  it("applies defaults and strips empty form strings", () => {
    const parsed = HybridSearchSchema.parse({
      q: "  lengthened partials  ",
      hub: "",
      guidelineSlug: "",
      channelId: "",
      researchAnchoredOnly: "",
      trainedOnly: "",
    });
    expect(parsed.q).toBe("lengthened partials");
    expect(parsed.hub).toBeUndefined();
    expect(parsed.guidelineSlug).toBeUndefined();
    expect(parsed.channelId).toBeUndefined();
    expect(parsed.researchAnchoredOnly).toBeUndefined();
    expect(parsed.trainedOnly).toBeUndefined();
    expect(parsed.limit).toBe(48);
    expect(parsed.page).toBe(1);
  });

  it("coerces and clamps invalid or out-of-bounds page values gracefully", () => {
    expect(HybridSearchSchema.parse({ page: "0" }).page).toBe(1);
    expect(HybridSearchSchema.parse({ page: "-3" }).page).toBe(1);
    expect(HybridSearchSchema.parse({ page: "abc" }).page).toBe(1);
    expect(HybridSearchSchema.parse({ page: "2" }).page).toBe(2);
    expect(HybridSearchSchema.parse({ page: "999" }).page).toBe(999);
  });

  it("accepts queries up to 300 characters and rejects queries exceeding 300 characters", () => {
    expect(HybridSearchSchema.safeParse({ q: "a".repeat(300) }).success).toBe(
      true
    );
    expect(HybridSearchSchema.safeParse({ q: "a".repeat(301) }).success).toBe(
      false
    );
  });

  it("enforces hub enum, boolean filters, and limit (1-50) bounds", () => {
    expect(HybridSearchSchema.safeParse({ hub: "Invalid Hub" }).success).toBe(
      false
    );
    expect(HybridSearchSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(HybridSearchSchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(
      HybridSearchSchema.safeParse({
        q: "volume",
        hub: "Program Design & Volume",
        guidelineSlug: "sets-per-session",
        channelId: "UC68TLK0mAEzUyHx5x5k-S1Q",
        researchAnchoredOnly: "true",
        trainedOnly: "true",
        limit: "10",
      }).success
    ).toBe(true);
  });
});

describe("Moderation schemas", () => {
  it("validates ModerateStudySchema", () => {
    expect(
      ModerateStudySchema.safeParse({
        studyId: VALID_UUID,
        decision: "published",
      }).success
    ).toBe(true);
    expect(
      ModerateStudySchema.safeParse({
        studyId: "not-a-uuid",
        decision: "published",
      }).success
    ).toBe(false);
  });

  it("requires summary and grade when approving Consensus Drift", () => {
    const missingFields = ResolveConsensusDriftSchema.safeParse({
      alertId: VALID_UUID,
      decision: "approved",
      reviewerNotes: "Updated after 2026 meta-analysis.",
    });
    expect(missingFields.success).toBe(false);

    const validApproval = ResolveConsensusDriftSchema.safeParse({
      alertId: VALID_UUID,
      decision: "approved",
      reviewerNotes: "Updated after 2026 meta-analysis.",
      updatedEvidenceGrade: "A",
      updatedConsensusSummary:
        "10-20 hard sets per muscle group per week maximizes hypertrophy.",
    });
    expect(validApproval.success).toBe(true);

    const validDismissal = ResolveConsensusDriftSchema.safeParse({
      alertId: VALID_UUID,
      decision: "dismissed",
      reviewerNotes: "Duplicate scope of existing anchor meta-analysis.",
    });
    expect(validDismissal.success).toBe(true);
  });

  it("validates SubmitCreatorVideoUrlSchema for watch, youtu.be, live URLs, rejects /shorts/, and validates optional researchAnchorUrls", () => {
    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }).success
    ).toBe(true);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://youtu.be/dQw4w9WgXcQ",
      }).success
    ).toBe(true);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/live/dQw4w9WgXcQ",
      }).success
    ).toBe(true);

    const shortsResult = SubmitCreatorVideoUrlSchema.safeParse({
      videoUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    });
    expect(shortsResult.success).toBe(false);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://vimeo.com/12345678901",
      }).success
    ).toBe(false);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/watch?v=short",
      }).success
    ).toBe(false);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        researchAnchorUrls: [
          "https://doi.org/10.1007/s40279-023-01888-z",
          "https://pubmed.ncbi.nlm.nih.gov/37432550/",
          "",
        ],
      }).success
    ).toBe(true);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        researchAnchorUrls: ["https://example.com/not-a-doi"],
      }).success
    ).toBe(false);

    expect(
      SubmitCreatorVideoUrlSchema.safeParse({
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        researchAnchorUrls: [
          "https://doi.org/10.1000/1",
          "https://doi.org/10.1000/2",
          "https://doi.org/10.1000/3",
          "https://doi.org/10.1000/4",
          "https://doi.org/10.1000/5",
          "https://doi.org/10.1000/6",
        ],
      }).success
    ).toBe(false);
  });
});

describe("Mutation schemas", () => {
  it("rejects empty or oversized comments and invalid UUIDs", () => {
    expect(
      ToggleVoteSchema.safeParse({ studyId: "invalid-uuid" }).success
    ).toBe(false);
    expect(
      CreateCommentSchema.safeParse({ studyId: VALID_UUID, body: "   " })
        .success
    ).toBe(false);
    expect(
      CreateCommentSchema.safeParse({
        studyId: VALID_UUID,
        body: "x".repeat(4001),
      }).success
    ).toBe(false);
  });
});

describe("slugifyGuidelineVariableName", () => {
  it("normalizes mixed case, spaces, punctuation, and extra hyphens", () => {
    expect(slugifyGuidelineVariableName("Range of Motion (Full)")).toBe(
      "range-of-motion-full"
    );
    expect(slugifyGuidelineVariableName("  --Weekly  Volume-- ")).toBe(
      "weekly-volume"
    );
  });

  it("truncates cleanly at 64 chars without a trailing hyphen", () => {
    const boundaryWithHyphen = `${"a".repeat(63)}-bbbb`;
    const slugWithBoundaryHyphen =
      slugifyGuidelineVariableName(boundaryWithHyphen);
    expect(slugWithBoundaryHyphen).toBe("a".repeat(63));
    expect(slugWithBoundaryHyphen.length).toBeLessThanOrEqual(64);
    expect(slugWithBoundaryHyphen.endsWith("-")).toBe(false);

    const longAlnum = "a".repeat(70);
    const truncatedAlnum = slugifyGuidelineVariableName(longAlnum);
    expect(truncatedAlnum).toBe("a".repeat(64));
    expect(truncatedAlnum).toHaveLength(64);
  });

  it("returns empty string for empty, symbol-only, or 1-char inputs", () => {
    expect(slugifyGuidelineVariableName("")).toBe("");
    expect(slugifyGuidelineVariableName("---")).toBe("");
    expect(slugifyGuidelineVariableName("a")).toBe("");
    expect(slugifyGuidelineVariableName("!")).toBe("");
  });
});

describe("CreateGuidelineVariableSchema", () => {
  const validBaseInput = {
    variableName: "Lengthened Partials",
    hub: "Program Design & Volume" as const,
    evidenceGrade: "B" as const,
    practicalPrescription: "Bias exercises that challenge the stretched position.",
    consensusSummary:
      "Recent RCTs suggest lengthened partials match or exceed full ROM for hypertrophy.",
  };

  it("accepts valid input with and without optional anchorStudyId and initialChangelogNote", () => {
    expect(CreateGuidelineVariableSchema.safeParse(validBaseInput).success).toBe(
      true
    );

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        anchorStudyId: VALID_UUID,
        initialChangelogNote: "Seeded from 2025 Wolf et al. meta-analysis.",
      }).success
    ).toBe(true);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        anchorStudyId: "",
        initialChangelogNote: "",
      }).success
    ).toBe(true);
  });

  it("rejects invalid hub, evidenceGrade, out-of-bounds strings, invalid UUID, and 1-2 char changelog note", () => {
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        hub: "Cardio",
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        evidenceGrade: "E",
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        variableName: "ab",
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        variableName: "a".repeat(81),
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        variableName: "!@#",
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        practicalPrescription: "ab",
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        practicalPrescription: "a".repeat(501),
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        consensusSummary: "Too short",
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        consensusSummary: "a".repeat(2001),
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        anchorStudyId: "not-a-uuid",
      }).success
    ).toBe(false);

    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        initialChangelogNote: "a",
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        initialChangelogNote: "ab",
      }).success
    ).toBe(false);
    expect(
      CreateGuidelineVariableSchema.safeParse({
        ...validBaseInput,
        initialChangelogNote: "a".repeat(501),
      }).success
    ).toBe(false);
  });
});

describe("createGuidelineVariableAction", () => {
  const validInput = {
    variableName: "Range of Motion (Full)",
    hub: "Program Design & Volume" as const,
    evidenceGrade: "A" as const,
    practicalPrescription: "Train through a full range of motion on most lifts.",
    consensusSummary:
      "Consistent meta-analytic evidence supports full or lengthened-biased ROM for hypertrophy.",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects UNAUTHORIZED from assertAdmin without touching DB", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Authentication required", 401)
    );

    const result = await createGuidelineVariableAction(validInput);

    expect(result).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
      message: "Authentication required",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("rejects FORBIDDEN from assertAdmin without touching DB", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Administrator role required", 403)
    );

    const result = await createGuidelineVariableAction(validInput);

    expect(result).toEqual({
      ok: false,
      error: "FORBIDDEN",
      message: "Administrator role required",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("rejects duplicate slug with VALIDATION_ERROR", async () => {
    const mockMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: "existing-guideline-id" }, error: null });
    const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
    const mockSelect = vi.fn(() => ({ eq: mockEq }));
    const mockFrom = vi.fn(() => ({ select: mockSelect }));

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: { from: mockFrom },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await createGuidelineVariableAction(validInput);

    expect(result).toEqual({
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        "A guideline variable with identifier 'range-of-motion-full' already exists.",
    });
    expect(mockFrom).toHaveBeenCalledWith("guidelines");
    expect(mockEq).toHaveBeenCalledWith("slug", "range-of-motion-full");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("succeeds for valid admin input, computes display_order MAX + 1, inserts with initial changelog, and revalidates paths", async () => {
    const insertedPayloads: Record<string, unknown>[] = [];
    const mockInsert = vi.fn(async (payload: Record<string, unknown>) => {
      insertedPayloads.push(payload);
      return { error: null };
    });

    const guidelinesSlugMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: null });
    const guidelinesSlugEq = vi.fn(() => ({
      maybeSingle: guidelinesSlugMaybeSingle,
    }));

    const guidelinesMaxMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: { display_order: 7 }, error: null });
    const guidelinesMaxLimit = vi.fn(() => ({
      maybeSingle: guidelinesMaxMaybeSingle,
    }));
    const guidelinesMaxOrder = vi.fn(() => ({ limit: guidelinesMaxLimit }));

    const guidelinesSelect = vi.fn((columns: string) => {
      if (columns === "id") {
        return { eq: guidelinesSlugEq };
      }
      if (columns === "display_order") {
        return { order: guidelinesMaxOrder };
      }
      throw new Error(`Unexpected select columns: ${columns}`);
    });

    const studyMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: VALID_UUID }, error: null });
    const studyStatusEq = vi.fn(() => ({ maybeSingle: studyMaybeSingle }));
    const studyIdEq = vi.fn(() => ({ eq: studyStatusEq }));
    const studiesSelect = vi.fn(() => ({ eq: studyIdEq }));

    const mockFrom = vi.fn((table: string) => {
      if (table === "guidelines") {
        return {
          select: guidelinesSelect,
          insert: mockInsert,
        };
      }
      if (table === "studies") {
        return {
          select: studiesSelect,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: { from: mockFrom },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await createGuidelineVariableAction({
      ...validInput,
      anchorStudyId: VALID_UUID,
      initialChangelogNote: "Initial consensus seeded from anchor study.",
    });

    expect(result).toEqual({
      ok: true,
      message: "Indexed variable published to Living Evidence Matrix.",
      slug: "range-of-motion-full",
    });

    expect(mockInsert).toHaveBeenCalledTimes(1);
    const inserted = insertedPayloads[0];
    expect(inserted).toMatchObject({
      slug: "range-of-motion-full",
      hub: "Program Design & Volume",
      variable_name: "Range of Motion (Full)",
      display_order: 8,
      evidence_grade: "A",
      practical_prescription: validInput.practicalPrescription,
      consensus_summary: validInput.consensusSummary,
      anchor_study_ids: [VALID_UUID],
    });
    expect(Array.isArray(inserted.changelog)).toBe(true);
    expect(inserted.changelog).toHaveLength(1);
    expect(
      (inserted.changelog as Array<{ summary: string; study_id: string | null; updated_at: string }>)[0]
    ).toMatchObject({
      summary: "Initial consensus seeded from anchor study.",
      study_id: VALID_UUID,
    });

    expect(mockRevalidatePath).toHaveBeenCalledTimes(2);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/guidelines");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
  });
});

describe("mergePrimaryAnchorStudy", () => {
  const STUDY_A = "11111111-1111-4111-8111-111111111111";
  const STUDY_B = "22222222-2222-4222-8222-222222222222";
  const STUDY_C = "33333333-3333-4333-8333-333333333333";

  it("replaces the primary slot while preserving additional Consensus Drift anchors", () => {
    expect(mergePrimaryAnchorStudy([STUDY_A, STUDY_B], STUDY_C)).toEqual([
      STUDY_C,
      STUDY_B,
    ]);
  });

  it("clears the primary slot when nextPrimaryId is empty and preserves additional anchors", () => {
    expect(mergePrimaryAnchorStudy([STUDY_A, STUDY_B, STUDY_C], "")).toEqual([
      STUDY_B,
      STUDY_C,
    ]);
    expect(mergePrimaryAnchorStudy([STUDY_A], "   ")).toEqual([]);
  });

  it("deduplicates when nextPrimaryId already exists in additional anchors", () => {
    expect(mergePrimaryAnchorStudy([STUDY_A, STUDY_B, STUDY_C], STUDY_B)).toEqual([
      STUDY_B,
      STUDY_C,
    ]);
  });

  it("handles an empty existing anchor array", () => {
    expect(mergePrimaryAnchorStudy([], STUDY_A)).toEqual([STUDY_A]);
    expect(mergePrimaryAnchorStudy([], "")).toEqual([]);
  });
});

describe("UpdateGuidelineVariableSchema", () => {
  const validUpdateInput = {
    guidelineId: VALID_UUID,
    variableName: "Lengthened Partials",
    hub: "Program Design & Volume" as const,
    evidenceGrade: "B" as const,
    practicalPrescription: "Bias exercises that challenge the stretched position.",
    consensusSummary:
      "Recent RCTs suggest lengthened partials match or exceed full ROM for hypertrophy.",
  };

  it("accepts valid input with and without optional anchorStudyId and changelogNote", () => {
    expect(UpdateGuidelineVariableSchema.safeParse(validUpdateInput).success).toBe(
      true
    );

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        anchorStudyId: VALID_UUID,
        changelogNote: "Updated after 2026 Wolf et al. meta-analysis.",
      }).success
    ).toBe(true);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        anchorStudyId: "",
        changelogNote: "",
      }).success
    ).toBe(true);
  });

  it("rejects invalid guidelineId, bounds, hub, evidenceGrade, anchorStudyId, and 1-2 char changelogNote", () => {
    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        guidelineId: "not-a-uuid",
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        variableName: "ab",
      }).success
    ).toBe(false);
    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        variableName: "a".repeat(81),
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        hub: "Cardio",
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        evidenceGrade: "E",
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        practicalPrescription: "ab",
      }).success
    ).toBe(false);
    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        practicalPrescription: "a".repeat(501),
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        consensusSummary: "Too short",
      }).success
    ).toBe(false);
    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        consensusSummary: "a".repeat(2001),
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        anchorStudyId: "bad-uuid",
      }).success
    ).toBe(false);

    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        changelogNote: "ab",
      }).success
    ).toBe(false);
    expect(
      UpdateGuidelineVariableSchema.safeParse({
        ...validUpdateInput,
        changelogNote: "a".repeat(501),
      }).success
    ).toBe(false);
  });
});

describe("DeleteGuidelineVariableSchema", () => {
  it("accepts a valid UUID and rejects invalid UUIDs", () => {
    expect(
      DeleteGuidelineVariableSchema.safeParse({ guidelineId: VALID_UUID }).success
    ).toBe(true);
    expect(
      DeleteGuidelineVariableSchema.safeParse({ guidelineId: "not-a-uuid" }).success
    ).toBe(false);
  });
});

describe("updateGuidelineVariableAction", () => {
  const STUDY_OLD = "22222222-2222-4222-8222-222222222222";
  const STUDY_DRIFT = "33333333-3333-4333-8333-333333333333";
  const STUDY_NEW = "44444444-4444-4444-8444-444444444444";

  const validUpdate = {
    guidelineId: VALID_UUID,
    variableName: "Weekly Set Volume (Updated)",
    hub: "Program Design & Volume" as const,
    evidenceGrade: "A" as const,
    practicalPrescription: "Perform 12-20 hard sets per muscle group per week.",
    consensusSummary:
      "Updated meta-analytic consensus confirms 12-20 sets maximizes hypertrophy.",
    anchorStudyId: STUDY_NEW,
    changelogNote: "Refined volume range based on 2026 RCT.",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects UNAUTHORIZED from assertAdmin", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Authentication required", 401)
    );

    const result = await updateGuidelineVariableAction(validUpdate);

    expect(result).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
      message: "Authentication required",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("rejects unpublished or missing anchorStudyId with VALIDATION_ERROR", async () => {
    const guidelinesMaybeSingle = vi.fn().mockResolvedValueOnce({
      data: {
        id: VALID_UUID,
        slug: "weekly-set-volume",
        anchor_study_ids: [STUDY_OLD, STUDY_DRIFT],
        changelog: [],
      },
      error: null,
    });
    const guidelinesEq = vi.fn(() => ({ maybeSingle: guidelinesMaybeSingle }));
    const guidelinesSelect = vi.fn(() => ({ eq: guidelinesEq }));

    const studyMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: null });
    const studyStatusEq = vi.fn(() => ({ maybeSingle: studyMaybeSingle }));
    const studyIdEq = vi.fn(() => ({ eq: studyStatusEq }));
    const studiesSelect = vi.fn(() => ({ eq: studyIdEq }));

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "guidelines") return { select: guidelinesSelect };
          if (table === "studies") return { select: studiesSelect };
          throw new Error(`Unexpected table: ${table}`);
        }),
      },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await updateGuidelineVariableAction(validUpdate);

    expect(result).toEqual({
      ok: false,
      error: "VALIDATION_ERROR",
      message: "Selected anchor study is not published or does not exist.",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("merges anchor_study_ids, prepends changelog, never updates slug or display_order, and revalidates paths", async () => {
    const updatePayloads: Record<string, unknown>[] = [];
    const guidelinesUpdateEq = vi.fn(async () => ({ error: null }));
    const guidelinesUpdate = vi.fn((payload: Record<string, unknown>) => {
      updatePayloads.push(payload);
      return { eq: guidelinesUpdateEq };
    });

    const guidelinesMaybeSingle = vi.fn().mockResolvedValueOnce({
      data: {
        id: VALID_UUID,
        slug: "weekly-set-volume",
        anchor_study_ids: [STUDY_OLD, STUDY_DRIFT],
        changelog: [
          {
            updated_at: "2026-01-01T00:00:00.000Z",
            summary: "Initial entry.",
            study_id: STUDY_OLD,
          },
        ],
      },
      error: null,
    });
    const guidelinesSelectEq = vi.fn(() => ({
      maybeSingle: guidelinesMaybeSingle,
    }));
    const guidelinesSelect = vi.fn(() => ({ eq: guidelinesSelectEq }));

    const studyMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: STUDY_NEW }, error: null });
    const studyStatusEq = vi.fn(() => ({ maybeSingle: studyMaybeSingle }));
    const studyIdEq = vi.fn(() => ({ eq: studyStatusEq }));
    const studiesSelect = vi.fn(() => ({ eq: studyIdEq }));

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "guidelines") {
            return {
              select: guidelinesSelect,
              update: guidelinesUpdate,
            };
          }
          if (table === "studies") {
            return { select: studiesSelect };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await updateGuidelineVariableAction(validUpdate);

    expect(result).toEqual({
      ok: true,
      message: "Indexed variable updated in Living Evidence Matrix.",
      slug: "weekly-set-volume",
    });

    expect(guidelinesUpdate).toHaveBeenCalledTimes(1);
    const updated = updatePayloads[0];
    expect(updated).not.toHaveProperty("slug");
    expect(updated).not.toHaveProperty("display_order");
    expect(updated).toMatchObject({
      variable_name: validUpdate.variableName,
      hub: validUpdate.hub,
      evidence_grade: validUpdate.evidenceGrade,
      practical_prescription: validUpdate.practicalPrescription,
      consensus_summary: validUpdate.consensusSummary,
      anchor_study_ids: [STUDY_NEW, STUDY_DRIFT],
    });

    const changelog = updated.changelog as Array<{
      summary: string;
      study_id: string | null;
      updated_at: string;
    }>;
    expect(changelog).toHaveLength(2);
    expect(changelog[0]).toMatchObject({
      summary: validUpdate.changelogNote,
      study_id: STUDY_NEW,
    });
    expect(changelog[1].summary).toBe("Initial entry.");

    expect(mockRevalidatePath).toHaveBeenCalledTimes(2);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/guidelines");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
  });
});

describe("deleteGuidelineVariableAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects FORBIDDEN from assertAdmin", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Administrator role required", 403)
    );

    const result = await deleteGuidelineVariableAction({
      guidelineId: VALID_UUID,
    });

    expect(result).toEqual({
      ok: false,
      error: "FORBIDDEN",
      message: "Administrator role required",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("deletes the guideline variable and revalidates paths", async () => {
    const deleteMaybeSingle = vi.fn().mockResolvedValueOnce({
      data: { id: VALID_UUID, slug: "weekly-set-volume" },
      error: null,
    });
    const deleteSelect = vi.fn(() => ({ maybeSingle: deleteMaybeSingle }));
    const deleteEq = vi.fn(() => ({ select: deleteSelect }));
    const mockDelete = vi.fn(() => ({ eq: deleteEq }));

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "guidelines") return { delete: mockDelete };
          throw new Error(`Unexpected table: ${table}`);
        }),
      },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await deleteGuidelineVariableAction({
      guidelineId: VALID_UUID,
    });

    expect(result).toEqual({
      ok: true,
      message: "Indexed variable deleted from Living Evidence Matrix.",
      slug: "weekly-set-volume",
    });
    expect(deleteEq).toHaveBeenCalledWith("id", VALID_UUID);
    expect(mockRevalidatePath).toHaveBeenCalledTimes(2);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/guidelines");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
  });

  it("returns DB_ERROR when guideline is not found or already deleted", async () => {
    const deleteMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: null });
    const deleteSelect = vi.fn(() => ({ maybeSingle: deleteMaybeSingle }));
    const deleteEq = vi.fn(() => ({ select: deleteSelect }));
    const mockDelete = vi.fn(() => ({ eq: deleteEq }));

    mockAssertAdmin.mockResolvedValueOnce({
      supabase: {
        from: vi.fn(() => ({ delete: mockDelete })),
      },
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const result = await deleteGuidelineVariableAction({
      guidelineId: VALID_UUID,
    });

    expect(result).toEqual({
      ok: false,
      error: "DB_ERROR",
      message: "Guideline variable not found or already deleted.",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});

describe("0014_grant_guidelines_delete_authenticated.sql", () => {
  it("grants DELETE on public.guidelines to authenticated", () => {
    const migrationPath = resolve(
      process.cwd(),
      "../supabase/migrations/0014_grant_guidelines_delete_authenticated.sql"
    );
    const sql = readFileSync(migrationPath, "utf8");
    expect(sql).toMatch(
      /GRANT\s+DELETE\s+ON\s+TABLE\s+public\.guidelines\s+TO\s+authenticated\s*;/i
    );
  });
});
