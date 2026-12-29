"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, BookmarkFilled, Trash2 } from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GUEST_BOOKMARKS_EVENT,
  type GuestBookmarkEntry,
  readGuestBookmarks,
  removeGuestBookmark,
} from "@/lib/guest-bookmarks";
import {
  formatGuidelineHub,
  getHubBadgeVariant,
} from "@/lib/queries/study-badges";

export function GuestSavedLibrary() {
  const [entries, setEntries] = React.useState<GuestBookmarkEntry[]>([]);

  React.useEffect(() => {
    const sync = () => setEntries(readGuestBookmarks());
    sync();
    window.addEventListener(GUEST_BOOKMARKS_EVENT, sync);
    return () => window.removeEventListener(GUEST_BOOKMARKS_EVENT, sync);
  }, []);

  if (entries.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Browser-saved videos"
      className="mx-auto mt-6 max-w-2xl space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-divider pb-2">
        <div className="flex items-center gap-2">
          <BookmarkFilled className="h-4 w-4 text-accent" />
          <h2 className="font-pixel text-xs font-bold uppercase tracking-wider text-ink">
            SAVED ON THIS DEVICE ({entries.length})
          </h2>
        </div>
        <span className="font-mono text-[11px] text-muted">
          Sign in above to sync across devices
        </span>
      </div>

      <div className="rounded-sm border border-divider bg-surface">
        {entries.map((entry) => (
          <article
            key={entry.study_id}
            className="flex items-start justify-between gap-3 border-b border-divider px-4 py-3.5 last:border-b-0"
          >
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs text-muted">
                {entry.study.creator_name} &bull; {entry.study.publication_year}
              </p>
              <h3 className="mt-0.5 font-display text-sm font-bold text-ink">
                <Link
                  href={`/study/${entry.study_id}`}
                  className="inline-flex items-baseline gap-1 hover:text-accent hover:underline"
                >
                  <span>{entry.study.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 translate-y-0.5" />
                </Link>
              </h3>
              <div className="mt-2">
                <Badge variant={getHubBadgeVariant(entry.study.primary_hub)}>
                  {formatGuidelineHub(entry.study.primary_hub, true)}
                </Badge>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Remove ${entry.study.title} from saved`}
              onClick={() => setEntries(removeGuestBookmark(entry.study_id))}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove</span>
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}
