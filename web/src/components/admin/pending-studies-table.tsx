"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, X } from "@/components/ui/pixel-icons";
import { ArcadePagination } from "@/components/ui/arcade-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  bulkModerateStudiesAction,
  moderateStudyAction,
} from "@/lib/actions/moderation";
import { FEED_PAGE_SIZE, paginateItems } from "@/lib/pagination";
import type { PendingStudyItem } from "@/lib/queries/admin";
import {
  formatGuidelineHub,
  getCreatorVideoBadges,
  getHubBadgeVariant,
  resolveGuidelineLabel,
} from "@/lib/queries/study-badges";

interface PendingStudiesTableProps {
  studies: PendingStudyItem[];
  totalPendingCount?: number;
  currentPage?: number;
  totalPages?: number;
  guidelineNameBySlug?: Readonly<Record<string, string>>;
}

interface BulkOutcomeSummary {
  decision: "published" | "rejected";
  totalRequested: number;
  succeededCount: number;
  failedItems: Array<{
    studyId: string;
    title: string;
    error: string;
  }>;
}

export function PendingStudiesTable({
  studies,
  totalPendingCount,
  currentPage: serverCurrentPage,
  totalPages: serverTotalPages,
  guidelineNameBySlug,
}: PendingStudiesTableProps) {
  const router = useRouter();
  const isServerPaginated =
    typeof totalPendingCount === "number" &&
    typeof serverCurrentPage === "number" &&
    typeof serverTotalPages === "number";

  const [items, setItems] = useState(studies);
  const [clientCurrentPage, setClientCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDecision, setConfirmDecision] = useState<
    "published" | "rejected" | null
  >(null);
  const [bulkSummary, setBulkSummary] = useState<BulkOutcomeSummary | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isBulkPending, setIsBulkPending] = useState(false);
  const [isPending, startTransition] = useTransition();
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setItems(studies);
    const validIds = new Set(studies.map((study) => study.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) {
        return prev;
      }
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        }
      }
      return next.size === prev.size ? prev : next;
    });
  }, [studies]);

  const paginated = isServerPaginated
    ? {
        items,
        currentPage: serverCurrentPage,
        totalPages: serverTotalPages,
        totalItems: totalPendingCount,
        hasPrevPage: serverCurrentPage > 1,
        hasNextPage: serverCurrentPage < serverTotalPages,
      }
    : paginateItems(items, clientCurrentPage, FEED_PAGE_SIZE);
  const currentPageIds = useMemo(
    () => paginated.items.map((study) => study.id),
    [paginated.items]
  );

  const selectedOnPageCount = useMemo(
    () => currentPageIds.filter((id) => selectedIds.has(id)).length,
    [currentPageIds, selectedIds]
  );

  const allOnPageSelected =
    currentPageIds.length > 0 && selectedOnPageCount === currentPageIds.length;
  const someOnPageSelected =
    selectedOnPageCount > 0 && selectedOnPageCount < currentPageIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someOnPageSelected;
    }
  }, [someOnPageSelected]);

  useEffect(() => {
    if (!confirmDecision) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBulkPending) {
        setConfirmDecision(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmDecision, isBulkPending]);

  const busyAny = isPending || isBulkPending;

  function toggleRowSelection(studyId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(studyId)) {
        next.delete(studyId);
      } else {
        next.add(studyId);
      }
      return next;
    });
  }

  function toggleSelectAllCurrentPage() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        for (const id of currentPageIds) {
          next.delete(id);
        }
      } else {
        for (const id of currentPageIds) {
          next.add(id);
        }
      }
      return next;
    });
  }

  function handleDecision(studyId: string, decision: "published" | "rejected") {
    setFeedback(null);
    setErrorMsg(null);
    setBulkSummary(null);
    setPendingId(studyId);

    startTransition(async () => {
      const result = await moderateStudyAction({ studyId, decision });
      setPendingId(null);

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      setItems((prev) => prev.filter((s) => s.id !== studyId));
      setSelectedIds((prev) => {
        if (!prev.has(studyId)) {
          return prev;
        }
        const next = new Set(prev);
        next.delete(studyId);
        return next;
      });
      setFeedback(result.message);
      if (isServerPaginated) {
        router.refresh();
      }
    });
  }

  function handleConfirmBulkDecision() {
    if (!confirmDecision || selectedIds.size === 0) {
      return;
    }

    const decision = confirmDecision;
    const studyIdsToProcess = Array.from(selectedIds);
    const titleById = new Map(items.map((study) => [study.id, study.title]));

    setFeedback(null);
    setErrorMsg(null);
    setBulkSummary(null);
    setIsBulkPending(true);

    startTransition(async () => {
      const result = await bulkModerateStudiesAction({
        studyIds: studyIdsToProcess,
        decision,
      });
      setIsBulkPending(false);
      setConfirmDecision(null);

      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }

      const succeededSet = new Set(result.succeededIds);
      if (succeededSet.size > 0) {
        setItems((prev) => prev.filter((s) => !succeededSet.has(s.id)));
        setSelectedIds((prev) => {
          const next = new Set<string>();
          for (const id of prev) {
            if (!succeededSet.has(id)) {
              next.add(id);
            }
          }
          return next;
        });
      }

      setBulkSummary({
        decision: result.decision,
        totalRequested: result.totalRequested,
        succeededCount: result.succeededIds.length,
        failedItems: result.failedItems.map((item) => ({
          studyId: item.studyId,
          title: titleById.get(item.studyId) ?? item.studyId,
          error: item.error,
        })),
      });
      if (isServerPaginated && succeededSet.size > 0) {
        router.refresh();
      }
    });
  }

  const selectedCount = selectedIds.size;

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

      {bulkSummary && (
        <div
          role={bulkSummary.failedItems.length > 0 ? "alert" : "status"}
          className={`space-y-2 rounded-md border-2 border-accent-ink px-4 py-3 font-mono text-xs text-accent-ink shadow-control ${
            bulkSummary.failedItems.length > 0
              ? "bg-badge-trained"
              : "bg-badge-fulltext"
          }`}
        >
          <p className="font-semibold">
            Bulk {bulkSummary.decision === "published" ? "approval" : "rejection"}{" "}
            complete: {bulkSummary.succeededCount} of{" "}
            {bulkSummary.totalRequested} succeeded
            {bulkSummary.failedItems.length > 0
              ? `, ${bulkSummary.failedItems.length} failed (kept selected for retry).`
              : "."}
          </p>
          {bulkSummary.failedItems.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-[11px]">
              {bulkSummary.failedItems.map((failure) => (
                <li key={failure.studyId}>
                  <span className="font-semibold">{failure.title}:</span>{" "}
                  {failure.error}
                </li>
              ))}
            </ul>
          )}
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border-2 border-border bg-surface px-4 py-2.5 shadow-control">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 font-mono text-xs font-semibold text-ink">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allOnPageSelected}
                  disabled={busyAny}
                  onChange={toggleSelectAllCurrentPage}
                  aria-label="Select all pending videos on current page"
                  className="h-4 w-4 cursor-pointer rounded-none border-2 border-border accent-accent"
                />
                <span>Select page ({currentPageIds.length})</span>
              </label>
              <span className="font-mono text-xs text-muted">
                {selectedCount} selected
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={selectedCount === 0 || busyAny}
                onClick={() => setConfirmDecision("published")}
              >
                <Check className="h-3.5 w-3.5" />
                <span>Approve Selected</span>
              </Button>
              <Button
                type="button"
                variant="warning"
                size="sm"
                disabled={selectedCount === 0 || busyAny}
                onClick={() => setConfirmDecision("rejected")}
              >
                <X className="h-3.5 w-3.5" />
                <span>Reject Selected</span>
              </Button>
            </div>
          </div>

          <div className="border-t border-divider">
            {paginated.items.map((study) => {
              const busy = (isPending && pendingId === study.id) || isBulkPending;
              const isSelected = selectedIds.has(study.id);
              const evidenceBadges = getCreatorVideoBadges(study);
              return (
                <article
                  key={study.id}
                  className={`border-b border-divider py-5 transition-none ${
                    isSelected ? "bg-surface/60 px-2" : ""
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={busyAny}
                        onChange={() => toggleRowSelection(study.id)}
                        aria-label={`Select ${study.title}`}
                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded-none border-2 border-border accent-accent"
                      />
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
                              : "Scheduled Pipeline"}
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
                                    [
                                    {resolveGuidelineLabel(
                                      claim.variable_slug,
                                      guidelineNameBySlug
                                    )}
                                    ]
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

          {isServerPaginated ? (
            <ArcadePagination
              currentPage={paginated.currentPage}
              totalPages={paginated.totalPages}
              hrefConfig={{ pathname: "/admin/review" }}
            />
          ) : (
            <ArcadePagination
              currentPage={paginated.currentPage}
              totalPages={paginated.totalPages}
              onPageChange={setClientCurrentPage}
            />
          )}
        </div>
      )}

      {confirmDecision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-shadow/80 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-moderation-dialog-title"
            className="w-full max-w-md space-y-4 rounded-sm border-2 border-hud-border bg-surface p-5 text-ink rpg-dialog-frame"
          >
            <div className="space-y-1.5">
              <h3
                id="bulk-moderation-dialog-title"
                className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
              >
                Confirm Bulk{" "}
                {confirmDecision === "published" ? "Approve" : "Reject"}
              </h3>
              <p className="font-mono text-xs leading-relaxed text-muted">
                You are about to{" "}
                <span className="font-semibold text-ink">
                  {confirmDecision === "published" ? "Approve" : "Reject"}
                </span>{" "}
                <span className="font-semibold text-ink">
                  {selectedCount}
                </span>{" "}
                selected pending creator{" "}
                {selectedCount === 1 ? "video" : "videos"}. Failed items will
                stay selected for retry.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBulkPending}
                onClick={() => setConfirmDecision(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={confirmDecision === "published" ? "primary" : "warning"}
                size="sm"
                disabled={isBulkPending}
                onClick={handleConfirmBulkDecision}
              >
                {isBulkPending
                  ? "Processing..."
                  : confirmDecision === "published"
                    ? `Confirm Approve (${selectedCount})`
                    : `Confirm Reject (${selectedCount})`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
