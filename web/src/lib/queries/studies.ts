import { cache } from "react";
import { z } from "zod";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import {
  AI_CITATION_STUDY_COLUMNS,
  STUDY_SUMMARY_COLUMNS,
  type AiCitationLabel,
  type AiCitationStudy,
  type CuratedChannel,
  type CursorPage,
  type ExtractedClaim,
  type GuidelineHubType,
  type ResearchAnchor,
  type StudyComment,
  type StudyDetail,
  type StudySummary,
} from "@/lib/queries/projections";
import { SEARCH_QUERY_MAX_LENGTH, type FeedTab } from "@/lib/validations/search";
import { FEED_PAGE_SIZE, clampPageNumber } from "@/lib/pagination";
import {
  GEMINI_EMBEDDING_MODEL,
  generateQueryEmbedding,
} from "@/lib/queries/embeddings";
import {
  detectSingleCreatorFromQuery,
  type CreatorDetectionRecord,
} from "@/lib/ai-search/creator-detection";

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

function normalizeExtractedClaims(raw: unknown): ExtractedClaim[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      claim: typeof item.claim === "string" ? item.claim : "",
      variable_slug: typeof item.variable_slug === "string" ? item.variable_slug : "",
      evidence_context:
        typeof item.evidence_context === "string" ? item.evidence_context : "",
    }))
    .filter((item) => item.claim.length > 0);
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

export interface FeedStudiesPageParams {
  tab?: FeedTab;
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

/**
 * Fetches a paginated slice of published creator videos for the main feed (/)
 * along with the exact matching total count across the entire database.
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

  const tab: FeedTab =
    params.tab === "weekly" || params.tab === "top" ? params.tab : "daily";
  const pageSize =
    typeof params.pageSize === "number" &&
    Number.isFinite(params.pageSize) &&
    params.pageSize > 0
      ? Math.min(50, Math.trunc(params.pageSize))
      : FEED_PAGE_SIZE;

  const supabase = createPublicClient();
  const sevenDaysAgoIso =
    tab === "weekly"
      ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      : null;

  let countQuery = supabase
    .from("studies")
    .select("id", { head: true, count: "exact" })
    .eq("publication_status", "published");

  if (params.hub) {
    countQuery = countQuery.eq("primary_hub", params.hub);
  }
  if (params.guidelineSlug) {
    countQuery = countQuery.contains("matched_guideline_slugs", [
      params.guidelineSlug,
    ]);
  }
  if (params.channelId) {
    countQuery = countQuery.eq("channel_id", params.channelId);
  }
  if (params.researchAnchoredOnly) {
    countQuery = countQuery.eq("has_research_anchor", true);
  }
  if (params.trainedOnly) {
    countQuery = countQuery.eq("is_trained_population", true);
  }
  if (sevenDaysAgoIso) {
    countQuery = countQuery.gte("published_at", sevenDaysAgoIso);
  }

  const { count, error: countError } = await countQuery;

  if (countError) {
    console.error("Error counting feed studies:", countError.message);
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  const totalCount = typeof count === "number" ? count : 0;
  if (totalCount === 0) {
    return { items: [], totalCount: 0, currentPage: 1, totalPages: 1 };
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = clampPageNumber(params.page ?? 1, totalCount, pageSize);
  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;

  let dataQuery = supabase
    .from("studies")
    .select(STUDY_SUMMARY_COLUMNS)
    .eq("publication_status", "published");

  if (params.hub) {
    dataQuery = dataQuery.eq("primary_hub", params.hub);
  }
  if (params.guidelineSlug) {
    dataQuery = dataQuery.contains("matched_guideline_slugs", [
      params.guidelineSlug,
    ]);
  }
  if (params.channelId) {
    dataQuery = dataQuery.eq("channel_id", params.channelId);
  }
  if (params.researchAnchoredOnly) {
    dataQuery = dataQuery.eq("has_research_anchor", true);
  }
  if (params.trainedOnly) {
    dataQuery = dataQuery.eq("is_trained_population", true);
  }
  if (sevenDaysAgoIso) {
    dataQuery = dataQuery.gte("published_at", sevenDaysAgoIso);
  }

  if (tab === "weekly") {
    dataQuery = dataQuery
      .order("upvote_count", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false });
  } else if (tab === "top") {
    dataQuery = dataQuery
      .order("upvote_count", { ascending: false })
      .order("comment_count", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id", { ascending: false });
  } else {
    dataQuery = dataQuery
      .order("published_at", { ascending: false })
      .order("upvote_count", { ascending: false })
      .order("id", { ascending: false });
  }

  const { data, error } = await dataQuery.range(from, to);

  if (error) {
    console.error("Error fetching feed studies page:", error.message);
    return { items: [], totalCount, currentPage, totalPages };
  }

  return {
    items: (data ?? []) as StudySummary[],
    totalCount,
    currentPage,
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

/**
 * Executes hybrid keyword (tsvector) + semantic (pgvector) search via
 * the `search_studies_hybrid` PostgreSQL RPC, projecting summary columns only.
 * Automatically scopes unambiguous single-creator natural-language queries with
 * a 0-result fallback to unfiltered hybrid search reusing the same embedding.
 */
export async function searchStudiesHybrid(
  rawParams: Partial<CreatorVideoSearchInput>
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
  const embedding = params.q ? await generateQueryEmbedding(params.q) : null;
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
  limit = 5
): Promise<AiCitationStudy[]> {
  const clampedLimit = Math.max(3, Math.min(5, Math.floor(limit)));
  const { results } = await searchStudiesHybrid({
    ...rawParams,
    limit: clampedLimit,
  });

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
      creator_name: study.creator_name,
      title: study.title,
      publication_year: study.publication_year,
      published_at: study.published_at,
      primary_url: study.primary_url,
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
      extracted_claims: normalizeExtractedClaims(row?.extracted_claims),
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
