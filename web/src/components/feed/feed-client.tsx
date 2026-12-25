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
import type {
  CreatorVideoSummary,
  CuratedChannel,
} from "@/lib/queries/projections";

interface FeedClientProps {
  initialStudies: CreatorVideoSummary[];
  initialTotalCount?: number;
  initialCurrentPage?: number;
  initialTotalPages?: number;
  channels?: CuratedChannel[];
  guidelines?: GuidelineFilterOption[];
  guidelineNameBySlug?: Record<string, string>;
}

export function FeedClient({
  initialStudies,
  initialTotalCount,
  initialCurrentPage = 1,
  initialTotalPages,
  channels,
  guidelines,
  guidelineNameBySlug,
}: FeedClientProps) {
  const {
    tab,
    setTab,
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

  const isFirstServerSyncRef = React.useRef(true);
  const requestIdRef = React.useRef(0);
  const prevFilterKeyRef = React.useRef(
    `${tab}|${hub}|${guidelineSlug}|${channelId}|${researchAnchoredOnly}|${trainedOnly}`
  );

  React.useEffect(() => {
    const nextFilterKey = `${tab}|${hub}|${guidelineSlug}|${channelId}|${researchAnchoredOnly}|${trainedOnly}`;
    if (prevFilterKeyRef.current !== nextFilterKey) {
      prevFilterKeyRef.current = nextFilterKey;
      setCurrentPage(1);
    }
  }, [tab, hub, guidelineSlug, channelId, researchAnchoredOnly, trainedOnly]);

  React.useEffect(() => {
    if (!isServerPaginated) {
      return;
    }

    const isDefaultState =
      tab === "daily" &&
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
      tab,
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
    tab,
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
        const { data: votes } = await supabase
          .from("votes")
          .select("study_id")
          .eq("user_id", data.user.id);
        if (mounted && votes) {
          setVotedStudyIds(new Set(votes.map((v) => v.study_id)));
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
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let items = initialStudies.filter((study) => {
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
      if (tab === "weekly") {
        const publishedMs = Date.parse(study.published_at);
        if (!Number.isNaN(publishedMs) && nowMs - publishedMs > sevenDaysMs) {
          return false;
        }
      }
      return true;
    });

    items = [...items].sort((a, b) => {
      if (tab === "daily") {
        if (a.published_at !== b.published_at) {
          return b.published_at.localeCompare(a.published_at);
        }
        return b.upvote_count - a.upvote_count;
      }
      if (tab === "weekly") {
        if (a.upvote_count !== b.upvote_count) {
          return b.upvote_count - a.upvote_count;
        }
        return b.published_at.localeCompare(a.published_at);
      }
      // "top"
      if (a.upvote_count !== b.upvote_count) {
        return b.upvote_count - a.upvote_count;
      }
      if (a.comment_count !== b.comment_count) {
        return b.comment_count - a.comment_count;
      }
      return b.published_at.localeCompare(a.published_at);
    });

    return items;
  }, [
    initialStudies,
    tab,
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
        tab={tab}
        onTabChange={setTab}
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
            QUEST LOG EMPTY
          </p>
          <h2 className="mt-2 font-display text-lg font-bold text-ink">
            No matching creator videos found
          </h2>
          <p className="mx-auto mt-2 max-w-[65ch] text-sm text-muted">
            No published creator videos matched your current tab and filter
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
              guidelineNameBySlug={guidelineNameBySlug}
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
