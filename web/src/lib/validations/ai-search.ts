import { z } from "zod";
import {
  GuidelineHubEnum,
  SEARCH_QUERY_MAX_LENGTH,
  optionalBooleanFilter,
  optionalTrimmedString,
} from "@/lib/validations/search";

export const AI_QUERY_MIN_LENGTH = 3;
export const AI_QUERY_MAX_LENGTH = SEARCH_QUERY_MAX_LENGTH;

export const AiSearchRequestSchema = z.object({
  q: z
    .string()
    .trim()
    .min(
      AI_QUERY_MIN_LENGTH,
      `Question must be at least ${AI_QUERY_MIN_LENGTH} characters.`
    )
    .max(
      AI_QUERY_MAX_LENGTH,
      `Question must be ${AI_QUERY_MAX_LENGTH} characters or fewer.`
    ),
  hub: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined || val === "all"
        ? undefined
        : val,
    GuidelineHubEnum.optional()
  ),
  guidelineSlug: optionalTrimmedString(120),
  channelId: optionalTrimmedString(120),
  researchAnchoredOnly: optionalBooleanFilter,
  trainedOnly: optionalBooleanFilter,
});

export type AiSearchRequestInput = z.infer<typeof AiSearchRequestSchema>;
