import type { Metadata } from "next";
import { FeedClient } from "@/components/feed/feed-client";
import {
  FeedFilterProvider,
  type GuidelineFilterOption,
} from "@/components/feed/feed-filter-context";
import { FilterBar } from "@/components/feed/filter-bar";
import { BrandLogo } from "@/components/layout/brand-logo";
import { TopUsersRail } from "@/components/social/top-users-rail";
import { Badge } from "@/components/ui/badge";
import { isSocialFeaturesEnabled } from "@/lib/features";
import { FEED_PAGE_SIZE } from "@/lib/pagination";
import { fetchCreatorSlugMap } from "@/lib/queries/creators";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import { getTopAuraUsers } from "@/lib/queries/social";
import { fetchCuratedChannels, getFeedStudiesPage } from "@/lib/queries/studies";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Creator Feed — Curated Science-Based Lifting Breakdowns | SBL News",
  description:
    "Browse, filter, and search paginated plain-English video breakdowns from curated science-based lifting YouTube creators.",
};

export default async function FeedPage() {
  const socialEnabled = isSocialFeaturesEnabled();
  const [feedPage, channels, guidelines, topUsers, creatorSlugByChannelId] =
    await Promise.all([
      getFeedStudiesPage({
        sort: "new",
        timeRange: "all",
        page: 1,
        pageSize: FEED_PAGE_SIZE,
      }),
      fetchCuratedChannels(),
      getLivingGuidelines(),
      socialEnabled ? getTopAuraUsers(10) : Promise.resolve([]),
      fetchCreatorSlugMap(),
    ]);

  const guidelineOptions: GuidelineFilterOption[] = guidelines.map((g) => ({
    slug: g.slug,
    variable_name: g.variable_name,
    hub: g.hub,
  }));

  const guidelineNameBySlug: Record<string, string> = {};
  for (const g of guidelines) {
    guidelineNameBySlug[g.slug] = g.variable_name;
  }

  return (
    <FeedFilterProvider
      initialTotalCount={feedPage.totalCount}
      initialChannels={channels}
      initialGuidelines={guidelineOptions}
    >
      <div className="space-y-6">
        <header className="mx-auto max-w-4xl space-y-4 border-b border-divider pb-5">
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo size="md" />
            <h1 className="font-pixel text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              CREATOR FEED
            </h1>
            <Badge variant="accent">CURATED SBL BREAKDOWNS</Badge>
          </div>
          <p className="max-w-[70ch] text-sm leading-relaxed text-body">
            Plain-English takeaways from curated science-based lifting creators,
            filtered by training hub, Playbook variable, creator, and experience
            level.
          </p>
          <FilterBar mode="search-only" />
        </header>

        <div className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] w-screen">
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
            {socialEnabled ? (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[280px_minmax(0,1fr)]">
                <TopUsersRail users={topUsers} />
                <FeedClient
                  initialStudies={feedPage.items}
                  initialTotalCount={feedPage.totalCount}
                  initialCurrentPage={feedPage.currentPage}
                  initialTotalPages={feedPage.totalPages}
                  channels={channels}
                  guidelines={guidelineOptions}
                  guidelineNameBySlug={guidelineNameBySlug}
                  creatorSlugByChannelId={creatorSlugByChannelId}
                />
              </div>
            ) : (
              <div className="mx-auto max-w-4xl">
                <FeedClient
                  initialStudies={feedPage.items}
                  initialTotalCount={feedPage.totalCount}
                  initialCurrentPage={feedPage.currentPage}
                  initialTotalPages={feedPage.totalPages}
                  channels={channels}
                  guidelines={guidelineOptions}
                  guidelineNameBySlug={guidelineNameBySlug}
                  creatorSlugByChannelId={creatorSlugByChannelId}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </FeedFilterProvider>
  );
}
