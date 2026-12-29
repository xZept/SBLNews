import re
from collections.abc import Sequence
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field, ValidationError

from src.models import (
    CANONICAL_19_GUIDELINE_SLUGS,
    CreatorVideoExtractionSchema,
    ExtractedClaim,
    RawCreatorVideoRecord,
    ResearchAnchor,
)

GEMINI_EXTRACTION_MODEL = "gemini-3.5-flash-lite"
MAX_TRANSCRIPT_CHARS = 60_000
MAX_DESCRIPTION_CHARS = 2_500

_DOI_URL_RE = re.compile(
    r"(?:https?://)?(?:dx\.)?doi\.org/(10\.\d{4,9}/[^\s\)\]>\"',;]+)",
    re.IGNORECASE,
)
_PUBMED_URL_RE = re.compile(
    r"(?:https?://)?pubmed\.ncbi\.nlm\.nih\.gov/(\d{5,10})(?:/|\b)",
    re.IGNORECASE,
)
_RAW_DOI_RE = re.compile(r"^(?:doi:\s*)?(10\.\d{4,9}/[^\s]+)$", re.IGNORECASE)
_RAW_PMID_RE = re.compile(r"^(?:pmid:\s*)?(\d{5,10})$", re.IGNORECASE)

SYSTEM_INSTRUCTION = (
    "You are an evidence-based resistance-training and exercise-science synthesizer. "
    "Analyze the provided creator video metadata and in-memory transcript to produce "
    "strictly non-verbatim structured synthesis:\n"
    "1. summary_takeaway: 2-3 concise, original, non-verbatim sentences (20-650 chars) "
    "capturing the creator's core practical synthesis. Never quote transcript lines verbatim.\n"
    "2. extracted_claims: 1-8 concise, non-verbatim practical or mechanistic training claims "
    "with evidence_context, each mapped to one of the active guideline variable_slug values "
    "listed in the prompt. Include optional integer start_seconds when timestamp markers "
    "appear in the transcript (or null), and optional stance ('agrees'|'dissents'|'nuanced').\n"
    "3. limitations: 1-5 scope caveats, population boundaries, or evidence limitations.\n"
    "4. referenced_dois_or_pmids: only explicit DOIs or PubMed IDs cited or shown.\n"
    "5. cites_meta_analysis, cites_human_rct, is_trained_population: true only when explicitly "
    "supported by the video's synthesis.\n"
    "6. proposed_guideline_diffs: HIGH-PRECISION ONLY. Emit a diff ONLY when the video "
    "materially updates, refines, or conflicts with the provided guideline_baselines. "
    "If the video aligns with existing baselines without material change, return []."
)


class CreatorVideoExtractionResult(BaseModel):
    """Validated Gemini extraction paired with normalized anchors and FTS search text."""

    extraction: CreatorVideoExtractionSchema
    research_anchors: list[ResearchAnchor] = Field(default_factory=list)
    claims_search_text: str = ""


def _resolve_active_slugs(guideline_baselines: Sequence[dict[str, Any]]) -> frozenset[str]:
    """Return active guideline slugs from live baselines, falling back to default slugs if empty."""
    baseline_slugs = frozenset(
        str(row["slug"]).strip()
        for row in guideline_baselines
        if isinstance(row, dict)
        and isinstance(row.get("slug"), str)
        and str(row["slug"]).strip()
    )
    return baseline_slugs if baseline_slugs else frozenset(CANONICAL_19_GUIDELINE_SLUGS)


def _clean_doi(raw_doi: str) -> str:
    return raw_doi.strip().rstrip(".,;:)>\"'").lower()


def _make_doi_anchor(doi: str) -> ResearchAnchor | None:
    cleaned = _clean_doi(doi)
    if not cleaned:
        return None
    try:
        return ResearchAnchor(
            label=f"DOI: {cleaned}"[:160],
            url=f"https://doi.org/{cleaned}",
            doi=cleaned,
            pubmed_id=None,
        )
    except ValidationError:
        return None


def _make_pubmed_anchor(pmid: str) -> ResearchAnchor | None:
    cleaned = pmid.strip()
    if not cleaned.isdigit():
        return None
    try:
        return ResearchAnchor(
            label=f"PubMed: {cleaned}"[:160],
            url=f"https://pubmed.ncbi.nlm.nih.gov/{cleaned}/",
            doi=None,
            pubmed_id=cleaned,
        )
    except ValidationError:
        return None


def normalize_research_anchors(
    referenced_dois_or_pmids: Sequence[str],
    description_text: str = "",
) -> list[ResearchAnchor]:
    """Merge and deduplicate DOI/PubMed references from extraction and video description."""
    candidates: list[ResearchAnchor] = []

    for item in referenced_dois_or_pmids:
        token = item.strip()
        if not token:
            continue
        if doi_url_match := _DOI_URL_RE.search(token):
            if anchor := _make_doi_anchor(doi_url_match.group(1)):
                candidates.append(anchor)
        elif pmid_url_match := _PUBMED_URL_RE.search(token):
            if anchor := _make_pubmed_anchor(pmid_url_match.group(1)):
                candidates.append(anchor)
        elif raw_doi_match := _RAW_DOI_RE.match(token):
            if anchor := _make_doi_anchor(raw_doi_match.group(1)):
                candidates.append(anchor)
        elif raw_pmid_match := _RAW_PMID_RE.match(token):
            if anchor := _make_pubmed_anchor(raw_pmid_match.group(1)):
                candidates.append(anchor)

    if description_text:
        for doi_match in _DOI_URL_RE.finditer(description_text):
            if anchor := _make_doi_anchor(doi_match.group(1)):
                candidates.append(anchor)
        for pmid_match in _PUBMED_URL_RE.finditer(description_text):
            if anchor := _make_pubmed_anchor(pmid_match.group(1)):
                candidates.append(anchor)

    deduped: list[ResearchAnchor] = []
    seen_dois: set[str] = set()
    seen_pmids: set[str] = set()
    seen_urls: set[str] = set()

    for anchor in candidates:
        url_key = str(anchor.url).lower()
        if url_key in seen_urls:
            continue
        if anchor.doi and anchor.doi in seen_dois:
            continue
        if anchor.pubmed_id and anchor.pubmed_id in seen_pmids:
            continue

        seen_urls.add(url_key)
        if anchor.doi:
            seen_dois.add(anchor.doi)
        if anchor.pubmed_id:
            seen_pmids.add(anchor.pubmed_id)
        deduped.append(anchor)

    return deduped


def build_claims_search_text(claims: Sequence[ExtractedClaim]) -> str:
    """Concatenate non-verbatim claim and evidence_context strings for FTS indexing."""
    parts: list[str] = []
    for item in claims:
        claim_text = item.claim.strip()
        context_text = item.evidence_context.strip()
        if claim_text and context_text:
            parts.append(f"{claim_text} {context_text}")
        elif claim_text:
            parts.append(claim_text)
        elif context_text:
            parts.append(context_text)
    return " ".join(parts).strip()


def clamp_start_seconds(
    start_seconds: int | None,
    duration_seconds: int | None,
) -> int | None:
    """Validate and clamp an optional claim timestamp to ``0 <= t <= duration_seconds``."""
    if start_seconds is None or start_seconds < 0:
        return None
    if duration_seconds is not None and duration_seconds > 0 and start_seconds > duration_seconds:
        return duration_seconds
    return start_seconds


def validate_extraction_result(
    extraction: CreatorVideoExtractionSchema,
    video: RawCreatorVideoRecord,
    guideline_baselines: Sequence[dict[str, Any]],
) -> CreatorVideoExtractionResult:
    """Apply deterministic post-extraction slug filtering, anchor normalization, and FTS text build."""
    active_slugs = _resolve_active_slugs(guideline_baselines)

    filtered_matched_slugs = list(
        dict.fromkeys(
            slug for slug in extraction.matched_guideline_slugs if slug in active_slugs
        )
    )
    filtered_claims = [
        claim.model_copy(
            update={
                "start_seconds": clamp_start_seconds(
                    claim.start_seconds,
                    video.duration_seconds,
                )
            }
        )
        for claim in extraction.extracted_claims
        if claim.variable_slug in active_slugs
    ]
    filtered_diffs = [
        diff
        for diff in extraction.proposed_guideline_diffs
        if diff.guideline_slug in active_slugs
    ]

    normalized_extraction = extraction.model_copy(
        update={
            "matched_guideline_slugs": filtered_matched_slugs,
            "extracted_claims": filtered_claims,
            "proposed_guideline_diffs": filtered_diffs,
        }
    )

    research_anchors = normalize_research_anchors(
        normalized_extraction.referenced_dois_or_pmids,
        video.description_text,
    )
    claims_search_text = build_claims_search_text(normalized_extraction.extracted_claims)

    return CreatorVideoExtractionResult(
        extraction=normalized_extraction,
        research_anchors=research_anchors,
        claims_search_text=claims_search_text,
    )


def _format_guideline_baselines(guideline_baselines: Sequence[dict[str, Any]]) -> str:
    if not guideline_baselines:
        return "Active Guideline Slugs:\n" + ", ".join(CANONICAL_19_GUIDELINE_SLUGS)

    lines: list[str] = ["Current Published Guideline Baselines:"]
    rows = sorted(
        (row for row in guideline_baselines if isinstance(row, dict)),
        key=lambda r: str(r.get("slug", "")).strip(),
    )
    for row in rows:
        slug = str(row.get("slug", "")).strip()
        if not slug:
            continue
        hub = str(row.get("hub", "")).strip()
        grade = str(row.get("evidence_grade", "")).strip()
        prescription = str(row.get("practical_prescription", "")).strip()
        summary = str(row.get("consensus_summary", "")).strip()
        lines.append(
            f"- {slug} [{hub} | Grade {grade}]: "
            f"Prescription: {prescription} | Summary: {summary}"
        )
    return "\n".join(lines)


def _build_extraction_prompt(
    video: RawCreatorVideoRecord,
    transcript_text: str,
    guideline_baselines: Sequence[dict[str, Any]],
) -> str:
    active_slugs = sorted(_resolve_active_slugs(guideline_baselines))
    baselines_block = _format_guideline_baselines(guideline_baselines)
    description_snippet = video.description_text[:MAX_DESCRIPTION_CHARS].strip()
    transcript_snippet = transcript_text[:MAX_TRANSCRIPT_CHARS]

    return (
        f"Creator: {video.creator_name}\n"
        f"Title: {video.title}\n"
        f"Published Date: {video.published_at.isoformat()}\n"
        f"Active Guideline Slugs (use ONLY these for matched_guideline_slugs, variable_slug, and guideline_slug): "
        f"{', '.join(active_slugs)}\n\n"
        f"{baselines_block}\n\n"
        f"Video Description:\n{description_snippet}\n\n"
        f"Transcript (process in-memory; synthesize non-verbatim only):\n{transcript_snippet}"
    )


def extract_creator_video_metadata(
    video: RawCreatorVideoRecord,
    transcript_text: str,
    guideline_baselines: list[dict[str, Any]],
    api_key: str,
) -> CreatorVideoExtractionResult:
    """Extract and deterministically validate creator video claims from an in-memory transcript."""
    if not transcript_text or not transcript_text.strip():
        raise ValueError(
            f"Transcript text cannot be empty for video {video.youtube_video_id}"
        )

    client = genai.Client(api_key=api_key)
    prompt = _build_extraction_prompt(video, transcript_text, guideline_baselines)

    response = client.models.generate_content(
        model=GEMINI_EXTRACTION_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=CreatorVideoExtractionSchema,
            temperature=0.1,
        ),
    )

    if not response.text:
        raise RuntimeError(
            f"Empty Gemini extraction response for video {video.youtube_video_id}"
        )

    raw_extraction = CreatorVideoExtractionSchema.model_validate_json(response.text)
    return validate_extraction_result(raw_extraction, video, guideline_baselines)
