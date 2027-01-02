"use client";

import * as React from "react";
import {
  useFeedFilter,
  type GuidelineFilterOption,
} from "@/components/feed/feed-filter-context";
import { FilterBar } from "@/components/feed/filter-bar";
import { StudyCard } from "@/components/feed/study-card";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ArcadePagination } from "@/components/ui/arcade-pagination";
import { Button } from "@/components/ui/button";
import { getFeedStudiesPageAction } from "@/lib/actions/feed";
import { FEED_PAGE_SIZE, paginateItems } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/client";
import {
  parseFeedUrlParams,
  type FeedSort,
  type FeedTimeRange,
} from "@/lib/validations/search";
import type {
  CreatorVideoSummary,
  CuratedChannel,
} from "@/lib/queries/projections";

const TIME_RANGE_DURATION_MS: Record<Exclude<FeedTimeRange, "all">, number> = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
};

function resolveTimeRangeCutoffIso(
  timeRange: FeedTimeRange,
  nowMs: number = Date.now()
): string | null {
  if (timeRange === "all") {
    return null;
  }
  return new Date(nowMs - TIME_RANGE_DURATION_MS[timeRange]).toISOString();
}

function computeFeedHotScore(
  study: Pick<
    CreatorVideoSummary,
    "upvote_count" | "comment_count" | "published_at"
  >,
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

function parsePublishedMs(publishedAt: string): number {
  const ms = new Date(publishedAt).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function compareIdDesc(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? 1 : -1;
}

function sortFeedStudies<T extends CreatorVideoSummary>(
  studies: T[],
  sort: FeedSort,
  referenceMs: number = Date.now()
): T[] {
  const hotScores =
    sort === "hot"
      ? new Map(
          studies.map((study) => [
            study,
            computeFeedHotScore(study, referenceMs),
          ])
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

interface FeedClientProps {
  initialStudies: CreatorVideoSummary[];
  initialTotalCount?: number;
  initialCurrentPage?: number;
  initialTotalPages?: number;
  channels?: CuratedChannel[];
  guidelines?: GuidelineFilterOption[];
  guidelineNameBySlug?: Record<string, string>;
  creatorSlugByChannelId?: Readonly<Record<string, string>>;
}

export function FeedClient({
  initialStudies,
  initialTotalCount,
  initialCurrentPage = 1,
  initialTotalPages,
  channels,
  guidelines,
  guidelineNameBySlug,
  creatorSlugByChannelId,
}: FeedClientProps) {
  const {
    sort,
    setSort,
    timeRange,
    setTimeRange,
    hub,
    setHub,
    guidelineSlug,
    setGuidelineSlug,
    channelId,
    setChannelId,
    researchAnchoredOnly,
    setResearchAnchoredOnly,
    trainedOnly,
    setTrainedOnly,
    resetFilters,
    setTotalCount,
    channels: ctxChannels,
    guidelines: ctxGuidelines,
  } = useFeedFilter();
  const isServerPaginated = typeof initialTotalCount === "number";
  const resolvedInitialTotal = initialTotalCount ?? initialStudies.length;
  const resolvedInitialTotalPages =
    initialTotalPages ??
    Math.max(1, Math.ceil(resolvedInitialTotal / FEED_PAGE_SIZE));

  const [currentPage, setCurrentPage] = React.useState(initialCurrentPage);
  const [serverItems, setServerItems] =
    React.useState<CreatorVideoSummary[]>(initialStudies);
  const [serverTotalCount, setServerTotalCount] =
    React.useState<number>(resolvedInitialTotal);
  const [serverTotalPages, setServerTotalPages] = React.useState<number>(
    resolvedInitialTotalPages
  );
  const [isLoadingPage, setIsLoadingPage] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [votedStudyIds, setVotedStudyIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [bookmarkedStudyIds, setBookmarkedStudyIds] = React.useState<
    Set<string>
  >(() => new Set());

  const isFirstServerSyncRef = React.useRef(true);
  const requestIdRef = React.useRef(0);
  const prevFilterKeyRef = React.useRef(
    `${sort}|${timeRange}|${hub}|${guidelineSlug}|${channelId}|${researchAnchoredOnly}|${trainedOnly}`
  );

  React.useEffect(() => {
    const parsed = parseFeedUrlParams(window.location.search);
    if (parsed.sort !== "new") {
      setSort(parsed.sort);
    }
    if (parsed.timeRange !== "all") {
      setTimeRange(parsed.timeRange);
    }
  }, [setSort, setTimeRange]);

  React.useEffect(() => {
    const nextFilterKey = `${sort}|${timeRange}|${hub}|${guidelineSlug}|${channelId}|${researchAnchoredOnly}|${trainedOnly}`;
    if (prevFilterKeyRef.current !== nextFilterKey) {
      prevFilterKeyRef.current = nextFilterKey;
      setCurrentPage(1);
    }
  }, [
    sort,
    timeRange,
    hub,
    guidelineSlug,
    channelId,
    researchAnchoredOnly,
    trainedOnly,
  ]);

  React.useEffect(() => {
    if (!isServerPaginated) {
      return;
    }

    const isDefaultState =
      sort === "new" &&
      timeRange === "all" &&
      hub === "all" &&
      guidelineSlug === "all" &&
      channelId === "all" &&
      !researchAnchoredOnly &&
      !trainedOnly &&
      currentPage === initialCurrentPage;

    if (isFirstServerSyncRef.current) {
      isFirstServerSyncRef.current = false;
      if (isDefaultState) {
        return;
      }
    }

    const requestId = ++requestIdRef.current;
    setIsLoadingPage(true);
    setFetchError(null);

    getFeedStudiesPageAction({
      sort,
      timeRange,
      hub: hub === "all" ? null : hub,
      guidelineSlug: guidelineSlug === "all" ? null : guidelineSlug,
      channelId: channelId === "all" ? null : channelId,
      researchAnchoredOnly,
      trainedOnly,
      page: currentPage,
    })
      .then((data) => {
        if (requestId !== requestIdRef.current) return;
        setServerItems(data.items);
        setServerTotalCount(data.totalCount);
        setServerTotalPages(data.totalPages);
        if (data.currentPage !== currentPage) {
          setCurrentPage(data.currentPage);
        }
        setIsLoadingPage(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        console.error("Error loading feed page:", err);
        setFetchError("Could not load creator videos. Please try again.");
        setIsLoadingPage(false);
      });
  }, [
    isServerPaginated,
    sort,
    timeRange,
    hub,
    guidelineSlug,
    channelId,
    researchAnchoredOnly,
    trainedOnly,
    currentPage,
    initialCurrentPage,
  ]);

  React.useEffect(() => {
    let mounted = true;
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(async ({ data }) => {
        if (!mounted || !data.user) return;
        const [{ data: votes }, { data: bookmarks }] = await Promise.all([
          supabase
            .from("votes")
            .select("study_id")
            .eq("user_id", data.user.id),
          supabase
            .from("user_bookmarks")
            .select("study_id")
            .eq("user_id", data.user.id),
        ]);
        if (mounted && votes) {
          setVotedStudyIds(new Set(votes.map((v) => v.study_id)));
        }
        if (mounted && bookmarks) {
          setBookmarkedStudyIds(new Set(bookmarks.map((b) => b.study_id)));
        }
      });
    } catch {
      // Env vars may be absent in local static preview
    }
    return () => {
      mounted = false;
    };
  }, []);

  const filteredAndSorted = React.useMemo(() => {
    const nowMs = Date.now();
    const cutoffIso = resolveTimeRangeCutoffIso(timeRange, nowMs);
    const cutoffMs = cutoffIso ? Date.parse(cutoffIso) : null;

    const items = initialStudies.filter((study) => {
      if (hub !== "all" && study.primary_hub !== hub) {
        return false;
      }
      if (
        guidelineSlug !== "all" &&
        !study.matched_guideline_slugs.includes(guidelineSlug)
      ) {
        return false;
      }
      if (channelId !== "all" && study.channel_id !== channelId) {
        return false;
      }
      if (researchAnchoredOnly && !study.has_research_anchor) {
        return false;
      }
      if (trainedOnly && !study.is_trained_population) {
        return false;
      }
      if (cutoffMs !== null) {
        const publishedMs = Date.parse(study.published_at);
        if (!Number.isNaN(publishedMs) && publishedMs < cutoffMs) {
          return false;
        }
      }
      return true;
    });

    return sortFeedStudies(items, sort, nowMs);
  }, [
    initialStudies,
    sort,
    timeRange,
    hub,
    guidelineSlug,
    channelId,
    researchAnchoredOnly,
    trainedOnly,
  ]);

  const paginated = React.useMemo(() => {
    if (isServerPaginated) {
      return {
        items: serverItems,
        currentPage,
        totalPages: serverTotalPages,
        totalItems: serverTotalCount,
        hasPrevPage: currentPage > 1,
        hasNextPage: currentPage < serverTotalPages,
      };
    }
    return paginateItems(filteredAndSorted, currentPage, FEED_PAGE_SIZE);
  }, [
    isServerPaginated,
    serverItems,
    serverTotalCount,
    serverTotalPages,
    filteredAndSorted,
    currentPage,
  ]);

  const effectiveTotalCount = isServerPaginated
    ? serverTotalCount
    : filteredAndSorted.length;

  React.useEffect(() => {
    setTotalCount(effectiveTotalCount);
  }, [effectiveTotalCount, setTotalCount]);

  function handleResetFilters() {
    resetFilters();
    setCurrentPage(1);
  }

  return (
    <div className="min-w-0">
      <FilterBar
        mode="filters-only"
        sort={sort}
        onSortChange={setSort}
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        hub={hub}
        onHubChange={setHub}
        guidelineSlug={guidelineSlug}
        onGuidelineSlugChange={setGuidelineSlug}
        channelId={channelId}
        onChannelIdChange={setChannelId}
        researchAnchoredOnly={researchAnchoredOnly}
        onResearchAnchoredOnlyChange={setResearchAnchoredOnly}
        trainedOnly={trainedOnly}
        onTrainedOnlyChange={setTrainedOnly}
        totalCount={effectiveTotalCount}
        channels={channels ?? ctxChannels}
        guidelines={guidelines ?? ctxGuidelines}
      />

      {fetchError && (
        <div
          role="alert"
          className="mb-4 rounded-sm border-2 border-border bg-badge-abstract px-4 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {fetchError}
        </div>
      )}

      {effectiveTotalCount === 0 && !isLoadingPage ? (
        <div className="border-b border-divider py-12 text-center">
          <div className="mb-3 flex justify-center">
            <BrandLogo size="md" />
          </div>
          <p className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
            NO VIDEOS FOUND
          </p>
          <h2 className="mt-2 font-display text-lg font-bold text-ink">
            No matching creator videos found
          </h2>
          <p className="mx-auto mt-2 max-w-[65ch] text-sm text-muted">
            No published creator videos matched your current sort and filter
            combination.
          </p>
          <Button
            type="button"
            variant="primary"
            className="mt-5"
            onClick={handleResetFilters}
          >
            Reset filters
          </Button>
        </div>
      ) : (
        <div
          aria-busy={isLoadingPage}
          className={isLoadingPage ? "space-y-4 opacity-60" : "space-y-4"}
        >
          {paginated.items.map((study) => (
            <StudyCard
              key={study.id}
              study={study}
              initialVoted={votedStudyIds.has(study.id)}
              initialBookmarked={bookmarkedStudyIds.has(study.id)}
              guidelineNameBySlug={guidelineNameBySlug}
              creatorSlugByChannelId={creatorSlugByChannelId}
            />
          ))}
          <ArcadePagination
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            onPageChange={setCurrentPage}
            className="mt-6"
          />
        </div>
      )}
    </div>
  );
}
