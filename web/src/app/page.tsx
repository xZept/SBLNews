import Link from "next/link";
import { fetchCuratedChannels, getFeedStudiesPage } from "@/lib/queries/studies";
import { FEED_PAGE_SIZE } from "@/lib/pagination";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import { getTopAuraUsers } from "@/lib/queries/social";
import { FeedClient } from "@/components/feed/feed-client";
import {
  FeedFilterProvider,
  type GuidelineFilterOption,
} from "@/components/feed/feed-filter-context";
import { FilterBar } from "@/components/feed/filter-bar";
import { BrandLogo } from "@/components/layout/brand-logo";
import { TopUsersRail } from "@/components/social/top-users-rail";
import { isSocialFeaturesEnabled } from "@/lib/features";

export const revalidate = 3600;

export default async function HomePage() {
  const socialEnabled = isSocialFeaturesEnabled();
  const [feedPage, channels, guidelines, topUsers] = await Promise.all([
    getFeedStudiesPage({
      sort: "new",
      timeRange: "all",
      page: 1,
      pageSize: FEED_PAGE_SIZE,
    }),
    fetchCuratedChannels(),
    getLivingGuidelines(),
    socialEnabled ? getTopAuraUsers(10) : Promise.resolve([]),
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
      <div className="space-y-8">
        <section
          aria-label="SBL News Research Lab"
          className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -mt-6 w-screen overflow-hidden bg-canvas"
        >
          <img
            src="/img/space.webp"
            alt="SBL News pixel-art space research backdrop"
            className="pixelated absolute inset-0 h-full w-full object-cover object-center select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas"
          />
          <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 pb-14 pt-8 text-center sm:px-6 sm:pb-16 sm:pt-12">
            <BrandLogo size="xl" className="mb-4" />
            <h1
              className="font-pixel text-4xl font-bold uppercase leading-none tracking-tight text-[#F8FAFC] sm:text-6xl"
              style={{ textShadow: "6px 6px 0px #000000" }}
            >
              SBL NEWS
            </h1>
            <p
              className="mt-3 font-pixel text-[11px] uppercase tracking-widest text-[#CBD5E1] sm:text-xs"
              style={{ textShadow: "2px 2px 0px #000000" }}
            >
              DAILY RESISTANCE-TRAINING RESEARCH
            </p>
            <div className="mx-auto mt-6 w-full max-w-3xl text-left">
              <FilterBar mode="search-only" />
            </div>
            <div className="mt-4">
              <Link
                href="/routine-checkup"
                className="inline-flex items-center gap-2 rounded-sm border-2 border-border bg-surface/95 px-3.5 py-1.5 font-mono text-xs font-bold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                <span>AUDIT MY WORKOUT SPLIT &rarr; ROUTINE CHECKUP</span>
              </Link>
            </div>
          </div>
        </section>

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
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </FeedFilterProvider>
  );
}
