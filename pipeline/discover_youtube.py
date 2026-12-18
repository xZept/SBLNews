"""YouTube creator video discovery and deterministic pre-filtering CLI.

Discovers uploads from curated active channels in ``public.creators``,
auto-resolves missing YouTube channel metadata, classifies videos via
deterministic duration and keyword pre-filters, and upserts idempotently
into ``public.creator_videos`` via Supabase PostgREST.
"""

from __future__ import annotations

import argparse
from datetime import datetime
import logging
import os
import re
import sys
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints
import requests

YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"
DEFAULT_TIMEOUT_SECONDS = 30
MAX_YOUTUBE_BATCH = 50
SHORT_DURATION_THRESHOLD_SECONDS = 180

BLOCKLIST_PHRASES: tuple[str, ...] = (
    "gym bag",
    "tiktokshop",
    "emergency room",
    "birthday",
    "online coaching in",
)

_ISO8601_DURATION_RE = re.compile(
    r"^P(?:(?P<days>\d+)D)?(?:T(?:(?P<hours>\d+)H)?(?:(?P<minutes>\d+)M)?(?:(?P<seconds>\d+)S)?)?$"
)

logger = logging.getLogger("discover_youtube")


class CreatorRow(BaseModel):
    """Projected row from ``public.creators``."""

    id: str
    creator_slug: str
    display_name: str
    platform: Literal["youtube"] = "youtube"
    handle: str
    youtube_channel_id: str
    uploads_playlist_id: str | None = None
    is_active: bool = False


class DiscoveredVideoRow(BaseModel):
    """Upsert payload row for ``public.creator_videos``."""

    creator_id: str
    external_video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
    title: str = Field(min_length=1, max_length=500)
    description: str = Field(default="", max_length=5000)
    published_at: str
    duration_seconds: int = Field(ge=0)
    status: Literal["discovered", "skipped_short", "skipped_irrelevant"]


def parse_iso8601_duration(duration_str: str) -> int:
    """Parse an ISO-8601 YouTube duration string into total integer seconds."""
    if not duration_str or duration_str in {"P", "PT"}:
        raise ValueError(f"Invalid ISO-8601 duration: {duration_str!r}")
    match = _ISO8601_DURATION_RE.match(duration_str.strip())
    if not match:
        raise ValueError(f"Invalid ISO-8601 duration: {duration_str!r}")

    days = int(match.group("days") or 0)
    hours = int(match.group("hours") or 0)
    minutes = int(match.group("minutes") or 0)
    seconds = int(match.group("seconds") or 0)
    if match.group("days") is None and all(
        match.group(part) is None for part in ("hours", "minutes", "seconds")
    ):
        raise ValueError(f"Invalid ISO-8601 duration: {duration_str!r}")

    return days * 86400 + hours * 3600 + minutes * 60 + seconds


def classify_video_status(title: str, duration_seconds: int) -> Literal[
    "discovered", "skipped_short", "skipped_irrelevant"
]:
    """Deterministically classify a discovered video before transcription."""
    if duration_seconds <= SHORT_DURATION_THRESHOLD_SECONDS:
        return "skipped_short"
    lowered = title.lower()
    if any(phrase in lowered for phrase in BLOCKLIST_PHRASES):
        return "skipped_irrelevant"
    return "discovered"


def _needs_metadata_resolution(creator: CreatorRow) -> bool:
    return (
        creator.uploads_playlist_id is None
        or creator.display_name.startswith("Pending Resolve")
        or creator.handle.startswith("Pending Resolve")
    )


def _normalize_bounded_text(value: str | None, fallback: str, max_len: int) -> str:
    cleaned = (value or "").strip()
    if not cleaned:
        cleaned = fallback.strip()
    return cleaned[:max_len]


def _parse_iso_datetime(value: str) -> datetime:
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    return datetime.fromisoformat(normalized)


def _supabase_headers(service_role_key: str, prefer: str | None = None) -> dict[str, str]:
    headers = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def _youtube_headers(youtube_api_key: str) -> dict[str, str]:
    return {"x-goog-api-key": youtube_api_key}


def fetch_channels_metadata(
    session: requests.Session,
    youtube_api_key: str,
    channel_ids: list[str],
) -> dict[str, dict[str, Any]]:
    """Fetch channel snippet and uploads playlist metadata via ``channels.list``."""
    results: dict[str, dict[str, Any]] = {}
    for start in range(0, len(channel_ids), MAX_YOUTUBE_BATCH):
        batch = channel_ids[start : start + MAX_YOUTUBE_BATCH]
        resp = session.get(
            f"{YOUTUBE_API_BASE}/channels",
            params={
                "part": "snippet,contentDetails",
                "id": ",".join(batch),
                "maxResults": MAX_YOUTUBE_BATCH,
            },
            headers=_youtube_headers(youtube_api_key),
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        payload = resp.json()
        for item in payload.get("items", []):
            channel_id = item.get("id")
            if channel_id:
                results[channel_id] = item
    return results


def fetch_playlist_items_page(
    session: requests.Session,
    youtube_api_key: str,
    playlist_id: str,
    page_token: str | None = None,
) -> dict[str, Any]:
    """Fetch one page of ``playlistItems.list`` for an uploads playlist."""
    params: dict[str, Any] = {
        "part": "contentDetails,snippet",
        "playlistId": playlist_id,
        "maxResults": MAX_YOUTUBE_BATCH,
    }
    if page_token:
        params["pageToken"] = page_token
    resp = session.get(
        f"{YOUTUBE_API_BASE}/playlistItems",
        params=params,
        headers=_youtube_headers(youtube_api_key),
        timeout=DEFAULT_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    return resp.json()


def fetch_videos_details(
    session: requests.Session,
    youtube_api_key: str,
    video_ids: list[str],
) -> dict[str, dict[str, Any]]:
    """Fetch exact duration and snippet details via ``videos.list`` in batches of 50."""
    details: dict[str, dict[str, Any]] = {}
    for start in range(0, len(video_ids), MAX_YOUTUBE_BATCH):
        batch = video_ids[start : start + MAX_YOUTUBE_BATCH]
        resp = session.get(
            f"{YOUTUBE_API_BASE}/videos",
            params={
                "part": "contentDetails,snippet",
                "id": ",".join(batch),
            },
            headers=_youtube_headers(youtube_api_key),
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        for item in resp.json().get("items", []):
            vid = item.get("id")
            if vid:
                details[vid] = item
    return details


def activate_all_creators(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
) -> None:
    """Set ``is_active = true`` on all inactive rows in ``public.creators``."""
    resp = session.patch(
        f"{supabase_url}/rest/v1/creators",
        params={"is_active": "eq.false"},
        headers=_supabase_headers(service_role_key, prefer="return=minimal"),
        json={"is_active": True},
        timeout=DEFAULT_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()


def fetch_target_creators(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
    creator_slug: str | None = None,
) -> list[CreatorRow]:
    """Fetch target creators from ``public.creators`` with explicit column projection."""
    params: dict[str, str] = {
        "select": (
            "id,creator_slug,display_name,platform,handle,"
            "youtube_channel_id,uploads_playlist_id,is_active"
        )
    }
    if creator_slug:
        params["creator_slug"] = f"eq.{creator_slug}"
    else:
        params["is_active"] = "eq.true"

    resp = session.get(
        f"{supabase_url}/rest/v1/creators",
        params=params,
        headers=_supabase_headers(service_role_key),
        timeout=DEFAULT_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    return [CreatorRow.model_validate(row) for row in resp.json()]


def resolve_pending_creators(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
    youtube_api_key: str,
    creators: list[CreatorRow],
) -> list[CreatorRow]:
    """Resolve missing ``uploads_playlist_id`` or placeholder metadata via ``channels.list``."""
    pending = [c for c in creators if _needs_metadata_resolution(c)]
    if not pending:
        return creators

    channel_map = fetch_channels_metadata(
        session,
        youtube_api_key,
        [c.youtube_channel_id for c in pending],
    )

    updated: list[CreatorRow] = []
    for creator in creators:
        if not _needs_metadata_resolution(creator):
            updated.append(creator)
            continue

        item = channel_map.get(creator.youtube_channel_id)
        if not item:
            logger.warning(
                "YouTube channels.list returned no metadata for channel %s (%s)",
                creator.youtube_channel_id,
                creator.creator_slug,
            )
            updated.append(creator)
            continue

        snippet = item.get("snippet") or {}
        content_details = item.get("contentDetails") or {}
        related_playlists = content_details.get("relatedPlaylists") or {}

        resolved_uploads = related_playlists.get("uploads") or creator.uploads_playlist_id
        resolved_display_name = _normalize_bounded_text(
            snippet.get("title"),
            fallback=creator.display_name,
            max_len=120,
        )
        resolved_handle = _normalize_bounded_text(
            snippet.get("customUrl"),
            fallback=resolved_display_name or f"@{creator.youtube_channel_id}",
            max_len=120,
        )

        patch_payload: dict[str, Any] = {
            "display_name": resolved_display_name,
            "handle": resolved_handle,
            "uploads_playlist_id": resolved_uploads,
        }
        # creator_slug is immutable and MUST NOT be included in PATCH payload.
        resp = session.patch(
            f"{supabase_url}/rest/v1/creators",
            params={
                "id": f"eq.{creator.id}",
                "select": "id,uploads_playlist_id,display_name,handle",
            },
            headers=_supabase_headers(service_role_key, prefer="return=representation"),
            json=patch_payload,
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()

        updated.append(
            creator.model_copy(
                update={
                    "display_name": resolved_display_name,
                    "handle": resolved_handle,
                    "uploads_playlist_id": resolved_uploads,
                }
            )
        )
    return updated


def fetch_existing_creator_videos(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
    creator_id: str,
) -> tuple[set[str], datetime | None]:
    """Fetch known ``external_video_id`` values and latest ``published_at`` for a creator."""
    resp = session.get(
        f"{supabase_url}/rest/v1/creator_videos",
        params={
            "select": "external_video_id,published_at,status",
            "creator_id": f"eq.{creator_id}",
            "order": "published_at.desc",
        },
        headers=_supabase_headers(service_role_key),
        timeout=DEFAULT_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    rows = resp.json()
    known_ids: set[str] = set()
    latest_published_at: datetime | None = None
    for row in rows:
        vid = row.get("external_video_id")
        if vid:
            known_ids.add(vid)
        published_raw = row.get("published_at")
        if published_raw:
            parsed = _parse_iso_datetime(published_raw)
            if latest_published_at is None or parsed > latest_published_at:
                latest_published_at = parsed
    return known_ids, latest_published_at


def upsert_discovered_videos(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
    rows: list[DiscoveredVideoRow],
) -> None:
    """Idempotently insert discovered videos without overwriting existing statuses."""
    if not rows:
        return
    resp = session.post(
        f"{supabase_url}/rest/v1/creator_videos",
        params={"on_conflict": "external_video_id"},
        headers=_supabase_headers(
            service_role_key,
            prefer="resolution=ignore-duplicates,return=minimal",
        ),
        json=[row.model_dump() for row in rows],
        timeout=DEFAULT_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()


def discover_creator_videos(
    session: requests.Session,
    supabase_url: str,
    service_role_key: str,
    youtube_api_key: str,
    creator: CreatorRow,
    mode: Literal["incremental", "backfill"],
) -> int:
    """Discover, pre-filter, and upsert videos for a single creator. Returns inserted count."""
    if not creator.uploads_playlist_id:
        logger.warning(
            "Skipping creator %s: uploads_playlist_id is still NULL",
            creator.creator_slug,
        )
        return 0

    known_ids: set[str] = set()
    latest_published_at: datetime | None = None
    if mode == "incremental":
        known_ids, latest_published_at = fetch_existing_creator_videos(
            session, supabase_url, service_role_key, creator.id
        )

    candidate_items: list[tuple[str, str]] = []
    page_token: str | None = None
    stop_pagination = False

    while not stop_pagination:
        page = fetch_playlist_items_page(
            session,
            youtube_api_key,
            creator.uploads_playlist_id,
            page_token=page_token,
        )
        items = page.get("items", [])
        if not items:
            break

        for item in items:
            content_details = item.get("contentDetails") or {}
            snippet = item.get("snippet") or {}
            video_id = content_details.get("videoId") or (
                (snippet.get("resourceId") or {}).get("videoId")
            )
            published_at = content_details.get("videoPublishedAt") or snippet.get("publishedAt")
            if not video_id or not published_at:
                continue

            if mode == "incremental":
                published_dt = _parse_iso_datetime(published_at)
                if video_id in known_ids or (
                    latest_published_at is not None and published_dt <= latest_published_at
                ):
                    stop_pagination = True
                    break

            candidate_items.append((video_id, published_at))

        if stop_pagination:
            break
        page_token = page.get("nextPageToken")
        if not page_token:
            break

    if not candidate_items:
        return 0

    video_details = fetch_videos_details(
        session,
        youtube_api_key,
        [vid for vid, _ in candidate_items],
    )

    rows_to_upsert: list[DiscoveredVideoRow] = []
    for video_id, fallback_published_at in candidate_items:
        detail = video_details.get(video_id)
        if not detail:
            logger.warning("videos.list omitted %s; skipping", video_id)
            continue

        snippet = detail.get("snippet") or {}
        content_details = detail.get("contentDetails") or {}
        duration_raw = content_details.get("duration")
        if not duration_raw:
            logger.warning("Missing duration for %s; skipping", video_id)
            continue

        duration_seconds = parse_iso8601_duration(duration_raw)
        title = _normalize_bounded_text(
            snippet.get("title"),
            fallback="Untitled Video",
            max_len=500,
        )
        description = (snippet.get("description") or "")[:5000]
        published_at = snippet.get("publishedAt") or fallback_published_at
        status = classify_video_status(title, duration_seconds)

        rows_to_upsert.append(
            DiscoveredVideoRow(
                creator_id=creator.id,
                external_video_id=video_id,
                title=title,
                description=description,
                published_at=published_at,
                duration_seconds=duration_seconds,
                status=status,
            )
        )

    upsert_discovered_videos(session, supabase_url, service_role_key, rows_to_upsert)
    return len(rows_to_upsert)


def build_arg_parser() -> argparse.ArgumentParser:
    """Build CLI argument parser for YouTube discovery."""
    parser = argparse.ArgumentParser(
        description="Discover curated YouTube creator uploads and pre-filter into Supabase."
    )
    parser.add_argument(
        "--mode",
        choices=("incremental", "backfill"),
        default="incremental",
        help="Discovery mode: incremental stops at known videos; backfill walks full uploads.",
    )
    parser.add_argument(
        "--creator",
        default=None,
        help="Optional creator_slug to target a single creator (even if inactive).",
    )
    parser.add_argument(
        "--activate-all",
        action="store_true",
        help="Set is_active = true on all seeded rows in public.creators before discovery.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint for YouTube discovery and deterministic pre-filtering."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    supabase_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    youtube_api_key = os.environ.get("YOUTUBE_API_KEY", "").strip()

    missing = [
        name
        for name, val in (
            ("SUPABASE_URL", supabase_url),
            ("SUPABASE_SERVICE_ROLE_KEY", service_role_key),
            ("YOUTUBE_API_KEY", youtube_api_key),
        )
        if not val
    ]
    if missing:
        logger.error("Missing required environment variables: %s", ", ".join(missing))
        return 1

    try:
        with requests.Session() as session:
            if args.activate_all:
                activate_all_creators(session, supabase_url, service_role_key)
                logger.info("Activated all rows in public.creators")

            creators = fetch_target_creators(
                session,
                supabase_url,
                service_role_key,
                creator_slug=args.creator,
            )
            if args.creator and not creators:
                logger.error("Creator slug %r not found in public.creators", args.creator)
                return 1

            resolved_creators = resolve_pending_creators(
                session,
                supabase_url,
                service_role_key,
                youtube_api_key,
                creators,
            )

            total_processed = 0
            for creator in resolved_creators:
                count = discover_creator_videos(
                    session,
                    supabase_url,
                    service_role_key,
                    youtube_api_key,
                    creator,
                    mode=args.mode,
                )
                logger.info(
                    "Creator %s (%s): processed %d candidate videos",
                    creator.creator_slug,
                    args.mode,
                    count,
                )
                total_processed += count

            logger.info("Discovery complete. Total candidate videos upserted: %d", total_processed)
            return 0
    except requests.RequestException as exc:
        logger.error("HTTP error during YouTube discovery: %s", exc)
        return 1
    except Exception as exc:  # pragma: no cover - defensive CLI boundary
        logger.error("Unrecoverable error during YouTube discovery: %s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
