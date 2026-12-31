"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  useFeedFilter,
  type GuidelineFilterOption,
} from "@/components/feed/feed-filter-context";
import { RotateCcw, Search, TerminalCrystal } from "@/components/ui/pixel-icons";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import {
  AskAiOAuthPrompt,
  buildAskAiReturnPath,
  buildStandardSearchPath,
} from "@/components/search/ask-ai-oauth-prompt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ASK_AI_STARTER_CHIPS } from "@/lib/ai-search/starter-chips";
import {
  APP_COPY,
  EXPERIENCE_LEVEL_OPTIONS,
  type ExperienceLevelFilter,
} from "@/lib/copy";
import type {
  CuratedChannel,
  GuidelineHubType,
} from "@/lib/queries/projections";
import { cn } from "@/lib/utils";
import {
  AI_QUERY_MAX_LENGTH,
  AI_QUERY_MIN_LENGTH,
} from "@/lib/validations/ai-search";
import {
  normalizeFeedTimeRange,
  type FeedSort,
  type FeedTimeRange,
} from "@/lib/validations/search";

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

export type FilterBarMode = "full" | "search-only" | "filters-only";

export interface FilterBarProps {
  mode?: FilterBarMode;
  sort?: FeedSort;
  onSortChange?: (sort: FeedSort) => void;
  timeRange?: FeedTimeRange;
  onTimeRangeChange?: (timeRange: FeedTimeRange) => void;
  hub?: GuidelineHubType | "all";
  onHubChange?: (hub: GuidelineHubType | "all") => void;
  guidelineSlug?: string | "all";
  onGuidelineSlugChange?: (slug: string | "all") => void;
  channelId?: string | "all";
  onChannelIdChange?: (channelId: string | "all") => void;
  researchAnchoredOnly?: boolean;
  onResearchAnchoredOnlyChange?: (researchAnchoredOnly: boolean) => void;
  trainedOnly?: boolean;
  onTrainedOnlyChange?: (trainedOnly: boolean) => void;
  totalCount?: number;
  channels?: CuratedChannel[];
  guidelines?: GuidelineFilterOption[];
}

function appendCreatorVideoSearchParams(
  basePath: string,
  filters: {
    hub: GuidelineHubType | "all";
    guidelineSlug: string | "all";
    channelId: string | "all";
    researchAnchoredOnly: boolean;
  }
): string {
  const [pathname, existingQuery = ""] = basePath.split("?");
  const sp = new URLSearchParams(existingQuery);
  if (filters.hub !== "all") {
    sp.set("hub", filters.hub);
  }
  if (filters.guidelineSlug !== "all") {
    sp.set("guideline_slug", filters.guidelineSlug);
  }
  if (filters.channelId !== "all") {
    sp.set("channel_id", filters.channelId);
  }
  if (filters.researchAnchoredOnly) {
    sp.set("research_anchored_only", "true");
  }
  const qs = sp.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function FilterBar({
  mode = "full",
  sort,
  onSortChange,
  timeRange,
  onTimeRangeChange,
  hub,
  onHubChange,
  guidelineSlug,
  onGuidelineSlugChange,
  channelId,
  onChannelIdChange,
  researchAnchoredOnly,
  onResearchAnchoredOnlyChange,
  trainedOnly,
  onTrainedOnlyChange,
  totalCount,
  channels,
  guidelines,
}: FilterBarProps) {
  const router = useRouter();
  const { profile, loading: authLoading } = useAccountProfile();
  const { isNerdMode } = useDisplayMode();
  const filterCtx = useFeedFilter();

  const activeSort = sort ?? filterCtx.sort;
  const handleSortChange = onSortChange ?? filterCtx.setSort;
  const activeTimeRange = normalizeFeedTimeRange(
    timeRange ?? filterCtx.timeRange
  );
  const handleTimeRangeChange = onTimeRangeChange ?? filterCtx.setTimeRange;
  const activeHub = hub ?? filterCtx.hub;
  const handleHubChange = onHubChange ?? filterCtx.setHub;
  const activeGuidelineSlug = guidelineSlug ?? filterCtx.guidelineSlug;
  const handleGuidelineSlugChange =
    onGuidelineSlugChange ?? filterCtx.setGuidelineSlug;
  const activeChannelId = channelId ?? filterCtx.channelId;
  const handleChannelIdChange = onChannelIdChange ?? filterCtx.setChannelId;
  const activeResearchAnchoredOnly =
    researchAnchoredOnly ?? filterCtx.researchAnchoredOnly;
  const handleResearchAnchoredOnlyChange =
    onResearchAnchoredOnlyChange ?? filterCtx.setResearchAnchoredOnly;
  const activeTrainedOnly = trainedOnly ?? filterCtx.trainedOnly;
  const handleTrainedOnlyChange =
    onTrainedOnlyChange ?? filterCtx.setTrainedOnly;
  const activeTotalCount = totalCount ?? filterCtx.totalCount;
  const activeChannels = channels ?? filterCtx.channels;
  const activeGuidelines = guidelines ?? filterCtx.guidelines;

  const visibleGuidelines = React.useMemo(() => {
    if (activeHub === "all") {
      return activeGuidelines;
    }
    return activeGuidelines.filter((g) => g.hub === activeHub);
  }, [activeGuidelines, activeHub]);

  const searchQuery = filterCtx.searchQuery;
  const setSearchQuery = filterCtx.setSearchQuery;
  const hasActiveFilters =
    filterCtx.hasActiveFilters ||
    activeTimeRange !== "all" ||
    activeHub !== "all" ||
    activeGuidelineSlug !== "all" ||
    activeChannelId !== "all" ||
    activeResearchAnchoredOnly ||
    activeTrainedOnly ||
    searchQuery.trim().length > 0;

  const [experienceLevel, setExperienceLevel] =
    React.useState<ExperienceLevelFilter>(
      activeTrainedOnly ? "intermediate" : "all"
    );

  React.useEffect(() => {
    if (activeTrainedOnly) {
      setExperienceLevel("intermediate");
    } else if (experienceLevel === "intermediate") {
      setExperienceLevel("all");
    }
  }, [activeTrainedOnly, experienceLevel]);

  function handleExperienceLevelChange(next: ExperienceLevelFilter) {
    setExperienceLevel(next);
    handleTrainedOnlyChange(next === "intermediate");
  }

  function handleClearFilters() {
    setExperienceLevel("all");
    filterCtx.resetFilters();
    onSortChange?.("new");
    onTimeRangeChange?.("all");
    onHubChange?.("all");
    onGuidelineSlugChange?.("all");
    onChannelIdChange?.("all");
    onResearchAnchoredOnlyChange?.(false);
    onTrainedOnlyChange?.(false);
  }

  const [oauthPromptOpen, setOauthPromptOpen] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  function handleStandardSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);
    setOauthPromptOpen(false);
    const basePath = buildStandardSearchPath({
      query: searchQuery,
      trainedOnly: activeTrainedOnly,
    });
    const targetUrl = appendCreatorVideoSearchParams(basePath, {
      hub: activeHub,
      guidelineSlug: activeGuidelineSlug,
      channelId: activeChannelId,
      researchAnchoredOnly: activeResearchAnchoredOnly,
    });
    router.push(targetUrl);
  }

  function handleAskAiClick() {
    const trimmed = searchQuery.trim();
    if (trimmed.length < AI_QUERY_MIN_LENGTH) {
      setOauthPromptOpen(false);
      setValidationError(
        `Enter at least ${AI_QUERY_MIN_LENGTH} characters to ask AI.`
      );
      searchInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    setOauthPromptOpen(false);
    const basePath = buildAskAiReturnPath({
      query: trimmed,
      trainedOnly: activeTrainedOnly,
    });
    const targetUrl = appendCreatorVideoSearchParams(basePath, {
      hub: activeHub,
      guidelineSlug: activeGuidelineSlug,
      channelId: activeChannelId,
      researchAnchoredOnly: activeResearchAnchoredOnly,
    });
    router.push(targetUrl);
  }

  function handleStarterChipClick(chipQuery: string) {
    setSearchQuery(chipQuery);
    setValidationError(null);
    setOauthPromptOpen(false);
    const targetUrl = buildAskAiReturnPath({ query: chipQuery });
    router.push(targetUrl);
  }

  const showSearch = mode === "full" || mode === "search-only";
  const showFilters = mode === "full" || mode === "filters-only";

  const searchDeck = showSearch ? (
    <>
      <form
        onSubmit={handleStandardSearchSubmit}
        className={cn(
          "grid grid-cols-1 gap-3 sm:grid-cols-4",
          mode === "full" && "mb-3 border-b-2 border-border/15 pb-3"
        )}
      >
        <div className="sm:col-span-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="feed-search-q" className="sr-only">
            Search creator videos or ask a training question
          </label>
          <Input
            ref={searchInputRef}
            id="feed-search-q"
            name="q"
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (validationError) {
                setValidationError(null);
              }
            }}
            maxLength={AI_QUERY_MAX_LENGTH}
            placeholder="Search creator videos or ask a training question..."
            aria-invalid={validationError ? true : undefined}
            aria-describedby={
              validationError ? "feed-search-validation" : undefined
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
          className="sm:col-span-1 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-sm border-2 border-border bg-accent px-3.5 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink shadow-card transition-transform duration-75 hover:bg-accent/90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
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
          id="feed-search-validation"
          role="alert"
          className="mt-2 rounded-sm border-2 border-border bg-badge-abstract px-3 py-1.5 font-mono text-xs font-bold text-accent-ink"
        >
          {validationError}
        </p>
      )}

      {mode === "search-only" && (
        <div
          aria-label="Try Ask AI starter questions"
          className="mt-3 flex flex-wrap items-center justify-center gap-2"
        >
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1]">
            Try Ask AI:
          </span>
          {ASK_AI_STARTER_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleStarterChipClick(chip.query)}
              className="rounded-sm border-[1.5px] border-border bg-surface/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {oauthPromptOpen && !authLoading && !profile && (
        <div
          className={cn(
            "mt-3",
            mode === "full" && "mb-3 border-b-2 border-border/15 pb-3"
          )}
        >
          <AskAiOAuthPrompt
            query={searchQuery}
            hub={activeHub}
            guidelineSlug={activeGuidelineSlug}
            channelId={activeChannelId}
            researchAnchoredOnly={activeResearchAnchoredOnly}
            trainedOnly={activeTrainedOnly}
            onDismiss={() => setOauthPromptOpen(false)}
          />
        </div>
      )}
    </>
  ) : null;

  if (mode === "search-only") {
    return <div className="w-full">{searchDeck}</div>;
  }

  return (
    <section
      aria-label="Feed filters"
      className="sticky top-[56px] z-30 mb-6 rounded-sm border-2 border-hud-border bg-surface p-3 shadow-card"
    >
      <div className="mb-2 flex items-center justify-between border-b-2 border-border/15 pb-1.5">
        <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
          CREATOR FEED • FILTER &amp; SEARCH DECK
        </span>
        <span className="font-mono text-xs font-semibold text-muted">
          {activeTotalCount} {activeTotalCount === 1 ? "video" : "videos"}
        </span>
      </div>

      {searchDeck}

      {showFilters && (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="feed-sort"
                  className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                >
                  Sort
                </label>
                <select
                  id="feed-sort"
                  value={activeSort}
                  onChange={(e) => handleSortChange(e.target.value as FeedSort)}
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
                  htmlFor="feed-time-range"
                  className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                >
                  Time
                </label>
                <select
                  id="feed-time-range"
                  value={activeTimeRange}
                  onChange={(e) =>
                    handleTimeRangeChange(e.target.value as FeedTimeRange)
                  }
                  className="min-w-0 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                >
                  {FEED_TIME_RANGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="feed-experience-level"
                  title={isNerdMode ? APP_COPY.experienceLevelTooltip : undefined}
                  className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                >
                  {isNerdMode
                    ? `${APP_COPY.experienceLevelLabel} (Trained Pop.)`
                    : APP_COPY.experienceLevelLabel}
                </label>
                <select
                  id="feed-experience-level"
                  aria-label={APP_COPY.experienceLevelLabel}
                  title={isNerdMode ? APP_COPY.experienceLevelTooltip : undefined}
                  value={activeTrainedOnly ? "intermediate" : experienceLevel}
                  onChange={(e) =>
                    handleExperienceLevelChange(
                      e.target.value as ExperienceLevelFilter
                    )
                  }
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
                  onClick={() =>
                    handleResearchAnchoredOnlyChange(!activeResearchAnchoredOnly)
                  }
                  aria-pressed={activeResearchAnchoredOnly}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-sm border-2 border-border px-3 py-1.5 font-mono text-xs font-bold shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer",
                    activeResearchAnchoredOnly
                      ? "bg-badge-fulltext text-accent-ink"
                      : "bg-canvas text-ink hover:bg-surface"
                  )}
                >
                  <span>
                    {activeResearchAnchoredOnly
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
          </div>

          <div
            role="group"
            aria-label="Filter by training hub"
            className="mt-3 flex flex-wrap items-center gap-1.5 border-t-2 border-border/15 pt-2.5"
          >
            {HUB_FILTER_PILLS.map((pill) => {
              const active = activeHub === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => {
                    handleHubChange(pill.value);
                    if (
                      pill.value !== "all" &&
                      activeGuidelineSlug !== "all" &&
                      !activeGuidelines.some(
                        (g) =>
                          g.slug === activeGuidelineSlug &&
                          g.hub === pill.value
                      )
                    ) {
                      handleGuidelineSlugChange("all");
                    }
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

          {isNerdMode && (activeChannels.length > 0 || visibleGuidelines.length > 0) && (
            <div className="mt-2.5 grid grid-cols-1 gap-2 border-t-2 border-border/15 pt-2.5 sm:grid-cols-2">
              {activeChannels.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="feed-filter-channel"
                    className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                  >
                    Channel
                  </label>
                  <select
                    id="feed-filter-channel"
                    value={activeChannelId}
                    onChange={(e) => handleChannelIdChange(e.target.value)}
                    className="min-w-0 flex-1 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                  >
                    <option value="all">All Channels</option>
                    {activeChannels.map((channel) => (
                      <option key={channel.channel_id} value={channel.channel_id}>
                        {channel.display_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {visibleGuidelines.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="feed-filter-guideline"
                    className="shrink-0 font-mono text-[11px] font-bold uppercase text-muted"
                  >
                    Variable
                  </label>
                  <select
                    id="feed-filter-guideline"
                    value={activeGuidelineSlug}
                    onChange={(e) =>
                      handleGuidelineSlugChange(e.target.value)
                    }
                    className="min-w-0 flex-1 rounded-sm border-[1.5px] border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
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
            </div>
          )}
        </>
      )}
    </section>
  );
}
