import { z } from "zod";

export const ModerateStudySchema = z.object({
  studyId: z.string().uuid("Invalid study ID"),
  decision: z.enum(["published", "rejected"]),
});

export const ResolveConsensusDriftSchema = z
  .object({
    alertId: z.string().uuid("Invalid alert ID"),
    decision: z.enum(["approved", "dismissed"]),
    reviewerNotes: z
      .string()
      .trim()
      .min(5, "Reviewer notes must be at least 5 characters")
      .max(1000, "Reviewer notes cannot exceed 1000 characters"),
    updatedEvidenceGrade: z.enum(["A", "B", "C", "D"]).optional(),
    updatedConsensusSummary: z
      .string()
      .trim()
      .min(10, "Consensus summary must be at least 10 characters")
      .max(2000, "Consensus summary cannot exceed 2000 characters")
      .optional(),
    updatedPracticalPrescription: z
      .string()
      .trim()
      .min(3, "Practical prescription must be at least 3 characters")
      .max(500, "Practical prescription cannot exceed 500 characters")
      .optional(),
  })
  .refine(
    (data) =>
      data.decision === "dismissed" ||
      (Boolean(data.updatedConsensusSummary) && Boolean(data.updatedEvidenceGrade)),
    {
      message:
        "Approving a Consensus Drift alert requires an updated consensus summary and evidence grade.",
    }
  );

export const AddSecondaryCommentarySchema = z.object({
  studyId: z.string().uuid("Invalid study ID"),
  platform: z.enum(["YouTube", "Podcast", "Article", "Social"]),
  creatorName: z
    .string()
    .trim()
    .min(2, "Creator name must be at least 2 characters")
    .max(120, "Creator name cannot exceed 120 characters"),
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(200, "Title cannot exceed 200 characters"),
  url: z.string().url("Must be a valid URL"),
});

const GUIDELINE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugifyGuidelineVariableName(variableName: string): string {
  const slug = variableName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");

  return slug.length < 2 ? "" : slug;
}

export const CreateGuidelineVariableSchema = z.object({
  variableName: z
    .string()
    .trim()
    .min(3, "Variable name must be at least 3 characters")
    .max(80, "Variable name cannot exceed 80 characters")
    .refine(
      (val) => {
        const slug = slugifyGuidelineVariableName(val);
        return (
          slug.length >= 2 &&
          slug.length <= 64 &&
          GUIDELINE_SLUG_REGEX.test(slug)
        );
      },
      {
        message:
          "Variable name must contain at least 2 alphanumeric characters to form a valid slug",
      }
    ),
  hub: z.enum(["Hypertrophy", "Maximal Strength", "Recovery & Nutrition"]),
  evidenceGrade: z.enum(["A", "B", "C", "D"]),
  practicalPrescription: z
    .string()
    .trim()
    .min(3, "Practical prescription must be at least 3 characters")
    .max(500, "Practical prescription cannot exceed 500 characters"),
  consensusSummary: z
    .string()
    .trim()
    .min(10, "Consensus summary must be at least 10 characters")
    .max(2000, "Consensus summary cannot exceed 2000 characters"),
  anchorStudyId: z
    .string()
    .trim()
    .uuid("Invalid anchor study ID")
    .optional()
    .or(z.literal("")),
  initialChangelogNote: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || (val.length >= 3 && val.length <= 500),
      "Initial changelog note must be between 3 and 500 characters when provided"
    )
    .optional(),
});

export function mergePrimaryAnchorStudy(
  existingAnchorIds: readonly string[],
  nextPrimaryId: string
): string[] {
  const trimmedPrimary = nextPrimaryId.trim();
  const additionalAnchors = existingAnchorIds.slice(1);
  if (!trimmedPrimary) {
    return additionalAnchors;
  }
  return [
    trimmedPrimary,
    ...additionalAnchors.filter((id) => id !== trimmedPrimary),
  ];
}

export const UpdateGuidelineVariableSchema = z.object({
  guidelineId: z.string().uuid("Invalid guideline ID"),
  variableName: z
    .string()
    .trim()
    .min(3, "Variable name must be at least 3 characters")
    .max(80, "Variable name cannot exceed 80 characters"),
  hub: z.enum(["Hypertrophy", "Maximal Strength", "Recovery & Nutrition"]),
  evidenceGrade: z.enum(["A", "B", "C", "D"]),
  practicalPrescription: z
    .string()
    .trim()
    .min(3, "Practical prescription must be at least 3 characters")
    .max(500, "Practical prescription cannot exceed 500 characters"),
  consensusSummary: z
    .string()
    .trim()
    .min(10, "Consensus summary must be at least 10 characters")
    .max(2000, "Consensus summary cannot exceed 2000 characters"),
  anchorStudyId: z
    .string()
    .trim()
    .uuid("Invalid anchor study ID")
    .optional()
    .or(z.literal("")),
  changelogNote: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || (val.length >= 3 && val.length <= 500),
      "Changelog note must be between 3 and 500 characters when provided"
    )
    .optional(),
});

export const DeleteGuidelineVariableSchema = z.object({
  guidelineId: z.string().uuid("Invalid guideline ID"),
});

export type ModerateStudyInput = z.infer<typeof ModerateStudySchema>;
export type ResolveConsensusDriftInput = z.infer<
  typeof ResolveConsensusDriftSchema
>;
export type AddSecondaryCommentaryInput = z.infer<
  typeof AddSecondaryCommentarySchema
>;
export type CreateGuidelineVariableInput = z.infer<
  typeof CreateGuidelineVariableSchema
>;
export type UpdateGuidelineVariableInput = z.infer<
  typeof UpdateGuidelineVariableSchema
>;
export type DeleteGuidelineVariableInput = z.infer<
  typeof DeleteGuidelineVariableSchema
>;
