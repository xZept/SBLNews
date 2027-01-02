"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink } from "@/components/ui/pixel-icons";
import { BookmarkButton } from "@/components/bookmarks/bookmark-button";
import { ConsensusMeter } from "@/components/guidelines/consensus-meter";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UpvoteButton } from "@/components/feed/upvote-button";
import { StudyShareMenu } from "@/components/social/study-share-menu";
import { VideoEmbedPlayer } from "@/components/study/video-embed-player";
import {
  buildYouTubeTimestampUrl,
  formatTimestampLabel,
  sanitizeTimestampSeconds,
} from "@/lib/ai-search/timestamps";
import { APP_COPY, buildGymFloorBullets } from "@/lib/copy";
import { toSafeYouTubeChannelUrl } from "@/lib/creators/links";
import type { GuidelineConsensusSummary } from "@/lib/queries/consensus";
import type { CreatorVideoDetail } from "@/lib/queries/projections";
import {
  formatGuidelineHub,
  getCreatorVideoBadges,
  getHubBadgeVariant,
  resolveGuidelineLabel,
} from "@/lib/queries/study-badges";

interface MetadataBreakdownProps {
  study: CreatorVideoDetail;
  initialVoted: boolean;
  initialBookmarked?: boolean;
  initialStartSeconds?: number | null;
  guidelineNameBySlug?: Readonly<Record<string, string>>;
  primaryConsensus?: GuidelineConsensusSummary | null;
  primaryConsensusTopic?: string;
  creatorHref?: string | null;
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
  return `${mins} min`;
}

function toSafeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe fallback
  }
  return "#";
}

export function MetadataBreakdown({
  study,
  initialVoted,
  initialBookmarked = false,
  initialStartSeconds = null,
  guidelineNameBySlug,
  primaryConsensus,
  primaryConsensusTopic,
  creatorHref = null,
}: MetadataBreakdownProps) {
  const { mode, isNerdMode } = useDisplayMode();
  const [activeStartSeconds, setActiveStartSeconds] = React.useState<
    number | null
  >(() => sanitizeTimestampSeconds(initialStartSeconds, study.duration_seconds));
  const [autoplayOnSeek, setAutoplayOnSeek] = React.useState(false);
  const playerRef = React.useRef<HTMLDivElement>(null);

  function handleJumpToTimestamp(seconds: number) {
    const safeSec = sanitizeTimestampSeconds(seconds, study.duration_seconds);
    if (safeSec === null) return;
    setActiveStartSeconds(safeSec);
    setAutoplayOnSeek(true);
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const hubVariant = getHubBadgeVariant(study.primary_hub);
  const evidenceBadges = getCreatorVideoBadges(study, mode);
  const durationLabel = formatDurationMinutes(study.duration_seconds);
  const safeChannelUrl = toSafeYouTubeChannelUrl(study.channel_url);
  const safePrimaryUrl = toSafeHttpUrl(study.primary_url);
  const gymFloorBullets = buildGymFloorBullets(
    study.summary_takeaway,
    study.extracted_claims,
    3
  );

  return (
    <Card variant="dialog" className="p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-2">
        <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
          {isNerdMode
            ? APP_COPY.videoBreakdownNerdEyebrow
            : APP_COPY.videoBreakdownEyebrow}
        </span>
        <span className="font-mono text-[11px] text-muted">
          {isNerdMode ? "Nerd Mode" : "Gym-Floor Mode"}
        </span>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
            {creatorHref ? (
              <Link
                href={creatorHref}
                className="font-semibold text-ink hover:text-accent hover:underline"
              >
                {study.creator_name}
              </Link>
            ) : (
              <span className="font-semibold text-ink">
                {study.creator_name}
              </span>
            )}
            {safeChannelUrl && (
              <a
                href={safeChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-sm border border-divider bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted hover:border-border hover:text-accent hover:underline"
              >
                YouTube Channel &#8599;
              </a>
            )}
            <span aria-hidden="true">•</span>
            <span>{study.publication_year}</span>
            <span aria-hidden="true">•</span>
            <span>Published {formatPublishedDate(study.published_at)}</span>
            {durationLabel && (
              <>
                <span aria-hidden="true">•</span>
                <span>{durationLabel}</span>
              </>
            )}
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">
            {study.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant={hubVariant}>
              {formatGuidelineHub(study.primary_hub, !isNerdMode)}
            </Badge>
            {evidenceBadges.map((badge) => (
              <Badge key={badge.key} variant={badge.variant}>
                {badge.label}
              </Badge>
            ))}
            {study.matched_guideline_slugs.map((slug) => (
              <Badge key={slug} variant="default">
                {resolveGuidelineLabel(slug, guidelineNameBySlug)}
              </Badge>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 self-start">
          <UpvoteButton
            studyId={study.id}
            initialCount={study.upvote_count}
            initialVoted={initialVoted}
          />
        </div>
      </div>

      {/* Official YouTube Privacy-Enhanced Embed Player */}
      <div ref={playerRef} className="mt-5">
        <VideoEmbedPlayer
          youtubeVideoId={study.youtube_video_id}
          title={study.title}
          creatorName={study.creator_name}
          channelUrl={study.channel_url}
          primaryUrl={study.primary_url}
          startSeconds={activeStartSeconds}
          autoplayOnSeek={autoplayOnSeek}
        />
      </div>

      {/* Primary Key Takeaways Section */}
      <section aria-label="Key Takeaways" className="mt-5">
        <h2 className="font-pixel text-xs font-bold uppercase tracking-wider text-accent">
          {APP_COPY.keyTakeawaysHeading}
        </h2>
        <p className="mt-2 max-w-[70ch] text-base leading-relaxed text-ink">
          {study.summary_takeaway}
        </p>

        {!isNerdMode && gymFloorBullets.length > 0 && (
          <div className="mt-4 rounded-sm border border-divider bg-canvas p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wide text-muted">
              {APP_COPY.gymFloorActionHeading}
            </h3>
            <ul className="mt-2.5 max-w-[70ch] list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink">
              {gymFloorBullets.map((bullet, idx) => {
                const matchedClaim = study.extracted_claims?.[idx];
                const claimSec = sanitizeTimestampSeconds(
                  matchedClaim?.start_seconds,
                  study.duration_seconds
                );
                return (
                  <li key={idx}>
                    <span>{bullet}</span>
                    {claimSec !== null && (
                      <button
                        type="button"
                        onClick={() => handleJumpToTimestamp(claimSec)}
                        className="ml-2 inline-flex items-center rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-accent hover:bg-accent hover:text-accent-ink cursor-pointer"
                      >
                        &#9654; {formatTimestampLabel(claimSec)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Creator Consensus Widget for Primary Matched Playbook Variable */}
      {study.matched_guideline_slugs.length > 0 && (
        <section aria-label="Creator Consensus" className="mt-5">
          <ConsensusMeter
            consensus={primaryConsensus}
            topicLabel={
              primaryConsensusTopic ??
              resolveGuidelineLabel(
                study.matched_guideline_slugs[0],
                guidelineNameBySlug
              )
            }
            maxQuotes={2}
          />
        </section>
      )}

      {/* Full Structured Claims (Nerd Mode) */}
      {isNerdMode &&
        study.extracted_claims &&
        study.extracted_claims.length > 0 && (
          <section
            aria-label="Detailed training claims"
            className="mt-6 border-t border-divider pt-5"
          >
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted">
              Detailed Claims &amp; Context
            </h2>
            <ul className="mt-3 space-y-3">
              {study.extracted_claims.map((item, idx) => {
                const claimSec = sanitizeTimestampSeconds(
                  item.start_seconds,
                  study.duration_seconds
                );
                return (
                  <li
                    key={`${item.variable_slug}-${idx}`}
                    className="rounded-sm border border-divider bg-canvas p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.variable_slug && (
                          <Badge variant="default">
                            {resolveGuidelineLabel(
                              item.variable_slug,
                              guidelineNameBySlug
                            )}
                          </Badge>
                        )}
                      </div>
                      {claimSec !== null && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleJumpToTimestamp(claimSec)}
                            className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-border bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-ink shadow-control transition-transform duration-75 hover:bg-accent hover:text-accent-ink active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
                          >
                            <span>&#9654; {formatTimestampLabel(claimSec)}</span>
                          </button>
                          <a
                            href={buildYouTubeTimestampUrl(
                              study.primary_url,
                              claimSec,
                              study.duration_seconds
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open YouTube at ${formatTimestampLabel(claimSec)}`}
                            className="inline-flex items-center rounded-sm border border-divider bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted hover:text-accent"
                          >
                            YT &#8599;
                          </a>
                        </div>
                      )}
                    </div>
                    <p className="mt-2 max-w-[70ch] text-sm font-medium leading-relaxed text-ink">
                      {item.claim}
                    </p>
                    {item.evidence_context && (
                      <p className="mt-1.5 max-w-[70ch] font-mono text-xs text-muted">
                        Context: {item.evidence_context}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

      {/* Optional Peer-Reviewed Research Anchors (Nerd Mode) */}
      {isNerdMode &&
        study.research_anchors &&
        study.research_anchors.length > 0 && (
          <section
            aria-label="Research anchors"
            className="mt-6 border-t border-divider pt-5"
          >
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted">
              Research Anchors (DOI / PubMed)
            </h2>
            <ul className="mt-3 space-y-2.5">
              {study.research_anchors.map((anchor, idx) => {
                const safeAnchorUrl = toSafeHttpUrl(anchor.url);
                return (
                  <li
                    key={`${anchor.url}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-divider bg-canvas px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <a
                        href={safeAnchorUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-sans text-sm font-semibold text-ink hover:text-accent hover:underline"
                      >
                        <span>{anchor.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                      {(anchor.doi || anchor.pubmed_id) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                          {anchor.doi && <span>DOI: {anchor.doi}</span>}
                          {anchor.pubmed_id && (
                            <span>PMID: {anchor.pubmed_id}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

      {/* Methodological Limitations (Nerd Mode) */}
      {isNerdMode && study.limitations && study.limitations.length > 0 && (
        <div className="mt-5 rounded-sm border-2 border-accent-ink bg-badge-abstract p-4 text-accent-ink">
          <h2 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-accent-ink">
            Methodological Limitations
          </h2>
          <ul className="mt-2 max-w-[70ch] list-disc space-y-1.5 pl-5 text-sm text-accent-ink">
            {study.limitations.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Primary Source & Bookmark Actions */}
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-divider pt-4">
        <a
          href={safePrimaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-sm border-2 border-border bg-accent px-4 py-2 font-display text-sm font-bold text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
        >
          <ExternalLink className="h-4 w-4" />
          <span>Watch on YouTube</span>
        </a>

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
          variant="detail"
        />

        <StudyShareMenu study={study} variant="detail" />
      </div>
    </Card>
  );
}
