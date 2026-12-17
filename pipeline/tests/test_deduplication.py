from datetime import date

from src.deduplication import deduplicate_creator_videos
from src.models import RawCreatorVideoRecord


def _video(video_id: str, **overrides: object) -> RawCreatorVideoRecord:
    defaults: dict[str, object] = {
        "youtube_video_id": video_id,
        "channel_id": "UCSoSg7Zhjsjl1-Vo7coevDA",
        "creator_name": "Jeff Nippard",
        "channel_url": "https://www.youtube.com/channel/UCSoSg7Zhjsjl1-Vo7coevDA",
        "title": f"Video {video_id}",
        "publication_year": 2026,
        "published_at": date(2026, 12, 10),
        "primary_url": f"https://www.youtube.com/watch?v={video_id}",
        "video_embed_url": f"https://www.youtube-nocookie.com/embed/{video_id}",
        "ingestion_source": "scheduled_rss",
    }
    defaults.update(overrides)
    return RawCreatorVideoRecord(**defaults)


def test_deduplicate_creator_videos_filters_existing_skipped_and_batch_dups() -> None:
    v1_existing = _video("existing123")
    v2_skipped = _video("skipped1234")
    v3_unique = _video("unique12345")
    v4_batch_dup = _video("unique12345")
    v5_unique = _video("unique67890")

    unique = deduplicate_creator_videos(
        [v1_existing, v2_skipped, v3_unique, v4_batch_dup, v5_unique],
        existing_video_ids={"existing123"},
        recent_skipped_ids={"skipped1234"},
    )

    assert [v.youtube_video_id for v in unique] == ["unique12345", "unique67890"]
