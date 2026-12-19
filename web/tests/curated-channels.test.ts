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
  createCuratedChannelAction,
  updateCuratedChannelAction,
} from "@/lib/actions/moderation";
import { getAdminCuratedChannels } from "@/lib/queries/admin";
import {
  CreateCuratedChannelSchema,
  UpdateCuratedChannelSchema,
} from "@/lib/validations/moderation";

const VALID_CHANNEL_ID = "UC1234567890abcdefghijkl";
const VALID_CHANNEL_ID_2 = "UCabcdefghijkl0123456789";

describe("CreateCuratedChannelSchema & UpdateCuratedChannelSchema", () => {
  it("accepts valid channel input, trims whitespace, and defaults isActive to true", () => {
    const parsed = CreateCuratedChannelSchema.parse({
      channelId: `  ${VALID_CHANNEL_ID}  `,
      displayName: "  Science Based Lifting  ",
      handle: "  @ScienceBasedLifting  ",
    });

    expect(parsed).toEqual({
      channelId: VALID_CHANNEL_ID,
      displayName: "Science Based Lifting",
      handle: "@ScienceBasedLifting",
      isActive: true,
    });
  });

  it("rejects invalid UC channel IDs", () => {
    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: "XX1234567890abcdefghij",
        displayName: "Test Channel",
        handle: "@TestChannel",
      }).success
    ).toBe(false);

    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: "UCshort",
        displayName: "Test Channel",
        handle: "@TestChannel",
      }).success
    ).toBe(false);
  });

  it("rejects handles missing @ or containing invalid characters", () => {
    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: VALID_CHANNEL_ID,
        displayName: "Test Channel",
        handle: "noatsign",
      }).success
    ).toBe(false);

    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: VALID_CHANNEL_ID,
        displayName: "Test Channel",
        handle: "@bad handle with spaces",
      }).success
    ).toBe(false);
  });

  it("enforces displayName length bounds (1..120)", () => {
    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: VALID_CHANNEL_ID,
        displayName: "   ",
        handle: "@ValidHandle",
      }).success
    ).toBe(false);

    expect(
      CreateCuratedChannelSchema.safeParse({
        channelId: VALID_CHANNEL_ID,
        displayName: "A".repeat(121),
        handle: "@ValidHandle",
      }).success
    ).toBe(false);
  });

  it("allows omitting handle and isActive on update", () => {
    const parsed = UpdateCuratedChannelSchema.parse({
      channelId: VALID_CHANNEL_ID,
      displayName: "Updated Name",
    });
    expect(parsed).toEqual({
      channelId: VALID_CHANNEL_ID,
      displayName: "Updated Name",
    });
  });
});

describe("Curated channel server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces assertAdmin() on create and update actions", async () => {
    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Authentication required", 401)
    );
    const createRes = await createCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Test",
      handle: "@Test",
      isActive: true,
    });
    expect(createRes).toEqual({ ok: false, error: "Authentication required" });

    mockAssertAdmin.mockRejectedValueOnce(
      new MockAdminAuthError("Admin privileges required", 403)
    );
    const updateRes = await updateCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Test Updated",
    });
    expect(updateRes).toEqual({
      ok: false,
      error: "Admin privileges required",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("calls create_curated_channel_sync RPC with derived slug and revalidates", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({
      data: [
        {
          channel_id: VALID_CHANNEL_ID,
          display_name: "Jeff Nippard",
          handle: "@JeffNippard",
          creator_slug: "jeff-nippard",
          is_active: true,
          updated_at: "2026-12-20T00:00:00Z",
        },
      ],
      error: null,
    });

    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: { rpc },
    });

    const res = await createCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Jeff Nippard",
      handle: "@JeffNippard",
      isActive: true,
    });

    expect(rpc).toHaveBeenCalledWith("create_curated_channel_sync", {
      p_channel_id: VALID_CHANNEL_ID,
      p_display_name: "Jeff Nippard",
      p_handle: "@JeffNippard",
      p_creator_slug: "jeff-nippard",
      p_is_active: true,
    });
    expect(res).toEqual({
      ok: true,
      channel: {
        channel_id: VALID_CHANNEL_ID,
        display_name: "Jeff Nippard",
        handle: "@JeffNippard",
        creator_slug: "jeff-nippard",
        is_active: true,
        is_synced: true,
        updated_at: "2026-12-20T00:00:00Z",
      },
      message: "Curated channel created and synced.",
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/search");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");
  });

  it("maps 23505 duplicate errors to channelId and handle fieldErrors", async () => {
    const rpcDupId = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "Channel ID already exists" },
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: { rpc: rpcDupId },
    });

    const dupIdRes = await createCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Duplicate ID",
      handle: "@DupId",
      isActive: true,
    });
    expect(dupIdRes).toEqual({
      ok: false,
      error: "Channel ID already exists.",
      fieldErrors: { channelId: "Channel ID already exists." },
    });

    const rpcDupHandle = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "Channel handle already exists" },
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: { rpc: rpcDupHandle },
    });

    const dupHandleRes = await createCuratedChannelAction({
      channelId: VALID_CHANNEL_ID_2,
      displayName: "Duplicate Handle",
      handle: "@DupHandle",
      isActive: true,
    });
    expect(dupHandleRes).toEqual({
      ok: false,
      error: "Channel handle already exists.",
      fieldErrors: { handle: "Channel handle already exists." },
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("calls update_curated_channel_sync RPC and maps duplicate handle error", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({
      data: [
        {
          channel_id: VALID_CHANNEL_ID,
          display_name: "Renamed Channel",
          handle: "@RenamedChannel",
          creator_slug: "renamed-channel",
          is_active: false,
          updated_at: "2026-12-20T01:00:00Z",
        },
      ],
      error: null,
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: { rpc },
    });

    const okRes = await updateCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Renamed Channel",
      handle: "@RenamedChannel",
      isActive: false,
    });
    expect(rpc).toHaveBeenCalledWith("update_curated_channel_sync", {
      p_channel_id: VALID_CHANNEL_ID,
      p_display_name: "Renamed Channel",
      p_handle: "@RenamedChannel",
      p_is_active: false,
    });
    expect(okRes.ok).toBe(true);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/search");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/review");

    const rpcDup = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "Channel handle already exists" },
    });
    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase: { rpc: rpcDup },
    });

    const dupRes = await updateCuratedChannelAction({
      channelId: VALID_CHANNEL_ID,
      displayName: "Renamed Channel",
      handle: "@ExistingHandle",
    });
    expect(dupRes).toEqual({
      ok: false,
      error: "Channel handle already exists.",
      fieldErrors: { handle: "Channel handle already exists." },
    });
  });

  it("merges curated_channels and creators with accurate is_synced flag", async () => {
    const supabase = {
      from(table: string) {
        return {
          select() {
            return {
              order: async () => {
                if (table === "curated_channels") {
                  return {
                    data: [
                      {
                        channel_id: VALID_CHANNEL_ID,
                        display_name: "Alpha Channel",
                        is_active: true,
                        updated_at: "2026-12-20T00:00:00Z",
                      },
                      {
                        channel_id: VALID_CHANNEL_ID_2,
                        display_name: "Beta Channel",
                        is_active: true,
                        updated_at: "2026-12-20T00:00:00Z",
                      },
                    ],
                    error: null,
                  };
                }
                return {
                  data: [
                    {
                      youtube_channel_id: VALID_CHANNEL_ID,
                      creator_slug: "alpha-channel",
                      display_name: "Alpha Channel",
                      handle: "@Alpha",
                      is_active: true,
                      updated_at: "2026-12-20T00:00:00Z",
                    },
                    {
                      youtube_channel_id: VALID_CHANNEL_ID_2,
                      creator_slug: "beta-channel",
                      display_name: "Beta Old Name",
                      handle: "@Beta",
                      is_active: false,
                      updated_at: "2026-12-19T00:00:00Z",
                    },
                  ],
                  error: null,
                };
              },
            };
          },
        };
      },
    };

    mockAssertAdmin.mockResolvedValueOnce({
      user: { id: "admin-1" },
      supabase,
    });

    const rows = await getAdminCuratedChannels();
    expect(rows).toEqual([
      {
        channel_id: VALID_CHANNEL_ID,
        display_name: "Alpha Channel",
        handle: "@Alpha",
        creator_slug: "alpha-channel",
        is_active: true,
        is_synced: true,
        updated_at: "2026-12-20T00:00:00Z",
      },
      {
        channel_id: VALID_CHANNEL_ID_2,
        display_name: "Beta Channel",
        handle: "@Beta",
        creator_slug: "beta-channel",
        is_active: true,
        is_synced: false,
        updated_at: "2026-12-20T00:00:00Z",
      },
    ]);
  });
});
