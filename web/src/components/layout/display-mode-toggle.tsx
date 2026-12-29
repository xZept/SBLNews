"use client";

import * as React from "react";
import { Barbell, Glasses } from "@/components/ui/pixel-icons";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import { cn } from "@/lib/utils";

export function DisplayModeToggle({ className }: { className?: string }) {
  const { mode, setMode } = useDisplayMode();

  return (
    <div
      role="group"
      aria-label="Reading density mode"
      className={cn(
        "inline-flex items-center rounded-sm border-[1.5px] border-border bg-surface p-0.5 shadow-control",
        className
      )}
    >
      <button
        type="button"
        aria-pressed={mode === "gym-floor"}
        title="Gym-Floor Mode: Plain-English takeaways & quick filters"
        onClick={() => void setMode("gym-floor")}
        className={cn(
          "inline-flex items-center gap-1 rounded-xs px-2 py-1 font-mono text-[11px] font-bold transition-transform duration-75 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer",
          mode === "gym-floor"
            ? "bg-accent text-accent-ink"
            : "text-muted hover:text-ink"
        )}
      >
        <Barbell className="h-3.5 w-3.5 shrink-0" />
        <span>Gym-Floor</span>
      </button>

      <button
        type="button"
        aria-pressed={mode === "nerd"}
        title="Nerd Mode: GRADE ratings, academic citations & methodology"
        onClick={() => void setMode("nerd")}
        className={cn(
          "inline-flex items-center gap-1 rounded-xs px-2 py-1 font-mono text-[11px] font-bold transition-transform duration-75 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer",
          mode === "nerd"
            ? "bg-accent text-accent-ink"
            : "text-muted hover:text-ink"
        )}
      >
        <Glasses className="h-3.5 w-3.5 shrink-0" />
        <span>Nerd</span>
      </button>
    </div>
  );
}
