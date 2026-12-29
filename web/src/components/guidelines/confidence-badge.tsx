"use client";

import * as React from "react";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import { Badge } from "@/components/ui/badge";
import { getConfidenceBadge } from "@/lib/copy";
import type { EvidenceGradeType } from "@/lib/queries/projections";
import { cn } from "@/lib/utils";

export interface ConfidenceBadgeProps {
  grade: EvidenceGradeType;
  className?: string;
}

/**
 * Displays a plain-English confidence pill (`Strong Proof`, `Mixed Evidence`,
 * `Early Debate`) in Gym-Floor Mode, revealing the underlying `GRADE A–D`
 * rating on hover/focus or click—and always showing `GRADE A–D` in Nerd Mode.
 */
export function ConfidenceBadge({ grade, className }: ConfidenceBadgeProps) {
  const { isNerdMode } = useDisplayMode();
  const [revealed, setRevealed] = React.useState(false);
  const info = getConfidenceBadge(grade);

  if (isNerdMode) {
    return (
      <Badge
        variant={info.variant}
        title={info.gradeDetail}
        className={cn("shrink-0", className)}
      >
        {info.gradeLabel}
      </Badge>
    );
  }

  return (
    <button
      type="button"
      title={info.gradeDetail}
      aria-label={`${info.plainLabel} (${info.gradeDetail}). Click to toggle grade.`}
      aria-pressed={revealed}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setRevealed((prev) => !prev);
      }}
      className={cn(
        "group/conf inline-flex shrink-0 items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border",
        className
      )}
    >
      <Badge variant={info.variant}>
        <span>{revealed ? info.gradeLabel : info.plainLabel}</span>
        {!revealed && (
          <span className="ml-1 hidden font-mono text-[10px] opacity-80 group-hover/conf:inline group-focus-visible/conf:inline">
            ({info.gradeLabel})
          </span>
        )}
      </Badge>
    </button>
  );
}
