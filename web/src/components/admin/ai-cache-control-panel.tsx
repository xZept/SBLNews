"use client";

import { useState, useTransition } from "react";
import { clearAiSearchCacheAction } from "@/lib/actions/moderation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2, RotateCcw } from "@/components/ui/pixel-icons";

export interface AiCacheControlPanelProps {
  initialCount: number;
}

type FeedbackState =
  | { kind: "success"; message: string }
  | { kind: "error"; message: string }
  | null;

export function AiCacheControlPanel({
  initialCount,
}: AiCacheControlPanelProps) {
  const [activeCount, setActiveCount] = useState(initialCount);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isPending, startTransition] = useTransition();

  function handleClearCache() {
    setFeedback(null);
    startTransition(async () => {
      const result = await clearAiSearchCacheAction();
      if (result.ok) {
        setActiveCount(0);
        setFeedback({ kind: "success", message: result.message });
      } else {
        setFeedback({ kind: "error", message: result.message });
      }
    });
  }

  return (
    <Card className="space-y-4 rounded-sm border-2 border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={activeCount > 0 ? "accent" : "muted"}
              data-testid="ai-cache-count-badge"
            >
              {activeCount} Active Entries
            </Badge>
            <span className="font-mono text-[11px] font-semibold uppercase text-muted">
              TTL: 7–30 Days
            </span>
          </div>
          <p className="max-w-[68ch] font-mono text-xs leading-relaxed text-muted">
            Synthesized AI search answers are cached for 7–30 days to conserve
            daily synthesis quota. Clear the cache after re-analyzing historical
            videos or updating Living Evidence Matrix guidelines so the next
            query reflects fresh evidence.
          </p>
        </div>

        <Button
          type="button"
          variant="arcade"
          size="sm"
          onClick={handleClearCache}
          disabled={isPending}
          aria-busy={isPending}
          className="shrink-0 rounded-sm border-2 border-border bg-accent font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink hover:bg-accent/90"
        >
          {isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>CLEARING...</span>
            </>
          ) : (
            <>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>CLEAR AI CACHE</span>
            </>
          )}
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "success"
              ? "rounded-sm border-[1.5px] border-border bg-canvas px-3 py-2 font-mono text-xs font-semibold text-ink"
              : "rounded-sm border-[1.5px] border-badge-abstract bg-canvas px-3 py-2 font-mono text-xs font-semibold text-ink"
          }
        >
          {feedback.message}
        </div>
      )}
    </Card>
  );
}
