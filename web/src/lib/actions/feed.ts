"use server";

import { z } from "zod";
import { FEED_PAGE_SIZE } from "@/lib/pagination";
import {
  getFeedStudiesPage,
  type FeedStudiesPageResult,
} from "@/lib/queries/studies";
import { FeedSortEnum, FeedTimeRangeEnum } from "@/lib/validations/search";

const FeedPageActionSchema = z.object({
  sort: FeedSortEnum.default("new"),
  timeRange: FeedTimeRangeEnum.default("all"),
  hub: z
    .enum([
      "Program Design & Volume",
      "Execution, Selection & Intensity",
      "Recovery, Nutrition & Progress",
    ])
    .nullable()
    .optional(),
  guidelineSlug: z.string().trim().min(1).max(120).nullable().optional(),
  channelId: z.string().trim().min(1).max(120).nullable().optional(),
  researchAnchoredOnly: z.boolean().optional(),
  trainedOnly: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
});

export type FeedPageActionInput = z.input<typeof FeedPageActionSchema>;

/**
 * Fetches a paginated slice of published creator videos with exact total count
 * for the main feed (/) while preserving ISR on initial page load.
 */
export async function getFeedStudiesPageAction(
  input: FeedPageActionInput
): Promise<FeedStudiesPageResult> {
  const parsed = FeedPageActionSchema.safeParse(input);
  if (!parsed.success) {
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  return getFeedStudiesPage({
    sort: parsed.data.sort,
    timeRange: parsed.data.timeRange,
    hub: parsed.data.hub ?? null,
    guidelineSlug: parsed.data.guidelineSlug ?? null,
    channelId: parsed.data.channelId ?? null,
    researchAnchoredOnly: parsed.data.researchAnchoredOnly,
    trainedOnly: parsed.data.trainedOnly,
    page: parsed.data.page,
    pageSize: FEED_PAGE_SIZE,
  });
}
