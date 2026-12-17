"use client";

import * as React from "react";
import type {
  CuratedChannel,
  Guideline,
  GuidelineHubType,
} from "@/lib/queries/projections";
import type { FeedTab } from "@/lib/validations/search";

export type GuidelineFilterOption = Pick<
  Guideline,
  "slug" | "variable_name" | "hub"
>;

export interface FeedFilterContextValue {
  tab: FeedTab;
  setTab: React.Dispatch<React.SetStateAction<FeedTab>>;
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
  totalCount: number;
  setTotalCount: React.Dispatch<React.SetStateAction<number>>;
  channels: CuratedChannel[];
  guidelines: GuidelineFilterOption[];
}

const noop = () => {};

const FALLBACK_FEED_FILTER_CONTEXT: FeedFilterContextValue = {
  tab: "daily",
  setTab: noop,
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
  initialTab?: FeedTab;
  initialHub?: GuidelineHubType | "all";
  initialGuidelineSlug?: string | "all";
  initialChannelId?: string | "all";
  initialResearchAnchoredOnly?: boolean;
  initialTrainedOnly?: boolean;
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
  initialTab = "daily",
  initialHub = "all",
  initialGuidelineSlug = "all",
  initialChannelId = "all",
  initialResearchAnchoredOnly = false,
  initialTrainedOnly = false,
  initialTotalCount = 0,
  initialChannels = [],
  initialGuidelines = [],
}: FeedFilterProviderProps) {
  const [tab, setTab] = React.useState<FeedTab>(initialTab);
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
  const [totalCount, setTotalCount] =
    React.useState<number>(initialTotalCount);

  const value = React.useMemo<FeedFilterContextValue>(
    () => ({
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
      totalCount,
      setTotalCount,
      channels: initialChannels,
      guidelines: initialGuidelines,
    }),
    [
      tab,
      hub,
      guidelineSlug,
      channelId,
      researchAnchoredOnly,
      trainedOnly,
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
