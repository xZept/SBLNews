"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type GuidelineFilterOption } from "@/components/feed/feed-filter-context";
import { StudyCard } from "@/components/feed/study-card";
import { BrandLogo } from "@/components/layout/brand-logo";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import {
  buildAskAiReturnPath,
  buildStandardSearchPath,
} from "@/components/search/ask-ai-oauth-prompt";
import { ArcadePagination } from "@/components/ui/arcade-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  RotateCcw,
  Search,
  TerminalCrystal,
  X,
} from "@/components/ui/pixel-icons";
import { searchCreatorVideosAction } from "@/lib/actions/creators";
import { getFeedStudiesPageAction } from "@/lib/actions/feed";
import {
  APP_COPY,
  EXPERIENCE_LEVEL_OPTIONS,
  type ExperienceLevelFilter,
} from "@/lib/copy";
import type { PublicCreatorProfile } from "@/lib/queries/creators";
import type {
  CreatorVideoSummary,
  GuidelineHubType,
} from "@/lib/queries/projections";
import type { FeedStudiesPageResult } from "@/lib/queries/studies";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  AI_QUERY_MAX_LENGTH,
  AI_QUERY_MIN_LENGTH,
} from "@/lib/validations/ai-search";
import type { FeedSort, FeedTimeRange } from "@/lib/validations/search";

const FEED_SORT_OPTIONS: { value: FeedSort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "hot", label: "Hot" },
  { value: "top", label: "Top" },
  { value: "new", label: "New" },
  { value: "comments", label: "Comment Count" },
];

const FEED_TIME_RANGE_OPTIONS: { value: FeedTimeRange; label: string }[] = [
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
  { value: "all", label: "All Time" },
];

const HUB_FILTER_PILLS: { value: GuidelineHubType | "all"; label: string }[] = [
  { value: "all", label: "All Hubs" },
  { value: "Program Design & Volume", label: "Program Design & Volume" },
  {
    value: "Execution, Selection & Intensity",
    label: "Execution & Intensity",
  },
  {
    value: "Recovery, Nutrition & Progress",
    label: "Recovery & Nutrition",
  },
];

export interface CreatorPageClientProps {
  creator: PublicCreatorProfile;
  initialFeedPage: FeedStudiesPageResult;
  guidelines: GuidelineFilterOption[];
  guidelineNameBySlug: Readonly<Record<string, string>>;
  creatorSlugByChannelId?: Readonly<Record<string, string>>;
}

export function CreatorPageClient({
  creator,
  initialFeedPage,
  guidelines,
  guidelineNameBySlug,
  creatorSlugByChannelId,
}: CreatorPageClientProps) {
  const router = useRouter();
  const { isNerdMode } = useDisplayMode();

  const [searchInput, setSearchInput] = React.useState("");
  const [activeSearchQuery, setActiveSearchQuery] = React.useState("");
  const [sort, setSort] = React.useState<FeedSort>("new");
  const [timeRange, setTimeRange] = React.useState<FeedTimeRange>("all");
  const [hub, setHub] = React.useState<GuidelineHubType | "all">("all");
  const [guidelineSlug, setGuidelineSlug] = React.useState<string | "all">(
    "all"
  );
  const [researchAnchoredOnly, setResearchAnchoredOnly] = React.useState(false);
  const [trainedOnly, setTrainedOnly] = React.useState(false);
  const [currentPage, setCurrentPage] = React.useState(
    initialFeedPage.currentPage
  );

  const [items, setItems] = React.useState<CreatorVideoSummary[]>(
    initialFeedPage.items
  );
  const [totalCount, setTotalCount] = React.useState<number>(
    initialFeedPage.totalCount
  );
  const [totalPages, setTotalPages] = React.useState<number>(
    initialFeedPage.totalPages
  );
  const [usedSemantic, setUsedSemantic] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );

  const [votedStudyIds, setVotedStudyIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [bookmarkedStudyIds, setBookmarkedStudyIds] = React.useState<
    Set<string>
  >(() => new Set());

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const isFirstFetchRef = React.useRef(true);
  const requestIdRef = React.useRef(0);

  const isSearchMode = activeSearchQuery.length > 0;

  const hasActiveFilters =
    sort !== "new" ||
    timeRange !== "all" ||
    hub !== "all" ||
    guidelineSlug !== "all" ||
    researchAnchoredOnly ||
    trainedOnly;

  const visibleGuidelines = React.useMemo(() => {
    if (hub === "all") {
      return guidelines;
    }
    return guidelines.filter((g) => g.hub === hub);
  }, [guidelines, hub]);

  const experienceLevel: ExperienceLevelFilter = trainedOnly
    ? "intermediate"
    : "all";

  // Hydrate viewer upvotes and bookmarks on the client (mirrors FeedClient).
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

  // Fetch browse page or creator-scoped hybrid search page whenever mode/filters/page change.
  React.useEffect(() => {
    const isInitialDefaultState =
      activeSearchQuery === "" &&
      sort === "new" &&
      timeRange === "all" &&
      hub === "all" &&
      guidelineSlug === "all" &&
      !researchAnchoredOnly &&
      !trainedOnly &&
      currentPage === initialFeedPage.currentPage;

    if (isFirstFetchRef.current) {
      isFirstFetchRef.current = false;
      if (isInitialDefaultState) {
        return;
      }
    }

    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setFetchError(null);

    if (activeSearchQuery.length > 0) {
      searchCreatorVideosAction({
        channelId: creator.channelId,
        q: activeSearchQuery,
        hub: hub === "all" ? null : hub,
        guidelineSlug: guidelineSlug === "all" ? null : guidelineSlug,
        researchAnchoredOnly,
        trainedOnly,
        page: currentPage,
      })
        .then((data) => {
          if (requestId !== requestIdRef.current) return;
          setItems(data.items);
          setTotalCount(data.totalCount);
          setTotalPages(data.totalPages);
          setUsedSemantic(data.usedSemantic);
          if (data.currentPage !== currentPage) {
            setCurrentPage(data.currentPage);
          }
          setIsLoading(false);
        })
        .catch((err) => {
          if (requestId !== requestIdRef.current) return;
          console.error("Error searching creator videos:", err);
          setFetchError("Could not search videos from this creator. Please try again.");
          setIsLoading(false);
        });
    } else {
      getFeedStudiesPageAction({
        channelId: creator.channelId,
        sort,
        timeRange,
        hub: hub === "all" ? null : hub,
        guidelineSlug: guidelineSlug === "all" ? null : guidelineSlug,
        researchAnchoredOnly,
        trainedOnly,
        page: currentPage,
      })
        .then((data) => {
          if (requestId !== requestIdRef.current) return;
          setItems(data.items);
          setTotalCount(data.totalCount);
          setTotalPages(data.totalPages);
          setUsedSemantic(false);
          if (data.currentPage !== currentPage) {
            setCurrentPage(data.currentPage);
          }
          setIsLoading(false);
        })
        .catch((err) => {
          if (requestId !== requestIdRef.current) return;
          console.error("Error loading creator feed page:", err);
          setFetchError("Could not load creator videos. Please try again.");
          setIsLoading(false);
        });
    }
  }, [
    creator.channelId,
    activeSearchQuery,
    sort,
    timeRange,
    hub,
    guidelineSlug,
    researchAnchoredOnly,
    trainedOnly,
    currentPage,
    initialFeedPage.currentPage,
  ]);

  function handleSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);
    const trimmed = searchInput.trim();
    setActiveSearchQuery(trimmed);
    setCurrentPage(1);
  }

  function handleClearSearch() {
    setSearchInput("");
    setActiveSearchQuery("");
    setValidationError(null);
    setCurrentPage(1);
    searchInputRef.current?.focus();
  }

  function handleClearFilters() {
    setSort("new");
    setTimeRange("all");
    setHub("all");
    setGuidelineSlug("all");
    setResearchAnchoredOnly(false);
    setTrainedOnly(false);
    setCurrentPage(1);
  }

  function handleAskAiClick() {
    const trimmed = searchInput.trim();
    if (trimmed.length > 0 && trimmed.length < AI_QUERY_MIN_LENGTH) {
      setValidationError(
        `Enter at least ${AI_QUERY_MIN_LENGTH} characters to ask AI.`
      );
      searchInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    const targetUrl = buildAskAiReturnPath({
      query: trimmed || undefined,
      channelId: creator.channelId,
      hub: hub === "all" ? undefined : hub,
      guidelineSlug: guidelineSlug === "all" ? undefined : guidelineSlug,
      researchAnchoredOnly,
      trainedOnly,
    });
    router.push(targetUrl);
  }

  const expandSearchHref = buildStandardSearchPath({
    query: activeSearchQuery || undefined,
    hub: hub === "all" ? undefined : hub,
    guidelineSlug: guidelineSlug === "all" ? undefined : guidelineSlug,
    researchAnchoredOnly,
    trainedOnly,
  });

  const isZeroPublishedCreator =
    initialFeedPage.totalCount === 0 && !isSearchMode && !hasActiveFilters;

  return (
    <div className="min-w-0 space-y-6">
      <section
        aria-label={`Search and filter videos from ${creator.displayName}`}
        className="rounded-sm border-2 border-hud-border bg-surface p-3 shadow-card sm:p-4"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b-2 border-border/15 pb-2">
          <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
            {isSearchMode
              ? "CREATOR SEARCH • HYBRID RESULTS"
              : "CREATOR ARCHIVE • FILTER & SEARCH DECK"}
          </span>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold text-muted">
            {isSearchMode && usedSemantic && (
              <span className="rounded-sm border border-divider bg-canvas px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink">
                Semantic + Keyword
              </span>
            )}
            <span>
              {totalCount} {totalCount === 1 ? "video" : "videos"}
            </span>
          </div>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-4"
        >
          <div className="flex min-w-0 flex-col gap-2 sm:col-span-3 sm:flex-row sm:items-center">
            <label htmlFor="creator-search-q" className="sr-only">
              Search videos from {creator.displayName}
            </label>
            <Input
              ref={searchInputRef}
              id="creator-search-q"
              name="q"
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (validationError) {
                  setValidationError(null);
                }
              }}
              maxLength={AI_QUERY_MAX_LENGTH}
              placeholder={`Search ${creator.displayName}'s videos...`}
              aria-invalid={validationError ? true : undefined}
              aria-describedby={
                validationError ? "creator-search-validation" : undefined
              }
              className="min-h-[44px] min-w-0 flex-1 rounded-sm"
            />
            <Button
              type="submit"
              variant="arcade"
              className="min-h-[44px] shrink-0 gap-1.5 rounded-sm font-pixel text-xs font-bold uppercase tracking-wider"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>SEARCH</span>
            </Button>
          </div>
          <button
            type="button"
            onClick={handleAskAiClick}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-sm border-2 border-border bg-accent px-3.5 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink shadow-card transition-transform duration-75 hover:bg-accent/90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:col-span-1 cursor-pointer"
          >
            <TerminalCrystal
              className="h-4 w-4 shrink-0 text-accent-ink"
              aria-hidden="true"
            />
            <span>ASK AI</span>
          </button>
        </form>

        {validationError && (
          <p
            id="creator-search-validation"
            role="alert"
            className="mt-2.5 rounded-sm border-2 border-border bg-badge-abstract px-3 py-1.5 font-mono text-xs font-bold text-accent-ink"
          >
            {validationError}
          </p>
        )}

        {isSearchMode && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-divider bg-canvas px-3 py-1.5">
            <p className="min-w-0 break-words font-mono text-xs text-body">
              Showing matches from{" "}
              <span className="font-bold text-ink">{creator.displayName}</span>{" "}
              for{" "}
              <span className="font-bold text-ink">
                &ldquo;{activeSearchQuery}&rdquo;
              </span>
            </p>
            <button
              type="button"
              onClick={handleClearSearch}
              className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-border bg-surface px-2 py-1 font-mono text-[11px] font-bold text-ink shadow-control transition-colors hover:bg-accent hover:text-accent-ink cursor-pointer"
            >
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Clear search</span>
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2.5 border-t-2 border-border/15 pt-3">
          {!isSearchMode && (
            <>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="creator-sort"
                  className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                >
                  Sort
                </label>
                <select
                  id="creator-sort"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as FeedSort);
                    setCurrentPage(1);
                  }}
                  className="min-w-0 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                >
                  {FEED_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="creator-time-range"
                  className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                >
                  Time
                </label>
                <select
                  id="creator-time-range"
                  value={timeRange}
                  onChange={(e) => {
                    setTimeRange(e.target.value as FeedTimeRange);
                    setCurrentPage(1);
                  }}
                  className="min-w-0 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                >
                  {FEED_TIME_RANGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex items-center gap-2">
            <label
              htmlFor="creator-experience-level"
              title={isNerdMode ? APP_COPY.experienceLevelTooltip : undefined}
              className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
            >
              {isNerdMode
                ? `${APP_COPY.experienceLevelLabel} (Trained Pop.)`
                : APP_COPY.experienceLevelLabel}
            </label>
            <select
              id="creator-experience-level"
              aria-label={APP_COPY.experienceLevelLabel}
              title={isNerdMode ? APP_COPY.experienceLevelTooltip : undefined}
              value={experienceLevel}
              onChange={(e) => {
                setTrainedOnly(e.target.value === "intermediate");
                setCurrentPage(1);
              }}
              className="min-w-0 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
            >
              {EXPERIENCE_LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {isNerdMode && option.value === "intermediate"
                    ? "Intermediate+ (Trained)"
                    : option.label}
                </option>
              ))}
            </select>
          </div>

          {isNerdMode && (
            <button
              type="button"
              onClick={() => {
                setResearchAnchoredOnly((prev) => !prev);
                setCurrentPage(1);
              }}
              aria-pressed={researchAnchoredOnly}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-sm border-2 border-border px-3 py-1.5 font-mono text-xs font-bold shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer",
                researchAnchoredOnly
                  ? "bg-badge-fulltext text-accent-ink"
                  : "bg-canvas text-ink hover:bg-surface"
              )}
            >
              <span>
                {researchAnchoredOnly
                  ? "✓ Research Anchored"
                  : "Research Anchored"}
              </span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-sm border-2 border-border bg-surface px-3 py-1.5 font-mono text-xs font-bold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter by training hub"
          className="mt-3 flex flex-wrap items-center gap-1.5 border-t-2 border-border/15 pt-2.5"
        >
          {HUB_FILTER_PILLS.map((pill) => {
            const active = hub === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                onClick={() => {
                  setHub(pill.value);
                  if (
                    pill.value !== "all" &&
                    guidelineSlug !== "all" &&
                    !guidelines.some(
                      (g) => g.slug === guidelineSlug && g.hub === pill.value
                    )
                  ) {
                    setGuidelineSlug("all");
                  }
                  setCurrentPage(1);
                }}
                aria-pressed={active}
                className={cn(
                  "rounded-sm border-[1.5px] border-border px-2.5 py-1 font-mono text-xs font-semibold transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] cursor-pointer",
                  active
                    ? "bg-accent text-accent-ink shadow-control"
                    : "bg-canvas text-ink hover:bg-surface"
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {isNerdMode && visibleGuidelines.length > 0 && (
          <div className="mt-2.5 flex items-center gap-2 border-t-2 border-border/15 pt-2.5">
            <label
              htmlFor="creator-filter-guideline"
              className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
            >
              Variable
            </label>
            <select
              id="creator-filter-guideline"
              value={guidelineSlug}
              onChange={(e) => {
                setGuidelineSlug(e.target.value);
                setCurrentPage(1);
              }}
              className="min-w-0 flex-1 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border sm:max-w-sm"
            >
              <option value="all">All {visibleGuidelines.length} Variables</option>
              {visibleGuidelines.map((g) => (
                <option key={g.slug} value={g.slug}>
                  {g.variable_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {fetchError && (
        <div
          role="alert"
          className="rounded-sm border-2 border-border bg-badge-abstract px-4 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {fetchError}
        </div>
      )}

      {isZeroPublishedCreator ? (
        <div className="rounded-sm border-2 border-border bg-surface px-4 py-12 text-center shadow-card">
          <div className="mb-3 flex justify-center">
            <BrandLogo size="md" />
          </div>
          <p className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
            NO PUBLISHED VIDEOS YET
          </p>
          <h2 className="mt-2 font-display text-lg font-bold text-ink">
            No indexed breakdowns for {creator.displayName} yet
          </h2>
          <p className="mx-auto mt-2 max-w-[60ch] text-sm text-muted">
            We haven&apos;t published any video breakdowns for this creator yet.
            Browse the full feed or search across all indexed creators in the
            meantime.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/feed"
              className="inline-flex min-h-[40px] items-center justify-center rounded-sm border-2 border-border bg-accent px-4 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink shadow-control transition-transform duration-75 hover:bg-accent/90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              Browse Feed
            </Link>
            <Link
              href="/search"
              className="inline-flex min-h-[40px] items-center justify-center rounded-sm border-2 border-border bg-canvas px-4 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-ink shadow-control transition-transform duration-75 hover:bg-surface active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              Search All Creators
            </Link>
          </div>
        </div>
      ) : totalCount === 0 && !isLoading ? (
        <div className="rounded-sm border-2 border-border bg-surface px-4 py-12 text-center shadow-card">
          <div className="mb-3 flex justify-center">
            <BrandLogo size="md" />
          </div>
          <p className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
            {isSearchMode ? "NO SEARCH MATCHES" : "NO VIDEOS FOUND"}
          </p>
          <h2 className="mt-2 font-display text-lg font-bold text-ink">
            {isSearchMode
              ? `No videos from ${creator.displayName} matched "${activeSearchQuery}"`
              : `No matching videos from ${creator.displayName}`}
          </h2>
          <p className="mx-auto mt-2 max-w-[60ch] text-sm text-muted">
            {isSearchMode
              ? "Try a different keyword, clear this search to browse all indexed breakdowns from this creator, or expand your search across all creators."
              : "No published video breakdowns from this creator matched your current filter combination."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isSearchMode ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleClearSearch}
                >
                  Clear search
                </Button>
                <Link
                  href={expandSearchHref}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-sm border-2 border-border bg-canvas px-4 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-ink shadow-control transition-transform duration-75 hover:bg-surface active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                >
                  Search all creators
                </Link>
              </>
            ) : (
              <Button
                type="button"
                variant="primary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          aria-busy={isLoading}
          className={cn(
            "space-y-4 rounded-sm border border-divider bg-canvas transition-opacity",
            isLoading && "opacity-60"
          )}
        >
          {items.map((study) => (
            <StudyCard
              key={study.id}
              study={study}
              initialVoted={votedStudyIds.has(study.id)}
              initialBookmarked={bookmarkedStudyIds.has(study.id)}
              guidelineNameBySlug={guidelineNameBySlug}
              creatorSlugByChannelId={creatorSlugByChannelId}
            />
          ))}
          <div className="px-2 pb-4 sm:px-3">
            <ArcadePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              className="mt-2"
            />
          </div>
        </div>
      )}
    </div>
  );
}
