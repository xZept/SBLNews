import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { PixelEmblemTile } from "@/components/ui/pixel-emblem-tile";
import { AURA_RULES } from "@/lib/aura";

export const dynamic = "force-static";

const PIPELINE_GUARDS = [
  {
    control: "YouTube Allowlist",
    rule: "Curated evidence-based channels via YouTube Data API v3 discovery",
    variant: "meta" as const,
  },
  {
    control: "Shorts Exclusion",
    rule: "Any Short (<= 180s or /shorts/ URL) is deterministically rejected",
    variant: "abstract" as const,
  },
  {
    control: "Transcript Pipeline",
    rule: "Two-tier free-tier transcript waterfall (zero paid AI STT)",
    variant: "fulltext" as const,
  },
  {
    control: "Zero Public Transcripts",
    rule: "Raw transcripts are internal-only and never exposed to clients",
    variant: "trained" as const,
  },
];

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="lg" />
          <h1 className="font-pixel text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
            Methodology &amp; Transparency Standards
          </h1>
          <Badge variant="accent">STATIC SPEC</Badge>
        </div>
        <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
          SBL News separates curated creator video ingestion, internal
          transcript extraction, deterministic hybrid retrieval, and
          human-governed training guidelines. Every ingested video, search
          citation, and guideline update follows explicit, auditable rules.
        </p>
      </header>

      <div className="space-y-8">
        <section className="space-y-4 border-b border-divider pb-8">
          <div className="flex items-center gap-3">
            <PixelEmblemTile
              size="methodology"
              bgClassName="bg-badge-meta"
              icon="book"
            />
            <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
              PILLAR 01 · Curated YouTube Allowlist &amp; Pre-Filtering
            </h2>
          </div>
          <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
            The daily ingestion pipeline polls an owner-curated{" "}
            <strong className="text-ink">YouTube channel allowlist</strong>{" "}
            using YouTube Data API v3. Shorts (&lt;= 180s or{" "}
            <code>/shorts/</code>) and off-topic videos are deterministically
            excluded, and videos are deduplicated using canonical{" "}
            <code>youtube_video_id</code> identifiers.
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {PIPELINE_GUARDS.map((guard) => (
              <div
                key={guard.control}
                className="flex flex-col justify-between gap-2 border border-divider bg-surface/30 px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold uppercase text-ink">
                    {guard.control}
                  </span>
                  <Badge variant={guard.variant}>ENFORCED</Badge>
                </div>
                <span className="font-mono text-xs text-body">
                  {guard.rule}
                </span>
              </div>
            ))}
          </div>
          <p className="max-w-[70ch] text-sm leading-relaxed text-muted">
            Administrators may also submit individual long-form YouTube URLs via{" "}
            <Link
              href="/admin/review"
              className="font-semibold text-ink underline"
            >
              /admin/review
            </Link>{" "}
            or the pipeline CLI; manual submissions default to{" "}
            <code>pending</code> moderation before appearing on{" "}
            <Link href="/feed" className="font-semibold text-ink underline">
              /feed
            </Link>
            .
          </p>
        </section>

        <section className="space-y-4 border-b border-divider pb-8">
          <div className="flex items-center gap-3">
            <PixelEmblemTile
              size="methodology"
              bgClassName="bg-badge-fulltext"
              icon="document"
            />
            <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
              PILLAR 02 · Internal Transcripts &amp; Zero Public Exposure
            </h2>
          </div>
          <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
            Transcripts are fetched via a two-tier free-tier waterfall
            (no paid AI speech-to-text) strictly as internal pipeline inputs.
            Raw transcripts are never returned to browsers, search responses,
            or unauthenticated queries.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border border-divider bg-surface/30 p-4">
              <Badge variant="fulltext">INTERNAL ONLY</Badge>
              <p className="mt-2.5 text-sm leading-relaxed text-body">
                Transcripts are processed strictly inside the ingestion worker.
                Gemini 3.5 Flash Lite extracts non-verbatim takeaways, practical
                claims, scope caveats, and cited DOIs/PubMed IDs.
              </p>
            </div>
            <div className="border border-divider bg-surface/30 p-4">
              <Badge variant="abstract">Zero Raw Transcripts</Badge>
              <p className="mt-2.5 text-sm leading-relaxed text-body">
                Raw transcript text is processed strictly in-memory and discarded
                immediately after extraction. It is never logged, written to
                disk, persisted in Supabase, or exposed on public routes.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 border-b border-divider pb-8">
          <div className="flex items-center gap-3">
            <PixelEmblemTile
              size="methodology"
              bgClassName="bg-badge-rct"
              icon="flask"
            />
            <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
              PILLAR 03 · Deterministic Hybrid Retrieval &amp; Grounded Synthesis
            </h2>
          </div>
          <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
            Search on{" "}
            <Link href="/search" className="font-semibold text-ink underline">
              /search
            </Link>{" "}
            combines deterministic PostgreSQL full-text search (
            <code>websearch_to_tsquery</code>) with <code>pgvector</code>{" "}
            semantic similarity (<code>gemini-embedding-001</code>, 768
            dimensions) via{" "}
            <strong className="text-ink">Reciprocal Rank Fusion (RRF)</strong>—
            without opaque LLM query rewriting.
          </p>
          <p className="max-w-[70ch] text-sm leading-relaxed text-muted">
            Synthesized answers are grounded strictly in retrieved{" "}
            <code>public.studies</code> creator-video takeaways, extracted claims, and
            published <code>guidelines</code> baselines, with clickable inline
            citations back to each creator video and training variable.
          </p>
        </section>

        <section className="space-y-4 border-b border-divider pb-8">
          <div className="flex items-center gap-3">
            <PixelEmblemTile
              size="methodology"
              bgClassName="bg-badge-trained"
              icon="shield"
            />
            <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
              PILLAR 04 · Human-in-the-Loop (HITL) Living Matrix Governance
            </h2>
          </div>
          <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
            The standardized{" "}
            <Link
              href="/guidelines"
              className="font-semibold text-ink underline"
            >
              Living Evidence Matrix
            </Link>{" "}
            is never mutated automatically by the AI pipeline. Whenever an
            ingested creator video proposes an update or surfaces a conflict
            against an active training variable, the pipeline queues a{" "}
            <strong className="text-ink">Consensus Drift</strong> diff in{" "}
            <Link
              href="/admin/review"
              className="font-semibold text-ink underline"
            >
              /admin/review
            </Link>
            .
          </p>
          <p className="max-w-[70ch] text-sm leading-relaxed text-muted">
            An administrator must inspect the source creator video, verify any
            linked research anchors (DOIs/PubMed IDs), and either approve the
            updated practical prescription and consensus summary with a
            timestamped changelog note or dismiss the diff.
          </p>
        </section>

        <section
          id="aura-rubric"
          className="space-y-4 border-b border-divider pb-8"
        >
          <div className="flex items-center gap-3">
            <PixelEmblemTile
              size="methodology"
              bgClassName="bg-badge-abstract"
              icon="award"
            />
            <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
              PILLAR 05 · Deterministic Community Aura &amp; Anti-Gaming Caps
            </h2>
          </div>
          <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
            Contributor <strong className="text-ink">Aura</strong> scores on{" "}
            <Link href="/feed" className="font-semibold text-ink underline">
              /feed
            </Link>{" "}
            and profile pages are computed 100% deterministically by PostgreSQL
            triggers—never by an LLM—from verifiable community actions, subject
            to strict UTC daily caps:
          </p>

          <div className="overflow-x-auto border border-divider">
            <table className="w-full border-collapse text-left font-mono text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider bg-surface/60 uppercase text-ink">
                  <th className="px-3 py-2.5">Contribution</th>
                  <th className="px-3 py-2.5">Points</th>
                  <th className="px-3 py-2.5">UTC Daily Cap</th>
                  <th className="px-3 py-2.5">Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {AURA_RULES.map((rule) => (
                  <tr key={rule.key} className="bg-surface/30">
                    <td className="px-3 py-2.5 font-semibold text-ink">
                      {rule.label}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-ink">
                      +{rule.pointsPerAction}
                    </td>
                    <td className="px-3 py-2.5 text-ink">
                      {rule.dailyCap}/day ({rule.maxActionsPerDay} max)
                    </td>
                    <td className="px-3 py-2.5 text-body">
                      {rule.ruleSummary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="max-w-[70ch] font-mono text-xs text-muted">
            Reversibility: Deleting a comment, removing a Helpful endorsement,
            or un-upvoting a video immediately recomputes Aura and removes the
            associated points.
          </p>
        </section>
      </div>
    </div>
  );
}
