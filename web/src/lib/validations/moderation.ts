import { z } from "zod";

export const GUIDELINE_HUB_VALUES = [
  "Program Design & Volume",
  "Execution, Selection & Intensity",
  "Recovery, Nutrition & Progress",
] as const;

export const ResearchAnchorInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, "Anchor label must be at least 2 characters")
    .max(160, "Anchor label cannot exceed 160 characters"),
  url: z.string().trim().url("Anchor URL must be a valid URL"),
  doi: z.string().trim().max(160).nullable().optional(),
  pubmed_id: z.string().trim().max(32).nullable().optional(),
});

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const DOI_URL_RE =
  /^https?:\/\/(?:dx\.)?doi\.org\/10\.\d{4,9}\/[^\s]+$/i;
const PUBMED_URL_RE =
  /^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/\d{5,10}\/?(?:\?.*)?$/i;

/**
 * Extracts an 11-character YouTube video ID from long-form watch, share, or
 * live URLs while explicitly rejecting YouTube Shorts (`/shorts/`).
 */
export function parseYouTubeVideoId(
  rawUrl: string
): { videoId: string } | { error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { error: "Please enter a YouTube video URL." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { error: "Please enter a valid YouTube URL." };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (pathname.toLowerCase().includes("/shorts/")) {
    return {
      error:
        "YouTube Shorts (/shorts/) are not supported. Please submit a long-form YouTube video URL.",
    };
  }

  let candidateId: string | null = null;

  if (host === "youtu.be" || host === "www.youtu.be") {
    const seg = pathname.split("/").filter(Boolean)[0] ?? "";
    candidateId = seg;
  } else if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com"
  ) {
    if (pathname === "/watch" || pathname === "/watch/") {
      candidateId = parsed.searchParams.get("v");
    } else if (pathname.startsWith("/live/")) {
      candidateId = pathname.split("/").filter(Boolean)[1] ?? null;
    } else if (pathname.startsWith("/embed/")) {
      candidateId = pathname.split("/").filter(Boolean)[1] ?? null;
    }
  } else {
    return {
      error: "URL must be from youtube.com or youtu.be.",
    };
  }

  if (!candidateId || !YOUTUBE_VIDEO_ID_RE.test(candidateId)) {
    return {
      error:
        "Could not extract a valid 11-character YouTube video ID from that URL.",
    };
  }

  return { videoId: candidateId };
}

export function isValidResearchAnchorUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  return DOI_URL_RE.test(trimmed) || PUBMED_URL_RE.test(trimmed);
}

export const SubmitCreatorVideoUrlSchema = z.object({
  videoUrl: z
    .string()
    .trim()
    .min(10, "Please enter a YouTube video URL.")
    .max(500, "Video URL is too long.")
    .superRefine((val, ctx) => {
      const parsed = parseYouTubeVideoId(val);
      if ("error" in parsed) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: parsed.error,
        });
      }
    }),
  researchAnchorUrls: z
    .array(
      z
        .string()
        .trim()
        .refine(
          (val) => val.length === 0 || isValidResearchAnchorUrl(val),
          "Research anchor URLs must be valid doi.org or pubmed.ncbi.nlm.nih.gov links."
        )
    )
    .max(5, "You can attach at most 5 research anchor URLs.")
    .optional(),
});

export const ModerateStudySchema = z.object({
  studyId: z.string().uuid("Invalid study ID"),
  decision: z.enum(["published", "rejected"]),
  researchAnchors: z.array(ResearchAnchorInputSchema).max(10).optional(),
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
    researchAnchors: z.array(ResearchAnchorInputSchema).max(10).optional(),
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
  hub: z.enum(GUIDELINE_HUB_VALUES),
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
  hub: z.enum(GUIDELINE_HUB_VALUES),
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

export const BulkModerateStudiesSchema = z.object({
  studyIds: z
    .array(z.string().uuid("Invalid study ID"))
    .min(1, "Select at least one video to moderate")
    .max(50, "You can moderate at most 50 videos at a time")
    .refine(
      (ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length,
      "Study IDs must be unique"
    ),
  decision: z.enum(["published", "rejected"]),
});

const YOUTUBE_CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;
const YOUTUBE_HANDLE_RE = /^@[A-Za-z0-9._-]{1,100}$/;

export const CreateCuratedChannelSchema = z.object({
  channelId: z
    .string()
    .trim()
    .regex(
      YOUTUBE_CHANNEL_ID_RE,
      "Channel ID must start with UC followed by 22 characters"
    ),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(120, "Display name cannot exceed 120 characters"),
  handle: z
    .string()
    .trim()
    .regex(
      YOUTUBE_HANDLE_RE,
      "Handle must start with @ and contain 1 to 100 valid characters"
    ),
  isActive: z.boolean().default(true),
});

export const UpdateCuratedChannelSchema = z.object({
  channelId: z
    .string()
    .trim()
    .regex(
      YOUTUBE_CHANNEL_ID_RE,
      "Channel ID must start with UC followed by 22 characters"
    ),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(120, "Display name cannot exceed 120 characters"),
  handle: z
    .string()
    .trim()
    .regex(
      YOUTUBE_HANDLE_RE,
      "Handle must start with @ and contain 1 to 100 valid characters"
    )
    .optional(),
  isActive: z.boolean().optional(),
});

export type ResearchAnchorInput = z.infer<typeof ResearchAnchorInputSchema>;
export type SubmitCreatorVideoUrlInput = z.infer<
  typeof SubmitCreatorVideoUrlSchema
>;
export type ModerateStudyInput = z.infer<typeof ModerateStudySchema>;
export type BulkModerateStudiesInput = z.infer<typeof BulkModerateStudiesSchema>;
export type CreateCuratedChannelInput = z.infer<
  typeof CreateCuratedChannelSchema
>;
export type UpdateCuratedChannelInput = z.infer<
  typeof UpdateCuratedChannelSchema
>;
export type ResolveConsensusDriftInput = z.infer<
  typeof ResolveConsensusDriftSchema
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
