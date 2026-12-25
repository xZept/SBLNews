import { ShieldCheck } from "@/components/ui/pixel-icons";
import { AiCacheControlPanel } from "@/components/admin/ai-cache-control-panel";
import { ConsensusDriftCard } from "@/components/admin/consensus-drift-card";
import { CuratedChannelsPanel } from "@/components/admin/curated-channels-panel";
import { ManualVideoSubmissionForm } from "@/components/admin/manual-video-submission-form";
import { PendingStudiesTable } from "@/components/admin/pending-studies-table";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  fetchMonthlyCaptionCreditUsage,
  getAdminCuratedChannels,
  getAiSearchCacheStats,
  getPendingReviewQueue,
} from "@/lib/queries/admin";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import type { VideoIngestionStatusType } from "@/lib/queries/projections";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

export const dynamic = "force-dynamic";

function getLedgerStatusBadgeVariant(
  status: VideoIngestionStatusType
): "fulltext" | "abstract" | "trained" | "muted" {
  switch (status) {
    case "processed":
      return "fulltext";
    case "skipped_no_captions":
    case "deferred_quota_cap":
      return "trained";
    case "failed_transient":
      return "abstract";
    default:
      return "muted";
  }
}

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
    creditUsage,
    curatedChannels,
    guidelines,
    aiCacheStats,
  ] = await Promise.all([
    getPendingReviewQueue({ page: rawPage }),
    fetchMonthlyCaptionCreditUsage(),
    getAdminCuratedChannels(),
    getLivingGuidelines(),
    getAiSearchCacheStats(),
  ]);

  const guidelineCount = guidelines.length;
  const guidelineNameBySlug: Record<string, string> = {};
  for (const guideline of guidelines) {
    guidelineNameBySlug[guideline.slug] = guideline.variable_name;
  }

  const usagePercent = Math.min(
    100,
    Math.round((creditUsage.usedThisMonth / Math.max(1, creditUsage.cap)) * 100)
  );

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-1.5 border-b border-divider pb-4">
        <p className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
          GUILD MODERATION • HITL QUEUE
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
          creator videos, monitor monthly transcript credits, manage curated
          channels, resolve {guidelineCount}-variable Consensus Drift diffs, and
          moderate pending creator videos.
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

      <section aria-labelledby="caption-credits-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="caption-credits-heading"
            className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
          >
            MONTHLY CAPTION CREDIT METER ({creditUsage.billingMonth})
          </h2>
          <Badge
            variant={
              creditUsage.usedThisMonth >= creditUsage.cap
                ? "abstract"
                : "fulltext"
            }
          >
            {creditUsage.usedThisMonth} / {creditUsage.cap} Credits Used
          </Badge>
        </div>

        <Card className="space-y-4 p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-xs text-muted">
              <span>Monthly Pipeline Transcript Budget</span>
              <span className="font-semibold text-ink">{usagePercent}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={creditUsage.usedThisMonth}
              aria-valuemin={0}
              aria-valuemax={creditUsage.cap}
              className="h-3 w-full overflow-hidden rounded-sm border border-border bg-canvas"
            >
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          </div>

          {creditUsage.recentAttempts.length > 0 && (
            <div className="space-y-2 border-t border-divider pt-3">
              <p className="font-mono text-[11px] font-semibold uppercase text-muted">
                Recent Ingestion Ledger Attempts
              </p>
              <ul className="divide-y divide-divider text-xs">
                {creditUsage.recentAttempts.slice(0, 8).map((attempt) => (
                  <li
                    key={attempt.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate font-mono font-semibold text-ink">
                        {attempt.video_title || attempt.youtube_video_id}
                      </p>
                      {attempt.detail_message && (
                        <p className="truncate font-mono text-[11px] text-muted">
                          {attempt.detail_message}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <Badge variant="muted">
                        {attempt.source === "scheduled_rss"
                          ? "Scheduled Pipeline"
                          : "Manual Admin"}
                      </Badge>
                      <Badge
                        variant={getLedgerStatusBadgeVariant(attempt.status)}
                      >
                        {attempt.status}
                      </Badge>
                      <span className="text-[11px] font-semibold text-ink">
                        {attempt.credits_charged} cr
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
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
