from dataclasses import dataclass
import logging
import re
from typing import Literal

import httpx

logger = logging.getLogger(__name__)

SUPADATA_TRANSCRIPT_ENDPOINT = "https://api.supadata.ai/v1/transcript"
SUPADATA_MODE: Literal["native"] = "native"
SUPADATA_TIMEOUT_SECONDS = 15.0

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

SupadataStatus = Literal["processed", "skipped_no_captions", "failed_transient"]


@dataclass(slots=True)
class SupadataTranscriptResult:
    status: SupadataStatus
    transcript_text: str | None
    credits_charged: int
    detail_message: str | None = None

    def __repr__(self) -> str:
        text_len = len(self.transcript_text) if self.transcript_text is not None else 0
        return (
            f"SupadataTranscriptResult(status={self.status!r}, "
            f"transcript_len={text_len}, "
            f"credits_charged={self.credits_charged!r}, "
            f"detail_message={self.detail_message!r})"
        )


def fetch_native_transcript(
    video_id: str,
    api_key: str,
    *,
    client: httpx.Client | None = None,
) -> SupadataTranscriptResult:
    """Fetch native-only English captions from Supadata without fallback or transcript logging."""
    if not _VIDEO_ID_RE.fullmatch(video_id):
        raise ValueError(f"Invalid YouTube video_id: {video_id!r}")
    if not api_key or not api_key.strip():
        raise ValueError("SUPADATA_API_KEY is required")

    params = {
        "url": f"https://www.youtube.com/watch?v={video_id}",
        "mode": SUPADATA_MODE,
        "text": "true",
        "lang": "en",
    }
    headers = {
        "x-api-key": api_key,
        "Accept": "application/json",
    }

    owns_client = client is None
    active_client = (
        httpx.Client(timeout=SUPADATA_TIMEOUT_SECONDS) if owns_client else client
    )

    try:
        resp = active_client.get(
            SUPADATA_TRANSCRIPT_ENDPOINT,
            params=params,
            headers=headers,
            timeout=SUPADATA_TIMEOUT_SECONDS,
        )
    except (httpx.TimeoutException, httpx.RequestError) as exc:
        logger.warning(
            "Supadata transient request failure for video %s: %s",
            video_id,
            type(exc).__name__,
        )
        return SupadataTranscriptResult(
            status="failed_transient",
            transcript_text=None,
            credits_charged=0,
            detail_message=f"Transient Supadata request error: {type(exc).__name__}",
        )
    finally:
        if owns_client:
            active_client.close()

    header_credits = 1 if resp.headers.get("x-credits-used", "").strip() == "1" else 0

    if resp.status_code == 200:
        try:
            payload = resp.json()
        except ValueError:
            logger.warning("Supadata returned invalid JSON for video %s", video_id)
            return SupadataTranscriptResult(
                status="failed_transient",
                transcript_text=None,
                credits_charged=0,
                detail_message="Transient Supadata error: invalid JSON response",
            )

        content = payload.get("content") if isinstance(payload, dict) else None
        if isinstance(content, str) and content.strip():
            return SupadataTranscriptResult(
                status="processed",
                transcript_text=content.strip(),
                credits_charged=1,
                detail_message="Native captions retrieved",
            )

        return SupadataTranscriptResult(
            status="skipped_no_captions",
            transcript_text=None,
            credits_charged=header_credits,
            detail_message="Skipped: no native captions available",
        )

    if resp.status_code in (206, 404):
        return SupadataTranscriptResult(
            status="skipped_no_captions",
            transcript_text=None,
            credits_charged=header_credits,
            detail_message=f"Skipped: no native captions available (HTTP {resp.status_code})",
        )

    logger.warning(
        "Supadata transient HTTP %d for video %s",
        resp.status_code,
        video_id,
    )
    return SupadataTranscriptResult(
        status="failed_transient",
        transcript_text=None,
        credits_charged=0,
        detail_message=f"Transient Supadata HTTP {resp.status_code}",
    )
