import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("../src/components/layout/account-profile-provider", () => ({
  useAccountProfile: () => ({
    profile: null,
    email: null,
    loading: false,
    theme: "light" as const,
    setThemeLocalAndPersist: async () => {},
    refreshAccountProfile: async () => {},
    signOutAndResetTheme: async () => {},
  }),
}));

const mockUseDisplayMode = vi.fn(() => ({
  mode: "gym-floor" as "gym-floor" | "nerd",
  isNerdMode: false,
  setMode: async () => {},
  toggleMode: async () => {},
}));

vi.mock("../src/components/layout/display-mode-provider", () => ({
  useDisplayMode: () => mockUseDisplayMode(),
}));

import {
  FeedFilterProvider,
  useFeedFilter,
} from "../src/components/feed/feed-filter-context";
import { FilterBar } from "../src/components/feed/filter-bar";
import {
  buildAskAiReturnPath,
  buildStandardSearchPath,
} from "../src/components/search/ask-ai-oauth-prompt";

function renderFilterBar(overrides?: Partial<React.ComponentProps<typeof FilterBar>>) {
  return renderToStaticMarkup(
    React.createElement(FilterBar, {
      sort: "new",
      onSortChange: () => {},
      timeRange: "all",
      onTimeRangeChange: () => {},
      hub: "all",
      onHubChange: () => {},
      guidelineSlug: "all",
      onGuidelineSlugChange: () => {},
      channelId: "all",
      onChannelIdChange: () => {},
      researchAnchoredOnly: false,
      onResearchAnchoredOnlyChange: () => {},
      trainedOnly: false,
      onTrainedOnlyChange: () => {},
      totalCount: 12,
      ...overrides,
    })
  );
}

describe("FilterBar relocated Search & Ask AI split row", () => {
  it("renders a full-width 75%/25% split row inside the feed filters section", () => {
    const html = renderFilterBar();

    expect(html).toContain('aria-label="Feed filters"');
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("sm:grid-cols-4");
    expect(html).toContain("sm:col-span-3");
    expect(html).toContain("sm:col-span-1");
  });

  it("renders an inline search input and direct Search and Ask AI controls instead of a /search Link", () => {
    const html = renderFilterBar();

    expect(html).not.toContain('href="/search"');
    expect(html).toContain("<form");
    expect(html).toContain('id="feed-search-q"');
    expect(html).toContain('type="search"');
    expect(html).toContain('maxLength="300"');
    expect(html).toContain(
      'placeholder="Search creator videos or ask a training question..."'
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain("lucide-search");
    expect(html).toContain("<span>SEARCH</span>");

    const askAiMatches = html.match(/ASK AI/g) ?? [];
    expect(askAiMatches).toHaveLength(1);
    expect(html).toContain("ASK AI");
  });

  it("places the search split row at the top before sort/time/experience selects and training hub in full mode", () => {
    const html = renderFilterBar();
    const splitRowIdx = html.indexOf("sm:grid-cols-4");
    const sortIdx = html.indexOf('id="feed-sort"');
    const timeRangeIdx = html.indexOf('id="feed-time-range"');
    const experienceIdx = html.indexOf('id="feed-experience-level"');
    const hubGroupIdx = html.indexOf('aria-label="Filter by training hub"');

    expect(splitRowIdx).toBeGreaterThan(-1);
    expect(sortIdx).toBeGreaterThan(splitRowIdx);
    expect(timeRangeIdx).toBeGreaterThan(sortIdx);
    expect(experienceIdx).toBeGreaterThan(timeRangeIdx);
    expect(hubGroupIdx).toBeGreaterThan(experienceIdx);

    const inlineRowSlice = html.slice(experienceIdx, hubGroupIdx);
    expect(inlineRowSlice).not.toContain("Ask AI");
  });

  it("renders sort, plain-English time range (This Week..All Time), and Experience Level controls while removing Past Hour / Past 24 Hours", () => {
    const html = renderFilterBar();

    const sortSelectMatch = html.match(
      /<select[^>]*id="feed-sort"[^>]*>([\s\S]*?)<\/select>/
    );
    expect(sortSelectMatch).not.toBeNull();
    const sortSelectHtml = sortSelectMatch![1];
    expect(sortSelectHtml).toContain('<option value="relevance">Relevance</option>');
    expect(sortSelectHtml).toContain('<option value="hot">Hot</option>');
    expect(sortSelectHtml).toContain('<option value="top">Top</option>');
    expect(sortSelectHtml).toContain('<option value="new" selected="">New</option>');
    expect(sortSelectHtml).toContain('<option value="comments">Comment Count</option>');

    const timeSelectMatch = html.match(
      /<select[^>]*id="feed-time-range"[^>]*>([\s\S]*?)<\/select>/
    );
    expect(timeSelectMatch).not.toBeNull();
    const timeSelectHtml = timeSelectMatch![1];
    expect(timeSelectHtml).not.toContain("Past Hour");
    expect(timeSelectHtml).not.toContain("Past 24 Hours");
    expect(timeSelectHtml).toContain('<option value="week">This Week</option>');
    expect(timeSelectHtml).toContain('<option value="month">This Month</option>');
    expect(timeSelectHtml).toContain('<option value="year">This Year</option>');
    expect(timeSelectHtml).toContain('<option value="all" selected="">All Time</option>');

    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('role="tab"');
    expect(html).toContain("Experience Level");
    expect(html).toContain("Beginner");
    expect(html).toContain("Intermediate+");
    // Research Anchored is hidden in default Gym-Floor Mode
    expect(html).not.toContain("Research Anchored");
  });

  it("unlocks Research Anchored and Trained Population academic hint in Nerd Mode", () => {
    mockUseDisplayMode.mockReturnValueOnce({
      mode: "nerd",
      isNerdMode: true,
      setMode: async () => {},
      toggleMode: async () => {},
    });

    const html = renderFilterBar();
    expect(html).toContain("Research Anchored");
    expect(html).toContain("Trained Population");
  });

  it("serializes standard search vs Ask AI return paths with hub, guidelineSlug, channelId, researchAnchoredOnly, and trainedOnly", () => {
    expect(
      buildStandardSearchPath({
        query: "  ",
        hub: "all",
        guidelineSlug: "all",
        channelId: "all",
        researchAnchoredOnly: false,
        trainedOnly: false,
      })
    ).toBe("/search");

    const standardUrl = buildStandardSearchPath({
      query: "  lengthened partials hypertrophy  ",
      hub: "Program Design & Volume",
      guidelineSlug: "weekly-set-volume",
      channelId: "UC68TLK0mAEzUyHx5x5k-S1Q",
      researchAnchoredOnly: true,
      trainedOnly: true,
    });
    expect(standardUrl).toContain("/search?");
    expect(standardUrl).not.toContain("ai=1");
    expect(standardUrl).toContain("q=lengthened+partials+hypertrophy");
    expect(standardUrl).toContain("hub=Program+Design+%26+Volume");
    expect(standardUrl).toContain("guideline_slug=weekly-set-volume");
    expect(standardUrl).toContain("channel_id=UC68TLK0mAEzUyHx5x5k-S1Q");
    expect(standardUrl).toContain("research_anchored_only=true");
    expect(standardUrl).toContain("trained_only=true");

    const askAiUrl = buildAskAiReturnPath({
      query: "lengthened partials hypertrophy",
      hub: "Program Design & Volume",
      guidelineSlug: "weekly-set-volume",
      channelId: "UC68TLK0mAEzUyHx5x5k-S1Q",
      researchAnchoredOnly: true,
      trainedOnly: true,
    });

    expect(askAiUrl).toContain("/search?");
    expect(askAiUrl).toContain("ai=1");
    expect(askAiUrl).toContain("q=lengthened+partials+hypertrophy");
    expect(askAiUrl).toContain("hub=Program+Design+%26+Volume");
    expect(askAiUrl).toContain("guideline_slug=weekly-set-volume");
    expect(askAiUrl).toContain("channel_id=UC68TLK0mAEzUyHx5x5k-S1Q");
    expect(askAiUrl).toContain("research_anchored_only=true");
    expect(askAiUrl).toContain("trained_only=true");
  });

  it("wires direct Search submit and Ask AI click handling in source", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../src/components/feed/filter-bar.tsx"),
      "utf8"
    );
    expect(src).toContain("onSubmit={handleStandardSearchSubmit}");
    expect(src).toContain("onClick={handleAskAiClick}");
    expect(src).toContain("buildStandardSearchPath");
    expect(src).toContain("buildAskAiReturnPath");
    expect(src).toContain("AskAiOAuthPrompt");
    expect(src).toContain("characters to ask AI.");
    expect(src).not.toContain("askAiOpen");
    expect(src).not.toContain("Synthesize on /search");
  });
});

describe("FilterBar mobile stacking & Neo-Brutalist Sky Blue tokens", () => {
  it("applies mobile stacking, >= 44px touch targets, and Neo-Brutalist token classes to the input, Search, and Ask AI controls", () => {
    const html = renderFilterBar();

    const searchInputMatch = html.match(/<input[^>]*id="feed-search-q"[^>]*>/);
    const searchBtnMatch = html.match(
      /<button[^>]*type="submit"[^>]*>[^]*?SEARCH<\/span><\/button>/
    );
    const askAiBtnMatch = html.match(
      /<button[^>]*type="button"[^>]*>[^]*?ASK AI<\/span><\/button>/
    );

    expect(searchInputMatch).not.toBeNull();
    expect(searchBtnMatch).not.toBeNull();
    expect(askAiBtnMatch).not.toBeNull();

    for (const snippet of [
      searchInputMatch![0],
      searchBtnMatch![0],
      askAiBtnMatch![0],
    ]) {
      expect(snippet).toContain("min-h-[44px]");
      expect(snippet).toContain("border-2");
    }

    for (const btnSnippet of [searchBtnMatch![0], askAiBtnMatch![0]]) {
      expect(btnSnippet).toContain("font-pixel");
      expect(btnSnippet).toContain("bg-accent");
      expect(btnSnippet).toContain("text-accent-ink");
      expect(btnSnippet).toContain("active:translate-x-[2px]");
      expect(btnSnippet).toContain("active:translate-y-[2px]");
      expect(btnSnippet).toContain("active:shadow-none");
    }
  });

  it("contains zero purple, violet, red, or gradient utility classes and uses Neo-Brutalist validation tokens", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../src/components/feed/filter-bar.tsx"),
      "utf8"
    );

    expect(src).not.toMatch(/\b(bg|text|border)-(purple|violet|red)-/);
    expect(src).not.toMatch(/\bbg-gradient-/);
    expect(src).toContain(
      "mt-2 rounded-sm border-2 border-border bg-badge-abstract px-3 py-1.5 font-mono text-xs font-bold text-accent-ink"
    );
  });
});

describe("FilterBar display modes & FeedFilterProvider context fallback", () => {
  it("renders only the search form and Ask AI controls in search-only mode", () => {
    const html = renderToStaticMarkup(
      React.createElement(FilterBar, { mode: "search-only" })
    );

    expect(html).toContain("<form");
    expect(html).toContain('id="feed-search-q"');
    expect(html).toContain("<span>SEARCH</span>");
    expect(html).toContain("<span>ASK AI</span>");

    expect(html).not.toContain('aria-label="Feed filters"');
    expect(html).not.toContain("CREATOR FEED");
    expect(html).not.toContain("QUEST BOARD");
    expect(html).not.toContain("Research Anchored");
    expect(html).not.toContain("Experience Level");
    expect(html).not.toContain('aria-label="Filter by training hub"');
  });

  it("renders only the filter deck without the search form in filters-only mode", () => {
    const html = renderFilterBar({ mode: "filters-only", totalCount: 7 });

    expect(html).toContain('aria-label="Feed filters"');
    expect(html).toContain("CREATOR FEED");
    expect(html).not.toContain("QUEST BOARD");
    expect(html).toContain("7 videos");
    expect(html).toContain('id="feed-sort"');
    expect(html).toContain('id="feed-time-range"');
    expect(html).not.toContain('role="tab"');
    expect(html).toContain("Experience Level");
    expect(html).toContain('aria-label="Filter by training hub"');

    expect(html).not.toContain("<form");
    expect(html).not.toContain('id="feed-search-q"');
    expect(html).not.toContain("<span>SEARCH</span>");
    expect(html).not.toContain("<span>ASK AI</span>");
  });

  it("reads shared filter state from FeedFilterProvider when props are omitted", () => {
    mockUseDisplayMode.mockReturnValueOnce({
      mode: "nerd",
      isNerdMode: true,
      setMode: async () => {},
      toggleMode: async () => {},
    });
    const filtersHtml = renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        {
          initialSort: "top",
          initialTimeRange: "week",
          initialHub: "Program Design & Volume",
          initialGuidelineSlug: "weekly-set-volume",
          initialChannelId: "UC68TLK0mAEzUyHx5x5k-S1Q",
          initialResearchAnchoredOnly: true,
          initialTrainedOnly: true,
          initialTotalCount: 42,
        },
        React.createElement(FilterBar, { mode: "filters-only" })
      )
    );

    expect(filtersHtml).toContain("42 videos");
    expect(filtersHtml).toContain('<option value="top" selected="">Top</option>');
    expect(filtersHtml).toContain('<option value="week" selected="">This Week</option>');
    expect(filtersHtml).toContain("✓ Research Anchored");
    expect(filtersHtml).toContain('<option value="intermediate" selected="">Intermediate+ (Trained)</option>');
    expect(filtersHtml).toMatch(
      /aria-pressed="true"[^>]*>Program Design &amp; Volume</
    );

    const searchHtml = renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        {
          initialSort: "top",
          initialTimeRange: "week",
          initialHub: "Program Design & Volume",
          initialGuidelineSlug: "weekly-set-volume",
          initialChannelId: "UC68TLK0mAEzUyHx5x5k-S1Q",
          initialResearchAnchoredOnly: true,
          initialTrainedOnly: true,
          initialTotalCount: 42,
        },
        React.createElement(FilterBar, { mode: "search-only" })
      )
    );

    expect(searchHtml).toContain('id="feed-search-q"');
    expect(searchHtml).toContain("<span>SEARCH</span>");
    expect(searchHtml).toContain("<span>ASK AI</span>");
  });

  it("defaults FeedFilterProvider to sort='new' and timeRange='all', flags non-all timeRange as active, and resets both", () => {
    let defaultCtx: ReturnType<typeof useFeedFilter> | null = null;
    let timeFilteredCtx: ReturnType<typeof useFeedFilter> | null = null;

    function Probe({ onValue }: { onValue: (ctx: ReturnType<typeof useFeedFilter>) => void }) {
      onValue(useFeedFilter());
      return null;
    }

    renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        null,
        React.createElement(Probe, { onValue: (ctx) => { defaultCtx = ctx; } })
      )
    );

    expect(defaultCtx).not.toBeNull();
    expect(defaultCtx!.sort).toBe("new");
    expect(defaultCtx!.timeRange).toBe("all");
    expect(defaultCtx!.hasActiveFilters).toBe(false);

    renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        { initialTimeRange: "week" },
        React.createElement(Probe, { onValue: (ctx) => { timeFilteredCtx = ctx; } })
      )
    );

    expect(timeFilteredCtx).not.toBeNull();
    expect(timeFilteredCtx!.timeRange).toBe("week");
    expect(timeFilteredCtx!.hasActiveFilters).toBe(true);

    const ctxSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/components/feed/feed-filter-context.tsx"),
      "utf8"
    );
    const resetBlockMatch = ctxSrc.match(
      /const resetFilters = React\.useCallback\(\(\) => \{([\s\S]*?)\}, \[\]\);/
    );
    expect(resetBlockMatch).not.toBeNull();
    expect(resetBlockMatch![1]).toContain('setSort("new")');
    expect(resetBlockMatch![1]).toContain('setTimeRange("all")');
    expect(ctxSrc).not.toContain("initialTab");
    expect(ctxSrc).not.toContain("setTab");
  });

  it("falls back safely to default filter context values outside FeedFilterProvider", () => {
    const html = renderToStaticMarkup(
      React.createElement(FilterBar, { mode: "filters-only" })
    );

    expect(html).toContain("0 videos");
    expect(html).toContain("Experience Level");
    expect(html).toContain('<option value="all" selected="">All Levels</option>');
    expect(html).toMatch(/aria-pressed="true"[^>]*>All Hubs</);
  });

  it("wires useFeedFilter fallback for buildStandardSearchPath and buildAskAiReturnPath", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../src/components/feed/filter-bar.tsx"),
      "utf8"
    );

    expect(src).toContain("useFeedFilter");
    expect(src).toContain("activeHub");
    expect(src).toContain("activeGuidelineSlug");
    expect(src).toContain("activeChannelId");
    expect(src).toContain("activeResearchAnchoredOnly");
    expect(src).toContain("activeTrainedOnly");
    expect(src).toContain("hub: activeHub");
    expect(src).toContain("guidelineSlug: activeGuidelineSlug");
    expect(src).toContain("channelId: activeChannelId");
    expect(src).toContain("researchAnchoredOnly: activeResearchAnchoredOnly");
    expect(src).toContain("trainedOnly: activeTrainedOnly");
  });

  it("renders dynamic variable count instead of hardcoded 19 in Nerd Mode", () => {
    mockUseDisplayMode.mockReturnValueOnce({
      mode: "nerd",
      isNerdMode: true,
      setMode: async () => {},
      toggleMode: async () => {},
    });
    const sampleGuidelines = [
      {
        slug: "weekly-set-volume",
        variable_name: "Weekly Set Volume",
        hub: "Program Design & Volume" as const,
      },
      {
        slug: "range-of-motion",
        variable_name: "Range of Motion",
        hub: "Execution, Selection & Intensity" as const,
      },
      {
        slug: "sleep-duration",
        variable_name: "Sleep Duration",
        hub: "Recovery, Nutrition & Progress" as const,
      },
    ];

    const html = renderFilterBar({ guidelines: sampleGuidelines });
    expect(html).toContain("All 3 Variables");
    expect(html).not.toContain("All 19 Variables");
  });

  it("shows Clear filters button ONLY when filters are active", () => {
    const inactiveHtml = renderFilterBar({
      sort: "new",
      timeRange: "all",
      hub: "all",
      guidelineSlug: "all",
      channelId: "all",
      researchAnchoredOnly: false,
      trainedOnly: false,
    });
    expect(inactiveHtml).not.toContain("Clear filters");

    const activeTimeRangeHtml = renderFilterBar({ timeRange: "week" });
    expect(activeTimeRangeHtml).toContain("Clear filters");

    const activeHubHtml = renderFilterBar({ hub: "Program Design & Volume" });
    expect(activeHubHtml).toContain("Clear filters");

    const activeResearchHtml = renderFilterBar({ researchAnchoredOnly: true });
    expect(activeResearchHtml).toContain("Clear filters");

    const activeSearchContextHtml = renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        { initialSearchQuery: "hypertrophy" },
        React.createElement(FilterBar, { mode: "filters-only" })
      )
    );
    expect(activeSearchContextHtml).toContain("Clear filters");
  });
});
