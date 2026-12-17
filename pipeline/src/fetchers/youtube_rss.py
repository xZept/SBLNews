from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import logging
import re
import time
from typing import Callable, Literal
from urllib.parse import parse_qs, urlparse

import feedparser
import httpx

from src.models import RawCreatorVideoRecord

logger = logging.getLogger(__name__)

YOUTUBE_USER_AGENT = "SBLNews-Ingestion/2.0 (+https://github.com/sblnews)"
YOUTUBE_RSS_TIMEOUT_SECONDS = 10.0
RETRYABLE_STATUS_CODES = frozenset({404, 429, 500, 502, 503, 504})
BACKOFF_SCHEDULE_SECONDS: tuple[float, ...] = (1.5, 3.0, 6.0)
MAX_ATTEMPTS = 3

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_CHANNEL_ID_RE = re.compile(r"^UC[A-Za-z0-9_-]{22}$")

ChannelPollStatus = Literal["ok", "error_404", "error_5xx", "timeout"]


@dataclass(slots=True)
class ChannelFeedResult:
    channel_id: str
    videos: list[RawCreatorVideoRecord]
    status: ChannelPollStatus
    error: str | None = None
    channel_name: str | None = None


def parse_youtube_video_id(url: str) -> str | None:
    """Extract an 11-char YouTube video ID from canonical long-form URLs, rejecting /shorts/."""
    if not url or not isinstance(url, str):
        return None

    trimmed = url.strip()
    if not trimmed or "/shorts/" in trimmed.lower():
        return None

    parsed = urlparse(trimmed)
    if parsed.scheme.lower() not in ("http", "https"):
        return None

    host = parsed.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    elif host.startswith("m."):
        host = host[2:]

    path_segments = [seg for seg in parsed.path.split("/") if seg]

    if host == "youtu.be":
        if path_segments and _VIDEO_ID_RE.fullmatch(path_segments[0]):
            return path_segments[0]
        return None

    if host == "youtube.com":
        if parsed.path == "/watch":
            video_ids = parse_qs(parsed.query).get("v", [])
            if video_ids and _VIDEO_ID_RE.fullmatch(video_ids[0]):
                return video_ids[0]
            return None

        if len(path_segments) >= 2 and path_segments[0] == "live":
            if _VIDEO_ID_RE.fullmatch(path_segments[1]):
                return path_segments[1]
            return None

    return None


def derive_uulf_feed_url(channel_id: str) -> str:
    """Derive the YouTube long-form UULF Atom RSS URL from a UC... channel ID."""
    if not _CHANNEL_ID_RE.fullmatch(channel_id):
        raise ValueError(f"Invalid YouTube channel_id format: {channel_id!r}")
    return f"https://www.youtube.com/feeds/videos.xml?playlist_id=UULF{channel_id[2:]}"


def _extract_entry_link(entry: dict) -> str:
    link = (entry.get("link") or "").strip()
    if link:
        return link
    for item in entry.get("links") or []:
        if isinstance(item, dict) and item.get("href"):
            return str(item["href"]).strip()
    return ""


def _extract_feed_channel_name(parsed: feedparser.FeedParserDict) -> str | None:
    feed = getattr(parsed, "feed", None) or {}
    author_detail = feed.get("author_detail") or {}
    raw_name = (
        author_detail.get("name")
        or feed.get("author")
        or feed.get("title")
        or ""
    ).strip()
    return raw_name[:120] if raw_name else None


def _parse_uulf_entries(
    parsed: feedparser.FeedParserDict,
    channel_id: str,
    lookback_days: int,
    channel_name: str | None,
    fallback_channel_name: str | None,
) -> list[RawCreatorVideoRecord]:
    today = datetime.now(timezone.utc).date()
    cutoff = today - timedelta(days=lookback_days)
    videos: list[RawCreatorVideoRecord] = []

    for entry in getattr(parsed, "entries", []):
        link = _extract_entry_link(entry)
        if "/shorts/" in link.lower():
            continue

        raw_video_id = (entry.get("yt_videoid") or "").strip()
        video_id = (
            raw_video_id
            if _VIDEO_ID_RE.fullmatch(raw_video_id)
            else parse_youtube_video_id(link)
        )
        if not video_id:
            continue

        pub_struct = entry.get("published_parsed") or entry.get("updated_parsed")
        pub_date = (
            datetime(*pub_struct[:6], tzinfo=timezone.utc).date()
            if pub_struct
            else today
        )
        if pub_date < cutoff:
            continue

        title = (entry.get("title") or "").strip()
        if len(title) < 3:
            continue

        entry_author = (
            (entry.get("author_detail") or {}).get("name")
            or entry.get("author")
            or ""
        ).strip()
        creator_name = (
            entry_author or channel_name or fallback_channel_name or channel_id
        )[:120]

        description_text = (
            entry.get("media_description") or entry.get("summary") or ""
        ).strip()

        try:
            videos.append(
                RawCreatorVideoRecord(
                    youtube_video_id=video_id,
                    channel_id=channel_id,
                    creator_name=creator_name,
                    channel_url=f"https://www.youtube.com/channel/{channel_id}",
                    title=title[:300],
                    publication_year=pub_date.year,
                    published_at=pub_date,
                    primary_url=f"https://www.youtube.com/watch?v={video_id}",
                    video_embed_url=f"https://www.youtube-nocookie.com/embed/{video_id}",
                    description_text=description_text,
                    ingestion_source="scheduled_rss",
                )
            )
        except Exception as exc:
            logger.debug("Skipping invalid UULF entry %s: %s", video_id, exc)

    return videos


def _status_from_http_code(status_code: int) -> ChannelPollStatus:
    return "error_404" if status_code == 404 else "error_5xx"


def fetch_channel_uulf_videos(
    channel_id: str,
    *,
    lookback_days: int = 7,
    fallback_channel_name: str | None = None,
    client: httpx.Client | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    max_attempts: int = MAX_ATTEMPTS,
) -> ChannelFeedResult:
    """Poll a single curated channel's UULF Atom RSS feed with bounded retry and fault isolation."""
    try:
        feed_url = derive_uulf_feed_url(channel_id)
    except ValueError as exc:
        return ChannelFeedResult(
            channel_id=channel_id,
            videos=[],
            status="error_404",
            error=str(exc),
            channel_name=fallback_channel_name,
        )

    headers = {"User-Agent": YOUTUBE_USER_AGENT}
    owns_client = client is None
    active_client = (
        httpx.Client(timeout=YOUTUBE_RSS_TIMEOUT_SECONDS, follow_redirects=True)
        if owns_client
        else client
    )

    last_status: ChannelPollStatus = "error_5xx"
    last_error: str | None = None

    try:
        for attempt in range(max_attempts):
            try:
                resp = active_client.get(
                    feed_url,
                    headers=headers,
                    timeout=YOUTUBE_RSS_TIMEOUT_SECONDS,
                )
                if resp.status_code == 200:
                    parsed = feedparser.parse(resp.text)
                    channel_name = _extract_feed_channel_name(parsed)
                    videos = _parse_uulf_entries(
                        parsed=parsed,
                        channel_id=channel_id,
                        lookback_days=lookback_days,
                        channel_name=channel_name,
                        fallback_channel_name=fallback_channel_name,
                    )
                    return ChannelFeedResult(
                        channel_id=channel_id,
                        videos=videos,
                        status="ok",
                        error=None,
                        channel_name=channel_name or fallback_channel_name,
                    )

                last_status = _status_from_http_code(resp.status_code)
                last_error = f"HTTP {resp.status_code} for {feed_url}"
                if resp.status_code not in RETRYABLE_STATUS_CODES:
                    break
            except httpx.TimeoutException as exc:
                last_status = "timeout"
                last_error = f"Timeout polling {feed_url}: {exc}"
            except httpx.RequestError as exc:
                last_status = "error_5xx"
                last_error = f"Request error polling {feed_url}: {exc}"

            if attempt < max_attempts - 1:
                delay = BACKOFF_SCHEDULE_SECONDS[
                    min(attempt, len(BACKOFF_SCHEDULE_SECONDS) - 1)
                ]
                sleep_fn(delay)

        logger.warning(
            "UULF RSS poll failed for channel %s after %d attempts (%s): %s",
            channel_id,
            max_attempts,
            last_status,
            last_error,
        )
        return ChannelFeedResult(
            channel_id=channel_id,
            videos=[],
            status=last_status,
            error=last_error,
            channel_name=fallback_channel_name,
        )
    finally:
        if owns_client:
            active_client.close()
