import Link from "next/link";
import { ArrowUpRight } from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { formatTimestampLabel } from "@/lib/ai-search/timestamps";
import type { GuidelineConsensusSummary } from "@/lib/queries/consensus";
import { cn } from "@/lib/utils";

export interface ConsensusMeterProps {
  consensus: GuidelineConsensusSummary | null | undefined;
  topicLabel?: string;
  compact?: boolean;
  maxQuotes?: number;
  className?: string;
}

export function ConsensusMeter({
  consensus,
  topicLabel,
  compact = false,
  maxQuotes = 2,
  className,
}: ConsensusMeterProps) {
  if (!consensus || !consensus.hasEnoughData) {
    return (
      <div
        className={cn(
          "rounded-sm border border-divider bg-canvas p-2.5",
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
            Creator Consensus{topicLabel ? ` · ${topicLabel}` : ""}
          </span>
          <span className="font-mono text-[10px] text-muted">
            Limited consensus data yet
          </span>
        </div>
      </div>
    );
  }

  const agreeWidth = Math.round(
    (consensus.agreeCount / consensus.totalCreators) * 100
  );
  const nuancedWidth = Math.round(
    (consensus.nuancedCount / consensus.totalCreators) * 100
  );
  const dissentWidth = Math.max(0, 100 - agreeWidth - nuancedWidth);

  const visibleQuotes = consensus.quotes.slice(0, maxQuotes);

  return (
    <div
      className={cn(
        "rounded-sm border border-divider bg-canvas p-3 space-y-2.5",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
          Creator Consensus{topicLabel ? ` · ${topicLabel}` : ""}
        </span>
        <span className="font-mono text-[11px] font-bold text-ink">
          {consensus.summaryLabel}
        </span>
      </div>

      {/* Neo-Brutalist segmented agreement bar */}
      <div
        role="img"
        aria-label={`Creator agreement bar: ${consensus.summaryLabel}`}
        className="flex h-2.5 w-full overflow-hidden border border-border bg-surface"
      >
        {agreeWidth > 0 && (
          <div
            style={{ width: `${agreeWidth}%` }}
            className="h-full bg-badge-meta"
          />
        )}
        {nuancedWidth > 0 && (
          <div
            style={{ width: `${nuancedWidth}%` }}
            className="h-full bg-badge-trained"
          />
        )}
        {dissentWidth > 0 && (
          <div
            style={{ width: `${dissentWidth}%` }}
            className="h-full bg-badge-abstract"
          />
        )}
      </div>

      {visibleQuotes.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
            compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          {visibleQuotes.map((quote) => {
            const href =
              quote.startSeconds !== null && quote.startSeconds > 0
                ? `/study/${quote.studyId}?t=${quote.startSeconds}`
                : `/study/${quote.studyId}`;
            return (
              <div
                key={`${quote.guidelineSlug}-${quote.studyId}`}
                className="flex flex-col justify-between gap-1.5 border border-divider bg-surface p-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate font-mono text-[11px] font-bold text-ink">
                    {quote.creatorName}
                  </span>
                  <Badge
                    variant={
                      quote.stance === "dissents"
                        ? "abstract"
                        : quote.stance === "nuanced"
                          ? "trained"
                          : "meta"
                    }
                    className="px-1.5 py-0 text-[9px]"
                  >
                    {quote.stance === "dissents"
                      ? "Dissents"
                      : quote.stance === "nuanced"
                        ? "Nuanced"
                        : "Agrees"}
                  </Badge>
                </div>

                <p className="line-clamp-2 text-xs leading-snug text-body">
                  &ldquo;{quote.quoteText}&rdquo;
                </p>

                <Link
                  href={href}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-accent hover:underline"
                >
                  <span>
                    Breakdown
                    {quote.startSeconds !== null && quote.startSeconds > 0
                      ? ` (${formatTimestampLabel(quote.startSeconds)})`
                      : ""}
                  </span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
