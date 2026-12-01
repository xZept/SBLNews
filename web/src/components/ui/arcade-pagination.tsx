"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  buildPageHrefFromConfig,
  getPaginationWindow,
  parsePageJumpInput,
  type PaginationHrefConfig,
} from "@/lib/pagination";
import { cn } from "@/lib/utils";

export interface ArcadePaginationProps {
  currentPage: number;
  totalPages: number;
  /** Client-state navigation callback (used on `/` and `/admin/review`) */
  onPageChange?: (page: number) => void;
  /** RSC-safe serializable URL config (used on `/search`) */
  hrefConfig?: PaginationHrefConfig;
  /** Optional legacy hrefs retained for backwards compatibility */
  prevHref?: string;
  nextHref?: string;
  className?: string;
}

const baseControlClassName =
  "inline-flex items-center justify-center rounded-sm border-2 px-2.5 py-1.5 font-pixel text-xs uppercase tracking-wider transition-transform duration-75";

const controlClassName = cn(
  baseControlClassName,
  "border-border bg-canvas text-ink shadow-control hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
);

const activePageClassName = cn(
  baseControlClassName,
  "border-border bg-accent text-accent-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border cursor-default"
);

const disabledControlClassName = cn(
  baseControlClassName,
  "border-divider bg-canvas/50 text-muted opacity-50 pointer-events-none select-none"
);

interface PaginationControlProps {
  label: string;
  targetPage: number;
  disabled?: boolean;
  isActive?: boolean;
  onPageChange?: (page: number) => void;
  href?: string;
  ariaLabel: string;
}

function PaginationControl({
  label,
  targetPage,
  disabled = false,
  isActive = false,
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

  const className = isActive ? activePageClassName : controlClassName;
  const ariaCurrent = isActive ? ("page" as const) : undefined;

  if (href && !onPageChange) {
    return (
      <Link
        href={href}
        aria-label={ariaLabel}
        aria-current={ariaCurrent}
        className={className}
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
      aria-current={ariaCurrent}
      className={className}
    >
      {label}
    </button>
  );
}

export function ArcadePagination({
  currentPage,
  totalPages,
  onPageChange,
  hrefConfig,
  prevHref,
  nextHref,
  className,
}: ArcadePaginationProps) {
  const router = useRouter();
  const [jumpInput, setJumpInput] = useState("");

  if (totalPages <= 1) {
    return null;
  }

  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= totalPages;
  const prevPage = Math.max(1, currentPage - 1);
  const nextPage = Math.min(totalPages, currentPage + 1);
  const windowPages = getPaginationWindow(currentPage, totalPages, 5);

  const resolveHref = (page: number) =>
    hrefConfig ? buildPageHrefFromConfig(hrefConfig, page) : undefined;

  const resolvedFirstHref = !isFirstPage ? resolveHref(1) : undefined;
  const resolvedPrevHref =
    prevHref ?? (!isFirstPage ? resolveHref(prevPage) : undefined);
  const resolvedNextHref =
    nextHref ?? (!isLastPage ? resolveHref(nextPage) : undefined);
  const resolvedLastHref = !isLastPage ? resolveHref(totalPages) : undefined;

  function handleJumpSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = parsePageJumpInput(jumpInput, totalPages);
    setJumpInput("");

    if (target === null) {
      return;
    }

    if (onPageChange) {
      onPageChange(target);
      return;
    }

    if (hrefConfig) {
      router.push(buildPageHrefFromConfig(hrefConfig, target));
    }
  }

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-sm border-2 border-border bg-surface px-3 py-2 shadow-control",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <PaginationControl
          label="<<"
          targetPage={1}
          disabled={isFirstPage}
          onPageChange={onPageChange}
          href={resolvedFirstHref}
          ariaLabel="First page"
        />
        <PaginationControl
          label="< PREV"
          targetPage={prevPage}
          disabled={isFirstPage}
          onPageChange={onPageChange}
          href={resolvedPrevHref}
          ariaLabel="Previous page"
        />

        {windowPages.map((page) => (
          <PaginationControl
            key={page}
            label={String(page)}
            targetPage={page}
            isActive={page === currentPage}
            onPageChange={onPageChange}
            href={resolveHref(page)}
            ariaLabel={`Page ${page}`}
          />
        ))}

        <PaginationControl
          label="NEXT >"
          targetPage={nextPage}
          disabled={isLastPage}
          onPageChange={onPageChange}
          href={resolvedNextHref}
          ariaLabel="Next page"
        />
        <PaginationControl
          label=">>"
          targetPage={totalPages}
          disabled={isLastPage}
          onPageChange={onPageChange}
          href={resolvedLastHref}
          ariaLabel="Last page"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className="font-mono text-xs font-semibold tracking-wider text-body select-none"
          aria-live="polite"
        >
          PAGE {currentPage} / {totalPages}
        </span>

        <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            inputMode="numeric"
            aria-label="Jump to page"
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            placeholder="#"
            className="w-14 rounded-sm border-2 border-border bg-canvas px-2 py-1 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
          />
          <button type="submit" className={controlClassName}>
            GO
          </button>
        </form>
      </div>
    </nav>
  );
}
