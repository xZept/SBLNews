import { z } from "zod";

export const GuidelineHubEnum = z.enum([
  "Program Design & Volume",
  "Execution, Selection & Intensity",
  "Recovery, Nutrition & Progress",
]);

export const FeedSortEnum = z.enum(["relevance", "hot", "top", "new", "comments"]);

export const FeedTimeRangeEnum = z.enum([
  "hour",
  "day",
  "week",
  "month",
  "year",
  "all",
]);

export const optionalTrimmedString = (maxLength = 120) =>
  z.preprocess((val) => {
    if (typeof val !== "string") return undefined;
    const trimmed = val.trim();
    if (trimmed.length === 0 || trimmed === "all") return undefined;
    return trimmed;
  }, z.string().max(maxLength).optional());

export const optionalBooleanFilter = z.preprocess((val) => {
  if (val === "" || val === null || val === undefined) return undefined;
  if (val === true || val === "true" || val === "on" || val === "1") return true;
  if (val === false || val === "false" || val === "0") return false;
  return val;
}, z.boolean().optional());

export const FeedFilterSchema = z.object({
  sort: FeedSortEnum.default("new"),
  timeRange: FeedTimeRangeEnum.default("all"),
  hub: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined || val === "all"
        ? undefined
        : val,
    GuidelineHubEnum.optional()
  ),
  guidelineSlug: optionalTrimmedString(120),
  channelId: optionalTrimmedString(120),
  researchAnchoredOnly: z.coerce.boolean().default(false),
  trainedOnly: z.coerce.boolean().default(false),
});

export type FeedSort = z.infer<typeof FeedSortEnum>;
export type FeedTimeRange = z.infer<typeof FeedTimeRangeEnum>;
export type FeedFilterInput = z.infer<typeof FeedFilterSchema>;

export function parseFeedUrlParams(search: string): {
  sort: FeedSort;
  timeRange: FeedTimeRange;
} {
  const params = new URLSearchParams(search);
  const sortResult = FeedSortEnum.safeParse(params.get("sort"));
  const timeRangeResult = FeedTimeRangeEnum.safeParse(params.get("t"));

  return {
    sort: sortResult.success ? sortResult.data : "new",
    timeRange: timeRangeResult.success ? timeRangeResult.data : "all",
  };
}

export const SEARCH_QUERY_MAX_LENGTH = 300;

export const HybridSearchSchema = z.object({
  q: z
    .string()
    .trim()
    .max(
      SEARCH_QUERY_MAX_LENGTH,
      `Query must be ${SEARCH_QUERY_MAX_LENGTH} characters or fewer`
    )
    .default(""),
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
  limit: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().int().min(1).max(50).default(48)
  ),
  page: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      const parsed = Number(val);
      if (!Number.isFinite(parsed) || Math.trunc(parsed) < 1) return 1;
      return Math.trunc(parsed);
    },
    z.number().int().min(1).default(1)
  ),
});

export type HybridSearchInput = z.infer<typeof HybridSearchSchema>;
