from collections.abc import Sequence

from google import genai
from google.genai import types

from src.models import (
    DEFAULT_GUIDELINE_SLUGS,
    RawLiteratureRecord,
    StudyExtractionSchema,
)

GEMINI_EXTRACTION_MODEL = "gemini-3.5-flash-lite"

SYSTEM_INSTRUCTION = (
    "You are a scientific literature metadata extractor for resistance-training and "
    "exercise-science research. Extract ONLY objective facts explicitly stated in the "
    "provided study text. Do NOT fabricate or estimate sample_size_n or duration_weeks "
    "if they are not explicitly reported—return null instead. Do NOT assign any quality score."
)


def extract_study_metadata(
    record: RawLiteratureRecord,
    api_key: str,
    active_guideline_slugs: Sequence[str] | None = None,
) -> StudyExtractionSchema:
    client = genai.Client(api_key=api_key)

    slugs = [
        slug.strip()
        for slug in (active_guideline_slugs or ())
        if isinstance(slug, str) and slug.strip()
    ]
    if not slugs:
        slugs = list(DEFAULT_GUIDELINE_SLUGS)

    source_body = (
        record.full_text_content[:24000]
        if record.inspection_depth == "Full-Text" and record.full_text_content
        else record.abstract_text
    )

    prompt = (
        f"Title: {record.title}\n"
        f"Journal: {record.journal} ({record.publication_year})\n"
        f"Inspection Depth: {record.inspection_depth}\n"
        f"Active Guideline Slugs (match `matched_guideline_slugs` ONLY from this list when directly relevant): {', '.join(slugs)}\n\n"
        f"Text:\n{source_body}"
    )

    response = client.models.generate_content(
        model=GEMINI_EXTRACTION_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=StudyExtractionSchema,
            temperature=0.1,
        ),
    )

    if not response.text:
        raise RuntimeError(f"Empty Gemini extraction response for {record.title}")

    return StudyExtractionSchema.model_validate_json(response.text)
