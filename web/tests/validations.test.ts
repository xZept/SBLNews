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

import { createGuidelineVariableAction } from "../src/lib/actions/moderation";
import {
  AddSecondaryCommentarySchema,
  CreateGuidelineVariableSchema,
  ModerateStudySchema,
  ResolveConsensusDriftSchema,
  slugifyGuidelineVariableName,
} from "../src/lib/validations/moderation";
import {
  CreateCommentSchema,
  ToggleVoteSchema,
} from "../src/lib/validations/mutations";
import { HybridSearchSchema } from "../src/lib/validations/search";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("HybridSearchSchema", () => {
  it("applies defaults and strips empty form strings", () => {
    const parsed = HybridSearchSchema.parse({
      q: "  lengthened partials  ",
      study_design: "",
      min_duration_weeks: "",
      trained_only: "",
    });
    expect(parsed.q).toBe("lengthened partials");
    expect(parsed.study_design).toBeUndefined();
    expect(parsed.min_duration_weeks).toBeUndefined();
    expect(parsed.trained_only).toBeUndefined();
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

  it("enforces min_duration_weeks (0-520) and limit (1-50) bounds", () => {
    expect(
      HybridSearchSchema.safeParse({ min_duration_weeks: -1 }).success
    ).toBe(false);
    expect(
      HybridSearchSchema.safeParse({ min_duration_weeks: 521 }).success
    ).toBe(false);
    expect(HybridSearchSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(HybridSearchSchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(
      HybridSearchSchema.safeParse({
        q: "volume",
        study_design: "meta_analysis",
        min_duration_weeks: "8",
        trained_only: "true",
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

  it("validates AddSecondaryCommentarySchema URLs", () => {
    expect(
      AddSecondaryCommentarySchema.safeParse({
        studyId: VALID_UUID,
        platform: "YouTube",
        creatorName: "Stronger By Science",
        title: "Volume Meta-Analysis Breakdown",
        url: "not-a-url",
      }).success
    ).toBe(false);

    expect(
      AddSecondaryCommentarySchema.safeParse({
        studyId: VALID_UUID,
        platform: "YouTube",
        creatorName: "Stronger By Science",
        title: "Volume Meta-Analysis Breakdown",
        url: "https://youtube.com/watch?v=abc123",
      }).success
    ).toBe(true);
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
    hub: "Hypertrophy" as const,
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
    hub: "Hypertrophy" as const,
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
      hub: "Hypertrophy",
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
