"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export interface ArcadePaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  prevHref?: string;
  nextHref?: string;
  buildHref?: (page: number) => string;
  className?: string;
}

const controlClassName =
  "inline-flex items-center justify-center rounded-sm border-2 border-border bg-canvas px-3 py-1.5 font-pixel text-xs uppercase tracking-wider text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer";

const disabledControlClassName =
  "inline-flex items-center justify-center rounded-sm border-2 border-divider bg-canvas/50 px-3 py-1.5 font-pixel text-xs uppercase tracking-wider text-muted opacity-50 pointer-events-none select-none";

interface PaginationControlProps {
  label: string;
  targetPage: number;
  disabled: boolean;
  onPageChange?: (page: number) => void;
  href?: string;
  ariaLabel: string;
}

function PaginationControl({
  label,
  targetPage,
  disabled,
  onPageChange,
  href,
  ariaLabel,
}: PaginationControlProps) {
  if (disabled) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        aria-label={ariaLabel}
        className={disabledControlClassName}
      >
        {label}
      </button>
    );
  }

  if (href && !onPageChange) {
    return (
      <Link
        href={href}
        aria-label={ariaLabel}
        className={controlClassName}
      >
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onPageChange?.(targetPage)}
      aria-label={ariaLabel}
      className={controlClassName}
    >
      {label}
    </button>
  );
}

export function ArcadePagination({
  currentPage,
  totalPages,
  onPageChange,
  prevHref,
  nextHref,
  buildHref,
  className,
}: ArcadePaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= totalPages;
  const prevPage = Math.max(1, currentPage - 1);
  const nextPage = Math.min(totalPages, currentPage + 1);
  const resolvedPrevHref = prevHref ?? (!isFirstPage ? buildHref?.(prevPage) : undefined);
  const resolvedNextHref = nextHref ?? (!isLastPage ? buildHref?.(nextPage) : undefined);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex items-center justify-between gap-3 rounded-sm border-2 border-border bg-surface px-3 py-2 shadow-control",
        className
      )}
    >
      <PaginationControl
        label="< PREV"
        targetPage={prevPage}
        disabled={isFirstPage}
        onPageChange={onPageChange}
        href={resolvedPrevHref}
        ariaLabel="Previous page"
      />

      <span
        className="font-mono text-xs font-semibold tracking-wider text-body select-none"
        aria-live="polite"
      >
        PAGE {currentPage} / {totalPages}
      </span>

      <PaginationControl
        label="NEXT >"
        targetPage={nextPage}
        disabled={isLastPage}
        onPageChange={onPageChange}
        href={resolvedNextHref}
        ariaLabel="Next page"
      />
    </nav>
  );
}
