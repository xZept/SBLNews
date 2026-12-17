"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ExternalLink, X } from "@/components/ui/pixel-icons";
import { ArcadePagination } from "@/components/ui/arcade-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { moderateStudyAction } from "@/lib/actions/moderation";
import { FEED_PAGE_SIZE, paginateItems } from "@/lib/pagination";
import type { PendingStudyItem } from "@/lib/queries/admin";
import {
  formatGuidelineHub,
  formatGuidelineSlug,
  getCreatorVideoBadges,
  getHubBadgeVariant,
} from "@/lib/queries/study-badges";

interface PendingStudiesTableProps {
  studies: PendingStudyItem[];
}

export function PendingStudiesTable({ studies }: PendingStudiesTableProps) {
  const [items, setItems] = useState(studies);
  const [currentPage, setCurrentPage] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setItems(studies);
  }, [studies]);

  const paginated = paginateItems(items, currentPage, FEED_PAGE_SIZE);

  function handleDecision(studyId: string, decision: "published" | "rejected") {
    setFeedback(null);
    setErrorMsg(null);
    setPendingId(studyId);

    startTransition(async () => {
      const result = await moderateStudyAction({ studyId, decision });
      setPendingId(null);

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      setItems((prev) => prev.filter((s) => s.id !== studyId));
      setFeedback(result.message);
    });
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className="rounded-md border-2 border-accent-ink bg-badge-fulltext px-4 py-2 font-mono text-xs font-semibold text-accent-ink shadow-control"
        >
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border-2 border-accent-ink bg-badge-abstract px-4 py-2 font-mono text-xs font-semibold text-accent-ink shadow-control"
        >
          {errorMsg}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-sm border border-divider bg-surface p-6 text-center">
          <p className="font-mono text-sm font-semibold text-ink">
            No pending creator videos in the moderation queue.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="border-t border-divider">
            {paginated.items.map((study) => {
              const busy = isPending && pendingId === study.id;
              const evidenceBadges = getCreatorVideoBadges(study);
              return (
                <article key={study.id} className="border-b border-divider py-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                        <span className="font-semibold text-ink">
                          {study.creator_name}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span>{study.publication_year}</span>
                        <span aria-hidden="true">•</span>
                        <code>{study.youtube_video_id}</code>
                        <span aria-hidden="true">•</span>
                        <Badge
                          variant={
                            study.ingestion_source === "manual_admin"
                              ? "accent"
                              : "muted"
                          }
                        >
                          {study.ingestion_source === "manual_admin"
                            ? "Manual Admin"
                            : "Scheduled RSS"}
                        </Badge>
                      </div>

                      <h3 className="font-display text-base font-bold leading-snug text-ink sm:text-lg">
                        <Link
                          href={`/study/${study.id}`}
                          className="hover:underline"
                        >
                          {study.title}
                        </Link>
                      </h3>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={getHubBadgeVariant(study.primary_hub)}>
                          {formatGuidelineHub(study.primary_hub)}
                        </Badge>
                        {evidenceBadges.map((badge) => (
                          <Badge key={badge.key} variant={badge.variant}>
                            {badge.label}
                          </Badge>
                        ))}
                      </div>

                      <p className="max-w-[72ch] text-sm leading-relaxed text-ink">
                        {study.summary_takeaway}
                      </p>

                      {study.extracted_claims.length > 0 && (
                        <div className="rounded-sm border border-divider bg-canvas p-3">
                          <p className="font-mono text-[11px] font-semibold uppercase text-muted">
                            Extracted Claims ({study.extracted_claims.length})
                          </p>
                          <ul className="mt-1.5 space-y-1.5 text-xs text-ink">
                            {study.extracted_claims.map((claim, idx) => (
                              <li
                                key={`${study.id}-claim-${idx}`}
                                className="leading-relaxed"
                              >
                                <span className="font-mono text-[11px] font-semibold text-muted">
                                  [{formatGuidelineSlug(claim.variable_slug)}]
                                </span>{" "}
                                {claim.claim}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {study.research_anchors.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                          <span className="text-muted">Research Anchors:</span>
                          {study.research_anchors.map((anchor) => (
                            <a
                              key={anchor.url}
                              href={anchor.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface px-2 py-0.5 font-semibold text-ink hover:underline"
                            >
                              <span>{anchor.label}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="pt-1 font-mono text-xs">
                        <a
                          href={study.primary_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-ink hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Watch on YouTube</span>
                        </a>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleDecision(study.id, "published")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        variant="warning"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleDecision(study.id, "rejected")}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <ArcadePagination
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  );
}
