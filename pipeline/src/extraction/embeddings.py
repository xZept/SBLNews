from google import genai
from google.genai import types

GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768
MAX_EMBEDDING_INPUT_CHARS = 8000


def build_embedding_input(
    title: str,
    creator_name: str,
    summary_takeaway: str,
    claims_search_text: str = "",
) -> str:
    """Build embedding input from non-verbatim video metadata only (zero raw transcript text)."""
    parts = [
        title.strip(),
        creator_name.strip(),
        summary_takeaway.strip(),
        claims_search_text.strip(),
    ]
    return "\n".join(part for part in parts if part)


def generate_study_embedding(text: str, api_key: str) -> list[float]:
    """Generate a 768-dim gemini-embedding-001 vector for the supplied non-verbatim text."""
    cleaned_text = text.strip()
    if not cleaned_text:
        raise ValueError("Embedding input text cannot be empty")

    client = genai.Client(api_key=api_key)
    response = client.models.embed_content(
        model=GEMINI_EMBEDDING_MODEL,
        contents=cleaned_text[:MAX_EMBEDDING_INPUT_CHARS],
        config=types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIMENSIONS),
    )
    if not response.embeddings:
        raise RuntimeError("Gemini embedding API returned no embeddings")

    values = list(response.embeddings[0].values)
    if len(values) != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Expected {EMBEDDING_DIMENSIONS}-dim embedding, got {len(values)}"
        )
    return values


def generate_creator_video_embedding(
    title: str,
    creator_name: str,
    summary_takeaway: str,
    claims_search_text: str,
    api_key: str,
) -> list[float]:
    """Build non-verbatim video embedding text and generate its 768-dim embedding."""
    embedding_input = build_embedding_input(
        title=title,
        creator_name=creator_name,
        summary_takeaway=summary_takeaway,
        claims_search_text=claims_search_text,
    )
    return generate_study_embedding(embedding_input, api_key=api_key)
