import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/ui/pixel-icons";
import { DiscussionThread } from "@/components/study/discussion-thread";
import { MetadataBreakdown } from "@/components/study/metadata-breakdown";
import { StudyViewTracker } from "@/components/study/study-view-tracker";
import { sanitizeTimestampSeconds } from "@/lib/ai-search/timestamps";
import { buildCreatorHref } from "@/lib/creators/links";
import {
  getGuidelineConsensusMap,
  type GuidelineConsensusSummary,
} from "@/lib/queries/consensus";
import { fetchCreatorSlugMap } from "@/lib/queries/creators";
import {
  getPublicStudyDetail,
  getStudyComments,
  getStudyDetail,
} from "@/lib/queries/studies";
import {
  formatGuidelineHub,
  resolveGuidelineLabel,
} from "@/lib/queries/study-badges";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface StudyPageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

function truncateTakeaway(takeaway: string, maxLength = 180): string {
  const normalized = takeaway.trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function generateMetadata({
  params,
}: StudyPageProps): Promise<Metadata> {
  const { id } = await params;
  const study = await getPublicStudyDetail(id);

  if (!study || study.publication_status !== "published") {
    return {
      title: "Creator Video Not Found — SBL News",
    };
  }

  const title = `${study.title} (${study.creator_name}, ${study.publication_year}) — SBL News`;
  const hubLabel = formatGuidelineHub(study.primary_hub);
  const conciseTakeaway = truncateTakeaway(study.summary_takeaway);
  const description = `[${hubLabel} • ${study.creator_name}] ${conciseTakeaway} — Science-Based Lifting News`;

  return {
    title,
    description,
    openGraph: {
      type: "article",
      siteName: "SBL News",
      title,
      description,
      url: `/study/${study.id}`,
      images: [
        {
          url: "/img/logo.png",
          width: 512,
          height: 512,
          alt: `${study.title} — SBL News`,
        },
      ],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: ["/img/logo.png"],
    },
  };
}

export default async function StudyDetailPage({
  params,
  searchParams,
}: StudyPageProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ? searchParams : Promise.resolve({} as Record<string, string | string[] | undefined>),
  ]);
  const study = await getStudyDetail(id);

  if (!study) {
    notFound();
  }

  const rawT = Array.isArray(resolvedSearchParams.t)
    ? resolvedSearchParams.t[0]
    : resolvedSearchParams.t;
  const initialStartSeconds = sanitizeTimestampSeconds(
    rawT?.replace(/s$/i, ""),
    study.duration_seconds
  );

  let currentUserId: string | null = null;
  let initialVoted = false;
  let initialBookmarked = false;

  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      currentUserId = user.id;
      const [{ data: voteRow }, { data: bookmarkRow }] = await Promise.all([
        supabase
          .from("votes")
          .select("study_id")
          .eq("study_id", id)
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("user_bookmarks")
          .select("study_id")
          .eq("study_id", id)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);
      initialVoted = Boolean(voteRow);
      initialBookmarked = Boolean(bookmarkRow);
    }
  }

  const primarySlug = study.matched_guideline_slugs[0] ?? null;
  const [comments, consensusMap, creatorSlugByChannelId] = await Promise.all([
    getStudyComments(id),
    primarySlug
      ? getGuidelineConsensusMap(primarySlug)
      : Promise.resolve({} as Record<string, GuidelineConsensusSummary>),
    fetchCreatorSlugMap(),
  ]);
  const primaryConsensus = primarySlug ? (consensusMap[primarySlug] ?? null) : null;
  const primaryConsensusTopic = primarySlug
    ? resolveGuidelineLabel(primarySlug)
    : undefined;
  const creatorHref = buildCreatorHref(
    study.channel_id,
    creatorSlugByChannelId
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {currentUserId && <StudyViewTracker studyId={study.id} />}
      <div>
        <Link
          href="/feed"
          className="inline-flex items-center gap-1.5 rounded-sm border-[1.5px] border-border bg-surface px-3 py-1 font-mono text-xs font-semibold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Creator Feed</span>
        </Link>
      </div>

      <MetadataBreakdown
        study={study}
        initialVoted={initialVoted}
        initialBookmarked={initialBookmarked}
        initialStartSeconds={initialStartSeconds}
        primaryConsensus={primaryConsensus}
        primaryConsensusTopic={primaryConsensusTopic}
        creatorHref={creatorHref}
      />

      <DiscussionThread
        studyId={study.id}
        initialComments={comments}
        currentUserId={currentUserId}
      />
    </div>
  );
}
