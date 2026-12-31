import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockUsePathname = vi.fn(() => "/");
const mockGetFeedStudiesPage = vi.fn();
const mockFetchCuratedChannels = vi.fn();
const mockGetLivingGuidelines = vi.fn();
const mockGetTopAuraUsers = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/lib/queries/studies", () => ({
  getFeedStudiesPage: (...args: unknown[]) => mockGetFeedStudiesPage(...args),
  fetchCuratedChannels: (...args: unknown[]) =>
    mockFetchCuratedChannels(...args),
}));

vi.mock("@/lib/queries/guidelines", () => ({
  getLivingGuidelines: (...args: unknown[]) => mockGetLivingGuidelines(...args),
}));

vi.mock("@/lib/queries/social", () => ({
  getTopAuraUsers: (...args: unknown[]) => mockGetTopAuraUsers(...args),
}));

vi.mock("@/components/layout/account-profile-provider", () => ({
  useAccountProfile: () => ({
    profile: null,
    email: null,
    loading: false,
    theme: "dark" as const,
    setThemeLocalAndPersist: async () => {},
    refreshAccountProfile: async () => {},
    signOutAndResetTheme: async () => {},
  }),
  useOptionalAccountProfile: () => null,
}));

vi.mock("@/components/layout/display-mode-provider", () => ({
  useDisplayMode: () => ({
    mode: "gym-floor" as const,
    isNerdMode: false,
    setMode: async () => {},
    toggleMode: async () => {},
  }),
}));

vi.mock("@/components/layout/social-drawer-provider", () => ({
  useSocialDrawer: () => ({
    isOpen: false,
    activeTab: "friends" as const,
    activeFriendId: null,
    pendingStudySend: null,
    counts: { unreadMessages: 0, incomingFriendRequests: 0, totalBadge: 0 },
    triggerRef: { current: null },
    openDrawer: vi.fn(),
    closeDrawer: vi.fn(),
    setActiveTab: vi.fn(),
    openChatWithFriend: vi.fn(),
    openStudySendToFriend: vi.fn(),
    clearPendingStudySend: vi.fn(),
    refreshCounts: vi.fn(),
  }),
}));

import HomePage, { revalidate as homeRevalidate } from "../src/app/page";
import FeedPage, { revalidate as feedRevalidate } from "../src/app/feed/page";
import { TopNav } from "../src/components/layout/top-nav";

const SRC_ROOT = path.resolve(process.cwd(), "src");

function makeSampleStudy(index: number) {
  return {
    id: `11111111-1111-4111-8111-11111111111${index}`,
    youtube_video_id: `vid0000000${index}`,
    channel_id: "UC68TLK0mAEzUyHx5x5k-S1Q",
    creator_name: "Jeff Nippard",
    title: `Creator Video Breakdown ${index}`,
    publication_year: 2025,
    published_at: "2025-10-01T12:00:00.000Z",
    primary_url: `https://www.youtube.com/watch?v=vid0000000${index}`,
    duration_seconds: 720,
    primary_hub: "Program Design & Volume" as const,
    matched_guideline_slugs: ["weekly-set-volume"],
    summary_takeaway:
      "10-20 direct weekly sets works well for most intermediate lifters.",
    has_research_anchor: true,
    cites_meta_analysis: false,
    cites_human_rct: true,
    is_trained_population: true,
    upvote_count: 12,
    comment_count: 3,
  };
}

describe("030-routine-checkup-home-pivot: / and /feed ISR & content contracts", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    mockUsePathname.mockReturnValue("/");
  });

  it("keeps revalidate = 3600 on both / and /feed with zero cookies(), headers(), or searchParams", () => {
    expect(homeRevalidate).toBe(3600);
    expect(feedRevalidate).toBe(3600);

    for (const rel of ["app/page.tsx", "app/feed/page.tsx"]) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");
      expect(src, `${rel} must export revalidate = 3600`).toContain(
        "export const revalidate = 3600;"
      );
      expect(src, `${rel} must not import next/headers`).not.toContain(
        "next/headers"
      );
      expect(src, `${rel} must not call cookies()`).not.toMatch(
        /\bcookies\s*\(/
      );
      expect(src, `${rel} must not call headers()`).not.toMatch(
        /\bheaders\s*\(/
      );
      expect(src, `${rel} must not accept searchParams`).not.toContain(
        "searchParams"
      );
    }
  });

  it("renders RoutineCheckupClient before the 5-item Latest Creator Breakdowns preview + /feed CTA on / with a single <h1>", async () => {
    const sampleStudies = [1, 2, 3, 4, 5].map(makeSampleStudy);
    mockGetFeedStudiesPage.mockResolvedValueOnce({
      items: sampleStudies,
      totalCount: 42,
      currentPage: 1,
      totalPages: 5,
    });
    mockFetchCuratedChannels.mockResolvedValueOnce([]);
    mockGetLivingGuidelines.mockResolvedValueOnce([
      {
        slug: "weekly-set-volume",
        variable_name: "Weekly Set Volume",
        hub: "Program Design & Volume",
      },
    ]);

    const element = await HomePage();
    const html = renderToStaticMarkup(element);

    expect(mockGetFeedStudiesPage).toHaveBeenCalledWith({
      sort: "new",
      timeRange: "all",
      page: 1,
      pageSize: 5,
    });

    const h1Matches = html.match(/<h1\b[^>]*>/g) ?? [];
    expect(h1Matches).toHaveLength(1);
    expect(html).toContain("SBL NEWS");
    expect(html).toContain(
      "EVIDENCE-BASED LIFTING • ROUTINE CHECKUP &amp; CREATOR INTEL"
    );

    const checkupIdx = html.indexOf("ROUTINE CHECKUP • INPUT DECK");
    const previewIdx = html.indexOf("LATEST CREATOR BREAKDOWNS");
    const browseAllIdx = html.indexOf("BROWSE ALL CREATOR VIDEOS");

    expect(checkupIdx).toBeGreaterThan(-1);
    expect(previewIdx).toBeGreaterThan(checkupIdx);
    expect(browseAllIdx).toBeGreaterThan(previewIdx);
    expect(html).toContain('href="/feed"');
    expect(html).toContain("Creator Video Breakdown 1");
    expect(html).toContain("Creator Video Breakdown 5");
  });

  it("renders compact CREATOR FEED header, FilterBar, and FeedClient on /feed without space.webp or bg-gradient-b", async () => {
    mockGetFeedStudiesPage.mockResolvedValueOnce({
      items: [makeSampleStudy(1)],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });
    mockFetchCuratedChannels.mockResolvedValueOnce([]);
    mockGetLivingGuidelines.mockResolvedValueOnce([]);

    const element = await FeedPage();
    const html = renderToStaticMarkup(element);

    expect(html).toContain("<h1");
    expect(html).toContain("CREATOR FEED");
    expect(html).toContain('id="feed-search-q"');
    expect(html).toContain('aria-label="Feed filters"');
    expect(html).toContain("Creator Video Breakdown 1");
    expect(html).not.toContain("/img/space.webp");
    expect(html).not.toContain("bg-gradient-b");
  });
});

describe("030-routine-checkup-home-pivot: TopNav active states & /study/[id] back link", () => {
  afterEach(() => {
    mockUsePathname.mockReturnValue("/");
  });

  it("highlights Checkup on / and /routine-checkup, and highlights Feed on /feed and /study/*", () => {
    const checkupRoutes = ["/", "/routine-checkup"];
    for (const route of checkupRoutes) {
      mockUsePathname.mockReturnValue(route);
      const html = renderToStaticMarkup(React.createElement(TopNav));
      const desktopNav = html.match(
        /<nav aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/
      );
      expect(desktopNav).not.toBeNull();
      const checkupMatch = desktopNav![1].match(
        /<a[^>]*href="\/"[^>]*>[\s\S]*?<\/a>/
      );
      expect(checkupMatch).not.toBeNull();
      expect(checkupMatch![0]).toContain("Checkup");
      expect(checkupMatch![0]).toContain("bg-accent");
    }

    const feedRoutes = [
      "/feed",
      "/study/11111111-1111-4111-8111-111111111111",
    ];
    for (const route of feedRoutes) {
      mockUsePathname.mockReturnValue(route);
      const html = renderToStaticMarkup(React.createElement(TopNav));
      const desktopNav = html.match(
        /<nav aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/
      );
      expect(desktopNav).not.toBeNull();
      const feedMatch = desktopNav![1].match(
        /<a[^>]*href="\/feed"[^>]*>[\s\S]*?<\/a>/
      );
      expect(feedMatch).not.toBeNull();
      expect(feedMatch![0]).toContain("Feed");
      expect(feedMatch![0]).toContain("bg-accent");
    }
  });

  it("updates /study/[id] back link to href='/feed' labeled 'Back to Creator Feed'", () => {
    const studyPageSrc = fs.readFileSync(
      path.join(SRC_ROOT, "app", "study", "[id]", "page.tsx"),
      "utf8"
    );

    expect(studyPageSrc).toContain('href="/feed"');
    expect(studyPageSrc).toContain("Back to Creator Feed");
    expect(studyPageSrc).not.toContain("Back to Research Feed");
  });
});

describe("030-routine-checkup-home-pivot: cross-module ISR revalidation & /feed link regressions", () => {
  it("calls revalidatePath('/feed') alongside revalidatePath('/') in all feed-mutating Server Actions", () => {
    const actionPaths = [
      "lib/actions/moderation.ts",
      "lib/actions/votes.ts",
      "lib/actions/comments.ts",
      "lib/actions/social.ts",
    ];

    for (const rel of actionPaths) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");
      const rootCount = (src.match(/revalidatePath\("\/"\)/g) ?? []).length;
      const feedCount = (src.match(/revalidatePath\("\/feed"\)/g) ?? []).length;

      expect(rootCount, `${rel} should call revalidatePath("/")`).toBeGreaterThan(0);
      expect(
        feedCount,
        `${rel} should call revalidatePath("/feed") for every revalidatePath("/")`
      ).toBe(rootCount);
    }
  });

  it("points feed links in profile components, profile not-found, and methodology page to /feed", () => {
    const activitySrc = fs.readFileSync(
      path.join(SRC_ROOT, "components", "profile", "profile-activity-lists.tsx"),
      "utf8"
    );
    expect(activitySrc).toContain('<Link href="/feed">Browse Research Feed</Link>');
    expect(activitySrc).toContain('<Link href="/feed">Browse Feed</Link>');
    expect(activitySrc).not.toContain('<Link href="/">Browse');

    const signInGateSrc = fs.readFileSync(
      path.join(SRC_ROOT, "components", "profile", "profile-sign-in-gate.tsx"),
      "utf8"
    );
    expect(signInGateSrc).toContain('href="/feed"');
    expect(signInGateSrc).not.toContain('href="/"');

    const notFoundSrc = fs.readFileSync(
      path.join(SRC_ROOT, "app", "profile", "[id]", "not-found.tsx"),
      "utf8"
    );
    expect(notFoundSrc).toContain('<Link href="/feed">Main Research Feed</Link>');
    expect(notFoundSrc).not.toContain('<Link href="/">Main Research Feed</Link>');

    const methodologySrc = fs.readFileSync(
      path.join(SRC_ROOT, "app", "methodology", "page.tsx"),
      "utf8"
    );
    expect(methodologySrc).toContain('href="/feed"');
    expect(methodologySrc).not.toMatch(/<Link\s+href="\/"/);
  });
});
