"""Two-tier YouTube transcript waterfall provider.

Tier 1 (Primary): ``supreme_coder~youtube-transcript-scraper`` (10-25 URLs/run, default 25)
Tier 2 (Optional Fallback): Supadata ``/v1/youtube/transcript`` (when ``SUPADATA_API_KEY`` is set)

Uses Apify's async run API (``POST /v2/acts/supreme_coder~youtube-transcript-scraper/runs`` ->
poll ``GET /v2/actor-runs/{run_id}`` every 5s up to 300s -> always read
``GET /v2/actor-runs/{run_id}/dataset/items`` even on ``FAILED`` or ``TIMED-OUT``)
with native ``requests`` + ``pydantic`` + Python stdlib only.
"""

from __future__ import annotations

import os
import re
import time
from collections.abc import Callable
from contextlib import nullcontext
from typing import Annotated, Any, Literal
from urllib.parse import parse_qs, urlparse

import requests
from pydantic import BaseModel, Field, StringConstraints

APIFY_API_BASE = "https://api.apify.com/v2"
TIER1_ACTOR_ID = "supreme_coder~youtube-transcript-scraper"

TIER1_ACTOR_URL = f"{APIFY_API_BASE}/acts/{TIER1_ACTOR_ID}/runs"
ACTOR_RUN_URL_TEMPLATE = f"{APIFY_API_BASE}/actor-runs/{{run_id}}"
ACTOR_RUN_ITEMS_URL_TEMPLATE = f"{APIFY_API_BASE}/actor-runs/{{run_id}}/dataset/items"

SUPADATA_YOUTUBE_TRANSCRIPT_URL = "https://api.supadata.ai/v1/youtube/transcript"

TIER1_BATCH_SIZE = 15
MIN_TIER1_BATCH_SIZE = 10
MAX_TIER1_BATCH_SIZE = 25
DEFAULT_APIFY_MEMORY_MB = 512
MIN_APIFY_MEMORY_MB = 128
MAX_APIFY_MEMORY_MB = 32768
DEFAULT_SUPADATA_MAX_PER_RUN = 10
POLL_INTERVAL_SECONDS = 5.0
MAX_RUN_WAIT_SECONDS = 300.0
DEFAULT_TIMEOUT_SECONDS = 60
SUPADATA_TIMEOUT_SECONDS = 30

_TERMINAL_RUN_STATUSES = {"SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"}
_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_TRANSIENT_HTTP_STATUSES = {408, 429, 500, 502, 503, 504}

_TRANSIENT_ERROR_PHRASES = (
    "videounplayable",
    "video unplayable",
    "sign in to confirm you're not a bot",
    "confirm you're not a bot",
)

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


class TranscriptResult(BaseModel):
    """Provider-agnostic normalized YouTube transcript."""

    external_video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
    provider: Literal["supreme_coder", "supadata"]
    is_auto_generated: bool = False
    language_code: str | None = None
    snippet_count: int | None = Field(default=None, ge=0)
    video_details: dict[str, Any] | None = None
    segments: list[NormalizedTranscriptSegment] = Field(min_length=1)


# Backwards-compatible alias
NormalizedTranscript = TranscriptResult


class WaterfallResult(BaseModel):
    """Aggregated outcome of the Tier 1 supreme_coder + Tier 2 Supadata waterfall."""

    transcripts: dict[str, TranscriptResult] = Field(default_factory=dict)
    no_transcript: dict[str, str] = Field(default_factory=dict)
    transcript_failed: dict[str, str] = Field(default_factory=dict)
    supreme_coder_ok: int = Field(default=0, ge=0)
    supadata_ok: int = Field(default=0, ge=0)
    supadata_capped: int = Field(default=0, ge=0)


def _resolve_apify_token(token: str | None) -> str:
    """Resolve Apify token from explicit argument or environment variables."""
    resolved = token or os.environ.get("APIFY_TOKEN") or os.environ.get("APIFY_API_TOKEN")
    if not resolved or not resolved.strip():
        raise ValueError("Missing Apify token: set APIFY_TOKEN or APIFY_API_TOKEN.")
    return resolved.strip()


def _resolve_supadata_key(api_key: str | None) -> str | None:
    """Resolve optional Supadata API key from explicit argument or environment."""
    resolved = api_key if api_key is not None else os.environ.get("SUPADATA_API_KEY")
    if not resolved or not resolved.strip():
        return None
    return resolved.strip()


def _parse_int_config(raw: Any, name: str) -> int:
    """Strictly parse an integer configuration value, rejecting booleans and non-integers."""
    if isinstance(raw, bool):
        raise ValueError(f"{name} must be an integer, got bool ({raw!r}).")
    if isinstance(raw, int):
        return raw
    if isinstance(raw, str):
        stripped = raw.strip()
        if not stripped:
            raise ValueError(f"{name} must be an integer, got empty string.")
        try:
            return int(stripped)
        except ValueError as exc:
            raise ValueError(f"{name} must be an integer, got {raw!r}.") from exc
    raise ValueError(f"{name} must be an integer, got {type(raw).__name__} ({raw!r}).")


def _resolve_tier1_batch_size(batch_size: int | None = None) -> int:
    """Resolve and validate ``TIER1_BATCH_SIZE`` strictly within ``20..25`` inclusive."""
    if batch_size is not None:
        value = _parse_int_config(batch_size, "TIER1_BATCH_SIZE")
    else:
        raw_env = os.environ.get("TIER1_BATCH_SIZE")
        value = (
            _parse_int_config(raw_env, "TIER1_BATCH_SIZE")
            if raw_env is not None
            else TIER1_BATCH_SIZE
        )
    if not (MIN_TIER1_BATCH_SIZE <= value <= MAX_TIER1_BATCH_SIZE):
        raise ValueError(
            f"TIER1_BATCH_SIZE must be between {MIN_TIER1_BATCH_SIZE} and "
            f"{MAX_TIER1_BATCH_SIZE} inclusive, got {value}."
        )
    return value


def _resolve_apify_memory_mb(memory_mb: int | None = None) -> int:
    """Resolve and validate ``APIFY_MEMORY_MB`` strictly within ``128..32768`` MB."""
    if memory_mb is not None:
        value = _parse_int_config(memory_mb, "APIFY_MEMORY_MB")
    else:
        raw_env = os.environ.get("APIFY_MEMORY_MB")
        value = (
            _parse_int_config(raw_env, "APIFY_MEMORY_MB")
            if raw_env is not None
            else DEFAULT_APIFY_MEMORY_MB
        )
    if not (MIN_APIFY_MEMORY_MB <= value <= MAX_APIFY_MEMORY_MB):
        raise ValueError(
            f"APIFY_MEMORY_MB must be between {MIN_APIFY_MEMORY_MB} and "
            f"{MAX_APIFY_MEMORY_MB} inclusive, got {value}."
        )
    return value


def _resolve_supadata_max_per_run(max_per_run: int | None = None) -> int:
    """Resolve and validate ``SUPADATA_MAX_PER_RUN`` (integer ``>= 0``)."""
    if max_per_run is not None:
        value = _parse_int_config(max_per_run, "SUPADATA_MAX_PER_RUN")
    else:
        raw_env = os.environ.get("SUPADATA_MAX_PER_RUN")
        value = (
            _parse_int_config(raw_env, "SUPADATA_MAX_PER_RUN")
            if raw_env is not None
            else DEFAULT_SUPADATA_MAX_PER_RUN
        )
    if value < 0:
        raise ValueError(f"SUPADATA_MAX_PER_RUN must be >= 0, got {value}.")
    return value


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
    video_details = item.get("videoDetails")
    if isinstance(video_details, dict):
        for key in ("videoId", "video_id", "id", "videoUrl", "url"):
            vid = _extract_video_id_from_value(video_details.get(key))
            if vid is not None:
                return vid
    return None


def _extract_error_text(item: dict[str, Any]) -> str:
    """Collect any error/status diagnostic text from an Apify item."""
    parts: list[str] = []
    for key in ("errorCode", "error", "errorMessage", "message", "status", "reason", "detail", "details"):
        val = item.get(key)
        if isinstance(val, str) and val.strip():
            parts.append(val.strip())
        elif isinstance(val, dict):
            nested = val.get("message") or val.get("error") or val.get("reason")
            if isinstance(nested, str) and nested.strip():
                parts.append(nested.strip())
    return " | ".join(parts)


def _is_fallback_eligible_error(item: dict[str, Any]) -> bool:
    """Return True if an error item is a VideoUnplayable/bot-check failure eligible for Tier 2."""
    error_code = item.get("errorCode")
    if isinstance(error_code, str) and error_code.strip().lower() == "videounplayable":
        return True
    lowered = _extract_error_text(item).lower()
    return any(phrase in lowered for phrase in _TRANSIENT_ERROR_PHRASES)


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
    if _is_fallback_eligible_error(item):
        return None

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
    sources: list[dict[str, Any]] = [item]
    video_details = item.get("videoDetails")
    if isinstance(video_details, dict):
        sources.append(video_details)
    for src in sources:
        for key in ("isAutoGenerated", "is_auto_generated", "autoGenerated", "isGenerated"):
            val = src.get(key)
            if isinstance(val, bool):
                return val
        track_kind = src.get("trackKind") or src.get("captionType")
        if isinstance(track_kind, str) and track_kind.strip().lower() in {"asr", "auto", "auto-generated"}:
            return True
    return False


def _extract_raw_segments(item: dict[str, Any]) -> list[dict[str, Any]] | None:
    """Find the raw list of segment dicts inside a transcript payload."""
    for key in ("transcript", "segments", "captions", "subtitles", "content", "data", "items"):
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


def _uses_milliseconds(raw_segments: list[dict[str, Any]], *, force_ms: bool = False) -> bool:
    """Determine if segment timestamps/durations are encoded in milliseconds."""
    if force_ms:
        return True
    for seg in raw_segments:
        if any(k in seg for k in ("startMs", "offsetMs", "durationMs", "durMs")):
            return True
    # Heuristic for offset/dur schemas where values are integer milliseconds (e.g. 1500ms).
    for seg in raw_segments:
        has_offset_dur = ("offset" in seg or "dur" in seg) and "start" not in seg
        if has_offset_dur:
            dur_val, _ = _pick_numeric(seg, ("dur", "duration"))
            offset_val, _ = _pick_numeric(seg, ("offset", "start"))
            if (dur_val is not None and dur_val >= 100.0) or (offset_val is not None and offset_val >= 10000.0):
                return True
    return False


def _normalize_segments(
    raw_segments: list[dict[str, Any]],
    *,
    force_ms: bool = False,
) -> list[NormalizedTranscriptSegment]:
    """Convert raw segment dicts into validated ``NormalizedTranscriptSegment`` objects."""
    in_ms = _uses_milliseconds(raw_segments, force_ms=force_ms)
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
    return normalized_segments


def _normalize_supreme_coder_item(video_id: str, item: dict[str, Any]) -> TranscriptResult | None:
    """Normalize a ``supreme_coder`` dataset item into ``TranscriptResult``."""
    raw_segments = _extract_raw_segments(item)
    if not raw_segments:
        return None

    normalized_segments = _normalize_segments(raw_segments)
    if not normalized_segments:
        return None

    raw_lang = item.get("languageCode") or item.get("language")
    language_code = raw_lang.strip() if isinstance(raw_lang, str) and raw_lang.strip() else None

    raw_count = item.get("snippetCount")
    snippet_count = (
        int(raw_count)
        if isinstance(raw_count, (int, float)) and not isinstance(raw_count, bool) and raw_count >= 0
        else len(normalized_segments)
    )

    raw_details = item.get("videoDetails")
    video_details = raw_details if isinstance(raw_details, dict) else None

    return TranscriptResult(
        external_video_id=video_id,
        provider="supreme_coder",
        is_auto_generated=_is_auto_generated(item),
        language_code=language_code,
        snippet_count=snippet_count,
        video_details=video_details,
        segments=normalized_segments,
    )


def _normalize_supadata_payload(video_id: str, payload: Any) -> TranscriptResult | None:
    """Normalize a Supadata ``/v1/youtube/transcript`` JSON payload into ``TranscriptResult``."""
    if not isinstance(payload, dict):
        return None

    raw_lang = payload.get("lang") or payload.get("languageCode")
    language_code = raw_lang.strip() if isinstance(raw_lang, str) and raw_lang.strip() else "en"

    content = payload.get("content")
    normalized_segments: list[NormalizedTranscriptSegment] = []
    if isinstance(content, str):
        cleaned = content.strip()
        if cleaned:
            normalized_segments = [NormalizedTranscriptSegment(text=cleaned, start=0.0, duration=0.0)]
    else:
        raw_segments = _extract_raw_segments(payload)
        if raw_segments:
            # Supadata segment offsets & durations are in milliseconds when offset is used.
            has_offset = any("offset" in seg and "start" not in seg for seg in raw_segments)
            normalized_segments = _normalize_segments(raw_segments, force_ms=has_offset)

    if not normalized_segments:
        return None

    return TranscriptResult(
        external_video_id=video_id,
        provider="supadata",
        is_auto_generated=_is_auto_generated(payload),
        language_code=language_code,
        snippet_count=len(normalized_segments),
        segments=normalized_segments,
    )


def _extract_run_meta(payload: Any) -> tuple[str | None, str | None]:
    """Extract (run_id, status) from an Apify actor run response."""
    if not isinstance(payload, dict):
        return None, None
    data = payload.get("data")
    source = data if isinstance(data, dict) else payload
    run_id = source.get("id")
    status = source.get("status")
    return (
        run_id.strip() if isinstance(run_id, str) and run_id.strip() else None,
        status.strip().upper() if isinstance(status, str) and status.strip() else None,
    )


def _post_apify_batch(
    session: requests.Session,
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    sleep_fn: Callable[[float], None] = time.sleep,
    monotonic_fn: Callable[[], float] = time.monotonic,
    poll_interval_seconds: float = POLL_INTERVAL_SECONDS,
    max_wait_seconds: float = MAX_RUN_WAIT_SECONDS,
    memory_mb: int | None = None,
) -> tuple[list[dict[str, Any]] | None, str | None]:
    """Start an async Apify actor run, poll until terminal status, and read dataset items."""
    post_kwargs: dict[str, Any] = {
        "json": payload,
        "headers": headers,
        "timeout": DEFAULT_TIMEOUT_SECONDS,
    }
    if memory_mb is not None:
        post_kwargs["params"] = {"memory": str(memory_mb)}
    try:
        start_resp = session.post(url, **post_kwargs)
    except requests.RequestException as exc:
        return None, f"RequestException: {exc}"

    if start_resp.status_code in _TRANSIENT_HTTP_STATUSES:
        return None, f"HTTP {start_resp.status_code}"

    if not (200 <= start_resp.status_code < 300):
        return None, f"HTTP {start_resp.status_code}: {start_resp.text[:200]}"

    try:
        start_data = start_resp.json()
    except ValueError as exc:
        return None, f"Invalid JSON response: {exc}"

    run_id, run_status = _extract_run_meta(start_data)
    if not run_id:
        return None, "Missing run_id in Apify start-run response"

    poll_url = ACTOR_RUN_URL_TEMPLATE.format(run_id=run_id)
    start_time = monotonic_fn()
    timed_out_polling = False

    while run_status not in _TERMINAL_RUN_STATUSES:
        if monotonic_fn() - start_time >= max_wait_seconds:
            timed_out_polling = True
            break
        sleep_fn(poll_interval_seconds)
        try:
            poll_resp = session.get(
                poll_url,
                headers=headers,
                timeout=DEFAULT_TIMEOUT_SECONDS,
            )
        except requests.RequestException:
            continue

        if poll_resp.status_code in _TRANSIENT_HTTP_STATUSES:
            continue

        if not (200 <= poll_resp.status_code < 300):
            return None, f"HTTP {poll_resp.status_code}: {poll_resp.text[:200]}"

        try:
            poll_data = poll_resp.json()
        except ValueError as exc:
            return None, f"Invalid JSON poll response: {exc}"

        _, next_status = _extract_run_meta(poll_data)
        if next_status is not None:
            run_status = next_status

    # Always read dataset items even on FAILED / TIMED-OUT / ABORTED runs.
    items_url = ACTOR_RUN_ITEMS_URL_TEMPLATE.format(run_id=run_id)
    try:
        items_resp = session.get(
            items_url,
            headers=headers,
            timeout=DEFAULT_TIMEOUT_SECONDS,
        )
    except requests.RequestException as exc:
        return None, f"RequestException reading dataset items: {exc}"

    if items_resp.status_code in _TRANSIENT_HTTP_STATUSES:
        return None, f"HTTP {items_resp.status_code}"

    if not (200 <= items_resp.status_code < 300):
        return None, f"HTTP {items_resp.status_code}: {items_resp.text[:200]}"

    try:
        data = items_resp.json()
    except ValueError as exc:
        return None, f"Invalid JSON dataset items response: {exc}"

    if isinstance(data, list):
        items = [item for item in data if isinstance(item, dict)]
    elif isinstance(data, dict):
        items = [data]
    else:
        return None, f"Unexpected dataset items payload type: {type(data).__name__}"

    if not items:
        if timed_out_polling:
            return None, f"Apify run polling timed out after {int(max_wait_seconds)}s"
        if run_status and run_status != "SUCCEEDED":
            return None, f"Apify run {run_status}"
        return None, f"Apify run {run_status or 'unknown'} returned empty dataset"

    return items, None


SupadataOutcome = Literal["ok", "no_transcript", "quota_exhausted", "failed"]


def _fetch_supadata_transcript(
    session: requests.Session,
    video_id: str,
    api_key: str,
) -> tuple[SupadataOutcome, TranscriptResult | None, str | None]:
    """Fetch a single native-only video transcript from Supadata Tier 2 fallback."""
    headers = {
        "x-api-key": api_key,
        "Accept": "application/json",
    }
    params = {
        "url": _youtube_url(video_id),
        "lang": "en",
        "mode": "native",
    }
    try:
        resp = session.get(
            SUPADATA_YOUTUBE_TRANSCRIPT_URL,
            params=params,
            headers=headers,
            timeout=SUPADATA_TIMEOUT_SECONDS,
        )
    except requests.RequestException as exc:
        return "failed", None, f"Supadata RequestException: {exc}"

    if resp.status_code == 206:
        detail = resp.text[:200].strip() if isinstance(resp.text, str) else ""
        reason = "Supadata transcript-unavailable (HTTP 206)"
        if detail:
            reason = f"{reason}: {detail}"
        return "no_transcript", None, reason

    if resp.status_code in {402, 429}:
        return "quota_exhausted", None, f"Supadata quota exhausted (HTTP {resp.status_code}): {resp.text[:200]}"

    if not (200 <= resp.status_code < 300):
        return "failed", None, f"Supadata HTTP {resp.status_code}: {resp.text[:200]}"

    try:
        payload = resp.json()
    except ValueError as exc:
        return "failed", None, f"Supadata invalid JSON response: {exc}"

    if isinstance(payload, dict) and payload.get("error") == "transcript-unavailable":
        msg = payload.get("message") or payload.get("details") or "transcript-unavailable"
        return "no_transcript", None, f"Supadata transcript-unavailable: {msg}"

    transcript = _normalize_supadata_payload(video_id, payload)
    if transcript is None:
        return "failed", None, "Supadata returned empty or unparseable transcript"

    return "ok", transcript, None


def fetch_transcripts_waterfall(
    video_ids: list[str],
    token: str | None = None,
    supadata_api_key: str | None = None,
    session: requests.Session | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    monotonic_fn: Callable[[], float] = time.monotonic,
    tier1_batch_size: int | None = None,
    supadata_max_per_run: int | None = None,
    apify_memory_mb: int | None = None,
    supadata_eligible_ids: set[str] | None = None,
) -> WaterfallResult:
    """Fetch English YouTube transcripts via ``supreme_coder`` (Tier 1) + Supadata (Tier 2).

    Tier 1 (``supreme_coder~youtube-transcript-scraper``) processes ``video_ids`` in
    batches of 10-25 URLs (default 25) via Apify's async run API, reading dataset items
    even on ``FAILED`` or ``TIMED-OUT`` runs. Permanent caption failures are recorded in
    ``no_transcript`` and NEVER routed to Tier 2. Batch-level Tier 1 failures mark all
    videos in the batch ``transcript_failed`` directly without cascading to Supadata.

    Videos where ``supreme_coder`` returns ``VideoUnplayable`` (bot check) or drops
    the URL from a completed/partial batch are routed to optional Tier 2 Supadata
    fallback (native captions only, capped at ``SUPADATA_MAX_PER_RUN`` requests per run)
    when ``SUPADATA_API_KEY`` is configured and (if ``supadata_eligible_ids`` is given)
    the video ID is eligible; otherwise they are marked ``transcript_failed`` with
    diagnostic context.
    """
    resolved_batch_size = _resolve_tier1_batch_size(tier1_batch_size)
    resolved_supadata_cap = _resolve_supadata_max_per_run(supadata_max_per_run)
    resolved_memory_mb = _resolve_apify_memory_mb(apify_memory_mb)

    unique_ids = list(dict.fromkeys(video_ids))
    result = WaterfallResult()
    if not unique_ids:
        return result

    resolved_token = _resolve_apify_token(token)
    resolved_supadata_key = _resolve_supadata_key(supadata_api_key)
    headers = _build_headers(resolved_token)

    fallback_queue: list[str] = []
    tier1_errors: dict[str, str] = {}

    session_ctx = nullcontext(session) if session is not None else requests.Session()
    with session_ctx as active_session:
        # Tier 1 Primary: supreme_coder~youtube-transcript-scraper (20-25 URLs per run)
        for batch in _chunked(unique_ids, resolved_batch_size):
            payload = {
                "urls": [{"url": _youtube_url(vid)} for vid in batch],
                "outputFormat": "json",
            }
            items, batch_err = _post_apify_batch(
                active_session,
                TIER1_ACTOR_URL,
                payload,
                headers,
                sleep_fn=sleep_fn,
                monotonic_fn=monotonic_fn,
                memory_mb=resolved_memory_mb,
            )
            if batch_err is not None or items is None:
                err_msg = batch_err or "Tier 1 empty response"
                for vid in batch:
                    result.transcript_failed[vid] = f"Tier 1 batch failed: {err_msg}"
                continue

            seen_in_batch: set[str] = set()
            for item in items:
                vid = _extract_item_video_id(item)
                if vid is None or vid not in batch or vid in seen_in_batch:
                    continue
                seen_in_batch.add(vid)

                transcript = _normalize_supreme_coder_item(vid, item)
                if transcript is not None:
                    result.transcripts[vid] = transcript
                    result.supreme_coder_ok += 1
                    continue

                perm_reason = _classify_permanent_failure(item)
                if perm_reason is not None:
                    result.no_transcript[vid] = perm_reason
                    continue

                err_text = _extract_error_text(item) or "Tier 1 empty or error payload"
                if _is_fallback_eligible_error(item):
                    fallback_queue.append(vid)
                    tier1_errors[vid] = err_text
                else:
                    result.transcript_failed[vid] = err_text

            if not seen_in_batch:
                for vid in batch:
                    result.transcript_failed[vid] = (
                        "Tier 1 batch failed: Apify run returned zero matched video items"
                    )
                continue

            for vid in batch:
                if vid not in seen_in_batch:
                    fallback_queue.append(vid)
                    tier1_errors[vid] = "Dropped URL from Tier 1 response"

        # Tier 2 Optional Fallback: Supadata (native-only, capped per run)
        supadata_calls = 0
        supadata_exhausted = False
        for vid in fallback_queue:
            tier1_err = tier1_errors.get(vid, "unknown")
            if supadata_eligible_ids is not None and vid not in supadata_eligible_ids:
                result.transcript_failed[vid] = (
                    f"Tier 1: {tier1_err} | Tier 2 deferred until final retry"
                )
                continue

            if not resolved_supadata_key:
                result.transcript_failed[vid] = (
                    f"{tier1_err} (Supadata fallback not configured)"
                )
                continue

            if supadata_exhausted:
                result.supadata_capped += 1
                result.transcript_failed[vid] = (
                    f"Tier 1: {tier1_err} | Tier 2 skipped: Supadata quota exhausted earlier in run"
                )
                continue

            if supadata_calls >= resolved_supadata_cap:
                result.supadata_capped += 1
                result.transcript_failed[vid] = (
                    f"Tier 1: {tier1_err} | Tier 2 skipped: SUPADATA_MAX_PER_RUN={resolved_supadata_cap} reached"
                )
                continue

            supadata_calls += 1
            outcome, supadata_transcript, supadata_err = _fetch_supadata_transcript(
                active_session,
                vid,
                resolved_supadata_key,
            )
            if outcome == "ok" and supadata_transcript is not None:
                result.transcripts[vid] = supadata_transcript
                result.supadata_ok += 1
            elif outcome == "no_transcript":
                result.no_transcript[vid] = supadata_err or "Supadata transcript-unavailable"
            elif outcome == "quota_exhausted":
                supadata_exhausted = True
                result.transcript_failed[vid] = (
                    f"Tier 1: {tier1_err} | Tier 2: {supadata_err or 'Supadata quota exhausted'}"
                )
            else:
                result.transcript_failed[vid] = (
                    f"Tier 1: {tier1_err} | Tier 2: {supadata_err or 'Supadata failed'}"
                )

    return result
