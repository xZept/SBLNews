import { z } from "zod";

export const PROFILE_PAGE_SIZE = 20 as const;

export const CommunityRoleEnum = z.enum([
  "Lifter",
  "Strength Coach",
  "Exercise Researcher",
  "Clinician",
  "Student",
]);

export const ThemePreferenceEnum = z.enum(["light", "dark"]);

export const DisplayModeEnum = z.enum(["gym-floor", "nerd"]);

export const ActivityVisibilityEnum = z.enum(["private", "friends", "public"]);

export const UpdateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(50, "Display name must be 50 characters or fewer."),
  affiliationRole: CommunityRoleEnum.nullable(),
  bio: z
    .string()
    .trim()
    .max(160, "Short bio must be 160 characters or fewer.")
    .transform((val) => (val.length === 0 ? null : val))
    .nullable(),
  themePreference: ThemePreferenceEnum,
  upvotedStudiesVisibility: ActivityVisibilityEnum.optional(),
  viewedStudiesVisibility: ActivityVisibilityEnum.optional(),
});

export const UpdateActivityVisibilitySchema = z.object({
  upvotedStudiesVisibility: ActivityVisibilityEnum,
  viewedStudiesVisibility: ActivityVisibilityEnum,
});

export const RecordStudyViewSchema = z.object({
  studyId: z.string().uuid("Invalid study ID."),
});

export const UpdateThemePreferenceSchema = z.object({
  themePreference: ThemePreferenceEnum,
});

export const UpdateDisplayModeSchema = z.object({
  displayMode: DisplayModeEnum,
});

export const UpdateAvatarUrlSchema = z.object({
  avatarUrl: z
    .string()
    .url("Invalid avatar URL.")
    .max(500, "Avatar URL exceeds maximum length.")
    .nullable(),
});

export const UpvotedStudiesCursorSchema = z.object({
  cursorVotedAt: z.string().datetime({ offset: true }),
  cursorStudyId: z.string().uuid(),
});

export const CommentHistoryCursorSchema = z.object({
  userId: z.string().uuid(),
  cursorCreatedAt: z.string().datetime({ offset: true }),
  cursorCommentId: z.string().uuid(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
export type UpdateActivityVisibilityInput = z.infer<
  typeof UpdateActivityVisibilitySchema
>;
export type RecordStudyViewInput = z.infer<typeof RecordStudyViewSchema>;
export type UpdateThemePreferenceInput = z.infer<typeof UpdateThemePreferenceSchema>;
export type UpdateDisplayModeInput = z.infer<typeof UpdateDisplayModeSchema>;
export type UpdateAvatarUrlInput = z.infer<typeof UpdateAvatarUrlSchema>;
export type UpvotedStudiesCursor = z.infer<typeof UpvotedStudiesCursorSchema>;
export type CommentHistoryCursor = z.infer<typeof CommentHistoryCursorSchema>;
