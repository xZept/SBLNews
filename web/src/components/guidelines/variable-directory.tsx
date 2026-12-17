import Link from "next/link";
import { ArrowUpRight, BookOpen, History } from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import {
  PixelEmblemTile,
  type PixelEmblemIcon,
} from "@/components/ui/pixel-emblem-tile";
import type {
  EvidenceGradeType,
  GuidelineHubType,
} from "@/lib/queries/projections";
import type {
  AnchorStudyOption,
  GuidelineWithAnchors,
} from "@/lib/queries/guidelines";
import { AdminAddVariablePanel } from "@/components/guidelines/admin-add-variable-panel";
import { AdminVariableCardActions } from "@/components/guidelines/admin-variable-card-actions";
import { orderChangelogEntries } from "@/lib/queries/changelog";

function gradeBadgeVariant(grade: EvidenceGradeType) {
  switch (grade) {
    case "A":
      return "meta" as const;
    case "B":
      return "rct" as const;
    case "C":
      return "trained" as const;
    case "D":
      return "abstract" as const;
  }
}

function getVariableTileStyle(hub: GuidelineHubType): {
  bgClassName: string;
  icon: PixelEmblemIcon;
} {
  switch (hub) {
    case "Program Design & Volume":
      return { bgClassName: "bg-badge-meta", icon: "barbell" };
    case "Execution, Selection & Intensity":
      return { bgClassName: "bg-badge-rct", icon: "lightning" };
    case "Recovery, Nutrition & Progress":
      return { bgClassName: "bg-badge-fulltext", icon: "recovery" };
  }
}

function getSafeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatIsoDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return parsed.toISOString().slice(0, 10);
}

interface VariableDirectoryProps {
  guidelines: GuidelineWithAnchors[];
  anchorStudyOptions?: AnchorStudyOption[];
}

export function VariableDirectory({
  guidelines,
  anchorStudyOptions = [],
}: VariableDirectoryProps) {
  return (
    <section aria-labelledby="variable-directory-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="variable-directory-heading"
          className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wider text-ink"
        >
          INDEXED VARIABLES
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-wider text-muted">
            {guidelines.length} ACTIVE VARIABLES · CREATOR-VIDEO &amp; RESEARCH ANCHORED
          </span>
          <AdminAddVariablePanel anchorStudyOptions={anchorStudyOptions} />
        </div>
      </div>

      {guidelines.length === 0 ? (
        <div className="border-b border-divider bg-surface/40 py-8 text-center">
          <p className="font-pixel text-sm font-bold uppercase text-ink">
            No training guidelines published yet.
          </p>
          <p className="mx-auto mt-1 max-w-[65ch] text-sm text-body">
            Run the initial Supabase guideline seed migration to populate the
            Living Evidence Matrix.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {guidelines.map((guideline) => {
            const orderedChangelog = orderChangelogEntries(guideline.changelog);
            const latestChange = orderedChangelog[0] ?? null;
            const earlierChanges = orderedChangelog.slice(1);
            const tileStyle = getVariableTileStyle(guideline.hub);

            return (
              <article
                key={guideline.id}
                id={`var-${guideline.slug}`}
                className="flex scroll-mt-20 flex-col justify-between bg-surface/40 border-b border-divider pb-5"
              >
                <div>
                  <PixelEmblemTile
                    size="guideline"
                    bgClassName={tileStyle.bgClassName}
                    icon={tileStyle.icon}
                  />

                  <div className="space-y-3 px-4 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
                        {guideline.hub}
                      </span>
                      <Badge variant={gradeBadgeVariant(guideline.evidence_grade)}>
                        GRADE {guideline.evidence_grade}
                      </Badge>
                    </div>

                    <h3 className="font-pixel text-sm font-bold uppercase leading-snug tracking-wide text-ink">
                      {guideline.variable_name}
                    </h3>

                    <div className="border-l-2 border-accent pl-2.5 font-mono text-xs font-semibold text-accent">
                      {guideline.practical_prescription}
                    </div>

                    <p className="max-w-[65ch] text-sm leading-relaxed text-body">
                      {guideline.consensus_summary}
                    </p>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Creator-Video Anchors ({guideline.anchorStudies.length})
                        </span>
                      </div>

                      {guideline.anchorStudies.length === 0 ? (
                        <p className="font-mono text-[11px] text-muted">
                          Baseline consensus seeded — awaiting linked
                          creator-video anchor.
                        </p>
                      ) : (
                        <ul className="divide-y divide-divider border-t border-divider">
                          {guideline.anchorStudies.map((study) => (
                            <li key={study.id}>
                              <Link
                                href={`/study/${study.id}`}
                                className="group flex items-start justify-between gap-2 py-2 text-xs transition-colors hover:text-accent"
                              >
                                <span className="min-w-0">
                                  <span className="line-clamp-2 block font-medium text-ink group-hover:text-accent">
                                    {study.title}
                                  </span>
                                  <span className="mt-0.5 block font-mono text-[11px] text-muted">
                                    {study.creator_name} ·{" "}
                                    {study.publication_year}
                                  </span>
                                </span>
                                <ArrowUpRight
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted group-hover:text-accent"
                                  aria-hidden="true"
                                />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {guideline.research_anchors.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Peer-Reviewed Anchors (
                            {guideline.research_anchors.length})
                          </span>
                        </div>
                        <ul className="divide-y divide-divider border-t border-divider">
                          {guideline.research_anchors.map((anchor, idx) => {
                            const safeUrl = getSafeExternalUrl(anchor.url);
                            const identifierText = anchor.doi
                              ? `DOI: ${anchor.doi}`
                              : anchor.pubmed_id
                                ? `PubMed: ${anchor.pubmed_id}`
                                : null;

                            return (
                              <li key={`${anchor.url}-${idx}`} className="py-2">
                                {safeUrl ? (
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group flex items-start justify-between gap-2 text-xs transition-colors hover:text-accent"
                                  >
                                    <span className="min-w-0">
                                      <span className="line-clamp-2 block font-medium text-ink group-hover:text-accent">
                                        {anchor.label}
                                      </span>
                                      {identifierText && (
                                        <span className="mt-0.5 block font-mono text-[11px] text-muted">
                                          {identifierText}
                                        </span>
                                      )}
                                    </span>
                                    <ArrowUpRight
                                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted group-hover:text-accent"
                                      aria-hidden="true"
                                    />
                                  </a>
                                ) : (
                                  <div className="text-xs">
                                    <span className="block font-medium text-ink">
                                      {anchor.label}
                                    </span>
                                    {identifierText && (
                                      <span className="mt-0.5 block font-mono text-[11px] text-muted">
                                        {identifierText}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <footer className="mt-4 flex flex-col items-start gap-2 border-t border-divider px-4 pt-3">
                  <div className="flex w-full items-center justify-between gap-2 font-mono text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <History className="h-3 w-3" aria-hidden="true" />
                      Changelog
                    </span>
                    <span>Updated {formatIsoDate(guideline.updated_at)}</span>
                  </div>

                  {latestChange ? (
                    <div className="w-full space-y-1 text-xs text-body">
                      <p className="leading-snug">
                        <span className="mr-1.5 font-mono text-[11px] font-semibold text-muted">
                          [{formatIsoDate(latestChange.updated_at)}]
                        </span>
                        {latestChange.summary}
                      </p>
                      {latestChange.study_id && (
                        <Link
                          href={`/study/${latestChange.study_id}`}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-accent underline underline-offset-2 hover:text-ink"
                        >
                          View trigger video
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  ) : (
                    <p className="font-mono text-[11px] text-muted">
                      No changelog entries recorded.
                    </p>
                  )}

                  {earlierChanges.length > 0 && (
                    <details className="w-full pt-1">
                      <summary className="cursor-pointer font-mono text-[11px] font-semibold text-ink hover:underline">
                        View {earlierChanges.length} earlier{" "}
                        {earlierChanges.length === 1 ? "entry" : "entries"}
                      </summary>
                      <ul className="mt-2 space-y-1.5 border-l border-divider pl-2.5">
                        {earlierChanges.map((entry, idx) => (
                          <li
                            key={`${entry.updated_at}-${idx}`}
                            className="text-[11px] leading-snug text-body"
                          >
                            <span className="mr-1 font-mono font-semibold text-muted">
                              [{formatIsoDate(entry.updated_at)}]
                            </span>
                            {entry.summary}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  <AdminVariableCardActions
                    guideline={guideline}
                    anchorStudyOptions={anchorStudyOptions}
                  />
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
