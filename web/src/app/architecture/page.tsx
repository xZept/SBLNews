import type { Metadata } from "next";
import Link from "next/link";
import { ReadOnlyDriftPreview } from "@/components/architecture/read-only-drift-preview";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Architecture & Engineering Tour | SBL News",
  description:
    "Read-only engineering overview of SBL News: curated YouTube ingestion, two-tier transcript waterfall, Gemini structured extraction + pgvector, 3-tier AI failover, and Supabase RLS governance.",
};

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Curated YouTube Allowlist & Discovery",
    badge: "GitHub Actions Cron",
    detail:
      "Daily Python worker polls YouTube Data API v3 across owner-curated SBL creator channels, deterministically excluding Shorts (<=180s) and off-topic videos via Pydantic models before any transcript credit is spent.",
  },
  {
    step: "02",
    title: "Two-Tier Free Transcript Waterfall",
    badge: "Zero Public Transcripts",
    detail:
      "English captions are fetched via a bounded free-tier waterfall and staged solely inside service_role-locked PostgreSQL (REVOKE ALL from anon/authenticated). Raw transcripts are never sent to browsers or SSE streams.",
  },
  {
    step: "03",
    title: "Structured Gemini Extraction & pgvector",
    badge: "768-dim HNSW",
    detail:
      "Gemini 3.5 Flash Lite extracts non-verbatim summaries, optional ?t= timestamped claims, research anchors, and candidate Training Playbook diffs; gemini-embedding-001 generates 768-dim vectors for hybrid FTS + RRF retrieval.",
  },
  {
    step: "04",
    title: "3-Tier AI Failover, Shared Cache & Hashed-IP Quotas",
    badge: "$0/mo Free-Tier Resilient",
    detail:
      "Next.js Route Handlers (/api/ai-search & /api/routine-checkup) check normalized SHA-256 cache keys first, guard anonymous calls with salted SHA-256 IP hashes (zero raw IPs stored, zero Redis), fail over across Groq -> OpenRouter :free -> Gemini, and atomically refund quota on errors.",
  },
  {
    step: "05",
    title: "Defense-in-Depth RLS & HITL Governance",
    badge: "Least Privilege",
    detail:
      "Every table enforces PostgreSQL RLS with explicit column projections (zero SELECT *). Public /status and Creator Consensus rely on field-allowlisted aggregate RPCs, while automated pipelines never mutate /guidelines without manual admin approval.",
  },
] as const;

export default function ArchitecturePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-2 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="md" />
          <h1 className="font-pixel text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
            ARCHITECTURE TOUR
          </h1>
          <Badge variant="meta">READ-ONLY EVALUATION VIEW</Badge>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-body">
          A concise technical tour of how SBL News delivers plain-English
          lifting guidance on a sustainable $0/month hobby-tier footprint—with
          automated tests, strict RLS boundaries, multi-provider AI failover,
          and human-in-the-loop editorial governance.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link
            href="/status"
            className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-border bg-surface px-2.5 py-1 font-mono text-xs font-bold text-ink hover:bg-accent hover:text-accent-ink"
          >
            View Live /status Telemetry &rarr;
          </Link>
          <Link
            href="/methodology"
            className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-divider bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-muted hover:border-border hover:text-ink"
          >
            Read Methodology Standards &rarr;
          </Link>
        </div>
      </header>

      <section aria-labelledby="flow-heading" className="space-y-4">
        <h2
          id="flow-heading"
          className="font-pixel text-base font-bold uppercase tracking-wider text-ink"
        >
          END-TO-END DATA &amp; RELIABILITY FLOW
        </h2>
        <ol className="space-y-3">
          {PIPELINE_STAGES.map((stage) => (
            <li key={stage.step}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-7 items-center justify-center rounded-sm border border-accent-ink bg-accent font-pixel text-[10px] font-bold text-accent-ink">
                      {stage.step}
                    </span>
                    <h3 className="font-display text-base font-bold text-ink">
                      {stage.title}
                    </h3>
                  </div>
                  <Badge variant="rct">{stage.badge}</Badge>
                </div>
                <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-body">
                  {stage.detail}
                </p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="hitl-preview-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="hitl-preview-heading"
            className="font-pixel text-base font-bold uppercase tracking-wider text-ink"
          >
            INTERACTIVE HITL CONSENSUS DRIFT PREVIEW
          </h2>
          <p className="max-w-[70ch] text-sm text-body">
            Below is a strictly read-only, illustrative preview of how
            administrators review pipeline-flagged Consensus Drift diffs before
            anything reaches the public Training Playbook. No database mutations
            are exposed on this route.
          </p>
        </div>

        <ReadOnlyDriftPreview />
      </section>
    </div>
  );
}
