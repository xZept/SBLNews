import { cache } from "react";
import { z } from "zod";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import {
  AI_CITATION_STUDY_COLUMNS,
  STUDY_SUMMARY_COLUMNS,
  type AiCitationLabel,
  type AiCitationStudy,
  type ClaimStanceType,
  type CuratedChannel,
  type CursorPage,
  type ExtractedClaim,
  type GuidelineHubType,
  type ResearchAnchor,
  type StudyComment,
  type StudyDetail,
  type StudySummary,
} from "@/lib/queries/projections";
import {
  FeedSortEnum,
  FeedTimeRangeEnum,
  SEARCH_QUERY_MAX_LENGTH,
  type FeedSort,
  type FeedTimeRange,
} from "@/lib/validations/search";
import { FEED_PAGE_SIZE, clampPageNumber } from "@/lib/pagination";
import {
  GEMINI_EMBEDDING_MODEL,
  generateQueryEmbedding,
} from "@/lib/queries/embeddings";
import {
  detectSingleCreatorFromQuery,
  type CreatorDetectionRecord,
} from "@/lib/ai-search/creator-detection";
import { sanitizeTimestampSeconds } from "@/lib/ai-search/timestamps";

export { GEMINI_EMBEDDING_MODEL, generateQueryEmbedding };

const STUDY_DETAIL_COLUMNS = `
  ${STUDY_SUMMARY_COLUMNS},
  extracted_claims,
  limitations,
  ingestion_source,
  publication_status,
  created_at,
  updated_at
` as const;

const CURATED_CHANNEL_COLUMNS = `
  channel_id,
  uulf_playlist_id,
  display_name,
  channel_url,
  is_active,
  last_polled_at,
  last_poll_status,
  consecutive_failures
` as const;

const CREATOR_DETECTION_COLUMNS = `
  youtube_channel_id,
  display_name,
  handle,
  creator_slug
` as const;

const CURATED_CHANNEL_DETECTION_COLUMNS = `
  channel_id,
  display_name
` as const;

const UuidSchema = z.string().uuid();

const GuidelineHubSchema = z.enum([
  "Program Design & Volume",
  "Execution, Selection & Intensity",
  "Recovery, Nutrition & Progress",
]);

const OptionalStringSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined),
  z.string().max(120).optional()
);

const OptionalBooleanSchema = z.preprocess((val) => {
  if (val === "" || val === null || val === undefined) return undefined;
  if (val === true || val === "true" || val === "on" || val === "1") return true;
  if (val === false || val === "false" || val === "0") return false;
  return val;
}, z.boolean().optional());

const CreatorVideoSearchSchema = z.object({
  q: z
    .string()
    .trim()
    .max(
      SEARCH_QUERY_MAX_LENGTH,
      `Query must be ${SEARCH_QUERY_MAX_LENGTH} characters or fewer`
    )
    .default(""),
  hub: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    GuidelineHubSchema.optional()
  ),
  guidelineSlug: OptionalStringSchema,
  channelId: OptionalStringSchema,
  researchAnchoredOnly: OptionalBooleanSchema,
  trainedOnly: OptionalBooleanSchema,
  trained_only: OptionalBooleanSchema,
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

export type CreatorVideoSearchInput = z.input<typeof CreatorVideoSearchSchema>;

export interface PublishedStudiesCursor {
  published_at: string;
  id: string;
}

export interface PublishedStudiesPageParams {
  limit?: number;
  cursor?: PublishedStudiesCursor | null;
  hub?: GuidelineHubType | null;
  guidelineSlug?: string | null;
  channelId?: string | null;
  researchAnchoredOnly?: boolean;
  trainedOnly?: boolean;
}

function normalizeResearchAnchors(raw: unknown): ResearchAnchor[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      label: typeof item.label === "string" ? item.label : "",
      url: typeof item.url === "string" ? item.url : "",
      doi: typeof item.doi === "string" ? item.doi : null,
      pubmed_id: typeof item.pubmed_id === "string" ? item.pubmed_id : null,
    }))
    .filter((item) => item.label.length > 0 && item.url.length > 0);
}

function normalizeExtractedClaims(
  raw: unknown,
  durationSeconds?: number | null
): ExtractedClaim[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const startSec = sanitizeTimestampSeconds(
        item.start_seconds,
        durationSeconds
      );
      const stance: ClaimStanceType | null =
        item.stance === "agrees" ||
        item.stance === "dissents" ||
        item.stance === "nuanced"
          ? item.stance
          : null;
      return {
        claim: typeof item.claim === "string" ? item.claim : "",
        variable_slug:
          typeof item.variable_slug === "string" ? item.variable_slug : "",
        evidence_context:
          typeof item.evidence_context === "string" ? item.evidence_context : "",
        ...(startSec !== null ? { start_seconds: startSec } : {}),
        ...(stance !== null ? { stance } : {}),
      };
    })
    .filter((item) => item.claim.length > 0);
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

const HOT_CANDIDATE_LIMIT = 500;

const TIME_RANGE_DURATION_MS: Record<Exclude<FeedTimeRange, "all">, number> = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
};

/**
 * Resolves a feed time-range token into an ISO-8601 UTC cutoff timestamp,
 * or null when no lower bound should be applied ("all").
 */
export function resolveTimeRangeCutoffIso(
  timeRange: FeedTimeRange,
  nowMs: number = Date.now()
): string | null {
  if (timeRange === "all") {
    return null;
  }
  return new Date(nowMs - TIME_RANGE_DURATION_MS[timeRange]).toISOString();
}

/**
 * Computes a deterministic time-decayed engagement score for "hot" feed sorting.
 * Quantizes referenceMs to the start of the current UTC hour so scores remain stable
 * across cache hits and repeated requests within the same hour.
 */
export function computeFeedHotScore(
  study: Pick<StudySummary, "upvote_count" | "comment_count" | "published_at">,
  referenceMs: number
): number {
  const quantizedRefMs = Math.floor(referenceMs / 3_600_000) * 3_600_000;
  const publishedMs = new Date(study.published_at).getTime();
  const ageHours = Number.isFinite(publishedMs)
    ? Math.max(0, (quantizedRefMs - publishedMs) / 3_600_000)
    : 0;
  return (
    ((study.upvote_count ?? 0) + 2 * (study.comment_count ?? 0) + 1) /
    Math.pow(ageHours + 2, 1.5)
  );
}

type FeedSortableStudy = Pick<
  StudySummary,
  | "id"
  | "published_at"
  | "upvote_count"
  | "comment_count"
  | "has_research_anchor"
  | "cites_meta_analysis"
  | "cites_human_rct"
>;

function parsePublishedMs(publishedAt: string): number {
  const ms = new Date(publishedAt).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function compareIdDesc(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? 1 : -1;
}

/**
 * Deterministically sorts a copy of feed studies according to the requested FeedSort mode.
 * Never mutates the input array.
 */
export function sortFeedStudies<T extends FeedSortableStudy>(
  studies: T[],
  sort: FeedSort,
  referenceMs: number = Date.now()
): T[] {
  const hotScores =
    sort === "hot"
      ? new Map(
          studies.map((study) => [study, computeFeedHotScore(study, referenceMs)])
        )
      : null;

  return [...studies].sort((a, b) => {
    const aPub = parsePublishedMs(a.published_at);
    const bPub = parsePublishedMs(b.published_at);
    const aUp = a.upvote_count ?? 0;
    const bUp = b.upvote_count ?? 0;
    const aComments = a.comment_count ?? 0;
    const bComments = b.comment_count ?? 0;

    if (sort === "hot") {
      const aHot = hotScores?.get(a) ?? 0;
      const bHot = hotScores?.get(b) ?? 0;
      if (bHot !== aHot) return bHot - aHot;
      if (bPub !== aPub) return bPub - aPub;
      if (bUp !== aUp) return bUp - aUp;
      return compareIdDesc(a.id, b.id);
    }

    if (sort === "top") {
      if (bUp !== aUp) return bUp - aUp;
      if (bComments !== aComments) return bComments - aComments;
      if (bPub !== aPub) return bPub - aPub;
      return compareIdDesc(a.id, b.id);
    }

    if (sort === "comments") {
      if (bComments !== aComments) return bComments - aComments;
      if (bUp !== aUp) return bUp - aUp;
      if (bPub !== aPub) return bPub - aPub;
      return compareIdDesc(a.id, b.id);
    }

    if (sort === "relevance") {
      const anchorDiff =
        Number(Boolean(b.has_research_anchor)) -
        Number(Boolean(a.has_research_anchor));
      if (anchorDiff !== 0) return anchorDiff;
      const metaDiff =
        Number(Boolean(b.cites_meta_analysis)) -
        Number(Boolean(a.cites_meta_analysis));
      if (metaDiff !== 0) return metaDiff;
      const rctDiff =
        Number(Boolean(b.cites_human_rct)) - Number(Boolean(a.cites_human_rct));
      if (rctDiff !== 0) return rctDiff;
      if (bUp !== aUp) return bUp - aUp;
      if (bPub !== aPub) return bPub - aPub;
      return compareIdDesc(a.id, b.id);
    }

    // "new" (default)
    if (bPub !== aPub) return bPub - aPub;
    if (bUp !== aUp) return bUp - aUp;
    return compareIdDesc(a.id, b.id);
  });
}

export interface FeedStudiesPageParams {
  sort?: FeedSort;
  timeRange?: FeedTimeRange;
  page?: number | string;
  pageSize?: number;
  hub?: GuidelineHubType | null;
  guidelineSlug?: string | null;
  channelId?: string | null;
  researchAnchoredOnly?: boolean;
  trainedOnly?: boolean;
}

export interface FeedStudiesPageResult {
  items: StudySummary[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
}

function applyFeedSortOrder<
  T extends {
    order: (column: string, options: { ascending: boolean }) => T;
  },
>(query: T, sort: Exclude<FeedSort, "hot">): T {
  if (sort === "top") {
    return query
      .order("upvote_count", { ascending: false })
      .order("comment_count", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false });
  }
  if (sort === "comments") {
    return query
      .order("comment_count", { ascending: false })
      .order("upvote_count", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false });
  }
  if (sort === "relevance") {
    return query
      .order("has_research_anchor", { ascending: false })
      .order("cites_meta_analysis", { ascending: false })
      .order("cites_human_rct", { ascending: false })
      .order("upvote_count", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false });
  }
  return query
    .order("published_at", { ascending: false })
    .order("upvote_count", { ascending: false })
    .order("id", { ascending: false });
}

/**
 * Fetches a paginated slice of published creator videos for the main feed (/)
 * along with the exact matching total count in a single PostgREST request.
 * Uses the cookie-free public Supabase client and strictly projects
 * STUDY_SUMMARY_COLUMNS.
 */
export async function getFeedStudiesPage(
  params: FeedStudiesPageParams = {}
): Promise<FeedStudiesPageResult> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  const parsedSort = FeedSortEnum.safeParse(params.sort);
  const sort: FeedSort = parsedSort.success ? parsedSort.data : "new";
  const parsedTimeRange = FeedTimeRangeEnum.safeParse(params.timeRange);
  const timeRange: FeedTimeRange = parsedTimeRange.success
    ? parsedTimeRange.data
    : "all";

  const pageSize =
    typeof params.pageSize === "number" &&
    Number.isFinite(params.pageSize) &&
    params.pageSize > 0
      ? Math.min(50, Math.trunc(params.pageSize))
      : FEED_PAGE_SIZE;

  const rawPage = Number(params.page ?? 1);
  const requestedPage =
    Number.isFinite(rawPage) && Math.trunc(rawPage) >= 1
      ? Math.trunc(rawPage)
      : 1;

  const nowMs = Date.now();
  const cutoffIso = resolveTimeRangeCutoffIso(timeRange, nowMs);
  const supabase = createPublicClient();

  const createBaseStudiesQuery = (withCount: boolean) => {
    let query = supabase
      .from("studies")
      .select(STUDY_SUMMARY_COLUMNS, withCount ? { count: "exact" } : undefined)
      .eq("publication_status", "published");
    if (params.hub) {
      query = query.eq("primary_hub", params.hub);
    }
    if (params.guidelineSlug) {
      query = query.contains("matched_guideline_slugs", [params.guidelineSlug]);
    }
    if (params.channelId) {
      query = query.eq("channel_id", params.channelId);
    }
    if (params.researchAnchoredOnly) {
      query = query.eq("has_research_anchor", true);
    }
    if (params.trainedOnly) {
      query = query.eq("is_trained_population", true);
    }
    if (cutoffIso) {
      query = query.gte("published_at", cutoffIso);
    }
    return query;
  };

  if (sort === "hot") {
    const hotQuery = createBaseStudiesQuery(true)
      .order("published_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(HOT_CANDIDATE_LIMIT);

    const { data, count, error } = await hotQuery;

    if (error) {
      console.error("Error fetching hot feed studies page:", error.message);
      return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
    }

    const rows = (data ?? []) as StudySummary[];
    const totalCount = typeof count === "number" ? count : rows.length;
    if (totalCount === 0 || rows.length === 0) {
      return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
    }

    const sorted = sortFeedStudies(rows, "hot", nowMs);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const currentPage = clampPageNumber(requestedPage, totalCount, pageSize);
    const from = (currentPage - 1) * pageSize;

    return {
      items: sorted.slice(from, from + pageSize),
      totalCount,
      currentPage,
      totalPages,
    };
  }

  const from = (requestedPage - 1) * pageSize;
  const to = from + pageSize - 1;

  const dataQuery = applyFeedSortOrder(createBaseStudiesQuery(true), sort).range(
    from,
    to
  );

  const { data, count, error } = await dataQuery;

  if (error && error.code !== "PGRST103") {
    console.error("Error fetching feed studies page:", error.message);
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  const totalCount = typeof count === "number" ? count : 0;
  if (totalCount === 0) {
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (requestedPage > totalPages) {
    const currentPage = clampPageNumber(requestedPage, totalCount, pageSize);
    const clampedFrom = (currentPage - 1) * pageSize;
    const clampedTo = clampedFrom + pageSize - 1;

    const fallbackQuery = applyFeedSortOrder(
      createBaseStudiesQuery(false),
      sort
    ).range(clampedFrom, clampedTo);

    const { data: fallbackData, error: fallbackError } = await fallbackQuery;

    if (fallbackError) {
      console.error(
        "Error fetching clamped feed studies page:",
        fallbackError.message
      );
      return { items: [], totalCount, currentPage, totalPages };
    }

    return {
      items: (fallbackData ?? []) as StudySummary[],
      totalCount,
      currentPage,
      totalPages,
    };
  }

  return {
    items: (data ?? []) as StudySummary[],
    totalCount,
    currentPage: requestedPage,
    totalPages,
  };
}

/**
 * Fetches published creator videos for the ISR-cached main feed (/).
 * Uses the cookie-free public Supabase client and strictly projects
 * STUDY_SUMMARY_COLUMNS (excluding embedding, claims_search_text, and any raw transcript).
 */
export async function getFeedStudies(limit = 100): Promise<StudySummary[]> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("studies")
    .select(STUDY_SUMMARY_COLUMNS)
    .eq("publication_status", "published")
    .order("published_at", { ascending: false })
    .order("upvote_count", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Error fetching feed studies:", error.message);
    return [];
  }

  return (data ?? []) as StudySummary[];
}

/**
 * Fetches a cursor-paginated page of published creator videos for the feed
 * with optional deterministic hub, guideline variable, channel, research-anchor,
 * and trained-focus filters.
 */
export async function fetchPublishedStudiesPage(
  params: PublishedStudiesPageParams = {}
): Promise<CursorPage<StudySummary, PublishedStudiesCursor>> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return { items: [], nextCursor: null, hasMore: false };
  }

  const limit = Math.max(1, Math.min(50, Math.floor(params.limit ?? 12)));
  const supabase = createPublicClient();

  let query = supabase
    .from("studies")
    .select(STUDY_SUMMARY_COLUMNS)
    .eq("publication_status", "published");

  if (params.hub) {
    query = query.eq("primary_hub", params.hub);
  }
  if (params.guidelineSlug) {
    query = query.contains("matched_guideline_slugs", [params.guidelineSlug]);
  }
  if (params.channelId) {
    query = query.eq("channel_id", params.channelId);
  }
  if (params.researchAnchoredOnly) {
    query = query.eq("has_research_anchor", true);
  }
  if (params.trainedOnly) {
    query = query.eq("is_trained_population", true);
  }
  if (params.cursor) {
    query = query.or(
      `published_at.lt.${params.cursor.published_at},and(published_at.eq.${params.cursor.published_at},id.lt.${params.cursor.id})`
    );
  }

  const { data, error } = await query
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (error || !data) {
    if (error) {
      console.error("Error fetching published studies page:", error.message);
    }
    return { items: [], nextCursor: null, hasMore: false };
  }

  const rows = data as StudySummary[];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const lastItem = items[items.length - 1];

  return {
    items,
    nextCursor:
      hasMore && lastItem
        ? { published_at: lastItem.published_at, id: lastItem.id }
        : null,
    hasMore,
  };
}

/**
 * Fetches full structured metadata for a published creator video (/study/[id]) using
 * the cookie-free public Supabase client, memoized per request via React.cache.
 * Explicitly excludes `embedding`, `claims_search_text`, and unpublished records.
 */
export const getPublicStudyDetail = cache(
  async (id: string): Promise<StudyDetail | null> => {
    if (
      !UuidSchema.safeParse(id).success ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      return null;
    }

    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("studies")
      .select(STUDY_DETAIL_COLUMNS)
      .eq("id", id)
      .eq("publication_status", "published")
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as StudyDetail;
  }
);

export const fetchStudyDetail = getPublicStudyDetail;

/**
 * Fetches full structured metadata for a single creator video (/study/[id])
 * using the request-scoped authenticated client (allows admins to inspect pending records).
 * Explicitly excludes `embedding` and `claims_search_text`.
 */
export async function getStudyDetail(id: string): Promise<StudyDetail | null> {
  if (
    !UuidSchema.safeParse(id).success ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("studies")
    .select(STUDY_DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as StudyDetail;
}

/**
 * Fetches related published creator videos in the same Training Hub,
 * strictly projecting STUDY_SUMMARY_COLUMNS.
 */
export async function getRelatedStudies(
  study: Pick<StudySummary, "id" | "primary_hub">,
  limit = 4
): Promise<StudySummary[]> {
  if (
    !UuidSchema.safeParse(study.id).success ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("studies")
    .select(STUDY_SUMMARY_COLUMNS)
    .eq("publication_status", "published")
    .eq("primary_hub", study.primary_hub)
    .neq("id", study.id)
    .order("published_at", { ascending: false })
    .order("upvote_count", { ascending: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return data as StudySummary[];
}

/**
 * Fetches active curated creator channels from `public.curated_channels`
 * for feed/search filter dropdowns and attribution displays.
 */
export async function fetchCuratedChannels(): Promise<CuratedChannel[]> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("curated_channels")
    .select(CURATED_CHANNEL_COLUMNS)
    .eq("is_active", true)
    .order("display_name", { ascending: true });

  if (error || !data) {
    if (error) {
      console.error("Error fetching curated channels:", error.message);
    }
    return [];
  }

  return data as CuratedChannel[];
}

/**
 * Fetches nested discussion comments for a creator video, ordered chronologically.
 */
export async function getStudyComments(
  studyId: string
): Promise<StudyComment[]> {
  if (
    !UuidSchema.safeParse(studyId).success ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }

  const supabase = await createClient();
  const [
    { data, error },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase
      .from("comments")
      .select(
        `
        id,
        study_id,
        author_id,
        parent_comment_id,
        body,
        is_deleted,
        helpful_count,
        created_at,
        updated_at,
        author:profiles!comments_author_id_fkey (
          id,
          display_name,
          avatar_url,
          affiliation_role,
          aura_score
        )
      `
      )
      .eq("study_id", studyId)
      .order("created_at", { ascending: true }),
    supabase.auth.getUser(),
  ]);

  if (error || !data) {
    return [];
  }

  const commentIds = (data as Array<{ id: string }>).map((row) => row.id);
  const endorsedIds = new Set<string>();

  if (user && commentIds.length > 0) {
    const { data: endorsements } = await supabase
      .from("comment_endorsements")
      .select("comment_id")
      .eq("user_id", user.id)
      .in("comment_id", commentIds);

    if (endorsements) {
      for (const row of endorsements as Array<{ comment_id: string }>) {
        endorsedIds.add(row.comment_id);
      }
    }
  }

  return (data as unknown[]).map((row) => {
    const r = row as Record<string, unknown>;
    const authorRaw = Array.isArray(r.author) ? r.author[0] : r.author;
    const commentId = String(r.id ?? "");
    return {
      ...(r as unknown as Omit<StudyComment, "author" | "viewer_has_endorsed">),
      helpful_count:
        typeof r.helpful_count === "number" ? r.helpful_count : 0,
      viewer_has_endorsed: endorsedIds.has(commentId),
      author: authorRaw as StudyComment["author"],
    };
  });
}

export interface HybridSearchResult extends StudySummary {
  hybrid_score: number;
}

export interface HybridSearchResponse {
  results: HybridSearchResult[];
  usedSemantic: boolean;
}

/**
 * Fetches active creator metadata for deterministic single-creator search routing.
 * Reads `public.creators` with explicit projection and falls back to / merges
 * `public.curated_channels` where `is_active = true`.
 */
export async function fetchCreatorDetectionRecords(): Promise<
  CreatorDetectionRecord[]
> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }

  const supabase = createPublicClient();
  const byChannel = new Map<string, CreatorDetectionRecord>();

  const { data: creatorsData, error: creatorsError } = await supabase
    .from("creators")
    .select(CREATOR_DETECTION_COLUMNS)
    .eq("is_active", true);

  if (creatorsError) {
    console.error(
      "Error fetching creators for detection:",
      creatorsError.message
    );
  } else if (creatorsData) {
    for (const row of creatorsData as Array<{
      youtube_channel_id: string;
      display_name: string;
      handle: string | null;
      creator_slug: string | null;
    }>) {
      if (row.youtube_channel_id) {
        byChannel.set(row.youtube_channel_id, {
          channelId: row.youtube_channel_id,
          displayName: row.display_name,
          handle: row.handle,
          creatorSlug: row.creator_slug,
        });
      }
    }
  }

  const { data: channelsData, error: channelsError } = await supabase
    .from("curated_channels")
    .select(CURATED_CHANNEL_DETECTION_COLUMNS)
    .eq("is_active", true);

  if (channelsError) {
    console.error(
      "Error fetching curated channels for detection:",
      channelsError.message
    );
  } else if (channelsData) {
    for (const row of channelsData as Array<{
      channel_id: string;
      display_name: string;
    }>) {
      if (row.channel_id && !byChannel.has(row.channel_id)) {
        byChannel.set(row.channel_id, {
          channelId: row.channel_id,
          displayName: row.display_name,
        });
      }
    }
  }

  return Array.from(byChannel.values());
}

export interface HybridSearchOptions {
  precomputedEmbedding?: number[] | null;
}

/**
 * Executes hybrid keyword (tsvector) + semantic (pgvector) search via
 * the `search_studies_hybrid` PostgreSQL RPC, projecting summary columns only.
 * Automatically scopes unambiguous single-creator natural-language queries with
 * a 0-result fallback to unfiltered hybrid search reusing the same embedding.
 */
export async function searchStudiesHybrid(
  rawParams: Partial<CreatorVideoSearchInput>,
  options?: HybridSearchOptions
): Promise<HybridSearchResponse> {
  const parsed = CreatorVideoSearchSchema.safeParse(rawParams);
  if (!parsed.success) {
    return { results: [], usedSemantic: false };
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return { results: [], usedSemantic: false };
  }

  const params = parsed.data;
  const embedding =
    options && "precomputedEmbedding" in options
      ? (options.precomputedEmbedding ?? null)
      : params.q
        ? await generateQueryEmbedding(params.q)
        : null;
  const queryEmbeddingParam = embedding ? `[${embedding.join(",")}]` : null;

  let detectedSource: "explicit" | "auto" | "none" = params.channelId
    ? "explicit"
    : "none";
  let effectiveChannelId: string | null = params.channelId ?? null;

  if (!params.channelId && params.q) {
    const creators = await fetchCreatorDetectionRecords();
    const detected = detectSingleCreatorFromQuery(
      params.q,
      creators,
      params.channelId
    );
    detectedSource = detected.source;
    effectiveChannelId = detected.channelId ?? null;
  }

  const supabase = createPublicClient();
  const baseRpcArgs = {
    query_text: params.q,
    query_embedding: queryEmbeddingParam,
    filter_hub: params.hub ?? null,
    filter_guideline_slug: params.guidelineSlug ?? null,
    filter_research_anchored_only: params.researchAnchoredOnly ?? null,
    filter_trained_only: params.trainedOnly ?? params.trained_only ?? null,
    match_limit: params.limit,
  };

  const { data, error } = await supabase.rpc("search_studies_hybrid", {
    ...baseRpcArgs,
    filter_channel_id: effectiveChannelId,
  });

  if (error || !data) {
    if (error) {
      console.error("Error running search_studies_hybrid:", error.message);
    }
    return { results: [], usedSemantic: false };
  }

  const rows = data as HybridSearchResult[];
  if (detectedSource === "auto" && rows.length === 0) {
    const { data: fallbackData, error: fallbackError } = await supabase.rpc(
      "search_studies_hybrid",
      {
        ...baseRpcArgs,
        filter_channel_id: null,
      }
    );

    if (fallbackError || !fallbackData) {
      if (fallbackError) {
        console.error(
          "Error running unfiltered search_studies_hybrid fallback:",
          fallbackError.message
        );
      }
      return { results: [], usedSemantic: false };
    }

    return {
      results: fallbackData as HybridSearchResult[],
      usedSemantic: embedding !== null,
    };
  }

  return {
    results: rows,
    usedSemantic: embedding !== null,
  };
}

const CITATION_LABELS: readonly AiCitationLabel[] = [
  "S1",
  "S2",
  "S3",
  "S4",
  "S5",
];

/**
 * Retrieves the top 3-5 deterministically ranked published creator videos for AI
 * synthesis using `search_studies_hybrid` and enriches them with `extracted_claims`
 * and `limitations` via `AI_CITATION_STUDY_COLUMNS`
 * (strictly excluding `embedding`, `claims_search_text`, and any raw transcript).
 */
export async function getAiCitationStudies(
  rawParams: Partial<CreatorVideoSearchInput>,
  limit = 5,
  options?: HybridSearchOptions
): Promise<AiCitationStudy[]> {
  const clampedLimit = Math.max(3, Math.min(5, Math.floor(limit)));
  const { results } = await searchStudiesHybrid(
    {
      ...rawParams,
      limit: clampedLimit,
    },
    options
  );

  if (results.length === 0) {
    return [];
  }

  const topResults = results.slice(0, clampedLimit);
  const studyIds = topResults.map((study) => study.id);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("studies")
    .select(AI_CITATION_STUDY_COLUMNS)
    .eq("publication_status", "published")
    .in("id", studyIds);

  if (error || !data) {
    if (error) {
      console.error("Error fetching AI citation study details:", error.message);
    }
    return topResults.map((study, index) => ({
      citation_label: CITATION_LABELS[index] ?? "S5",
      id: study.id,
      youtube_video_id: study.youtube_video_id,
      channel_id: study.channel_id ?? null,
      creator_name: study.creator_name,
      title: study.title,
      publication_year: study.publication_year,
      published_at: study.published_at,
      primary_url: study.primary_url,
      duration_seconds: study.duration_seconds,
      primary_hub: study.primary_hub,
      matched_guideline_slugs: normalizeStringArray(study.matched_guideline_slugs),
      summary_takeaway: study.summary_takeaway,
      extracted_claims: [],
      limitations: [],
      research_anchors: normalizeResearchAnchors(study.research_anchors),
      is_trained_population: study.is_trained_population,
    }));
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of data as unknown as Array<Record<string, unknown>>) {
    if (typeof row.id === "string") {
      byId.set(row.id, row);
    }
  }

  return topResults.map((fallback, index) => {
    const row = byId.get(fallback.id);

    return {
      citation_label: CITATION_LABELS[index] ?? "S5",
      id: fallback.id,
      youtube_video_id:
        typeof row?.youtube_video_id === "string"
          ? row.youtube_video_id
          : fallback.youtube_video_id,
      channel_id:
        typeof row?.channel_id === "string"
          ? row.channel_id
          : (fallback.channel_id ?? null),
      creator_name:
        typeof row?.creator_name === "string"
          ? row.creator_name
          : fallback.creator_name,
      title: typeof row?.title === "string" ? row.title : fallback.title,
      publication_year:
        typeof row?.publication_year === "number"
          ? row.publication_year
          : fallback.publication_year,
      published_at:
        typeof row?.published_at === "string"
          ? row.published_at
          : fallback.published_at,
      primary_url:
        typeof row?.primary_url === "string"
          ? row.primary_url
          : fallback.primary_url,
      duration_seconds:
        typeof row?.duration_seconds === "number"
          ? row.duration_seconds
          : fallback.duration_seconds,
      primary_hub:
        typeof row?.primary_hub === "string"
          ? (row.primary_hub as GuidelineHubType)
          : fallback.primary_hub,
      matched_guideline_slugs: row?.matched_guideline_slugs
        ? normalizeStringArray(row.matched_guideline_slugs)
        : normalizeStringArray(fallback.matched_guideline_slugs),
      summary_takeaway:
        typeof row?.summary_takeaway === "string"
          ? row.summary_takeaway
          : fallback.summary_takeaway,
      extracted_claims: normalizeExtractedClaims(
        row?.extracted_claims,
        typeof row?.duration_seconds === "number"
          ? row.duration_seconds
          : fallback.duration_seconds
      ),
      limitations: normalizeStringArray(row?.limitations),
      research_anchors: row?.research_anchors
        ? normalizeResearchAnchors(row.research_anchors)
        : normalizeResearchAnchors(fallback.research_anchors),
      is_trained_population:
        typeof row?.is_trained_population === "boolean"
          ? row.is_trained_population
          : fallback.is_trained_population,
    };
  });
}
