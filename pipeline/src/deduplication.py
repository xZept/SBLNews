from src.models import RawCreatorVideoRecord


def deduplicate_creator_videos(
    candidates: list[RawCreatorVideoRecord],
    existing_video_ids: set[str],
    recent_skipped_ids: set[str],
) -> list[RawCreatorVideoRecord]:
    """Deduplicate candidate creator videos by youtube_video_id against existing, skipped, and batch items."""
    seen_ids: set[str] = set(existing_video_ids) | set(recent_skipped_ids)
    unique: list[RawCreatorVideoRecord] = []

    for candidate in candidates:
        video_id = candidate.youtube_video_id
        if video_id in seen_ids:
            continue
        seen_ids.add(video_id)
        unique.append(candidate)

    return unique
