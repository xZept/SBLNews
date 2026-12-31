"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertTriangle,
  Barbell,
  Check,
  Sparkles,
} from "@/components/ui/pixel-icons";
import type { ExperienceLevel } from "@/lib/routine-checkup/schema";
import type { V2GenerationResult } from "@/lib/routine-checkup/v2-generator";
import {
  WEEKLY_OPTIMAL_RANGES,
  type AntagonistRatioSummary,
  type MuscleVolumeSummary,
  type VolumeAnalyticsResult,
} from "@/lib/routine-checkup/volume-analytics";
import { cn } from "@/lib/utils";

export interface VolumeAnalyticsPanelProps {
  analytics: VolumeAnalyticsResult | null;
  experienceLevel: ExperienceLevel;
  onChangeExperienceLevel?: (level: ExperienceLevel) => void;
  isQuickFormWithoutDraft?: boolean;
  v2Result?: V2GenerationResult | null;
  onGenerateV2?: () => void;
  onApplyV2ToDraft?: () => void;
}

const STATUS_BADGE: Record<
  MuscleVolumeSummary["status"],
  {
    label: string;
    variant: "meta" | "rct" | "trained" | "abstract" | "muted";
    barClass: string;
  }
> = {
  optimal: {
    label: "OPTIMAL",
    variant: "meta",
    barClass: "bg-badge-meta",
  },
  low: {
    label: "LOW",
    variant: "trained",
    barClass: "bg-badge-trained",
  },
  high: {
    label: "HIGH",
    variant: "abstract",
    barClass: "bg-badge-abstract",
  },
  "junk-risk": {
    label: "JUNK RISK",
    variant: "abstract",
    barClass: "bg-badge-abstract",
  },
  missing: {
    label: "MISSING",
    variant: "muted",
    barClass: "bg-divider",
  },
};

const RATIO_BADGE: Record<
  AntagonistRatioSummary["status"],
  { label: string; variant: "meta" | "trained" | "abstract" | "muted" }
> = {
  balanced: { label: "BALANCED", variant: "meta" },
  skewed: { label: "SKEWED", variant: "trained" },
  "one-sided": { label: "ONE-SIDED", variant: "abstract" },
  empty: { label: "NO SETS", variant: "muted" },
};

export function VolumeAnalyticsPanel({
  analytics,
  experienceLevel,
  onChangeExperienceLevel,
  isQuickFormWithoutDraft = false,
  v2Result = null,
  onGenerateV2,
  onApplyV2ToDraft,
}: VolumeAnalyticsPanelProps) {
  if (isQuickFormWithoutDraft || !analytics) {
    return (
      <Card variant="default" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
          <div className="flex items-center gap-2">
            <Barbell className="h-4 w-4 text-accent" />
            <h2 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
              WEEKLY VOLUME ANALYTICS • DIRECT SETS ONLY
            </h2>
          </div>
          <Badge variant="muted">QUICK-FORM PROFILE</Badge>
        </div>
        <p className="mt-3 font-sans text-xs leading-relaxed text-muted">
          Quick-form routines store your goal, frequency, and priority muscle
          without an exercise-by-exercise set log. Paste a workout split to
          inspect direct-sets-per-muscle volume charts, junk-volume flags, and
          antagonist ratios—or export this quick-form summary to Markdown below.
        </p>
      </Card>
    );
  }

  const optimalRange = WEEKLY_OPTIMAL_RANGES[experienceLevel];

  return (
    <Card variant="default" className="p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Barbell className="h-4 w-4 text-accent" />
            <h2 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
              WEEKLY VOLUME ANALYTICS • DIRECT SETS ONLY
            </h2>
          </div>
          <p className="font-mono text-[11px] text-muted">
            100% direct sets per assigned muscle (0% synergist double-counting).
            Optimal target: {optimalRange.min}–{optimalRange.max} sets/wk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">
            {analytics.totalWeeklyDirectSets} DIRECT SETS/WK
          </Badge>
          {analytics.unmappedOrFullBodySets > 0 && (
            <Badge variant="muted">
              {analytics.unmappedOrFullBodySets} FULL-BODY / UNMAPPED
            </Badge>
          )}
          {onChangeExperienceLevel && (
            <div
              role="group"
              aria-label="Analytics experience threshold"
              className="inline-flex rounded-sm border-2 border-border bg-canvas p-0.5"
            >
              {(["beginner", "intermediate"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChangeExperienceLevel(lvl)}
                  className={cn(
                    "cursor-pointer rounded-sm px-2 py-0.5 font-mono text-[11px] font-bold uppercase transition-colors",
                    experienceLevel === lvl
                      ? "bg-accent text-accent-ink"
                      : "text-muted hover:text-ink"
                  )}
                >
                  {lvl === "beginner" ? "Beg (6-12)" : "Int (10-20)"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Warning banners for junk volume / missing muscles / unspecified RIR */}
      {(analytics.junkVolumeFlags.length > 0 ||
        analytics.missingMajorMuscles.length > 0 ||
        analytics.unspecifiedRirExerciseCount > 0) && (
        <div className="space-y-2">
          {analytics.junkVolumeFlags.map((flag, idx) => (
            <div
              key={`${flag.muscleGroup}-${flag.scope}-${idx}`}
              role="note"
              className="flex items-start gap-2 rounded-sm border-2 border-accent-ink bg-badge-abstract p-2.5 font-mono text-xs font-semibold text-accent-ink"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{flag.message}</span>
            </div>
          ))}

          {analytics.missingMajorMuscles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-sm border border-divider bg-canvas p-2.5 font-mono text-xs text-body">
              <span className="font-bold text-ink">Missing major muscles:</span>
              <span>{analytics.missingMajorMuscles.join(", ")}</span>
            </div>
          )}

          {analytics.unspecifiedRirExerciseCount > 0 && (
            <div className="rounded-sm border border-divider bg-canvas p-2.5 font-mono text-[11px] text-muted">
              {analytics.unspecifiedRirExerciseCount}{" "}
              {analytics.unspecifiedRirExerciseCount === 1
                ? "exercise has"
                : "exercises have"}{" "}
              no RIR/RPE logged — track proximity to failure (1–3 RIR) so weekly
              direct sets reflect stimulating reps.
            </div>
          )}
        </div>
      )}

      {/* 11-muscle breakdown grid */}
      <div className="space-y-2">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
          MUSCLE GROUP BREAKDOWN (11 ANATOMICAL GROUPS)
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {analytics.muscleBreakdown.map((item) => {
            const meta = STATUS_BADGE[item.status];
            const barWidthPct = Math.min(
              100,
              Math.round((item.weeklyDirectSets / 22) * 100)
            );
            return (
              <div
                key={item.muscleGroup}
                className="rounded-sm border border-divider bg-canvas p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-xs font-bold text-ink">
                    {item.muscleGroup}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-ink">
                      {item.weeklyDirectSets} sets
                    </span>
                    <Badge variant={meta.variant} className="text-[10px]">
                      {meta.label}
                    </Badge>
                  </div>
                </div>

                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm border border-divider bg-surface">
                  <div
                    className={cn("h-full transition-all", meta.barClass)}
                    style={{ width: `${barWidthPct}%` }}
                  />
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-muted">
                  <span>
                    {item.sessionsPerWeek}x/wk • max{" "}
                    {item.maxSetsInSingleSession}/session
                  </span>
                  {item.junkSessionDayLabels.length > 0 && (
                    <span className="font-semibold text-ink">
                      &gt;8 sets: {item.junkSessionDayLabels.join(", ")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Antagonist ratios */}
      <div className="space-y-2 border-t border-divider pt-4">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
          ANTAGONIST &amp; PATTERN RATIOS
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {analytics.antagonistRatios.map((ratio) => {
            const meta = RATIO_BADGE[ratio.status];
            return (
              <div
                key={ratio.id}
                className="rounded-sm border border-divider bg-canvas p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-xs font-bold text-ink">
                    {ratio.label}
                  </span>
                  <Badge variant={meta.variant} className="text-[10px]">
                    {meta.label}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-xs font-bold text-accent">
                  {ratio.leftLabel} ({ratio.leftSets}) : {ratio.rightLabel} (
                  {ratio.rightSets})
                  {ratio.ratio !== null ? ` — ${ratio.ratio}:1` : ""}
                </p>
                <p className="mt-1 font-sans text-[11px] leading-snug text-muted">
                  {ratio.guidance}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Deterministic v2 Auto-Tweaks */}
      {onGenerateV2 && (
        <div className="space-y-3 border-t border-divider pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
                HYBRID V2 AUTO-BALANCER (0 AI QUOTA)
              </h3>
              <p className="font-sans text-xs text-muted">
                Caps sessions &gt;8 sets, caps weekly &gt;20 sets, redistributes
                where under-trained, and fills missing major muscles.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onGenerateV2}
              className="gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span>
                {v2Result ? "Regenerate v2 Tweaks" : "Generate v2 Split"}
              </span>
            </Button>
          </div>

          {v2Result && (
            <div className="space-y-2 rounded-sm border-2 border-border bg-canvas p-3">
              {v2Result.adjustments.length === 0 ? (
                <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-ink">
                  <Check className="h-4 w-4 text-accent" />
                  <span>
                    Split already meets session (&le;8), weekly (&le;20), and
                    major-muscle coverage checks.
                  </span>
                </p>
              ) : (
                <>
                  <ul className="space-y-1 font-mono text-xs text-body">
                    {v2Result.adjustments.map((adj, idx) => (
                      <li key={`${adj.kind}-${idx}`} className="flex gap-1.5">
                        <span className="font-bold text-accent">•</span>
                        <span>{adj.message}</span>
                      </li>
                    ))}
                  </ul>
                  {onApplyV2ToDraft && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={onApplyV2ToDraft}
                      >
                        Apply v2 Split to Editor
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
