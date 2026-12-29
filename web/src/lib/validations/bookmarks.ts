import { z } from "zod";

export const ToggleBookmarkSchema = z.object({
  studyId: z.string().uuid("Invalid video ID."),
});

export const SyncGuestBookmarksSchema = z.object({
  studyIds: z
    .array(z.string().uuid("Invalid video ID."))
    .max(100, "At most 100 bookmarks can be synced at once."),
});

export const BookmarksCursorSchema = z.object({
  cursorBookmarkedAt: z.string().datetime({ offset: true }),
  cursorStudyId: z.string().uuid(),
});

export type ToggleBookmarkInput = z.infer<typeof ToggleBookmarkSchema>;
export type SyncGuestBookmarksInput = z.infer<typeof SyncGuestBookmarksSchema>;
export type BookmarksCursor = z.infer<typeof BookmarksCursorSchema>;
