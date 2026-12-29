"""Unit tests for optional start_seconds timestamp validation and legacy compatibility."""

from datetime import date
import pytest
from pydantic import ValidationError

from ingest_apify import (
    ExtractedClaim as ApifyExtractedClaim,
    _segments_to_text,
    clamp_start_seconds,
)
from providers.apify_transcripts import NormalizedTranscriptSegment
from src.extraction.gemini_extractor import validate_extraction_result
from src.models import (
    CANONICAL_19_GUIDELINE_SLUGS,
    CreatorVideoExtractionSchema,
    ExtractedClaim,
    RawCreatorVideoRecord,
)


def _sample_video(duration_seconds: int = 900) -> RawCreatorVideoRecord:
    return RawCreatorVideoRecord(
        youtube_video_id="dQw4w9WgXcQ",
        channel_id="UCSoSg7Zhjsjl1-Vo7coevDA",
        creator_name="Jeff Nippard",
        channel_url="https://www.youtube.com/channel/UCSoSg7Zhjsjl1-Vo7coevDA",
        title="Optimal Sets Per Session",
        publication_year=2026,
        published_at=date(2026, 12, 10),
        primary_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        video_embed_url="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        duration_seconds=duration_seconds,
        description_text="",
        ingestion_source="scheduled_rss",
    )


def test_extracted_claim_is_backward_compatible_without_start_seconds() -> None:
    legacy_claim = ExtractedClaim(
        claim="Diminishing hypertrophy returns emerge beyond 6-8 hard sets per session.",
        variable_slug="sets-per-session",
        evidence_context="Synthesizes multi-set hypertrophy meta-analyses.",
    )
    assert legacy_claim.start_seconds is None
    assert legacy_claim.stance is None

    apify_claim = ApifyExtractedClaim(
        claim="Resting 2-3 minutes between compound sets preserves repetition performance.",
        variable_slug="managing-intra-session-fatigue",
        evidence_context="Controlled trials comparing 60s vs 180s rest.",
        start_seconds=145,
        stance="agrees",
    )
    assert apify_claim.start_seconds == 145
    assert apify_claim.stance == "agrees"


def test_extracted_claim_rejects_negative_start_seconds() -> None:
    with pytest.raises(ValidationError):
        ExtractedClaim(
            claim="Negative timestamp should fail validation cleanly.",
            variable_slug="sets-per-session",
            evidence_context="Validation test.",
            start_seconds=-10,
        )


def test_clamp_start_seconds_bounds_to_video_duration() -> None:
    assert clamp_start_seconds(None, 600) is None
    assert clamp_start_seconds(-1, 600) is None
    assert clamp_start_seconds(0, 600) == 0
    assert clamp_start_seconds(240, 600) == 240
    assert clamp_start_seconds(950, 600) == 600
    assert clamp_start_seconds(950, None) == 950


def test_validate_extraction_result_clamps_out_of_range_claim_timestamps() -> None:
    video = _sample_video(duration_seconds=500)
    extraction = CreatorVideoExtractionSchema(
        primary_hub="Program Design & Volume",
        summary_takeaway=(
            "Per-session hypertrophy plateaus around 6-8 hard sets per muscle group. "
            "Split higher volumes across multiple weekly sessions."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim="Valid timestamp inside video duration.",
                variable_slug="sets-per-session",
                evidence_context="Timestamped synthesis.",
                start_seconds=120,
            ),
            ExtractedClaim(
                claim="Over-duration timestamp must be clamped to video length.",
                variable_slug="sets-per-session",
                evidence_context="Boundary test.",
                start_seconds=999,
            ),
        ],
        limitations=["Short trials."],
        matched_guideline_slugs=["sets-per-session"],
    )

    result = validate_extraction_result(
        extraction=extraction,
        video=video,
        guideline_baselines=[{"slug": s} for s in CANONICAL_19_GUIDELINE_SLUGS],
    )

    assert [c.start_seconds for c in result.extraction.extracted_claims] == [120, 500]


def test_segments_to_text_injects_compact_timestamp_markers() -> None:
    segments = [
        NormalizedTranscriptSegment(start=0.0, duration=5.0, text="Welcome back."),
        NormalizedTranscriptSegment(start=5.0, duration=5.0, text="Today we cover volume."),
        NormalizedTranscriptSegment(start=22.4, duration=4.0, text="Aim for 10 to 20 sets."),
    ]
    formatted = _segments_to_text(segments)
    assert "[0s] Welcome back. Today we cover volume." in formatted
    assert "[22s] Aim for 10 to 20 sets." in formatted
