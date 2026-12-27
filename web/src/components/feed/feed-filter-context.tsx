"use client";

import * as React from "react";
import type {
  CuratedChannel,
  Guideline,
  GuidelineHubType,
} from "@/lib/queries/projections";
import type { FeedSort, FeedTimeRange } from "@/lib/validations/search";

export type GuidelineFilterOption = Pick<
  Guideline,
  "slug" | "variable_name" | "hub"
>;

export interface FeedFilterContextValue {
  sort: FeedSort;
  setSort: React.Dispatch<React.SetStateAction<FeedSort>>;
  timeRange: FeedTimeRange;
  setTimeRange: React.Dispatch<React.SetStateAction<FeedTimeRange>>;
  hub: GuidelineHubType | "all";
  setHub: React.Dispatch<React.SetStateAction<GuidelineHubType | "all">>;
  guidelineSlug: string | "all";
  setGuidelineSlug: React.Dispatch<React.SetStateAction<string | "all">>;
  channelId: string | "all";
  setChannelId: React.Dispatch<React.SetStateAction<string | "all">>;
  researchAnchoredOnly: boolean;
  setResearchAnchoredOnly: React.Dispatch<React.SetStateAction<boolean>>;
  trainedOnly: boolean;
  setTrainedOnly: React.Dispatch<React.SetStateAction<boolean>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  hasActiveFilters: boolean;
  resetFilters: () => void;
  totalCount: number;
  setTotalCount: React.Dispatch<React.SetStateAction<number>>;
  channels: CuratedChannel[];
  guidelines: GuidelineFilterOption[];
}

const noop = () => {};

const FALLBACK_FEED_FILTER_CONTEXT: FeedFilterContextValue = {
  sort: "new",
  setSort: noop,
  timeRange: "all",
  setTimeRange: noop,
  hub: "all",
  setHub: noop,
  guidelineSlug: "all",
  setGuidelineSlug: noop,
  channelId: "all",
  setChannelId: noop,
  researchAnchoredOnly: false,
  setResearchAnchoredOnly: noop,
  trainedOnly: false,
  setTrainedOnly: noop,
  searchQuery: "",
  setSearchQuery: noop,
  hasActiveFilters: false,
  resetFilters: noop,
  totalCount: 0,
  setTotalCount: noop,
  channels: [],
  guidelines: [],
};

const FeedFilterContext = React.createContext<FeedFilterContextValue | null>(
  null
);

export interface FeedFilterProviderProps {
  children?: React.ReactNode;
  initialSort?: FeedSort;
  initialTimeRange?: FeedTimeRange;
  initialHub?: GuidelineHubType | "all";
  initialGuidelineSlug?: string | "all";
  initialChannelId?: string | "all";
  initialResearchAnchoredOnly?: boolean;
  initialTrainedOnly?: boolean;
  initialSearchQuery?: string;
  initialTotalCount?: number;
  initialChannels?: CuratedChannel[];
  initialGuidelines?: GuidelineFilterOption[];
}

/**
 * Provides shared home-feed filter, channel/guideline metadata, and count state
 * between the hero search bar and the research feed filter controls.
 */
export function FeedFilterProvider({
  children,
  initialSort = "new",
  initialTimeRange = "all",
  initialHub = "all",
  initialGuidelineSlug = "all",
  initialChannelId = "all",
  initialResearchAnchoredOnly = false,
  initialTrainedOnly = false,
  initialSearchQuery = "",
  initialTotalCount = 0,
  initialChannels = [],
  initialGuidelines = [],
}: FeedFilterProviderProps) {
  const [sort, setSort] = React.useState<FeedSort>(initialSort);
  const [timeRange, setTimeRange] =
    React.useState<FeedTimeRange>(initialTimeRange);
  const [hub, setHub] = React.useState<GuidelineHubType | "all">(initialHub);
  const [guidelineSlug, setGuidelineSlug] = React.useState<string | "all">(
    initialGuidelineSlug
  );
  const [channelId, setChannelId] = React.useState<string | "all">(
    initialChannelId
  );
  const [researchAnchoredOnly, setResearchAnchoredOnly] =
    React.useState<boolean>(initialResearchAnchoredOnly);
  const [trainedOnly, setTrainedOnly] =
    React.useState<boolean>(initialTrainedOnly);
  const [searchQuery, setSearchQuery] =
    React.useState<string>(initialSearchQuery);
  const [totalCount, setTotalCount] =
    React.useState<number>(initialTotalCount);

  const hasActiveFilters =
    timeRange !== "all" ||
    hub !== "all" ||
    guidelineSlug !== "all" ||
    channelId !== "all" ||
    researchAnchoredOnly ||
    trainedOnly ||
    searchQuery.trim().length > 0;

  const resetFilters = React.useCallback(() => {
    setSort("new");
    setTimeRange("all");
    setHub("all");
    setGuidelineSlug("all");
    setChannelId("all");
    setResearchAnchoredOnly(false);
    setTrainedOnly(false);
    setSearchQuery("");
  }, []);

  const value = React.useMemo<FeedFilterContextValue>(
    () => ({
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
      searchQuery,
      setSearchQuery,
      hasActiveFilters,
      resetFilters,
      totalCount,
      setTotalCount,
      channels: initialChannels,
      guidelines: initialGuidelines,
    }),
    [
      sort,
      timeRange,
      hub,
      guidelineSlug,
      channelId,
      researchAnchoredOnly,
      trainedOnly,
      searchQuery,
      hasActiveFilters,
      resetFilters,
      totalCount,
      initialChannels,
      initialGuidelines,
    ]
  );

  return (
    <FeedFilterContext.Provider value={value}>
      {children}
    </FeedFilterContext.Provider>
  );
}

/**
 * Reads shared home-feed filter state, returning a safe default fallback when
 * rendered outside a FeedFilterProvider (e.g., isolated unit tests).
 */
export function useFeedFilter(): FeedFilterContextValue {
  const ctx = React.useContext(FeedFilterContext);
  return ctx ?? FALLBACK_FEED_FILTER_CONTEXT;
}
