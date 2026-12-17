import argparse
from datetime import datetime, timezone
import logging
import re
import sys
from typing import Any

import httpx

from src.config import load_settings
from src.deduplication import deduplicate_creator_videos
from src.extraction.embeddings import generate_creator_video_embedding
from src.extraction.gemini_extractor import extract_creator_video_metadata
from src.fetchers.supadata_transcripts import fetch_native_transcript
from src.fetchers.youtube_rss import (
    fetch_channel_uulf_videos,
    parse_youtube_video_id,
)
from src.models import RawCreatorVideoRecord
from src.notifications.discord import send_discord_review_alert
from src.storage.supabase_store import SupabaseStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("sblnews.cli")

YOUTUBE_OEMBED_URL = "https://www.youtube.com/oembed"
_YOUTUBE_CHANNEL_URL_RE = re.compile(r"^https://(?:www\.)?youtube\.com/")


def _fetch_youtube_oembed_metadata(
    video_id: str,
    *,
    client: httpx.Client | None = None,
) -> tuple[str, str, str]:
    """Resolve (title, creator_name, channel_url) via YouTube oEmbed with safe fallbacks."""
    canonical_watch_url = f"https://www.youtube.com/watch?v={video_id}"
    fallback_title = f"Creator Video ({video_id})"
    fallback_creator = "YouTube Creator"

    owns_client = client is None
    active_client = httpx.Client(timeout=5.0) if owns_client else client

    try:
        resp = active_client.get(
            YOUTUBE_OEMBED_URL,
            params={"url": canonical_watch_url, "format": "json"},
            timeout=5.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            raw_title = str(data.get("title") or "").strip()
            raw_author = str(data.get("author_name") or "").strip()
            raw_author_url = str(data.get("author_url") or "").strip()

            title = raw_title[:300] if len(raw_title) >= 3 else fallback_title
            creator_name = raw_author[:120] if raw_author else fallback_creator
            channel_url = (
                raw_author_url
                if _YOUTUBE_CHANNEL_URL_RE.match(raw_author_url)
                else canonical_watch_url
            )
            return title, creator_name, channel_url
    except Exception as exc:
        logger.warning("YouTube oEmbed lookup failed for %s: %s", video_id, exc)
    finally:
        if owns_client:
            active_client.close()

    return fallback_title, fallback_creator, canonical_watch_url


def _process_video_with_credit_ledger(
    video: RawCreatorVideoRecord,
    *,
    store: SupabaseStore,
    baselines: list[dict[str, Any]],
    slug_to_guideline_id: dict[str, str],
    supadata_api_key: str,
    gemini_api_key: str,
    monthly_cap: int,
    forced_publication_status: str | None = None,
) -> tuple[bool, bool, str | None, int, int, int, list[str]]:
    """Reserve credit, fetch native transcript, extract, embed, upsert, and finalize ledger.

    Returns:
        (quota_halted, processed_ok, publication_status, alerts_created, credits_used, credits_cap, alert_slugs)
    """
    reservation = store.reserve_supadata_credit(
        youtube_video_id=video.youtube_video_id,
        video_url=str(video.primary_url),
        source=video.ingestion_source,
        monthly_cap=monthly_cap,
    )
    credits_used = int(reservation.get("used_this_month", 0))
    credits_cap = int(reservation.get("monthly_cap", monthly_cap))

    if not reservation.get("allowed"):
        logger.info(
            "Deferred video %s due to monthly credit cap (%d/%d).",
            video.youtube_video_id,
            credits_used,
            credits_cap,
        )
        return True, False, None, 0, credits_used, credits_cap, []

    ledger_id = str(reservation["ledger_id"])
    transcript_res = fetch_native_transcript(
        video.youtube_video_id,
        api_key=supadata_api_key,
    )

    if transcript_res.status != "processed" or not transcript_res.transcript_text:
        store.finalize_supadata_credit(
            ledger_id=ledger_id,
            status=transcript_res.status,
            credits_charged=transcript_res.credits_charged,
            video_title=video.title,
            detail_message=transcript_res.detail_message,
        )
        return False, False, None, 0, credits_used, credits_cap, []

    try:
        extraction_result = extract_creator_video_metadata(
            video=video,
            transcript_text=transcript_res.transcript_text,
            guideline_baselines=baselines,
            api_key=gemini_api_key,
        )
        embedding = generate_creator_video_embedding(
            title=video.title,
            creator_name=video.creator_name,
            summary_takeaway=extraction_result.extraction.summary_takeaway,
            claims_search_text=extraction_result.claims_search_text,
            api_key=gemini_api_key,
        )
        publication_status = (
            forced_publication_status
            if forced_publication_status is not None
            else (
                "published"
                if extraction_result.extraction.extracted_claims
                else "pending"
            )
        )
        study_id = store.upsert_creator_video(
            video=video,
            extraction=extraction_result,
            embedding=embedding,
            publication_status=publication_status,
        )
        alerts_created = store.insert_proposed_guideline_diffs(
            study_id=study_id,
            diffs=list(extraction_result.extraction.proposed_guideline_diffs),
            slug_to_guideline_id=slug_to_guideline_id,
        )
        store.finalize_supadata_credit(
            ledger_id=ledger_id,
            status="processed",
            credits_charged=transcript_res.credits_charged,
            video_title=video.title,
            study_id=study_id,
            detail_message="Processed native captions",
        )
        alert_slugs = list(
            dict.fromkeys(
                [
                    *extraction_result.extraction.matched_guideline_slugs,
                    *(
                        d.guideline_slug
                        for d in extraction_result.extraction.proposed_guideline_diffs
                    ),
                ]
            )
        )
        return (
            False,
            True,
            publication_status,
            alerts_created,
            credits_used,
            credits_cap,
            alert_slugs,
        )
    except Exception as exc:
        logger.error(
            "Failed processing creator video %s: %s",
            video.youtube_video_id,
            type(exc).__name__,
        )
        store.finalize_supadata_credit(
            ledger_id=ledger_id,
            status="failed_transient",
            credits_charged=transcript_res.credits_charged,
            video_title=video.title,
            detail_message=f"Transient pipeline error: {type(exc).__name__}",
        )
        return False, False, None, 0, credits_used, credits_cap, []


def run_ingest(
    lookback_days: int,
    max_videos: int,
    monthly_credit_cap: int,
    dry_run: bool,
) -> int:
    if not (1 <= lookback_days <= 30):
        logger.error("--lookback-days must be between 1 and 30 (got %d)", lookback_days)
        return 1
    if not (1 <= max_videos <= 50):
        logger.error("--max-videos must be between 1 and 50 (got %d)", max_videos)
        return 1
    if not (1 <= monthly_credit_cap <= 99):
        logger.error(
            "--monthly-credit-cap must be between 1 and 99 (got %d)",
            monthly_credit_cap,
        )
        return 1

    try:
        settings = load_settings(require_secrets=not dry_run)
    except Exception as exc:
        logger.error("Configuration error: %s", exc)
        return 1

    effective_cap = min(monthly_credit_cap, settings.supadata_monthly_credit_cap, 99)

    store: SupabaseStore | None = None
    channels: list[dict[str, Any]] = []
    if settings.supabase_url and settings.supabase_service_role_key:
        store = SupabaseStore(
            url=settings.supabase_url,
            service_role_key=settings.supabase_service_role_key,
        )
        channels = store.get_active_curated_channels()
    elif dry_run:
        logger.warning(
            "Dry-run without SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY; no curated channels loaded."
        )
        return 0

    raw_videos: list[RawCreatorVideoRecord] = []
    for channel in channels:
        channel_id = str(channel["channel_id"])
        display_name = str(channel.get("display_name") or "").strip() or None
        result = fetch_channel_uulf_videos(
            channel_id=channel_id,
            lookback_days=lookback_days,
            fallback_channel_name=display_name,
        )
        if not dry_run and store is not None:
            store.update_channel_poll_status(
                channel_id=channel_id,
                status=result.status,
                display_name=result.channel_name,
                increment_failures=(result.status != "ok"),
            )
        raw_videos.extend(result.videos)

    candidate_ids = [v.youtube_video_id for v in raw_videos]
    if not dry_run and store is not None:
        existing_ids = store.get_existing_video_ids(candidate_ids)
        recent_skipped_ids = store.get_recent_skipped_video_ids(candidate_ids, days=7)
    else:
        existing_ids = set()
        recent_skipped_ids = set()

    unique_videos = deduplicate_creator_videos(
        raw_videos,
        existing_video_ids=existing_ids,
        recent_skipped_ids=recent_skipped_ids,
    )[:max_videos]

    logger.info(
        "Polled %d channels (%d candidate videos, %d unique to process, dry_run=%s)",
        len(channels),
        len(raw_videos),
        len(unique_videos),
        dry_run,
    )

    if dry_run:
        for idx, video in enumerate(unique_videos, start=1):
            logger.info(
                "[DRY-RUN %d/%d] %s | %s (%s)",
                idx,
                len(unique_videos),
                video.creator_name,
                video.title,
                video.youtube_video_id,
            )
        return 0

    assert store is not None
    assert settings.supadata_api_key and settings.gemini_api_key

    baselines = store.fetch_guideline_baselines()
    slug_to_guideline_id = {
        str(row["slug"]): str(row["id"])
        for row in baselines
        if isinstance(row, dict) and row.get("slug") and row.get("id")
    }

    credits_used, credits_cap = store.get_monthly_credits_used(default_cap=effective_cap)
    processed_count = 0
    queued_pending_videos = 0
    queued_drift_alerts = 0
    discord_items: list[dict[str, Any]] = []

    for video in unique_videos:
        (
            quota_halted,
            processed_ok,
            pub_status,
            alerts_created,
            used_now,
            cap_now,
            alert_slugs,
        ) = _process_video_with_credit_ledger(
            video,
            store=store,
            baselines=baselines,
            slug_to_guideline_id=slug_to_guideline_id,
            supadata_api_key=settings.supadata_api_key,
            gemini_api_key=settings.gemini_api_key,
            monthly_cap=effective_cap,
            forced_publication_status=None,
        )
        credits_used = used_now
        credits_cap = cap_now

        if quota_halted:
            break
        if processed_ok:
            processed_count += 1
            if pub_status == "pending":
                queued_pending_videos += 1
            queued_drift_alerts += alerts_created
            if pub_status == "pending" or alerts_created > 0:
                discord_items.append(
                    {
                        "creator_name": video.creator_name,
                        "title": video.title,
                        "slugs": alert_slugs,
                    }
                )

    send_discord_review_alert(
        settings.discord_webhook_url,
        queued_pending_videos=queued_pending_videos,
        queued_drift_alerts=queued_drift_alerts,
        credits_used=credits_used,
        credits_cap=credits_cap,
        items=discord_items,
    )

    logger.info(
        "Creator ingestion complete: %d/%d processed, %d pending videos, %d drift alerts.",
        processed_count,
        len(unique_videos),
        queued_pending_videos,
        queued_drift_alerts,
    )
    return 0


def run_ingest_url(
    youtube_url: str,
    publish: bool,
    dry_run: bool,
) -> int:
    video_id = parse_youtube_video_id(youtube_url)
    if not video_id:
        logger.error("Invalid or unsupported YouTube long-form URL: %s", youtube_url)
        return 1

    try:
        settings = load_settings(require_secrets=not dry_run)
    except Exception as exc:
        logger.error("Configuration error: %s", exc)
        return 1

    title, creator_name, channel_url = _fetch_youtube_oembed_metadata(video_id)
    today = datetime.now(timezone.utc).date()
    video = RawCreatorVideoRecord(
        youtube_video_id=video_id,
        channel_id=None,
        creator_name=creator_name,
        channel_url=channel_url,
        title=title,
        publication_year=today.year,
        published_at=today,
        primary_url=f"https://www.youtube.com/watch?v={video_id}",
        video_embed_url=f"https://www.youtube-nocookie.com/embed/{video_id}",
        ingestion_source="manual_admin",
    )

    if dry_run:
        logger.info(
            "[DRY-RUN ingest-url] %s | %s (%s) -> status=%s",
            video.creator_name,
            video.title,
            video.youtube_video_id,
            "published" if publish else "pending",
        )
        return 0

    assert settings.supabase_url and settings.supabase_service_role_key
    assert settings.supadata_api_key and settings.gemini_api_key

    store = SupabaseStore(
        url=settings.supabase_url,
        service_role_key=settings.supabase_service_role_key,
    )
    if video_id in store.get_existing_video_ids([video_id]):
        logger.info("Video %s already exists in public.studies; skipping.", video_id)
        return 0

    baselines = store.fetch_guideline_baselines()
    slug_to_guideline_id = {
        str(row["slug"]): str(row["id"])
        for row in baselines
        if isinstance(row, dict) and row.get("slug") and row.get("id")
    }

    target_status = "published" if publish else "pending"
    (
        quota_halted,
        processed_ok,
        pub_status,
        alerts_created,
        credits_used,
        credits_cap,
        alert_slugs,
    ) = _process_video_with_credit_ledger(
        video,
        store=store,
        baselines=baselines,
        slug_to_guideline_id=slug_to_guideline_id,
        supadata_api_key=settings.supadata_api_key,
        gemini_api_key=settings.gemini_api_key,
        monthly_cap=settings.supadata_monthly_credit_cap,
        forced_publication_status=target_status,
    )

    if quota_halted:
        return 0

    if processed_ok:
        queued_pending = 1 if pub_status == "pending" else 0
        items = (
            [
                {
                    "creator_name": video.creator_name,
                    "title": video.title,
                    "slugs": alert_slugs,
                }
            ]
            if (queued_pending > 0 or alerts_created > 0)
            else []
        )
        send_discord_review_alert(
            settings.discord_webhook_url,
            queued_pending_videos=queued_pending,
            queued_drift_alerts=alerts_created,
            credits_used=credits_used,
            credits_cap=credits_cap,
            items=items,
        )

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="sbl-pipeline",
        description="SBL News creator video ingestion & guideline diff extraction CLI",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    ingest_parser = subparsers.add_parser(
        "ingest",
        help="Poll curated creator UULF RSS feeds and extract structured claims",
    )
    ingest_parser.add_argument("--lookback-days", type=int, default=7)
    ingest_parser.add_argument("--max-videos", type=int, default=20)
    ingest_parser.add_argument("--monthly-credit-cap", type=int, default=95)
    ingest_parser.add_argument("--dry-run", action="store_true")

    ingest_url_parser = subparsers.add_parser(
        "ingest-url",
        help="Ad-hoc ingest a single YouTube long-form URL",
    )
    ingest_url_parser.add_argument("youtube_url", type=str)
    ingest_url_parser.add_argument("--publish", action="store_true")
    ingest_url_parser.add_argument("--dry-run", action="store_true")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command == "ingest":
        return run_ingest(
            lookback_days=args.lookback_days,
            max_videos=args.max_videos,
            monthly_credit_cap=args.monthly_credit_cap,
            dry_run=args.dry_run,
        )
    if args.command == "ingest-url":
        return run_ingest_url(
            youtube_url=args.youtube_url,
            publish=args.publish,
            dry_run=args.dry_run,
        )
    return 1


if __name__ == "__main__":
    sys.exit(main())
