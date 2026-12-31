"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, BookmarkFilled, Eye, MessageSquare, ThumbsUp, Trash2 } from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  loadMoreBookmarksAction,
  removeBookmarkAction,
} from "@/lib/actions/bookmarks";
import {
  clearRecentStudyViewsAction,
  loadMoreCommentHistoryAction,
  loadMorePublicUpvotesAction,
  loadMoreUpvotedStudiesAction,
} from "@/lib/actions/profile";
import type {
  ActivityVisibilityType,
  CursorPage,
  ProfileBookmarkStudyItem,
  ProfileCommentHistoryItem,
  ProfileRecentViewItem,
  ProfileUpvotedStudyItem,
  ProfileVideoCardSummary,
} from "@/lib/queries/projections";
import type { CommentHistoryPageCursor } from "@/lib/queries/profile";
import {
  formatGuidelineHub,
  getHubBadgeVariant,
} from "@/lib/queries/study-badges";
import type { BookmarksCursor } from "@/lib/validations/bookmarks";
import type { UpvotedStudiesCursor } from "@/lib/validations/profile";

interface ProfileActivityListsProps {
  userId: string;
  mode?: "private" | "public";
  initialBookmarks?: CursorPage<ProfileBookmarkStudyItem, BookmarksCursor>;
  initialComments: CursorPage<
    ProfileCommentHistoryItem,
    CommentHistoryPageCursor
  >;
  initialUpvotes?: CursorPage<ProfileUpvotedStudyItem, UpvotedStudiesCursor>;
  initialRecentViews?: ProfileRecentViewItem[];
  canViewUpvotes?: boolean;
  canViewRecentViews?: boolean;
  viewedStudiesVisibility?: ActivityVisibilityType;
}

function formatActivityDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StudyActivityCard({
  studyId,
  timestampLabel,
  timestampIso,
  study,
}: {
  studyId: string;
  timestampLabel: string;
  timestampIso: string;
  study: Pick<
    ProfileVideoCardSummary,
    "title" | "creator_name" | "publication_year" | "primary_hub"
  >;
}) {
  return (
    <article className="border-b border-divider bg-surface px-4 py-4 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
        <span>
          {study.creator_name} &bull; {study.publication_year}
        </span>
        <time dateTime={timestampIso}>
          {timestampLabel} {formatActivityDate(timestampIso)}
        </time>
      </div>
      <h3 className="mt-1 font-display text-base font-bold leading-snug text-ink">
        <Link
          href={`/study/${studyId}`}
          className="inline-flex items-baseline gap-1 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
        >
          <span>{study.title}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 translate-y-0.5" />
        </Link>
      </h3>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge variant={getHubBadgeVariant(study.primary_hub)}>
          {formatGuidelineHub(study.primary_hub, true)}
        </Badge>
      </div>
    </article>
  );
}

export function ProfileActivityLists({
  userId,
  mode = "private",
  initialBookmarks,
  initialComments,
  initialUpvotes,
  initialRecentViews = [],
  canViewUpvotes = false,
  canViewRecentViews = false,
  viewedStudiesVisibility = "private",
}: ProfileActivityListsProps) {
  const [bookmarks, setBookmarks] = React.useState(
    initialBookmarks?.items ?? []
  );
  const [bookmarksCursor, setBookmarksCursor] = React.useState(
    initialBookmarks?.nextCursor ?? null
  );
  const [bookmarksHasMore, setBookmarksHasMore] = React.useState(
    initialBookmarks?.hasMore ?? false
  );
  const [loadingBookmarks, setLoadingBookmarks] = React.useState(false);
  const [removingBookmarkId, setRemovingBookmarkId] = React.useState<
    string | null
  >(null);
  const [bookmarksError, setBookmarksError] = React.useState<string | null>(
    null
  );
  const [comments, setComments] = React.useState(initialComments.items);
  const [commentsCursor, setCommentsCursor] = React.useState(
    initialComments.nextCursor
  );
  const [commentsHasMore, setCommentsHasMore] = React.useState(
    initialComments.hasMore
  );
  const [loadingComments, setLoadingComments] = React.useState(false);
  const [commentsError, setCommentsError] = React.useState<string | null>(null);

  const [upvotes, setUpvotes] = React.useState(initialUpvotes?.items ?? []);
  const [upvotesCursor, setUpvotesCursor] = React.useState(
    initialUpvotes?.nextCursor ?? null
  );
  const [upvotesHasMore, setUpvotesHasMore] = React.useState(
    initialUpvotes?.hasMore ?? false
  );
  const [loadingUpvotes, setLoadingUpvotes] = React.useState(false);
  const [upvotesError, setUpvotesError] = React.useState<string | null>(null);

  const [recentViews, setRecentViews] =
    React.useState<ProfileRecentViewItem[]>(initialRecentViews);
  const [clearingHistory, setClearingHistory] = React.useState(false);
  const [recentViewsError, setRecentViewsError] = React.useState<string | null>(
    null
  );

  async function handleLoadMoreComments() {
    if (!commentsCursor || loadingComments) return;
    setLoadingComments(true);
    setCommentsError(null);

    try {
      const result = await loadMoreCommentHistoryAction({
        userId,
        cursorCreatedAt: commentsCursor.cursorCreatedAt,
        cursorCommentId: commentsCursor.cursorCommentId,
      });
      if (!result.ok) {
        setCommentsError(result.message);
        return;
      }

      setComments((prev) => [...prev, ...result.page.items]);
      setCommentsCursor(result.page.nextCursor);
      setCommentsHasMore(result.page.hasMore);
    } catch {
      setCommentsError("Failed to load more comments.");
    } finally {
      setLoadingComments(false);
    }
  }

  async function handleLoadMoreUpvotes() {
    if (!upvotesCursor || loadingUpvotes) return;
    setLoadingUpvotes(true);
    setUpvotesError(null);

    try {
      const result =
        mode === "public"
          ? await loadMorePublicUpvotesAction({
              userId,
              cursorVotedAt: upvotesCursor.cursorVotedAt,
              cursorStudyId: upvotesCursor.cursorStudyId,
            })
          : await loadMoreUpvotedStudiesAction(upvotesCursor);
      if (!result.ok) {
        setUpvotesError(result.message);
        return;
      }

      setUpvotes((prev) => [...prev, ...result.page.items]);
      setUpvotesCursor(result.page.nextCursor);
      setUpvotesHasMore(result.page.hasMore);
    } catch {
      setUpvotesError("Failed to load more upvoted studies.");
    } finally {
      setLoadingUpvotes(false);
    }
  }

  async function handleLoadMoreBookmarks() {
    if (!bookmarksCursor || loadingBookmarks) return;
    setLoadingBookmarks(true);
    setBookmarksError(null);
    try {
      const result = await loadMoreBookmarksAction(bookmarksCursor);
      if (!result.ok) {
        setBookmarksError(result.message);
        return;
      }
      setBookmarks((prev) => [...prev, ...result.page.items]);
      setBookmarksCursor(result.page.nextCursor);
      setBookmarksHasMore(result.page.hasMore);
    } catch {
      setBookmarksError("Failed to load more saved videos.");
    } finally {
      setLoadingBookmarks(false);
    }
  }

  async function handleRemoveBookmark(studyId: string) {
    if (removingBookmarkId) return;
    setRemovingBookmarkId(studyId);
    setBookmarksError(null);
    try {
      const result = await removeBookmarkAction({ studyId });
      if (!result.ok) {
        setBookmarksError(result.message);
        return;
      }
      setBookmarks((prev) => prev.filter((item) => item.study_id !== studyId));
    } catch {
      setBookmarksError("Failed to remove bookmark.");
    } finally {
      setRemovingBookmarkId(null);
    }
  }

  async function handleClearHistory() {
    if (clearingHistory) return;
    setClearingHistory(true);
    setRecentViewsError(null);

    try {
      const result = await clearRecentStudyViewsAction();
      if (!result.ok) {
        setRecentViewsError(result.message);
        return;
      }
      setRecentViews([]);
    } catch {
      setRecentViewsError("Failed to clear recently viewed studies.");
    } finally {
      setClearingHistory(false);
    }
  }

  const commentListContent = (
    <div className="space-y-3">
      {comments.length === 0 ? (
        <div className="rounded-sm border border-divider bg-surface p-6 text-center">
          <p className="font-display text-base font-bold text-ink">
            No comments yet
          </p>
          <p className="mt-1 text-sm text-muted">
            {mode === "private"
              ? "Your study discussion comments will appear here once you join a thread."
              : "This community member has not posted any public comments yet."}
          </p>
        </div>
      ) : (
        <div className="rounded-sm border border-divider bg-surface">
          {comments.map((item) => (
            <article
              key={item.id}
              className="border-b border-divider px-4 py-4 last:border-b-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
                <span>
                  {item.study.creator_name} &bull; {item.study.publication_year}
                </span>
                <time dateTime={item.created_at}>
                  {formatActivityDate(item.created_at)}
                </time>
              </div>
              <h3 className="mt-1 font-display text-base font-bold leading-snug text-ink">
                <Link
                  href={`/study/${item.study_id}#discussion`}
                  className="inline-flex items-baseline gap-1 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                >
                  <span>{item.study.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 translate-y-0.5" />
                </Link>
              </h3>
              <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-ink">
                {item.body_excerpt}
              </p>
            </article>
          ))}
        </div>
      )}

      {commentsError && (
        <p
          role="alert"
          className="rounded-md border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {commentsError}
        </p>
      )}

      {commentsHasMore && (
        <div className="pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loadingComments}
            onClick={() => void handleLoadMoreComments()}
          >
            {loadingComments ? "Loading..." : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );

  const upvotesListContent = (
    <div className="space-y-3">
      {upvotes.length === 0 ? (
        <div className="rounded-sm border border-divider bg-surface p-6 text-center">
          <p className="font-display text-base font-bold text-ink">
            No upvoted studies yet
          </p>
          <p className="mt-1 text-sm text-muted">
            {mode === "private"
              ? "Upvote studies in the research feed to bookmark them here."
              : "This community member has not upvoted any studies yet."}
          </p>
          {mode === "private" && (
            <div className="mt-4">
              <Button asChild variant="primary" size="sm">
                <Link href="/feed">Browse Research Feed</Link>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-sm border border-divider bg-surface">
          {upvotes.map((item) => (
            <StudyActivityCard
              key={item.study_id}
              studyId={item.study_id}
              timestampLabel="Upvoted"
              timestampIso={item.voted_at}
              study={item.study}
            />
          ))}
        </div>
      )}

      {upvotesError && (
        <p
          role="alert"
          className="rounded-md border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {upvotesError}
        </p>
      )}

      {upvotesHasMore && (
        <div className="pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loadingUpvotes}
            onClick={() => void handleLoadMoreUpvotes()}
          >
            {loadingUpvotes ? "Loading..." : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );

  const recentViewsContent = (
    <div className="space-y-3">
      {mode === "private" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs text-muted">
            {recentViews.length} / 20 saved{" "}
            {viewedStudiesVisibility === "private"
              ? "(tracking paused — visibility is Private)"
              : `(visible to ${viewedStudiesVisibility === "friends" ? "Friends Only" : "Public"})`}
          </p>
          {recentViews.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={clearingHistory}
              onClick={() => void handleClearHistory()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{clearingHistory ? "Clearing..." : "Clear History"}</span>
            </Button>
          )}
        </div>
      )}

      {recentViewsError && (
        <p
          role="alert"
          className="rounded-md border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {recentViewsError}
        </p>
      )}

      {recentViews.length === 0 ? (
        <div className="rounded-sm border border-divider bg-surface p-6 text-center">
          <p className="font-display text-base font-bold text-ink">
            No recently viewed studies yet
          </p>
          <p className="mt-1 text-sm text-muted">
            {mode === "private"
              ? "Study views are only recorded when Recently Viewed Studies visibility is set to Friends Only or Public."
              : "This community member has no recently viewed studies recorded."}
          </p>
        </div>
      ) : (
        <div className="rounded-sm border border-divider bg-surface">
          {recentViews.map((item) => (
            <StudyActivityCard
              key={item.study_id}
              studyId={item.study_id}
              timestampLabel="Viewed"
              timestampIso={item.viewed_at}
              study={item.study}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (mode === "public") {
    const showTabs = canViewUpvotes || canViewRecentViews;
    if (!showTabs) {
      return (
        <section aria-label="Public comment history" className="space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-ink" />
            <h2 className="font-display text-lg font-bold text-ink">
              Comment History
            </h2>
          </div>
          {commentListContent}
        </section>
      );
    }

    return (
      <section aria-label="Public activity" className="space-y-4">
        <Tabs defaultValue="comments">
          <TabsList className="flex-wrap">
            <TabsTrigger value="comments" className="gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Comment History</span>
            </TabsTrigger>
            {canViewUpvotes && (
              <TabsTrigger value="upvotes" className="gap-1.5">
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>Upvoted Studies</span>
              </TabsTrigger>
            )}
            {canViewRecentViews && (
              <TabsTrigger value="recent" className="gap-1.5">
                <Eye className="h-3.5 w-3.5" />
                <span>Recently Viewed</span>
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="comments">{commentListContent}</TabsContent>
          {canViewUpvotes && (
            <TabsContent value="upvotes">{upvotesListContent}</TabsContent>
          )}
          {canViewRecentViews && (
            <TabsContent value="recent">{recentViewsContent}</TabsContent>
          )}
        </Tabs>
      </section>
    );
  }

  const bookmarksListContent = (
    <div className="space-y-3">
      {bookmarks.length === 0 ? (
        <div className="rounded-sm border border-divider bg-surface p-6 text-center">
          <p className="font-display text-base font-bold text-ink">
            No saved videos yet
          </p>
          <p className="mt-1 text-sm text-muted">
            Click Save on any Video Breakdown in the feed to build your personal
            gym-floor library.
          </p>
          <div className="mt-4">
            <Button asChild variant="primary" size="sm">
              <Link href="/feed">Browse Feed</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-sm border border-divider bg-surface">
          {bookmarks.map((item) => (
            <div
              key={item.study_id}
              className="flex items-start justify-between gap-3 border-b border-divider last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <StudyActivityCard
                  studyId={item.study_id}
                  timestampLabel="Saved"
                  timestampIso={item.bookmarked_at}
                  study={item.study}
                />
              </div>
              <div className="shrink-0 pr-4 pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={removingBookmarkId === item.study_id}
                  aria-label={`Remove ${item.study.title} from Saved Library`}
                  onClick={() => void handleRemoveBookmark(item.study_id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {bookmarksError && (
        <p
          role="alert"
          className="rounded-md border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {bookmarksError}
        </p>
      )}

      {bookmarksHasMore && (
        <div className="pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loadingBookmarks}
            onClick={() => void handleLoadMoreBookmarks()}
          >
            {loadingBookmarks ? "Loading..." : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <section aria-label="Personal activity" className="space-y-4">
      <Tabs defaultValue="saved">
        <TabsList className="flex-wrap">
          <TabsTrigger value="saved" className="gap-1.5">
            <BookmarkFilled className="h-3.5 w-3.5" />
            <span>Saved Library</span>
          </TabsTrigger>
          <TabsTrigger value="upvotes" className="gap-1.5">
            <ThumbsUp className="h-3.5 w-3.5" />
            <span>Upvoted Videos</span>
          </TabsTrigger>
          <TabsTrigger value="recent" className="gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            <span>Recently Viewed</span>
          </TabsTrigger>
          <TabsTrigger value="comments" className="gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Comment History</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="saved">{bookmarksListContent}</TabsContent>
        <TabsContent value="upvotes">{upvotesListContent}</TabsContent>
        <TabsContent value="recent">{recentViewsContent}</TabsContent>
        <TabsContent value="comments">{commentListContent}</TabsContent>
      </Tabs>
    </section>
  );
}
