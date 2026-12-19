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

import { FeedFilterProvider } from "../src/components/feed/feed-filter-context";
import { FilterBar } from "../src/components/feed/filter-bar";
import {
  buildAskAiReturnPath,
  buildStandardSearchPath,
} from "../src/components/search/ask-ai-oauth-prompt";

function renderFilterBar(overrides?: Partial<React.ComponentProps<typeof FilterBar>>) {
  return renderToStaticMarkup(
    React.createElement(FilterBar, {
      tab: "daily",
      onTabChange: () => {},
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

  it("places the search split row at the top before Daily/Weekly/Top + Research Anchored + Trained Focus + training hub in full mode", () => {
    const html = renderFilterBar();
    const splitRowIdx = html.indexOf("sm:grid-cols-4");
    const researchAnchoredIdx = html.indexOf("Research Anchored");
    const trainedIdx = html.indexOf("Trained Focus");
    const hubGroupIdx = html.indexOf('aria-label="Filter by training hub"');

    expect(splitRowIdx).toBeGreaterThan(-1);
    expect(researchAnchoredIdx).toBeGreaterThan(splitRowIdx);
    expect(trainedIdx).toBeGreaterThan(researchAnchoredIdx);
    expect(hubGroupIdx).toBeGreaterThan(trainedIdx);

    const inlineRowSlice = html.slice(researchAnchoredIdx, hubGroupIdx);
    expect(inlineRowSlice).not.toContain("Ask AI");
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
    expect(html).not.toContain("QUEST BOARD");
    expect(html).not.toContain("Research Anchored");
    expect(html).not.toContain("Trained Focus");
    expect(html).not.toContain('aria-label="Filter by training hub"');
  });

  it("renders only the filter deck without the search form in filters-only mode", () => {
    const html = renderFilterBar({ mode: "filters-only", totalCount: 7 });

    expect(html).toContain('aria-label="Feed filters"');
    expect(html).toContain("QUEST BOARD");
    expect(html).toContain("7 videos");
    expect(html).toContain("Daily");
    expect(html).toContain("Weekly");
    expect(html).toContain("Top");
    expect(html).toContain("Research Anchored");
    expect(html).toContain("Trained Focus");
    expect(html).toContain('aria-label="Filter by training hub"');

    expect(html).not.toContain("<form");
    expect(html).not.toContain('id="feed-search-q"');
    expect(html).not.toContain("<span>SEARCH</span>");
    expect(html).not.toContain("<span>ASK AI</span>");
  });

  it("reads shared filter state from FeedFilterProvider when props are omitted", () => {
    const filtersHtml = renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        {
          initialTab: "weekly",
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
    expect(filtersHtml).toContain("✓ Research Anchored");
    expect(filtersHtml).toContain("✓ Trained Focus");
    expect(filtersHtml).toMatch(
      /aria-pressed="true"[^>]*>Program Design &amp; Volume</
    );

    const searchHtml = renderToStaticMarkup(
      React.createElement(
        FeedFilterProvider,
        {
          initialTab: "weekly",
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

  it("falls back safely to default filter context values outside FeedFilterProvider", () => {
    const html = renderToStaticMarkup(
      React.createElement(FilterBar, { mode: "filters-only" })
    );

    expect(html).toContain("0 videos");
    expect(html).toContain("Research Anchored");
    expect(html).not.toContain("✓ Research Anchored");
    expect(html).toContain("Trained Focus");
    expect(html).not.toContain("✓ Trained Focus");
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

  it("renders dynamic variable count instead of hardcoded 19", () => {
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
      hub: "all",
      guidelineSlug: "all",
      channelId: "all",
      researchAnchoredOnly: false,
      trainedOnly: false,
    });
    expect(inactiveHtml).not.toContain("Clear filters");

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
