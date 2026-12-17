import * as React from "react";
import { ExternalLink } from "@/components/ui/pixel-icons";
import { cn } from "@/lib/utils";

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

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

export interface VideoEmbedPlayerProps {
  youtubeVideoId: string;
  title: string;
  creatorName: string;
  channelUrl: string;
  primaryUrl: string;
  className?: string;
}

/**
 * Accessible, responsive 16:9 YouTube privacy-enhanced embed player with
 * Neo-Brutalist Sky Blue frame and direct creator/video attribution footer.
 */
export function VideoEmbedPlayer({
  youtubeVideoId,
  title,
  creatorName,
  channelUrl,
  primaryUrl,
  className,
}: VideoEmbedPlayerProps) {
  const isValidVideoId = YOUTUBE_ID_PATTERN.test(youtubeVideoId);
  const safeChannelUrl = toSafeHttpUrl(channelUrl);
  const safePrimaryUrl = toSafeHttpUrl(primaryUrl);

  return (
    <section
      aria-label={`Video player: ${title}`}
      className={cn(
        "border-2 border-border bg-surface shadow-card",
        className
      )}
    >
      <div className="relative aspect-video w-full bg-canvas">
        {isValidVideoId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?rel=0`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center font-mono text-xs text-muted">
            Video embed unavailable for this record.
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-border bg-surface px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-xs">
          <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
            CREATOR
          </span>
          <a
            href={safeChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 truncate font-semibold text-ink underline decoration-border underline-offset-4 hover:text-accent"
          >
            <span className="truncate">{creatorName}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>

        <a
          href={safePrimaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 border-2 border-accent-ink bg-accent px-3 py-1.5 font-mono text-xs font-bold text-accent-ink shadow-control transition-transform duration-75 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
        >
          <span>Watch on YouTube</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
      </div>
    </section>
  );
}
