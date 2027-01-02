"use server";

import { z } from "zod";
import { FEED_PAGE_SIZE, paginateItems } from "@/lib/pagination";
import type { CreatorVideoSummary } from "@/lib/queries/projections";
import { searchStudiesHybrid } from "@/lib/queries/studies";
import { GuidelineHubEnum } from "@/lib/validations/search";

const CreatorSearchActionSchema = z.object({
  channelId: z
    .string()
    .trim()
    .regex(/^UC[A-Za-z0-9_-]{22}$/, "Valid YouTube channel ID is required"),
  q: z.string().trim().min(1).max(300),
  hub: GuidelineHubEnum.nullable().optional(),
  guidelineSlug: z.string().trim().min(1).max(120).nullable().optional(),
  researchAnchoredOnly: z.boolean().optional(),
  trainedOnly: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
});

export interface CreatorSearchPageResult {
  items: CreatorVideoSummary[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  usedSemantic: boolean;
}

const EMPTY_RESULT: CreatorSearchPageResult = {
  items: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  usedSemantic: false,
};

/**
 * Executes inline creator-scoped public hybrid search (`keyword + pgvector`)
 * locked strictly to a validated YouTube `channelId` and paginated to
 * `FEED_PAGE_SIZE`.
 */
export async function searchCreatorVideosAction(
  input: unknown
): Promise<CreatorSearchPageResult> {
  const parsed = CreatorSearchActionSchema.safeParse(input);
  if (!parsed.success) {
    return EMPTY_RESULT;
  }

  try {
    const { results, usedSemantic } = await searchStudiesHybrid({
      q: parsed.data.q,
      channelId: parsed.data.channelId,
      hub: parsed.data.hub ?? undefined,
      guidelineSlug: parsed.data.guidelineSlug ?? undefined,
      researchAnchoredOnly: parsed.data.researchAnchoredOnly,
      trainedOnly: parsed.data.trainedOnly,
      limit: 50,
    });

    const scopedResults = results.filter(
      (row) => row.channel_id === parsed.data.channelId
    );

    const paginated = paginateItems(
      scopedResults,
      parsed.data.page,
      FEED_PAGE_SIZE
    );

    return {
      items: paginated.items,
      totalCount: paginated.totalItems,
      currentPage: paginated.currentPage,
      totalPages: paginated.totalPages,
      usedSemantic,
    };
  } catch (error) {
    console.error(
      "Error running searchCreatorVideosAction:",
      error instanceof Error ? error.message : String(error)
    );
    return EMPTY_RESULT;
  }
}
