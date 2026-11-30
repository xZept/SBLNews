"use client";

import * as React from "react";
import type { StudyDesignType } from "@/lib/queries/projections";
import type { FeedTab } from "@/lib/validations/search";

export interface FeedFilterContextValue {
  tab: FeedTab;
  setTab: React.Dispatch<React.SetStateAction<FeedTab>>;
  studyDesign: StudyDesignType | "all";
  setStudyDesign: React.Dispatch<
    React.SetStateAction<StudyDesignType | "all">
  >;
  trainedOnly: boolean;
  setTrainedOnly: React.Dispatch<React.SetStateAction<boolean>>;
  totalCount: number;
  setTotalCount: React.Dispatch<React.SetStateAction<number>>;
}

const noop = () => {};

const FALLBACK_FEED_FILTER_CONTEXT: FeedFilterContextValue = {
  tab: "daily",
  setTab: noop,
  studyDesign: "all",
  setStudyDesign: noop,
  trainedOnly: false,
  setTrainedOnly: noop,
  totalCount: 0,
  setTotalCount: noop,
};

const FeedFilterContext = React.createContext<FeedFilterContextValue | null>(
  null
);

export interface FeedFilterProviderProps {
  children?: React.ReactNode;
  initialTab?: FeedTab;
  initialStudyDesign?: StudyDesignType | "all";
  initialTrainedOnly?: boolean;
  initialTotalCount?: number;
}

/**
 * Provides shared home-feed filter and count state between the hero search bar
 * and the right-hand research feed filter controls.
 */
export function FeedFilterProvider({
  children,
  initialTab = "daily",
  initialStudyDesign = "all",
  initialTrainedOnly = false,
  initialTotalCount = 0,
}: FeedFilterProviderProps) {
  const [tab, setTab] = React.useState<FeedTab>(initialTab);
  const [studyDesign, setStudyDesign] = React.useState<
    StudyDesignType | "all"
  >(initialStudyDesign);
  const [trainedOnly, setTrainedOnly] =
    React.useState<boolean>(initialTrainedOnly);
  const [totalCount, setTotalCount] =
    React.useState<number>(initialTotalCount);

  const value = React.useMemo<FeedFilterContextValue>(
    () => ({
      tab,
      setTab,
      studyDesign,
      setStudyDesign,
      trainedOnly,
      setTrainedOnly,
      totalCount,
      setTotalCount,
    }),
    [tab, studyDesign, trainedOnly, totalCount]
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
