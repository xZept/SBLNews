import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAssertAdmin,
  mockCreateServiceRoleClient,
  mockRevalidatePath,
  mockRpc,
  MockAdminAuthError,
} = vi.hoisted(() => {
  class HoistedAdminAuthError extends Error {
    readonly statusCode: 401 | 403;
    constructor(message: string, statusCode: 401 | 403) {
      super(message);
      this.name = "AdminAuthError";
      this.statusCode = statusCode;
    }
  }
  const rpcFn = vi.fn();
  return {
    mockAssertAdmin: vi.fn(),
    mockRpc: rpcFn,
    mockCreateServiceRoleClient: vi.fn(() => ({ rpc: rpcFn })),
    mockRevalidatePath: vi.fn(),
    MockAdminAuthError: HoistedAdminAuthError,
  };
});

vi.mock("@/lib/supabase/admin-guard", () => ({
  AdminAuthError: MockAdminAuthError,
  assertAdmin: mockAssertAdmin,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: mockCreateServiceRoleClient,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import { clearAiSearchCacheAction } from "@/lib/actions/moderation";

describe("clearAiSearchCacheAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns UNAUTHORIZED for unauthenticated callers without calling RPC", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Authentication required", 401)
    );

    const result = await clearAiSearchCacheAction();

    expect(result).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
      message: "Authentication required",
    });
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN for non-admin callers without calling RPC", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Administrator role required", 403)
    );

    const result = await clearAiSearchCacheAction();

    expect(result).toEqual({
      ok: false,
      error: "FORBIDDEN",
      message: "Administrator role required",
    });
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("invokes invalidate_ai_search_cache with p_clear_all=true and revalidates /admin/review for admins", async () => {
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: {},
      profile: { role: "admin" },
    });
    mockRpc.mockResolvedValueOnce({ data: 12, error: null });

    const result = await clearAiSearchCacheAction();

    expect(mockCreateServiceRoleClient).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("invalidate_ai_search_cache", {
      p_clear_all: true,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
    expect(mockRevalidatePath).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      deletedCount: 12,
      message: "Cleared 12 cached AI search entries.",
    });
  });

  it("returns DB_ERROR when the RPC fails", async () => {
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: {},
      profile: { role: "admin" },
    });
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "RPC timeout" },
    });

    const result = await clearAiSearchCacheAction();

    expect(mockRpc).toHaveBeenCalledWith("invalidate_ai_search_cache", {
      p_clear_all: true,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      error: "DB_ERROR",
      message: "RPC timeout",
    });
  });
});
