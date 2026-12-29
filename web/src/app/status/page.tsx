import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  getPublicSystemStatus,
  type SyncHealthStatus,
} from "@/lib/queries/telemetry";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "System Status & Pipeline Telemetry | SBL News",
  description:
    "Live public operational telemetry for SBL News: scheduled ingestion sync status, indexed creator videos and hours, pgvector embeddings, and AI cache metrics.",
};

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return "No sync recorded yet";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function statusBadgeProps(status: SyncHealthStatus): {
  label: string;
  variant: "meta" | "trained" | "default";
} {
  switch (status) {
    case "healthy":
      return { label: "HEALTHY • PASS", variant: "meta" };
    case "degraded":
      return { label: "DEGRADED • PARTIAL", variant: "trained" };
    default:
      return { label: "UNKNOWN", variant: "default" };
  }
}

export default async function StatusPage() {
  const status = await getPublicSystemStatus();
  const syncBadge = statusBadgeProps(status.lastSyncStatus);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-2 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="md" />
          <h1 className="font-pixel text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
            SYSTEM STATUS
          </h1>
          <Badge variant={syncBadge.variant}>{syncBadge.label}</Badge>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-body">
          Public operational snapshot powered by least-privilege, read-only
          PostgreSQL aggregate RPCs (ISR-cached every 5 minutes). Zero user PII,
          raw transcripts, or internal error stacks are exposed.
        </p>
        <p className="font-mono text-xs text-muted">
          Snapshot refreshed: {formatUtcTimestamp(status.snapshotAt)}
        </p>
      </header>

      {/* Primary KPI Grid */}
      <section aria-label="Indexed corpus metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="font-mono text-[11px] font-bold uppercase text-muted">
            Published Videos
          </p>
          <p className="mt-2 font-pixel text-2xl font-bold text-ink">
            {status.publishedVideoCount.toLocaleString("en-US")}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Across {status.activeCreatorCount} curated creators
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-mono text-[11px] font-bold uppercase text-muted">
            Indexed Video Hours
          </p>
          <p className="mt-2 font-pixel text-2xl font-bold text-ink">
            {status.indexedHours.toLocaleString("en-US")}h
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Long-form (&gt;3m) filtered corpus
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-mono text-[11px] font-bold uppercase text-muted">
            pgvector Embeddings
          </p>
          <p className="mt-2 font-pixel text-2xl font-bold text-ink">
            {status.embeddingCount.toLocaleString("en-US")}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            768-dim HNSW semantic index
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-mono text-[11px] font-bold uppercase text-muted">
            Playbook Variables
          </p>
          <p className="mt-2 font-pixel text-2xl font-bold text-ink">
            {status.activeGuidelineCount}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Human-in-the-loop governed
          </p>
        </Card>
      </section>

      {/* Scheduled Sync & AI Cache Telemetry */}
      <section className="grid gap-6 md:grid-cols-2">
        <Card variant="dialog" className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-divider pb-2">
            <h2 className="font-pixel text-xs font-bold uppercase tracking-wider text-ink">
              DAILY GITHUB ACTIONS SYNC
            </h2>
            <Badge variant={syncBadge.variant}>{syncBadge.label}</Badge>
          </div>
          <dl className="space-y-2 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Last Completed</dt>
              <dd className="font-semibold text-ink">
                {formatUtcTimestamp(status.lastSyncFinishedAt)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Run Mode</dt>
              <dd className="font-semibold uppercase text-ink">
                {status.lastSyncRunMode ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Transcripts Processed</dt>
              <dd className="font-semibold text-ink">
                {status.lastSyncProcessedOk} ok / {status.lastSyncFailed} failed
              </dd>
            </div>
          </dl>
        </Card>

        <Card variant="dialog" className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-divider pb-2">
            <h2 className="font-pixel text-xs font-bold uppercase tracking-wider text-ink">
              AI CACHE &amp; LATENCY (7D)
            </h2>
            <Badge variant="accent">
              {status.activeAiCacheEntries} CACHED
            </Badge>
          </div>
          {status.aiRequests7d === 0 ? (
            <p className="font-mono text-xs leading-relaxed text-muted">
              No AI telemetry samples recorded in the last 7 days yet. Cached
              starter chips and Ask AI / Routine Checkup runs will populate
              rolling hit-rate and latency automatically.
            </p>
          ) : (
            <dl className="space-y-2 font-mono text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">7-Day Requests</dt>
                <dd className="font-semibold text-ink">
                  {status.aiRequests7d.toLocaleString("en-US")}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Cache Hit Rate</dt>
                <dd className="font-semibold text-ink">
                  {status.aiCacheHitRate7d !== null
                    ? `${status.aiCacheHitRate7d}%`
                    : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Avg Response Latency</dt>
                <dd className="font-semibold text-ink">
                  {status.aiAvgLatencyMs7d !== null
                    ? `${status.aiAvgLatencyMs7d} ms`
                    : "—"}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4 font-mono text-xs">
        <span className="text-muted">
          Want to see how ingestion, 3-tier AI failover, and RLS governance work?
        </span>
        <Link
          href="/architecture"
          className="inline-flex items-center gap-1.5 rounded-sm border-2 border-border bg-accent px-3 py-1.5 font-bold text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px]"
        >
          <span>Open Architecture Tour &rarr;</span>
        </Link>
      </div>
    </div>
  );
}
