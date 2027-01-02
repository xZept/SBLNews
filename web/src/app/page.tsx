import type { Metadata } from "next";
import Link from "next/link";
import {
  FeedFilterProvider,
  type GuidelineFilterOption,
} from "@/components/feed/feed-filter-context";
import { FilterBar } from "@/components/feed/filter-bar";
import { StudyCard } from "@/components/feed/study-card";
import { BrandLogo } from "@/components/layout/brand-logo";
import { RoutineCheckupClient } from "@/components/routine-checkup/routine-checkup-client";
import { Badge } from "@/components/ui/badge";
import { fetchCreatorSlugMap } from "@/lib/queries/creators";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import { fetchCuratedChannels, getFeedStudiesPage } from "@/lib/queries/studies";

export const revalidate = 3600;

export const metadata: Metadata = {
  title:
    "SBL News — Evidence-Based Routine Checkup & Science-Based Lifting Intel",
  description:
    "Audit your weekly workout split with direct-sets-only volume analytics, deterministic v2 split tweaks, and curated science-based lifting creator breakdowns.",
};

export default async function HomePage() {
  const [feedPage, channels, guidelines, creatorSlugByChannelId] =
    await Promise.all([
      getFeedStudiesPage({
        sort: "new",
        timeRange: "all",
        page: 1,
        pageSize: 5,
      }),
      fetchCuratedChannels(),
      getLivingGuidelines(),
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
      <div className="space-y-10">
        <section
          aria-label="SBL News Routine Checkup and Search"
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
              EVIDENCE-BASED LIFTING • ROUTINE CHECKUP &amp; CREATOR INTEL
            </p>
            <div className="mx-auto mt-6 w-full max-w-3xl text-left">
              <FilterBar mode="search-only" />
            </div>
            <div className="mt-4">
              <Link
                href="/feed"
                className="inline-flex items-center gap-2 rounded-sm border-2 border-border bg-surface/95 px-3.5 py-1.5 font-mono text-xs font-bold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                <span>BROWSE CREATOR FEED &rarr;</span>
              </Link>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="home-routine-checkup-heading"
          className="mx-auto max-w-4xl space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="home-routine-checkup-heading"
                className="font-pixel text-lg font-bold uppercase tracking-tight text-ink sm:text-xl"
              >
                ROUTINE CHECKUP
              </h2>
              <Badge variant="accent">ANALYTICS • V2 • KEEP/TWEAK/CUT</Badge>
            </div>
            <p className="font-mono text-xs text-muted">
              Direct-sets-only volume analytics, v2 auto-tweaks &amp; Playbook audit
            </p>
          </div>

          <RoutineCheckupClient />
        </section>

        <section
          aria-labelledby="latest-creator-breakdowns-heading"
          className="mx-auto max-w-4xl space-y-4 border-t border-divider pt-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
            <div>
              <h2
                id="latest-creator-breakdowns-heading"
                className="font-pixel text-lg font-bold uppercase tracking-tight text-ink sm:text-xl"
              >
                LATEST CREATOR BREAKDOWNS
              </h2>
              <p className="mt-1 font-mono text-xs text-muted">
                Newest curated science-based lifting takeaways ({feedPage.totalCount} total indexed)
              </p>
            </div>
            <Link
              href="/feed"
              className="inline-flex items-center gap-1.5 rounded-sm border-2 border-accent-ink bg-accent px-3.5 py-2 font-pixel text-[11px] font-bold uppercase tracking-wider text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <span>BROWSE ALL CREATOR VIDEOS &rarr;</span>
            </Link>
          </div>

          {feedPage.items.length === 0 ? (
            <div className="border-b border-divider py-8 text-center font-mono text-xs text-muted">
              No published creator videos yet. Check back soon or explore{" "}
              <Link href="/feed" className="text-accent underline">
                /feed
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-4">
              {feedPage.items.map((study) => (
                <StudyCard
                  key={study.id}
                  study={study}
                  guidelineNameBySlug={guidelineNameBySlug}
                  creatorSlugByChannelId={creatorSlugByChannelId}
                />
              ))}
            </div>
          )}

          <div className="flex justify-center pt-2">
            <Link
              href="/feed"
              className="inline-flex items-center gap-2 rounded-sm border-2 border-border bg-surface px-4 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <span>BROWSE ALL CREATOR VIDEOS &rarr;</span>
            </Link>
          </div>
        </section>
      </div>
    </FeedFilterProvider>
  );
}
