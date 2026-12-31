import { ShieldCheck } from "@/components/ui/pixel-icons";
import { AiCacheControlPanel } from "@/components/admin/ai-cache-control-panel";
import { ConsensusDriftCard } from "@/components/admin/consensus-drift-card";
import { CuratedChannelsPanel } from "@/components/admin/curated-channels-panel";
import { ManualVideoSubmissionForm } from "@/components/admin/manual-video-submission-form";
import { PendingStudiesTable } from "@/components/admin/pending-studies-table";
import { Badge } from "@/components/ui/badge";
import {
  getAdminCuratedChannels,
  getAiSearchCacheStats,
  getPendingReviewQueue,
} from "@/lib/queries/admin";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

export const dynamic = "force-dynamic";

export default async function AdminReviewPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const rawPageParam = resolvedSearchParams.page;
  const rawPage = Array.isArray(rawPageParam) ? rawPageParam[0] : rawPageParam;

  const { profile } = await requireAdminPage();
  const [
    {
      pendingStudies,
      totalPendingCount,
      currentPage,
      totalPages,
      pendingAlerts,
    },
    curatedChannels,
    guidelines,
    aiCacheStats,
  ] = await Promise.all([
    getPendingReviewQueue({ page: rawPage }),
    getAdminCuratedChannels(),
    getLivingGuidelines(),
    getAiSearchCacheStats(),
  ]);

  const guidelineCount = guidelines.length;
  const guidelineNameBySlug: Record<string, string> = {};
  for (const guideline of guidelines) {
    guidelineNameBySlug[guideline.slug] = guideline.variable_name;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-1.5 border-b border-divider pb-4">
        <p className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
          EDITORIAL MODERATION • HITL QUEUE
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-pixel text-lg font-bold uppercase tracking-wider text-ink sm:text-xl">
            CREATOR VIDEO &amp; CONSENSUS DRIFT QUEUE
          </h1>
          <Badge variant="accent" className="gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Admin: {profile.display_name}</span>
          </Badge>
        </div>
        <p className="max-w-[72ch] text-sm text-muted">
          Human-in-the-loop (HITL) governance queue. Submit ad-hoc long-form
          creator videos, manage curated channels, resolve {guidelineCount}
          -variable Consensus Drift diffs, and moderate pending creator videos.
        </p>
      </header>

      <section aria-labelledby="manual-submit-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="manual-submit-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            MANUAL CREATOR VIDEO SUBMISSION
          </h2>
          <Badge variant="muted">Pipeline Transcripts</Badge>
        </div>
        <ManualVideoSubmissionForm />
      </section>

      <section aria-labelledby="curated-channels-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="curated-channels-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            CURATED CHANNELS
          </h2>
          <Badge variant="muted">{curatedChannels.length} Registered</Badge>
        </div>
        <CuratedChannelsPanel initialChannels={curatedChannels} />
      </section>

      <section aria-labelledby="ai-search-cache-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="ai-search-cache-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            AI SEARCH CACHE
          </h2>
          <Badge variant={aiCacheStats.activeEntries > 0 ? "accent" : "muted"}>
            {aiCacheStats.activeEntries} Active Entries
          </Badge>
        </div>
        <AiCacheControlPanel initialCount={aiCacheStats.activeEntries} />
      </section>

      <section aria-labelledby="drift-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="drift-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            CONSENSUS DRIFT ALERTS
          </h2>
          <Badge variant={pendingAlerts.length > 0 ? "trained" : "muted"}>
            {pendingAlerts.length} Pending
          </Badge>
        </div>

        {pendingAlerts.length === 0 ? (
          <div className="rounded-sm border border-divider bg-surface p-6 text-center">
            <p className="font-mono text-sm font-semibold text-ink">
              No pending Consensus Drift alerts.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingAlerts.map((alert) => (
              <ConsensusDriftCard key={alert.id} alert={alert} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="pending-studies-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="pending-studies-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            PENDING CREATOR VIDEOS QUEUE
          </h2>
          <Badge variant={totalPendingCount > 0 ? "rct" : "muted"}>
            {totalPendingCount} Pending
          </Badge>
        </div>

        <PendingStudiesTable
          studies={pendingStudies}
          totalPendingCount={totalPendingCount}
          currentPage={currentPage}
          totalPages={totalPages}
          guidelineNameBySlug={guidelineNameBySlug}
        />
      </section>
    </div>
  );
}
