"""Two-tier Apify YouTube transcript waterfall provider.

Tier 1: ``seemuapps~youtube-transcript-scraper`` (strictly <= 10 URLs/request)
Tier 2: ``supreme_coder~youtube-transcript-scraper`` (<= 25 URLs/request, transient Tier 1 failures only)

Uses native ``requests`` + ``pydantic`` + Python stdlib only.
"""

from __future__ import annotations

import os
import re
from contextlib import nullcontext
from typing import Annotated, Any, Literal
from urllib.parse import parse_qs, urlparse

import requests
from pydantic import BaseModel, Field, StringConstraints

TIER1_ACTOR_URL = (
    "https://api.apify.com/v2/acts/"
    "seemuapps~youtube-transcript-scraper/run-sync-get-dataset-items"
)
TIER2_ACTOR_URL = (
    "https://api.apify.com/v2/acts/"
    "supreme_coder~youtube-transcript-scraper/run-sync-get-dataset-items"
)

TIER1_BATCH_SIZE = 10
TIER2_BATCH_SIZE = 25
DEFAULT_TIMEOUT_SECONDS = 120

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_TRANSIENT_HTTP_STATUSES = {408, 429, 500, 502, 503, 504}

_PERMANENT_NO_CAPTION_PHRASES = (
    "subtitles are disabled",
    "captions disabled",
    "no transcript",
    "transcripts disabled",
    "no captions available",
    "transcript is disabled",
)


class NormalizedTranscriptSegment(BaseModel):
    """Single normalized caption segment with timestamps in seconds."""

    text: str = Field(min_length=1)
    start: float = Field(ge=0.0)
    duration: float = Field(ge=0.0)


class NormalizedTranscript(BaseModel):
    """Provider-agnostic normalized YouTube transcript."""

    external_video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
    provider: Literal["seemuapps", "supreme_coder"]
    is_auto_generated: bool = False
    segments: list[NormalizedTranscriptSegment] = Field(min_length=1)


class WaterfallResult(BaseModel):
    """Aggregated outcome of the two-tier Apify transcript waterfall."""

    transcripts: dict[str, NormalizedTranscript] = Field(default_factory=dict)
    no_transcript: dict[str, str] = Field(default_factory=dict)
    transcript_failed: dict[str, str] = Field(default_factory=dict)
    seemuapps_ok: int = Field(default=0, ge=0)
    supreme_coder_ok: int = Field(default=0, ge=0)


def _resolve_apify_token(token: str | None) -> str:
    """Resolve Apify token from explicit argument or environment variables."""
    resolved = token or os.environ.get("APIFY_TOKEN") or os.environ.get("APIFY_API_TOKEN")
    if not resolved or not resolved.strip():
        raise ValueError("Missing Apify token: set APIFY_TOKEN or APIFY_API_TOKEN.")
    return resolved.strip()


def _build_headers(token: str) -> dict[str, str]:
    """Build mandatory Bearer-auth headers (never use ?token= query params)."""
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


def _chunked(items: list[str], size: int) -> list[list[str]]:
    """Split a list into chunks of at most ``size`` elements."""
    return [items[i : i + size] for i in range(0, len(items), size)]


def _youtube_url(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def _extract_video_id_from_value(value: Any) -> str | None:
    """Extract an 11-character YouTube video ID from a raw ID or URL."""
    if not isinstance(value, str):
        return None
    candidate = value.strip()
    if _VIDEO_ID_RE.match(candidate):
        return candidate

    parsed = urlparse(candidate)
    if parsed.query:
        v_params = parse_qs(parsed.query).get("v")
        if v_params and _VIDEO_ID_RE.match(v_params[0]):
            return v_params[0]

    path_parts = [part for part in parsed.path.split("/") if part]
    if parsed.netloc.endswith("youtu.be") and path_parts and _VIDEO_ID_RE.match(path_parts[0]):
        return path_parts[0]
    if len(path_parts) >= 2 and path_parts[0] in {"shorts", "embed", "live"}:
        if _VIDEO_ID_RE.match(path_parts[1]):
            return path_parts[1]
    return None


def _extract_item_video_id(item: dict[str, Any]) -> str | None:
    """Locate the external YouTube video ID from an Apify dataset item."""
    for key in ("videoId", "video_id", "id", "videoUrl", "url", "inputUrl", "originalUrl"):
        vid = _extract_video_id_from_value(item.get(key))
        if vid is not None:
            return vid
    return None


def _extract_error_text(item: dict[str, Any]) -> str:
    """Collect any error/status diagnostic text from an Apify item."""
    parts: list[str] = []
    for key in ("error", "errorMessage", "message", "status", "reason", "detail", "details"):
        val = item.get(key)
        if isinstance(val, str) and val.strip():
            parts.append(val.strip())
        elif isinstance(val, dict):
            nested = val.get("message") or val.get("error") or val.get("reason")
            if isinstance(nested, str) and nested.strip():
                parts.append(nested.strip())
    return " | ".join(parts)


def _extract_language_codes(raw_langs: Any) -> list[str]:
    """Normalize ``availableLanguages`` entries (strings or dicts) into codes."""
    if not isinstance(raw_langs, list):
        return []
    codes: list[str] = []
    for entry in raw_langs:
        if isinstance(entry, str) and entry.strip():
            codes.append(entry.strip())
        elif isinstance(entry, dict):
            code = entry.get("code") or entry.get("languageCode") or entry.get("language")
            if isinstance(code, str) and code.strip():
                codes.append(code.strip())
    return codes


def _classify_permanent_failure(item: dict[str, Any]) -> str | None:
    """Return permanent failure reason if item has no captions or no English track."""
    error_text = _extract_error_text(item)
    lowered = error_text.lower()
    for phrase in _PERMANENT_NO_CAPTION_PHRASES:
        if phrase in lowered:
            return error_text

    lang_codes = _extract_language_codes(item.get("availableLanguages"))
    if lang_codes and not any(code.lower().startswith("en") for code in lang_codes):
        return f"No English captions available (availableLanguages={lang_codes})"

    return None


def _is_auto_generated(item: dict[str, Any]) -> bool:
    """Detect whether the returned transcript is auto-generated (ASR)."""
    for key in ("isAutoGenerated", "is_auto_generated", "autoGenerated", "isGenerated"):
        val = item.get(key)
        if isinstance(val, bool):
            return val
    track_kind = item.get("trackKind") or item.get("captionType")
    if isinstance(track_kind, str) and track_kind.strip().lower() in {"asr", "auto", "auto-generated"}:
        return True
    return False


def _extract_raw_segments(item: dict[str, Any]) -> list[dict[str, Any]] | None:
    """Find the raw list of segment dicts inside an Apify item."""
    for key in ("transcript", "segments", "captions", "subtitles", "data", "items"):
        val = item.get(key)
        if isinstance(val, list):
            return [seg for seg in val if isinstance(seg, dict)]
    return None


def _pick_numeric(seg: dict[str, Any], keys: tuple[str, ...]) -> tuple[float | None, str | None]:
    """Return the first numeric field value and its key name."""
    for key in keys:
        val = seg.get(key)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return float(val), key
        if isinstance(val, str):
            try:
                return float(val.strip()), key
            except ValueError:
                continue
    return None, None


def _uses_milliseconds(raw_segments: list[dict[str, Any]]) -> bool:
    """Determine if segment timestamps/durations are encoded in milliseconds."""
    for seg in raw_segments:
        if any(k in seg for k in ("startMs", "offsetMs", "durationMs", "durMs")):
            return True
    # Heuristic for offset/dur schemas where values are integer milliseconds (e.g. 1500ms).
    for seg in raw_segments:
        has_offset_dur = ("offset" in seg or "dur" in seg) and "start" not in seg and "duration" not in seg
        if has_offset_dur:
            dur_val, _ = _pick_numeric(seg, ("dur", "duration"))
            offset_val, _ = _pick_numeric(seg, ("offset", "start"))
            if (dur_val is not None and dur_val >= 100.0) or (offset_val is not None and offset_val >= 10000.0):
                return True
    return False


def _normalize_transcript(
    video_id: str,
    item: dict[str, Any],
    provider: Literal["seemuapps", "supreme_coder"],
) -> NormalizedTranscript | None:
    """Normalize an Apify actor item into ``NormalizedTranscript``, or None if empty/invalid."""
    raw_segments = _extract_raw_segments(item)
    if not raw_segments:
        return None

    in_ms = _uses_milliseconds(raw_segments)
    scale = 0.001 if in_ms else 1.0

    normalized_segments: list[NormalizedTranscriptSegment] = []
    for seg in raw_segments:
        raw_text = seg.get("text") or seg.get("snippet") or seg.get("caption") or seg.get("content")
        if not isinstance(raw_text, str):
            continue
        cleaned_text = raw_text.strip()
        if not cleaned_text:
            continue

        start_val, _ = _pick_numeric(seg, ("start", "offset", "startMs", "offsetMs", "startTime", "start_time"))
        dur_val, _ = _pick_numeric(seg, ("duration", "dur", "durationMs", "durMs", "length"))

        start_sec = max(0.0, (start_val if start_val is not None else 0.0) * scale)
        dur_sec = max(0.0, (dur_val if dur_val is not None else 0.0) * scale)

        normalized_segments.append(
            NormalizedTranscriptSegment(
                text=cleaned_text,
                start=round(start_sec, 3),
                duration=round(dur_sec, 3),
            )
        )

    if not normalized_segments:
        return None

    return NormalizedTranscript(
        external_video_id=video_id,
        provider=provider,
        is_auto_generated=_is_auto_generated(item),
        segments=normalized_segments,
    )


def _post_apify_batch(
    session: requests.Session,
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
) -> tuple[list[dict[str, Any]] | None, str | None]:
    """Execute a synchronous Apify actor POST and return (items, error_message)."""
    try:
        response = session.post(
            url,
            json=payload,
            headers=headers,
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
    except requests.RequestException as exc:
        return None, f"RequestException: {exc}"

    if response.status_code in _TRANSIENT_HTTP_STATUSES:
        return None, f"HTTP {response.status_code}"

    if not (200 <= response.status_code < 300):
        return None, f"HTTP {response.status_code}: {response.text[:200]}"

    try:
        data = response.json()
    except ValueError as exc:
        return None, f"Invalid JSON response: {exc}"

    if isinstance(data, list):
        return [item for item in data if isinstance(item, dict)], None
    if isinstance(data, dict):
        return [data], None
    return None, f"Unexpected response payload type: {type(data).__name__}"


def fetch_transcripts_waterfall(
    video_ids: list[str],
    token: str | None = None,
    session: requests.Session | None = None,
) -> WaterfallResult:
    """Fetch English YouTube transcripts via the two-tier Apify waterfall.

    Tier 1 (``seemuapps~youtube-transcript-scraper``) processes all ``video_ids``
    in strict chunks of <= 10 URLs. Permanent caption failures are recorded in
    ``no_transcript`` and never retried. Transient failures and dropped URLs are
    routed to Tier 2 (``supreme_coder~youtube-transcript-scraper``) in batches of
    <= 25 URLs.
    """
    unique_ids = list(dict.fromkeys(video_ids))
    result = WaterfallResult()
    if not unique_ids:
        return result

    resolved_token = _resolve_apify_token(token)
    headers = _build_headers(resolved_token)

    transient_queue: list[str] = []
    tier1_errors: dict[str, str] = {}

    session_ctx = nullcontext(session) if session is not None else requests.Session()
    with session_ctx as active_session:
        # Tier 1: seemuapps~youtube-transcript-scraper (<= 10 URLs per request)
        for chunk in _chunked(unique_ids, TIER1_BATCH_SIZE):
            payload = {
                "videoUrls": [_youtube_url(vid) for vid in chunk],
                "languages": ["en"],
                "preferManualCaptions": True,
                "proxyMode": "auto",
            }
            items, batch_err = _post_apify_batch(active_session, TIER1_ACTOR_URL, payload, headers)
            if batch_err is not None or items is None:
                err_msg = batch_err or "Tier 1 empty response"
                for vid in chunk:
                    transient_queue.append(vid)
                    tier1_errors[vid] = err_msg
                continue

            seen_in_chunk: set[str] = set()
            for item in items:
                vid = _extract_item_video_id(item)
                if vid is None or vid not in chunk or vid in seen_in_chunk:
                    continue
                seen_in_chunk.add(vid)

                transcript = _normalize_transcript(vid, item, provider="seemuapps")
                if transcript is not None:
                    result.transcripts[vid] = transcript
                    result.seemuapps_ok += 1
                    continue

                perm_reason = _classify_permanent_failure(item)
                if perm_reason is not None:
                    result.no_transcript[vid] = perm_reason
                    continue

                err_text = _extract_error_text(item) or "Tier 1 empty or error payload"
                transient_queue.append(vid)
                tier1_errors[vid] = err_text

            for vid in chunk:
                if vid not in seen_in_chunk:
                    transient_queue.append(vid)
                    tier1_errors[vid] = "Dropped URL from Tier 1 response"

        # Tier 2: supreme_coder~youtube-transcript-scraper (<= 25 URLs per request)
        for batch in _chunked(transient_queue, TIER2_BATCH_SIZE):
            payload = {
                "urls": [{"url": _youtube_url(vid)} for vid in batch],
                "outputFormat": "json",
            }
            items, batch_err = _post_apify_batch(active_session, TIER2_ACTOR_URL, payload, headers)
            if batch_err is not None or items is None:
                for vid in batch:
                    result.transcript_failed[vid] = (
                        f"Tier 2 {batch_err or 'empty response'} "
                        f"(Tier 1: {tier1_errors.get(vid, 'unknown')})"
                    )
                continue

            seen_in_batch: set[str] = set()
            for item in items:
                vid = _extract_item_video_id(item)
                if vid is None or vid not in batch or vid in seen_in_batch:
                    continue
                seen_in_batch.add(vid)

                transcript = _normalize_transcript(vid, item, provider="supreme_coder")
                if transcript is not None:
                    result.transcripts[vid] = transcript
                    result.supreme_coder_ok += 1
                    continue

                perm_reason = _classify_permanent_failure(item)
                if perm_reason is not None:
                    result.no_transcript[vid] = perm_reason
                    continue

                err_text = _extract_error_text(item) or "Tier 2 empty or error payload"
                result.transcript_failed[vid] = err_text

            for vid in batch:
                if vid not in seen_in_batch:
                    result.transcript_failed[vid] = (
                        f"Dropped URL from Tier 2 response (Tier 1: {tier1_errors.get(vid, 'unknown')})"
                    )

    return result
