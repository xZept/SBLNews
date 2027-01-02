import Link from "next/link";
import { AlertTriangle, RotateCcw } from "@/components/ui/pixel-icons";
import type { GuidelineFilterOption } from "@/components/feed/feed-filter-context";
import { StudyCard } from "@/components/feed/study-card";
import { BrandLogo } from "@/components/layout/brand-logo";
import { AiSearchWorkspace } from "@/components/search/ai-search-workspace";
import { ArcadePagination } from "@/components/ui/arcade-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getAiSearchConfig } from "@/lib/ai-search/config";
import { getMyAiQuotaStatus } from "@/lib/ai-search/quota-and-cache";
import { paginateItems, type PaginationHrefConfig } from "@/lib/pagination";
import type { AiQuotaStatus } from "@/lib/queries/projections";
import { fetchCreatorSlugMap } from "@/lib/queries/creators";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import {
  fetchCuratedChannels,
  searchStudiesHybrid,
} from "@/lib/queries/studies";
import { createClient } from "@/lib/supabase/server";
import { AI_QUERY_MAX_LENGTH } from "@/lib/validations/ai-search";
import { HybridSearchSchema } from "@/lib/validations/search";

export const dynamic = "force-dynamic";

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickFirst(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const raw = await searchParams;

  const rawQ = pickFirst(raw.q) ?? "";
  const rawHub = pickFirst(raw.hub);
  const rawGuidelineSlug =
    pickFirst(raw.guideline_slug) ?? pickFirst(raw.guidelineSlug);
  const rawChannelId = pickFirst(raw.channel_id) ?? pickFirst(raw.channelId);
  const rawResearchAnchoredOnly =
    pickFirst(raw.research_anchored_only) ??
    pickFirst(raw.researchAnchoredOnly);
  const rawTrainedOnly =
    pickFirst(raw.trained_only) ?? pickFirst(raw.trainedOnly);
  const rawLimit = pickFirst(raw.limit);
  const rawPage = pickFirst(raw.page);
  const rawAi = pickFirst(raw.ai);
  const initialAiActive = rawAi === "1" || rawAi === "true";

  const parsed = HybridSearchSchema.safeParse({
    q: rawQ,
    hub: rawHub,
    guidelineSlug: rawGuidelineSlug,
    channelId: rawChannelId,
    researchAnchoredOnly: rawResearchAnchoredOnly,
    trainedOnly: rawTrainedOnly,
    limit: rawLimit,
    page: rawPage,
  });

  const validationErrors = parsed.success
    ? []
    : parsed.error.issues.map((issue) => {
        const field = issue.path[0];
        return field ? `${String(field)}: ${issue.message}` : issue.message;
      });

  const params = parsed.success
    ? parsed.data
    : { q: rawQ.slice(0, AI_QUERY_MAX_LENGTH), limit: 48, page: 1 };

  const [searchResponse, channels, guidelines, creatorSlugByChannelId] =
    await Promise.all([
      parsed.success
        ? searchStudiesHybrid(params)
        : Promise.resolve({ results: [], usedSemantic: false }),
      fetchCuratedChannels(),
      getLivingGuidelines(),
      fetchCreatorSlugMap(),
    ]);

  const { results, usedSemantic } = searchResponse;
  const guidelineOptions: GuidelineFilterOption[] = guidelines.map((g) => ({
    slug: g.slug,
    variable_name: g.variable_name,
    hub: g.hub,
  }));

  const paginated = paginateItems(results, rawPage);

  const hrefConfig: PaginationHrefConfig = {
    pathname: "/search",
    query: {
      q: params.q || undefined,
      hub: params.hub || undefined,
      guideline_slug: params.guidelineSlug || undefined,
      channel_id: params.channelId || undefined,
      research_anchored_only: params.researchAnchoredOnly ? "true" : undefined,
      trained_only: params.trainedOnly ? "true" : undefined,
    },
  };

  let votedStudyIds = new Set<string>();
  let bookmarkedStudyIds = new Set<string>();
  let initialQuota: AiQuotaStatus | null = null;
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      try {
        initialQuota = await getMyAiQuotaStatus(
          supabase,
          getAiSearchConfig().dailyQuotaLimit
        );
      } catch (err) {
        console.error("Failed to hydrate AI quota on /search:", err);
      }

      if (results.length > 0) {
        const resultIds = results.map((r) => r.id);
        const [{ data: votes }, { data: bookmarks }] = await Promise.all([
          supabase
            .from("votes")
            .select("study_id")
            .eq("user_id", user.id)
            .in("study_id", resultIds),
          supabase
            .from("user_bookmarks")
            .select("study_id")
            .eq("user_id", user.id)
            .in("study_id", resultIds),
        ]);
        if (votes) {
          votedStudyIds = new Set(votes.map((v) => v.study_id as string));
        }
        if (bookmarks) {
          bookmarkedStudyIds = new Set(
            bookmarks.map((b) => b.study_id as string)
          );
        }
      }
    }
  }

  const hasActiveFilters = Boolean(
    !parsed.success ||
      params.q ||
      params.hub ||
      params.guidelineSlug ||
      params.channelId ||
      params.researchAnchoredOnly ||
      params.trainedOnly
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-pixel text-xl font-bold uppercase tracking-wider text-ink sm:text-2xl">
            HYBRID CREATOR VIDEO SEARCH
          </h1>
          <Badge variant="accent">Keyword + pgvector</Badge>
        </div>
      </header>

      <AiSearchWorkspace
        initialQuery={params.q ?? rawQ}
        initialHub={params.hub ?? ""}
        initialGuidelineSlug={params.guidelineSlug ?? ""}
        initialChannelId={params.channelId ?? ""}
        initialResearchAnchoredOnly={Boolean(params.researchAnchoredOnly)}
        initialTrainedOnly={Boolean(params.trainedOnly)}
        initialAiActive={initialAiActive}
        initialQuota={initialQuota}
        hasActiveFilters={hasActiveFilters}
        channels={channels}
        guidelines={guidelineOptions}
        creatorSlugByChannelId={creatorSlugByChannelId}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border pb-2">
        <p className="font-mono text-xs font-semibold text-ink">
          {results.length} {results.length === 1 ? "video" : "videos"} found
        </p>
        <div className="flex items-center gap-2">
          {params.q && (
            <Badge variant={usedSemantic ? "meta" : "muted"}>
              {usedSemantic
                ? "Hybrid: Keyword + Semantic"
                : "Keyword Fallback"}
            </Badge>
          )}
        </div>
      </div>

      {validationErrors.length > 0 ? (
        <Card
          role="alert"
          className="border-2 border-accent-ink bg-badge-abstract p-6 text-accent-ink"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-accent-ink">
                  Invalid search parameters
                </h2>
              </div>
              <p className="max-w-[65ch] text-sm text-accent-ink">
                Your search could not be executed because one or more query or
                filter values are invalid. Reset filters or adjust your inputs
                and try again.
              </p>
              <ul className="list-disc space-y-1 pl-5 font-mono text-xs text-accent-ink">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
            <Button asChild variant="primary" className="shrink-0 gap-1.5">
              <Link href="/search">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </Link>
            </Button>
          </div>
        </Card>
      ) : results.length === 0 ? (
        <div className="py-12 text-center">
          <div className="mb-3 flex justify-center">
            <BrandLogo size="md" />
          </div>
          <h2 className="font-pixel text-base font-bold uppercase tracking-wider text-ink">
            No matching creator videos found
          </h2>
          <p className="mx-auto mt-2 max-w-[65ch] text-sm text-body">
            Try broadening your search terms or clearing the deterministic hub,
            variable, channel, research-anchored, or trained-focus filters.
          </p>
          {hasActiveFilters && (
            <div className="mt-4">
              <Button asChild variant="primary">
                <Link href="/search">Reset All Filters</Link>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {paginated.items.map((study) => (
            <StudyCard
              key={study.id}
              study={study}
              initialVoted={votedStudyIds.has(study.id)}
              initialBookmarked={bookmarkedStudyIds.has(study.id)}
              creatorSlugByChannelId={creatorSlugByChannelId}
            />
          ))}

          <ArcadePagination
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            hrefConfig={hrefConfig}
          />
        </div>
      )}
    </div>
  );
}
