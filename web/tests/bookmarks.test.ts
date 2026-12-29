import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BookmarksCursorSchema,
  SyncGuestBookmarksSchema,
  ToggleBookmarkSchema,
} from "../src/lib/validations/bookmarks";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock("../src/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

import {
  removeBookmarkAction,
  toggleBookmarkAction,
} from "../src/lib/actions/bookmarks";

const VALID_STUDY_ID = "11111111-1111-4111-8111-111111111111";

describe("Bookmark validation schemas", () => {
  it("validates UUID studyId and cursor payloads", () => {
    expect(ToggleBookmarkSchema.safeParse({ studyId: VALID_STUDY_ID }).success).toBe(true);
    expect(ToggleBookmarkSchema.safeParse({ studyId: "not-a-uuid" }).success).toBe(false);

    expect(
      SyncGuestBookmarksSchema.safeParse({ studyIds: [VALID_STUDY_ID] }).success
    ).toBe(true);
    expect(
      SyncGuestBookmarksSchema.safeParse({
        studyIds: Array.from({ length: 101 }, () => VALID_STUDY_ID),
      }).success
    ).toBe(false);

    expect(
      BookmarksCursorSchema.safeParse({
        cursorBookmarkedAt: "2026-12-29T00:00:00Z",
        cursorStudyId: VALID_STUDY_ID,
      }).success
    ).toBe(true);
  });
});

describe("Bookmark server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects invalid UUID without touching Supabase", async () => {
    const res = await toggleBookmarkAction({ studyId: "bad-id" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe("VALIDATION_ERROR");
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("returns AUTH_REQUIRED when unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await toggleBookmarkAction({ studyId: VALID_STUDY_ID });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe("AUTH_REQUIRED");
  });

  it("inserts bookmark when absent and deletes when present", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });

    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const maybeSingleAbsent = vi.fn().mockResolvedValue({ data: null, error: null });
    mockFrom.mockReturnValueOnce({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: maybeSingleAbsent }) }) }),
    });
    mockFrom.mockReturnValueOnce({ insert: insertMock });

    const saved = await toggleBookmarkAction({ studyId: VALID_STUDY_ID });
    expect(saved).toEqual({ ok: true, bookmarked: true, studyId: VALID_STUDY_ID });
    expect(insertMock).toHaveBeenCalledWith({
      user_id: "user-1",
      study_id: VALID_STUDY_ID,
    });

    const deleteMock = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValueOnce({
      delete: () => ({ eq: () => ({ eq: deleteMock }) }),
    });

    const removed = await removeBookmarkAction({ studyId: VALID_STUDY_ID });
    expect(removed).toEqual({
      ok: true,
      bookmarked: false,
      studyId: VALID_STUDY_ID,
    });
  });
});
