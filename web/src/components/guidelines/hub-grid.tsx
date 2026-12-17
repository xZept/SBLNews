import { Badge } from "@/components/ui/badge";
import {
  PixelEmblemTile,
  type PixelEmblemIcon,
} from "@/components/ui/pixel-emblem-tile";
import type {
  EvidenceGradeType,
  GuidelineHubType,
} from "@/lib/queries/projections";
import type { GuidelineWithAnchors } from "@/lib/queries/guidelines";

const HUB_DEFINITIONS: Array<{
  hub: GuidelineHubType;
  tagline: string;
  bgClassName: string;
  icon: PixelEmblemIcon;
}> = [
  {
    hub: "Program Design & Volume",
    tagline:
      "Training frequency, split architecture, weekly set volume, and muscle prioritisation.",
    bgClassName: "bg-badge-meta",
    icon: "barbell",
  },
  {
    hub: "Execution, Selection & Intensity",
    tagline:
      "Exercise selection, hypertrophy rep ranges, RIR proximity to failure, and session fatigue.",
    bgClassName: "bg-badge-rct",
    icon: "lightning",
  },
  {
    hub: "Recovery, Nutrition & Progress",
    tagline:
      "Systemic fatigue management, injury recovery, expected progress rates, sleep, and nutrition.",
    bgClassName: "bg-badge-fulltext",
    icon: "recovery",
  },
];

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

interface HubGridProps {
  guidelines: GuidelineWithAnchors[];
}

export function HubGrid({ guidelines }: HubGridProps) {
  return (
    <section aria-labelledby="core-hubs-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="core-hubs-heading"
          className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wider text-ink"
        >
          CORE EVIDENCE HUBS
        </h2>
        <span className="font-mono text-xs uppercase tracking-wider text-muted">
          3 DOMAINS · HUMAN-VERIFIED CONSENSUS
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {HUB_DEFINITIONS.map(({ hub, tagline, bgClassName, icon }) => {
          const hubGuidelines = guidelines.filter((g) => g.hub === hub);

          return (
            <article
              key={hub}
              className="flex flex-col justify-between bg-surface/40 border-b border-divider pb-5"
            >
              <div>
                <PixelEmblemTile
                  size="guideline"
                  bgClassName={bgClassName}
                  icon={icon}
                />

                <div className="space-y-2 px-4 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-pixel text-sm font-bold uppercase tracking-wide text-ink">
                      {hub}
                    </h3>
                    <span className="shrink-0 font-mono text-[11px] font-semibold uppercase text-muted">
                      {hubGuidelines.length}{" "}
                      {hubGuidelines.length === 1 ? "VAR" : "VARS"}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-body">{tagline}</p>
                </div>
              </div>

              <div className="px-4 pt-4">
                {hubGuidelines.length === 0 ? (
                  <p className="font-mono text-xs text-muted">
                    No active variables seeded yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-divider border-t border-divider">
                    {hubGuidelines.map((item) => (
                      <li key={item.id}>
                        <a
                          href={`#var-${item.slug}`}
                          className="group flex items-center justify-between gap-2 py-2.5 transition-colors hover:bg-surface/60"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-display text-sm font-bold text-ink group-hover:text-accent">
                              {item.variable_name}
                            </div>
                            <div className="truncate font-mono text-[11px] text-muted">
                              {item.practical_prescription}
                            </div>
                          </div>
                          <Badge
                            variant={gradeBadgeVariant(item.evidence_grade)}
                            className="shrink-0"
                          >
                            GRADE {item.evidence_grade}
                          </Badge>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
