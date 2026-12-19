from datetime import date
import pytest
from pydantic import ValidationError

from src.extraction.embeddings import build_embedding_input
from src.extraction.gemini_extractor import (
    SYSTEM_INSTRUCTION,
    _build_extraction_prompt,
    validate_extraction_result,
)
from src.models import (
    CANONICAL_19_GUIDELINE_SLUGS,
    CreatorVideoExtractionSchema,
    ExtractedClaim,
    ProposedGuidelineDiff,
    RawCreatorVideoRecord,
)


def _sample_video(**overrides: object) -> RawCreatorVideoRecord:
    defaults: dict[str, object] = {
        "youtube_video_id": "dQw4w9WgXcQ",
        "channel_id": "UCSoSg7Zhjsjl1-Vo7coevDA",
        "creator_name": "Jeff Nippard",
        "channel_url": "https://www.youtube.com/channel/UCSoSg7Zhjsjl1-Vo7coevDA",
        "title": "How Many Sets Per Session Actually Maximize Muscle Growth",
        "publication_year": 2026,
        "published_at": date(2026, 12, 10),
        "primary_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "video_embed_url": "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        "duration_seconds": 960,
        "description_text": "Paper: https://doi.org/10.1007/s40279-024-02000-1",
        "ingestion_source": "scheduled_rss",
    }
    defaults.update(overrides)
    return RawCreatorVideoRecord(**defaults)


def test_raw_creator_video_record_validates_id_and_duration() -> None:
    video = _sample_video()
    assert video.youtube_video_id == "dQw4w9WgXcQ"
    assert video.ingestion_source == "scheduled_rss"

    with pytest.raises(ValidationError):
        _sample_video(youtube_video_id="short")

    with pytest.raises(ValidationError):
        _sample_video(duration_seconds=90)


def test_creator_video_extraction_schema_validates_canonical_fields() -> None:
    extraction = CreatorVideoExtractionSchema(
        primary_hub="Program Design & Volume",
        summary_takeaway=(
            "Per-session hypertrophy plateaus around 6 to 8 hard sets per muscle group. "
            "Splitting higher weekly volumes across multiple sessions improves stimulus quality."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim="Diminishing hypertrophy returns emerge beyond roughly 6-8 hard sets per session.",
                variable_slug="sets-per-session",
                evidence_context="Synthesizes multi-set vs single-session volume meta-analyses.",
            )
        ],
        limitations=["Most included trials lasted 8-12 weeks."],
        matched_guideline_slugs=["sets-per-session", "managing-intra-session-fatigue"],
        cites_meta_analysis=True,
        cites_human_rct=True,
        is_trained_population=True,
        referenced_dois_or_pmids=["10.1007/s40279-024-02000-1"],
        proposed_guideline_diffs=[
            ProposedGuidelineDiff(
                guideline_slug="sets-per-session",
                drift_type="update_proposal",
                drift_rationale="Refines upper per-session set cap to ~6-8 hard sets per muscle.",
                supporting_claims=[
                    "Diminishing hypertrophy returns emerge beyond roughly 6-8 hard sets per session."
                ],
                proposed_practical_prescription="3-8 hard sets / muscle / session",
                proposed_consensus_summary="Updated non-verbatim summary for sets-per-session.",
                proposed_evidence_grade="A",
            )
        ],
    )

    assert len(CANONICAL_19_GUIDELINE_SLUGS) == 19
    assert extraction.primary_hub == "Program Design & Volume"
    assert extraction.proposed_guideline_diffs[0].drift_type == "update_proposal"


def test_validate_extraction_result_strips_unknown_slugs_and_normalizes_anchors() -> None:
    video = _sample_video(
        description_text=(
            "References: https://doi.org/10.1007/s40279-024-02000-1 and "
            "https://pubmed.ncbi.nlm.nih.gov/39123456/"
        )
    )
    extraction = CreatorVideoExtractionSchema(
        primary_hub="Program Design & Volume",
        summary_takeaway=(
            "Per-session hypertrophy plateaus around 6 to 8 hard sets per muscle group. "
            "Splitting higher weekly volumes across multiple sessions improves stimulus quality."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim="Valid canonical claim for sets per session.",
                variable_slug="sets-per-session",
                evidence_context="Synthesizes dose-response volume research.",
            ),
            ExtractedClaim(
                claim="Unknown slug claim that must be stripped deterministically.",
                variable_slug="non-existent-slug",
                evidence_context="Should be removed.",
            ),
        ],
        limitations=["Short-term studies only."],
        matched_guideline_slugs=["sets-per-session", "invented-slug"],
        referenced_dois_or_pmids=["10.1007/s40279-024-02000-1"],
        proposed_guideline_diffs=[
            ProposedGuidelineDiff(
                guideline_slug="invented-slug",
                drift_type="conflict_detected",
                drift_rationale="Should be stripped because invented-slug is not canonical.",
                supporting_claims=["Unknown slug claim."],
            )
        ],
    )

    result = validate_extraction_result(
        extraction=extraction,
        video=video,
        guideline_baselines=[{"slug": s} for s in CANONICAL_19_GUIDELINE_SLUGS],
    )

    assert result.extraction.matched_guideline_slugs == ["sets-per-session"]
    assert [c.variable_slug for c in result.extraction.extracted_claims] == ["sets-per-session"]
    assert result.extraction.proposed_guideline_diffs == []
    assert len(result.research_anchors) == 2
    assert result.research_anchors[0].doi == "10.1007/s40279-024-02000-1"
    assert result.research_anchors[1].pubmed_id == "39123456"


def test_validate_extraction_result_accepts_live_custom_slugs_and_drops_unrecognized() -> None:
    new_sbl_slugs = [
        "periodization-training-blocks",
        "range-of-motion-lengthened-partials",
        "tempo-eccentric-control",
        "progressive-overload-methods",
        "warm-up-ramp-up-sets",
        "sleep-stress-management",
    ]
    live_baselines = [
        {
            "slug": slug,
            "hub": "Program Design & Volume",
            "evidence_grade": "B",
            "practical_prescription": f"Guidance for {slug}",
            "consensus_summary": f"Summary for {slug}",
        }
        for slug in new_sbl_slugs
    ]

    video = _sample_video()
    assert "19 canonical" not in SYSTEM_INSTRUCTION.lower()
    prompt = _build_extraction_prompt(video, "Transcript body.", live_baselines)
    assert "19 canonical" not in prompt.lower()
    for slug in new_sbl_slugs:
        assert slug in prompt

    extraction = CreatorVideoExtractionSchema(
        primary_hub="Execution, Selection & Intensity",
        summary_takeaway=(
            "Lengthened partials, controlled eccentric tempo, and structured periodization blocks "
            "support hypertrophy when paired with progressive overload, ramp-up sets, and sleep."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim=f"Evidence-based claim for {slug}.",
                variable_slug=slug,
                evidence_context="Synthesized from hypertrophy literature.",
            )
            for slug in new_sbl_slugs
        ]
        + [
            ExtractedClaim(
                claim="Unknown slug claim that must be stripped deterministically.",
                variable_slug="unrecognized-custom-slug",
                evidence_context="Should be removed.",
            )
        ],
        limitations=["Short-term studies only."],
        matched_guideline_slugs=new_sbl_slugs + ["unrecognized-custom-slug"],
        proposed_guideline_diffs=[
            ProposedGuidelineDiff(
                guideline_slug="warm-up-ramp-up-sets",
                drift_type="update_proposal",
                drift_rationale="Clarifies ramp-up warm-up set prescription before working sets.",
                supporting_claims=["Evidence-based claim for warm-up-ramp-up-sets."],
            ),
            ProposedGuidelineDiff(
                guideline_slug="unrecognized-custom-slug",
                drift_type="conflict_detected",
                drift_rationale="Should be stripped because slug is not in live guidelines.",
                supporting_claims=["Unknown slug claim that must be stripped deterministically."],
            ),
        ],
    )

    result = validate_extraction_result(
        extraction=extraction,
        video=video,
        guideline_baselines=live_baselines,
    )

    assert result.extraction.matched_guideline_slugs == new_sbl_slugs
    assert [c.variable_slug for c in result.extraction.extracted_claims] == new_sbl_slugs
    assert [d.guideline_slug for d in result.extraction.proposed_guideline_diffs] == [
        "warm-up-ramp-up-sets"
    ]


def test_build_embedding_input_excludes_raw_transcripts() -> None:
    embedding_text = build_embedding_input(
        title="Optimal Sets Per Session",
        creator_name="Jeff Nippard",
        summary_takeaway="Cap per-session volume around 6-8 hard sets per muscle.",
        claims_search_text="6-8 hard sets per session for hypertrophy",
    )

    assert "Optimal Sets Per Session" in embedding_text
    assert "Jeff Nippard" in embedding_text
    assert "Cap per-session volume around 6-8 hard sets per muscle." in embedding_text
    assert "6-8 hard sets per session for hypertrophy" in embedding_text
    assert "RAW_TRANSCRIPT_SENTINEL" not in embedding_text
