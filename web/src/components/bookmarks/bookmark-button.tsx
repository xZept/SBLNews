"use client";

import * as React from "react";
import Link from "next/link";
import { Bookmark, BookmarkFilled } from "@/components/ui/pixel-icons";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { toggleBookmarkAction } from "@/lib/actions/bookmarks";
import {
  GUEST_BOOKMARKS_EVENT,
  isGuestBookmarked,
  toggleGuestBookmark,
} from "@/lib/guest-bookmarks";
import type { ProfileVideoCardSummary } from "@/lib/queries/projections";
import { cn } from "@/lib/utils";

export interface BookmarkButtonProps {
  study: ProfileVideoCardSummary;
  initialBookmarked?: boolean;
  variant?: "card" | "detail";
  className?: string;
}

export function BookmarkButton({
  study,
  initialBookmarked = false,
  variant = "card",
  className,
}: BookmarkButtonProps) {
  const { profile, loading: authLoading } = useAccountProfile();
  const [bookmarked, setBookmarked] = React.useState(initialBookmarked);
  const [busy, setBusy] = React.useState(false);
  const [guestHint, setGuestHint] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setBookmarked(initialBookmarked);
  }, [initialBookmarked]);

  React.useEffect(() => {
    if (authLoading || profile) {
      return;
    }
    const syncLocal = () => {
      setBookmarked(isGuestBookmarked(study.id));
    };
    syncLocal();
    window.addEventListener(GUEST_BOOKMARKS_EVENT, syncLocal);
    return () => window.removeEventListener(GUEST_BOOKMARKS_EVENT, syncLocal);
  }, [authLoading, profile, study.id]);

  async function handleToggle() {
    if (busy) return;
    setErrorMsg(null);

    if (!profile) {
      const result = toggleGuestBookmark(study);
      setBookmarked(result.bookmarked);
      setGuestHint(result.bookmarked);
      return;
    }

    const previous = bookmarked;
    setBookmarked(!previous);
    setBusy(true);
    try {
      const result = await toggleBookmarkAction({ studyId: study.id });
      if (!result.ok) {
        setBookmarked(previous);
        setErrorMsg(result.message);
        return;
      }
      setBookmarked(result.bookmarked);
    } catch {
      setBookmarked(previous);
      setErrorMsg("Could not update bookmark right now.");
    } finally {
      setBusy(false);
    }
  }

  const buttonClasses =
    variant === "detail"
      ? cn(
          "inline-flex items-center gap-2 rounded-sm border-2 border-border px-4 py-2 font-display text-sm font-bold shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer disabled:opacity-60",
          bookmarked
            ? "bg-badge-trained text-accent-ink"
            : "bg-surface text-ink hover:bg-canvas",
          className
        )
      : cn(
          "inline-flex items-center gap-1.5 border px-2.5 py-1.5 font-pixel text-[10px] uppercase tracking-wider transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] cursor-pointer disabled:opacity-60",
          bookmarked
            ? "border-accent-ink bg-badge-trained text-accent-ink shadow-control"
            : "border-divider bg-surface text-ink hover:border-border hover:bg-accent hover:text-accent-ink",
          className
        );

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        aria-pressed={bookmarked}
        aria-label={bookmarked ? `Remove ${study.title} from Saved Library` : `Save ${study.title} to Saved Library`}
        disabled={busy}
        onClick={() => void handleToggle()}
        className={buttonClasses}
      >
        {bookmarked ? (
          <BookmarkFilled className={variant === "detail" ? "h-4 w-4" : "h-3.5 w-3.5"} />
        ) : (
          <Bookmark className={variant === "detail" ? "h-4 w-4" : "h-3.5 w-3.5"} />
        )}
        <span>{bookmarked ? "SAVED" : "SAVE"}</span>
      </button>

      {guestHint && !profile && (
        <span className="font-mono text-[11px] text-muted">
          Saved in this browser.{" "}
          <Link href="/profile" className="font-semibold text-accent underline">
            Sign in to sync
          </Link>
        </span>
      )}

      {errorMsg && (
        <span role="alert" className="font-mono text-[11px] text-muted">
          {errorMsg}
        </span>
      )}
    </div>
  );
}
