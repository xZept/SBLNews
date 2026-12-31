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

import { bulkModerateStudiesAction } from "@/lib/actions/moderation";
import { BulkModerateStudiesSchema } from "@/lib/validations/moderation";

function makeUuid(index: number): string {
  const hex = index.toString(16).padStart(12, "0");
  return `11111111-1111-4111-8111-${hex}`;
}

function createFakeSupabaseForBulk(
  outcomes: Record<
    string,
    { data: Array<{ id: string }> | null; error: { message: string } | null }
  >
) {
  const updateCalls: Array<{
    studyId: string;
    payload: Record<string, unknown>;
    filters: Array<[string, unknown]>;
  }> = [];

  const client = {
    from(table: string) {
      if (table !== "studies") {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        update(payload: Record<string, unknown>) {
          const filters: Array<[string, unknown]> = [];
          const builder = {
            eq(col: string, val: unknown) {
              filters.push([col, val]);
              return builder;
            },
            async select() {
              const idFilter = filters.find(([col]) => col === "id");
              const studyId = String(idFilter?.[1] ?? "");
              updateCalls.push({ studyId, payload, filters });
              return (
                outcomes[studyId] ?? {
                  data: [{ id: studyId }],
                  error: null,
                }
              );
            },
          };
          return builder;
        },
      };
    },
  };

  return { client, updateCalls };
}

describe("BulkModerateStudiesSchema", () => {
  it("accepts 1 and 50 unique UUIDs", () => {
    const one = BulkModerateStudiesSchema.safeParse({
      studyIds: [makeUuid(1)],
      decision: "published",
    });
    expect(one.success).toBe(true);

    const fifty = BulkModerateStudiesSchema.safeParse({
      studyIds: Array.from({ length: 50 }, (_, i) => makeUuid(i + 1)),
      decision: "rejected",
    });
    expect(fifty.success).toBe(true);
  });

  it("rejects empty array and more than 50 UUIDs", () => {
    const empty = BulkModerateStudiesSchema.safeParse({
      studyIds: [],
      decision: "published",
    });
    expect(empty.success).toBe(false);

    const fiftyOne = BulkModerateStudiesSchema.safeParse({
      studyIds: Array.from({ length: 51 }, (_, i) => makeUuid(i + 1)),
      decision: "published",
    });
    expect(fiftyOne.success).toBe(false);
  });

  it("rejects duplicate UUIDs (including case-insensitive) and invalid UUIDs", () => {
    const id = makeUuid(1);
    const dup = BulkModerateStudiesSchema.safeParse({
      studyIds: [id, id],
      decision: "published",
    });
    expect(dup.success).toBe(false);

    const caseDup = BulkModerateStudiesSchema.safeParse({
      studyIds: [
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
      ],
      decision: "published",
    });
    expect(caseDup.success).toBe(false);

    const invalid = BulkModerateStudiesSchema.safeParse({
      studyIds: ["not-a-uuid"],
      decision: "rejected",
    });
    expect(invalid.success).toBe(false);
  });
});

describe("bulkModerateStudiesAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthorized and non-admin callers", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Authentication required", 401)
    );
    const unauth = await bulkModerateStudiesAction({
      studyIds: [makeUuid(1)],
      decision: "published",
    });
    expect(unauth).toEqual({ ok: false, error: "Authentication required" });

    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Admin privileges required", 403)
    );
    const forbidden = await bulkModerateStudiesAction({
      studyIds: [makeUuid(1)],
      decision: "rejected",
    });
    expect(forbidden).toEqual({ ok: false, error: "Admin privileges required" });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("approves all pending studies and revalidates paths once", async () => {
    const id1 = makeUuid(1);
    const id2 = makeUuid(2);
    const { client, updateCalls } = createFakeSupabaseForBulk({});
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: client,
    });

    const result = await bulkModerateStudiesAction({
      studyIds: [id1, id2],
      decision: "published",
    });

    expect(result).toEqual({
      ok: true,
      decision: "published",
      totalRequested: 2,
      succeededIds: [id1, id2],
      failedItems: [],
    });

    expect(updateCalls).toHaveLength(2);
    expect(updateCalls[0].filters).toContainEqual([
      "publication_status",
      "pending",
    ]);
    expect(updateCalls[1].filters).toContainEqual([
      "publication_status",
      "pending",
    ]);

    expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/feed");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/search");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/study/${id1}`);
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/study/${id2}`);
    expect(mockRevalidatePath).toHaveBeenCalledTimes(6);
  });

  it("records per-item failures when a row is no longer pending or errors", async () => {
    const idOk = makeUuid(1);
    const idStale = makeUuid(2);
    const idError = makeUuid(3);

    const { client } = createFakeSupabaseForBulk({
      [idOk]: { data: [{ id: idOk }], error: null },
      [idStale]: { data: [], error: null },
      [idError]: { data: null, error: { message: "Connection timeout" } },
    });

    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: client,
    });

    const result = await bulkModerateStudiesAction({
      studyIds: [idOk, idStale, idError],
      decision: "rejected",
    });

    expect(result).toEqual({
      ok: true,
      decision: "rejected",
      totalRequested: 3,
      succeededIds: [idOk],
      failedItems: [
        { studyId: idStale, error: "Video is no longer pending." },
        { studyId: idError, error: "Connection timeout" },
      ],
    });

    expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/feed");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/search");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/study/${idOk}`);
    expect(mockRevalidatePath).not.toHaveBeenCalledWith(`/study/${idStale}`);
    expect(mockRevalidatePath).not.toHaveBeenCalledWith(`/study/${idError}`);
  });

  it("skips revalidation when every item fails", async () => {
    const idStale = makeUuid(1);
    const { client } = createFakeSupabaseForBulk({
      [idStale]: { data: [], error: null },
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: client,
    });

    const result = await bulkModerateStudiesAction({
      studyIds: [idStale],
      decision: "published",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.succeededIds).toEqual([]);
      expect(result.failedItems).toHaveLength(1);
    }
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
