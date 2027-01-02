"use client";

import Link from "next/link";
import { ExternalLink, MessageSquare } from "@/components/ui/pixel-icons";
import { BookmarkButton } from "@/components/bookmarks/bookmark-button";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import { Badge } from "@/components/ui/badge";
import { PixelEmblemTile } from "@/components/ui/pixel-emblem-tile";
import { UpvoteButton } from "@/components/feed/upvote-button";
import { StudyShareMenu } from "@/components/social/study-share-menu";
import { buildGymFloorBullets } from "@/lib/copy";
import { buildCreatorHref } from "@/lib/creators/links";
import type { CreatorVideoSummary } from "@/lib/queries/projections";
import {
  formatGuidelineHub,
  getCreatorVideoBadges,
  getHubBadgeVariant,
  getStudyEmblemConfig,
  resolveGuidelineLabel,
} from "@/lib/queries/study-badges";

interface StudyCardProps {
  study: CreatorVideoSummary;
  initialVoted?: boolean;
  initialBookmarked?: boolean;
  guidelineNameBySlug?: Readonly<Record<string, string>>;
  creatorSlugByChannelId?: Readonly<Record<string, string>>;
}

function formatPublishedDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return trimmed;
}

function formatDurationMinutes(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins}m`;
}

export function StudyCard({
  study,
  initialVoted = false,
  initialBookmarked = false,
  guidelineNameBySlug,
  creatorSlugByChannelId,
}: StudyCardProps) {
  const { mode, isNerdMode } = useDisplayMode();
  const emblem = getStudyEmblemConfig(study);
  const evidenceBadges = getCreatorVideoBadges(study, mode);
  const hubVariant = getHubBadgeVariant(study.primary_hub);
  const durationLabel = formatDurationMinutes(study.duration_seconds);
  const creatorHref = buildCreatorHref(
    study.channel_id,
    creatorSlugByChannelId
  );
  const visibleSlugs = isNerdMode
    ? study.matched_guideline_slugs
    : study.matched_guideline_slugs.slice(0, 3);
  const gymBullets = buildGymFloorBullets(study.summary_takeaway, undefined, 2);

  return (
    <article className="max-w-4xl border-b border-divider py-6 px-2 sm:px-3 transition-colors hover:bg-surface/60">
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="flex shrink-0 flex-col items-center gap-2 pt-0.5">
          <PixelEmblemTile
            size="feed"
            bgClassName={emblem.bgClassName}
            icon={emblem.icon}
          />
          <UpvoteButton
            studyId={study.id}
            initialCount={study.upvote_count}
            initialVoted={initialVoted}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
            {creatorHref ? (
              <Link
                href={creatorHref}
                className="font-semibold text-ink transition-colors hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
              >
                {study.creator_name}
              </Link>
            ) : (
              <span className="font-semibold text-ink">
                {study.creator_name}
              </span>
            )}
            <span aria-hidden="true">•</span>
            <span>{formatPublishedDate(study.published_at)}</span>
            {durationLabel && (
              <>
                <span aria-hidden="true">•</span>
                <span className="border border-divider bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                  {durationLabel}
                </span>
              </>
            )}
          </div>

          <h2 className="mt-1.5 font-display text-lg font-bold leading-snug text-ink sm:text-xl">
            <Link
              href={`/study/${study.id}`}
              className="hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
            >
              {study.title}
            </Link>
          </h2>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge variant={hubVariant}>
              {formatGuidelineHub(study.primary_hub, !isNerdMode)}
            </Badge>
            {isNerdMode
              ? evidenceBadges.map((badge) => (
                  <Badge key={badge.key} variant={badge.variant}>
                    {badge.label}
                  </Badge>
                ))
              : study.is_trained_population && (
                  <Badge variant="trained">Intermediate+</Badge>
                )}
            {visibleSlugs.map((slug) => (
              <Badge key={slug} variant="default">
                {resolveGuidelineLabel(slug, guidelineNameBySlug)}
              </Badge>
            ))}
          </div>

          {!isNerdMode && gymBullets.length > 1 ? (
            <ul className="mt-3 max-w-[68ch] list-disc space-y-1 pl-4 font-sans text-[15px] leading-relaxed text-body">
              {gymBullets.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 max-w-[68ch] font-sans text-[15px] leading-relaxed text-body">
              {study.summary_takeaway}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <BookmarkButton
              study={{
                id: study.id,
                youtube_video_id: study.youtube_video_id,
                title: study.title,
                creator_name: study.creator_name,
                publication_year: study.publication_year,
                published_at: study.published_at,
                primary_hub: study.primary_hub,
              }}
              initialBookmarked={initialBookmarked}
              variant="card"
            />

            <Link
              href={`/study/${study.id}#discussion`}
              className="inline-flex items-center gap-1.5 border border-divider bg-surface px-2.5 py-1.5 font-pixel text-[10px] uppercase tracking-wider text-ink transition-colors hover:border-border hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>DISCUSSION ({study.comment_count})</span>
            </Link>

            <a
              href={study.primary_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-divider bg-surface px-2.5 py-1.5 font-pixel text-[10px] uppercase tracking-wider text-ink transition-colors hover:border-border hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>YOUTUBE ↗</span>
            </a>

            <StudyShareMenu study={study} variant="card" />
          </div>
        </div>
      </div>
    </article>
  );
}
