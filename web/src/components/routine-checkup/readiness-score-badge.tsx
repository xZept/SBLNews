"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Check } from "@/components/ui/pixel-icons";
import type { ReadinessScoreResult } from "@/lib/routine-checkup/readiness-score";
import { cn } from "@/lib/utils";

export interface ReadinessScoreBadgeProps {
  result: ReadinessScoreResult;
  compact?: boolean;
}

const TIER_META: Record<
  ReadinessScoreResult["tier"],
  {
    variant: "meta" | "trained" | "abstract";
    borderClass: string;
  }
> = {
  ready: {
    variant: "meta",
    borderClass: "border-badge-meta",
  },
  partial: {
    variant: "trained",
    borderClass: "border-badge-trained",
  },
  "needs-details": {
    variant: "abstract",
    borderClass: "border-badge-abstract",
  },
};

const TOOLTIP_WIDTH_PX = 288;
const VIEWPORT_MARGIN_PX = 16;

export function ReadinessScoreBadge({
  result,
  compact = false,
}: ReadinessScoreBadgeProps) {
  const tooltipId = React.useId();
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const [offsetLeft, setOffsetLeft] = React.useState<number>(0);

  const open = hovered || focused || pinned;
  const tierMeta = TIER_META[result.tier];

  const updatePosition = React.useCallback(() => {
    const el = wrapperRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const maxWidth = Math.min(
      TOOLTIP_WIDTH_PX,
      window.innerWidth - VIEWPORT_MARGIN_PX * 2
    );
    // Prefer right-aligned with the trigger, then clamp within viewport margins.
    const desiredViewportLeft = rect.right - maxWidth;
    const clampedViewportLeft = Math.max(
      VIEWPORT_MARGIN_PX,
      Math.min(
        desiredViewportLeft,
        window.innerWidth - VIEWPORT_MARGIN_PX - maxWidth
      )
    );
    setOffsetLeft(clampedViewportLeft - rect.left);
  }, []);

  React.useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, { passive: true });
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    }

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (wrapperRef.current && target && !wrapperRef.current.contains(target)) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [open]);

  function handleBlur(event: React.FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget as Node | null;
    if (wrapperRef.current && next && wrapperRef.current.contains(next)) {
      return;
    }
    setFocused(false);
  }

  return (
    <div
      ref={wrapperRef}
      className="relative inline-flex max-w-full items-center gap-1.5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
    >
      <Badge
        variant={tierMeta.variant}
        className={cn(
          "gap-1.5 whitespace-nowrap px-2.5 py-1 font-mono font-bold",
          compact ? "text-[11px]" : "text-xs"
        )}
      >
        <span>
          {result.score}/{result.maxScore}
        </span>
        <span aria-hidden="true" className="opacity-70">
          ·
        </span>
        <span>{result.tierLabel}</span>
      </Badge>

      <button
        type="button"
        aria-label="How this readiness score is calculated"
        aria-expanded={open}
        aria-describedby={tooltipId}
        onClick={() => setPinned((prev) => !prev)}
        className={cn(
          "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-2 border-border bg-surface font-mono text-xs font-bold text-ink shadow-control transition-transform duration-75 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
          open && "bg-accent text-accent-ink"
        )}
      >
        ?
      </button>

      <div
        id={tooltipId}
        role="tooltip"
        hidden={!open}
        style={{ left: offsetLeft }}
        className={cn(
          "absolute top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-sm border-2 bg-surface p-3 text-left text-ink shadow-card",
          tierMeta.borderClass
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-divider pb-1.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-ink">
            Readiness Score Breakdown
          </span>
          <span className="font-mono text-xs font-bold text-accent">
            {result.score}/{result.maxScore}
          </span>
        </div>

        <ul className="space-y-1.5">
          {result.criteria.map((criterion) => (
            <li
              key={criterion.key}
              className="flex items-start justify-between gap-2 text-xs"
            >
              <div className="flex min-w-0 items-start gap-1.5">
                {criterion.met ? (
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-accent-ink bg-badge-meta text-accent-ink">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                ) : (
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-accent-ink bg-badge-abstract text-accent-ink">
                    <AlertTriangle className="h-2.5 w-2.5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="font-sans font-semibold leading-tight text-ink">
                    {criterion.label}
                  </p>
                  <p className="font-mono text-[11px] leading-snug text-muted">
                    {criterion.detail}
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  "shrink-0 font-mono text-[11px] font-bold",
                  criterion.met ? "text-ink" : "text-muted"
                )}
              >
                {criterion.points}/{criterion.maxPoints}
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-2 border-t border-divider pt-1.5 font-mono text-[10px] leading-snug text-muted">
          Each of the 5 core variables is worth 20 points (100 total).
        </p>
      </div>
    </div>
  );
}
