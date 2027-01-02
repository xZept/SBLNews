"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  Loader2,
  RotateCcw,
  Sparkles,
} from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type InlineLeafSpan,
  type InlineSpan,
  type SynthesisBlock,
  parseStructuredAiSynthesis,
} from "@/lib/ai-search/markdown-parser";
import {
  buildYouTubeTimestampUrl,
  formatTimestampLabel,
  sanitizeTimestampSeconds,
} from "@/lib/ai-search/timestamps";
import { buildCreatorHref } from "@/lib/creators/links";
import type {
  AiCitationStudy,
  AiTierName,
} from "@/lib/queries/projections";
import {
  formatGuidelineHub,
  getHubBadgeVariant,
  resolveGuidelineLabel,
} from "@/lib/queries/study-badges";

function collectStudyTimestampJumps(
  study: AiCitationStudy,
  maxJumps = 4
): Array<{ sec: number; label: string }> {
  const seen = new Set<number>();
  const jumps: Array<{ sec: number; label: string }> = [];

  for (const rawSec of study.relevant_timestamps ?? []) {
    const sec = sanitizeTimestampSeconds(rawSec, study.duration_seconds);
    if (sec === null || seen.has(sec)) continue;
    seen.add(sec);
    jumps.push({
      sec,
      label: `Jump to relevant moment at ${formatTimestampLabel(sec)}`,
    });
    if (jumps.length >= maxJumps) {
      return jumps.sort((a, b) => a.sec - b.sec);
    }
  }

  for (const claim of study.extracted_claims ?? []) {
    const sec = sanitizeTimestampSeconds(
      claim.start_seconds,
      study.duration_seconds
    );
    if (sec === null || seen.has(sec)) continue;
    seen.add(sec);
    jumps.push({
      sec,
      label: claim.claim,
    });
    if (jumps.length >= maxJumps) {
      break;
    }
  }

  return jumps.sort((a, b) => a.sec - b.sec);
}

interface AiSynthesisPanelProps {
  query: string;
  answerMarkdown: string;
  citations: AiCitationStudy[];
  isStreaming: boolean;
  cached?: boolean;
  tierUsed?: AiTierName | null;
  emptyMessage?: string | null;
  errorMessage?: string | null;
  guidelineNameBySlug?: Readonly<Record<string, string>>;
  creatorSlugByChannelId?: Readonly<Record<string, string>>;
  onRetry?: () => void;
}

function renderLeafSpan(
  span: InlineLeafSpan,
  studyByLabel: Map<string, AiCitationStudy>,
  key: React.Key
): React.ReactNode {
  if (span.type === "text") {
    return <React.Fragment key={key}>{span.value}</React.Fragment>;
  }

  const validLabels = span.labels.filter((label) => studyByLabel.has(label));
  if (validLabels.length === 0) {
    return <React.Fragment key={key}>{span.rawToken}</React.Fragment>;
  }

  return (
    <span
      key={key}
      className="mx-0.5 inline-flex flex-wrap items-center gap-1 align-baseline"
    >
      {validLabels.map((label) => {
        const study = studyByLabel.get(label)!;
        return (
          <Link
            key={label}
            href={`/study/${study.id}`}
            title={study.title}
            className="inline-flex items-center rounded-sm border border-accent-ink bg-badge-rct px-1.5 py-0.5 font-mono text-xs font-bold text-accent-ink hover:bg-accent hover:text-accent-ink"
          >
            [{label}]
          </Link>
        );
      })}
    </span>
  );
}

function renderInlineSpans(
  spans: InlineSpan[],
  studyByLabel: Map<string, AiCitationStudy>
): React.ReactNode[] {
  return spans.map((span, idx) => {
    if (span.type === "strong") {
      return (
        <strong key={idx} className="font-bold text-ink">
          {span.children.map((child, childIdx) =>
            renderLeafSpan(child, studyByLabel, childIdx)
          )}
        </strong>
      );
    }
    return renderLeafSpan(span, studyByLabel, idx);
  });
}

function renderSynthesisBlock(
  block: SynthesisBlock,
  studyByLabel: Map<string, AiCitationStudy>,
  key: React.Key
): React.ReactNode {
  if (block.type === "paragraph") {
    return (
      <p key={key} className="leading-relaxed text-body">
        {renderInlineSpans(block.spans, studyByLabel)}
      </p>
    );
  }

  const listItems = block.items.map((itemSpans, itemIdx) => (
    <li key={itemIdx} className="leading-relaxed">
      {renderInlineSpans(itemSpans, studyByLabel)}
    </li>
  ));

  if (block.type === "ordered-list") {
    return (
      <ol key={key} className="list-decimal space-y-1.5 pl-5 text-body">
        {listItems}
      </ol>
    );
  }

  return (
    <ul key={key} className="list-disc space-y-1.5 pl-5 text-body">
      {listItems}
    </ul>
  );
}

function renderStructuredSynthesis(
  answerMarkdown: string,
  studyByLabel: Map<string, AiCitationStudy>
): React.ReactNode {
  const { sections } = parseStructuredAiSynthesis(answerMarkdown);
  if (sections.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {sections.map((section, sIdx) => {
        const blocks = section.blocks.map((block, bIdx) =>
          renderSynthesisBlock(block, studyByLabel, bIdx)
        );

        if (section.title === null) {
          return (
            <div key={sIdx} className="space-y-2.5">
              {blocks}
            </div>
          );
        }

        return (
          <section
            key={sIdx}
            className="rounded-md border-2 border-border bg-canvas p-3.5"
          >
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
              {section.title}
            </h3>
            {blocks.length > 0 && (
              <div className="mt-2 space-y-2">{blocks}</div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function AiSynthesisPanel({
  query,
  answerMarkdown,
  citations,
  isStreaming,
  cached = false,
  tierUsed = null,
  emptyMessage = null,
  errorMessage = null,
  guidelineNameBySlug,
  creatorSlugByChannelId,
  onRetry,
}: AiSynthesisPanelProps) {
  const studyByLabel = React.useMemo(() => {
    const map = new Map<string, AiCitationStudy>();
    for (const study of citations) {
      map.set(study.citation_label, study);
    }
    return map;
  }, [citations]);

  return (
    <section
      aria-label="AI Creator Video Synthesis"
      aria-live="polite"
      className="rpg-dialog-frame rounded-sm border-2 border-hud-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border-2 border-accent-ink bg-accent px-3 py-2 text-accent-ink">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <h2 className="font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink">
            AI SYNTHESIS
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cached && (
            <span className="rounded-sm border-[1.5px] border-accent-ink bg-badge-meta px-2 py-0.5 font-mono text-[11px] font-bold text-accent-ink">
              CACHED • 0 QUOTA USED
            </span>
          )}
          {tierUsed && !cached && (
            <span className="rounded-sm border-[1.5px] border-accent-ink bg-surface px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-ink">
              {tierUsed}
            </span>
          )}
          {isStreaming && (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-accent-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Synthesizing top creator videos...
            </span>
          )}
        </div>
      </div>

      {query && (
        <p className="mt-3 font-mono text-xs font-semibold text-muted">
          Question: <span className="text-ink">&ldquo;{query}&rdquo;</span>
        </p>
      )}

      {errorMessage ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-md border-2 border-accent-ink bg-badge-abstract p-3 text-sm text-accent-ink sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="max-w-[70ch] font-medium">{errorMessage}</p>
          </div>
          {onRetry && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              className="shrink-0 gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          )}
        </div>
      ) : emptyMessage ? (
        <div className="mt-3 rounded-md border-2 border-border bg-canvas p-4">
          <p className="max-w-[72ch] font-sans text-sm text-ink">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div className="mt-3 max-w-[68ch] space-y-3 font-sans text-sm leading-relaxed text-body sm:text-[15px]">
          {answerMarkdown ? (
            renderStructuredSynthesis(answerMarkdown, studyByLabel)
          ) : isStreaming ? (
            <p className="font-mono text-xs text-muted">
              Retrieving top creator videos and generating grounded synthesis...
            </p>
          ) : null}
        </div>
      )}

      {citations.length > 0 && (
        <div className="mt-5 border-t-2 border-border/15 pt-4">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-ink" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-ink">
              Cited Creator Videos ({citations.length}{" "}
              {citations.length === 1 ? "Video" : "Videos"})
            </h3>
          </div>

          <div className="space-y-3">
            {citations.map((study) => {
              const timestampJumps = collectStudyTimestampJumps(study);
              const creatorHref = buildCreatorHref(
                study.channel_id,
                creatorSlugByChannelId
              );
              return (
              <article
                key={study.id}
                className="rounded-md border-2 border-border bg-canvas p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-sm border-[1.5px] border-accent-ink bg-badge-rct px-1.5 py-0.5 font-mono text-xs font-bold text-accent-ink">
                        [{study.citation_label}]
                      </span>
                      <Badge variant={getHubBadgeVariant(study.primary_hub)}>
                        {formatGuidelineHub(study.primary_hub)}
                      </Badge>
                      {study.research_anchors.length > 0 && (
                        <Badge variant="fulltext">Research Anchored</Badge>
                      )}
                      {study.is_trained_population && (
                        <Badge variant="trained">Intermediate+</Badge>
                      )}
                      {study.matched_guideline_slugs.slice(0, 3).map((slug) => (
                        <Badge key={slug} variant="default">
                          {resolveGuidelineLabel(slug, guidelineNameBySlug)}
                        </Badge>
                      ))}
                    </div>

                    <h4 className="font-display text-sm font-bold leading-snug text-ink">
                      <Link
                        href={`/study/${study.id}`}
                        className="hover:underline"
                      >
                        {study.title}
                      </Link>
                    </h4>

                    <p className="font-mono text-xs text-muted">
                      {creatorHref ? (
                        <Link
                          href={creatorHref}
                          className="underline-offset-2 hover:text-ink hover:underline"
                        >
                          {study.creator_name}
                        </Link>
                      ) : (
                        study.creator_name
                      )}{" "}
                      ({study.publication_year})
                    </p>

                    {timestampJumps.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {timestampJumps.map((entry) => (
                          <Link
                            key={`${study.id}-ts-${entry.sec}`}
                            href={`/study/${study.id}?t=${entry.sec}`}
                            title={entry.label}
                            className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-border bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-ink hover:bg-accent hover:text-accent-ink"
                          >
                            <span>&#9654; {formatTimestampLabel(entry.sec)}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <a
                    href={buildYouTubeTimestampUrl(
                      study.primary_url,
                      timestampJumps[0]?.sec ?? null,
                      study.duration_seconds
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-sm border-[1.5px] border-border bg-surface px-2 py-1 font-mono text-xs font-semibold text-ink hover:bg-accent hover:text-accent-ink"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>

                {study.research_anchors.length > 0 && (
                  <div className="mt-2 rounded-sm border border-border/30 bg-surface px-2.5 py-1.5">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-muted">
                      Research Anchors
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink">
                      {study.research_anchors.map((anchor, idx) => (
                        <li key={idx}>
                          <a
                            href={anchor.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-accent"
                          >
                            {anchor.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {study.limitations.length > 0 && (
                  <div className="mt-2 rounded-sm border border-border/30 bg-surface px-2.5 py-1.5">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-muted">
                      Methodological Limitations
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink">
                      {study.limitations.map((limitation, idx) => (
                        <li key={idx}>{limitation}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
              );
            })}
          </div>
        </div>
      )}

      {!errorMessage && !emptyMessage && (answerMarkdown || citations.length > 0) && (
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-divider pt-3 font-mono text-[11px] text-muted">
          <span>
            {citations.length > 0
              ? `GROUNDED IN ${citations.length} CREATOR ${citations.length === 1 ? "VIDEO" : "VIDEOS"}`
              : "SYNTHESIS STREAMING"}
          </span>
          <span>
            {cached
              ? "STATUS: CACHED • 0 QUOTA USED"
              : tierUsed
                ? `STATUS: LIVE SYNTHESIS • ${tierUsed.toUpperCase()}`
                : isStreaming
                  ? "STATUS: STREAMING..."
                  : "STATUS: COMPLETE"}
          </span>
        </footer>
      )}
    </section>
  );
}
