from datetime import date
from typing import Annotated, Literal
from pydantic import BaseModel, Field, HttpUrl, StringConstraints

GuidelineHubLiteral = Literal[
    "Program Design & Volume",
    "Execution, Selection & Intensity",
    "Recovery, Nutrition & Progress",
]

EvidenceGradeLiteral = Literal["A", "B", "C", "D"]
DriftTypeLiteral = Literal["update_proposal", "conflict_detected"]
ClaimStanceLiteral = Literal["agrees", "dissents", "nuanced"]
VideoIngestionSourceLiteral = Literal["scheduled_rss", "manual_admin"]

CANONICAL_19_GUIDELINE_SLUGS: tuple[str, ...] = (
    "training-days-per-week",
    "best-training-split",
    "optimal-training-frequency",
    "adjusting-frequency-experienced",
    "sets-per-session",
    "training-volume-and-experience",
    "exercise-order-muscle-prioritisation",
    "maximalist-vs-minimalist-selection",
    "principles-of-exercise-selection",
    "optimal-rep-ranges-hypertrophy",
    "training-intensity-and-rir",
    "training-to-failure-long-term",
    "managing-intra-session-fatigue",
    "optimal-session-length",
    "managing-training-fatigue",
    "pain-injury-and-recovery",
    "expected-rates-of-progress",
    "nutrition-sleep-stress-management",
    "supplementation",
)

GuidelineSlugStr = Annotated[
    str,
    StringConstraints(
        pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$",
        min_length=2,
        max_length=64,
    ),
]

YouTubeVideoIdStr = Annotated[
    str,
    StringConstraints(
        pattern=r"^[A-Za-z0-9_-]{11}$",
        min_length=11,
        max_length=11,
    ),
]


class ResearchAnchor(BaseModel):
    label: str = Field(min_length=2, max_length=160)
    url: HttpUrl
    doi: str | None = None
    pubmed_id: str | None = None


class ExtractedClaim(BaseModel):
    claim: str = Field(min_length=10, max_length=320)
    variable_slug: GuidelineSlugStr
    evidence_context: str = Field(min_length=5, max_length=320)
    start_seconds: int | None = Field(default=None, ge=0)
    stance: ClaimStanceLiteral | None = Field(default=None)


class ProposedGuidelineDiff(BaseModel):
    guideline_slug: GuidelineSlugStr
    drift_type: DriftTypeLiteral = "update_proposal"
    drift_rationale: str = Field(min_length=15, max_length=600)
    supporting_claims: list[str] = Field(min_length=1, max_length=5)
    proposed_practical_prescription: str | None = Field(default=None, max_length=300)
    proposed_consensus_summary: str | None = Field(default=None, max_length=800)
    proposed_evidence_grade: EvidenceGradeLiteral | None = None


class RawCreatorVideoRecord(BaseModel):
    youtube_video_id: YouTubeVideoIdStr
    channel_id: str | None = Field(
        default=None,
        pattern=r"^UC[A-Za-z0-9_-]{22}$",
    )
    creator_name: str = Field(min_length=1, max_length=120)
    channel_url: HttpUrl
    title: str = Field(min_length=3, max_length=300)
    publication_year: int = Field(ge=2005, le=2100)
    published_at: date
    primary_url: HttpUrl
    video_embed_url: HttpUrl
    duration_seconds: int | None = Field(default=None, ge=120)
    description_text: str = Field(default="")
    ingestion_source: VideoIngestionSourceLiteral = "scheduled_rss"


class CreatorVideoExtractionSchema(BaseModel):
    primary_hub: GuidelineHubLiteral
    summary_takeaway: str = Field(
        min_length=20,
        max_length=650,
        description="2-3 concise, non-verbatim sentences summarizing the creator's core practical synthesis.",
    )
    extracted_claims: list[ExtractedClaim] = Field(
        min_length=1,
        max_length=8,
        description="1 to 8 non-verbatim practical or mechanistic training claims stated in the video.",
    )
    limitations: list[str] = Field(
        min_length=1,
        max_length=5,
        description="1 to 5 scope caveats or population boundaries noted in the synthesis.",
    )
    matched_guideline_slugs: list[GuidelineSlugStr] = Field(
        default_factory=list,
        description="Active guideline variable slugs directly addressed by this video.",
    )
    cites_meta_analysis: bool = Field(
        default=False,
        description="True only when the video explicitly cites or synthesizes a meta-analysis or systematic review.",
    )
    cites_human_rct: bool = Field(
        default=False,
        description="True only when the video explicitly cites or synthesizes a longitudinal human RCT.",
    )
    is_trained_population: bool = Field(
        default=False,
        description="True when the guidance specifically targets resistance-trained lifters.",
    )
    referenced_dois_or_pmids: list[str] = Field(
        default_factory=list,
        description="Any explicit DOIs or PubMed IDs mentioned or cited by the creator.",
    )
    proposed_guideline_diffs: list[ProposedGuidelineDiff] = Field(
        default_factory=list,
        description="Only emit when the video materially updates or conflicts with the current published guideline baseline.",
    )
