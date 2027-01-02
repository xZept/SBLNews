import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorPageClient } from "@/components/creators/creator-page-client";
import { type GuidelineFilterOption } from "@/components/feed/feed-filter-context";
import { ExternalLink } from "@/components/ui/pixel-icons";
import { FEED_PAGE_SIZE } from "@/lib/pagination";
import {
  fetchCreatorSlugMap,
  resolvePublicCreator,
} from "@/lib/queries/creators";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import { getFeedStudiesPage } from "@/lib/queries/studies";

export const revalidate = 3600;

interface CreatorPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CreatorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const creator = await resolvePublicCreator(slug);

  if (!creator) {
    return {
      title: "Creator Not Found — SBL News",
    };
  }

  return {
    title: `${creator.displayName} — Science-Based Lifting Breakdowns | SBL News`,
    description: `Browse and search indexed science-based lifting video breakdowns from ${creator.displayName} on SBL News.`,
  };
}

export default async function CreatorPage({ params }: CreatorPageProps) {
  const { slug } = await params;
  const creator = await resolvePublicCreator(slug);

  if (!creator) {
    notFound();
  }

  const [initialFeedPage, guidelines, creatorSlugByChannelId] =
    await Promise.all([
      getFeedStudiesPage({
        sort: "new",
        timeRange: "all",
        channelId: creator.channelId,
        page: 1,
        pageSize: FEED_PAGE_SIZE,
      }),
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

  const videoCount = initialFeedPage.totalCount;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-3 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
              CURATED CREATOR
            </p>
            <h1 className="break-words font-pixel text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              {creator.displayName}
            </h1>
          </div>

          {creator.channelUrl && (
            <a
              href={creator.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border-2 border-border bg-surface px-3 py-1.5 font-pixel text-[11px] font-bold uppercase tracking-wider text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
            >
              <span>YouTube Channel</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
          <span className="font-semibold text-ink">
            {videoCount} {videoCount === 1 ? "indexed video" : "indexed videos"}
          </span>
          <span aria-hidden="true">•</span>
          <span>
            Independent summary archive — not affiliated with this creator.{" "}
            <Link
              href="/guide#disclaimer"
              className="font-semibold text-accent underline underline-offset-2 hover:text-ink"
            >
              Disclaimer
            </Link>
          </span>
        </div>
      </header>

      <CreatorPageClient
        creator={creator}
        initialFeedPage={initialFeedPage}
        guidelines={guidelineOptions}
        guidelineNameBySlug={guidelineNameBySlug}
        creatorSlugByChannelId={creatorSlugByChannelId}
      />
    </div>
  );
}
