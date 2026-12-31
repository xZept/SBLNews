"""Segment-aware transcript chunking and halfvec(768) embedding CLI.

Joins published ``public.studies`` -> ``public.creator_videos`` ->
``public.video_transcripts`` (non-empty ``segments``) BEFORE slicing the top
``--limit`` (default 200) highest-signal videos, chunks transcripts into
~1,800-char (2,400-char hard cap) overlapping windows with HTML entity decoding
and timestamp clamping, embeds each chunk with ``gemini-embedding-001``
(``output_dimensionality=768``) using 429/5xx retry backoff, and upserts into
``public.video_transcript_chunks`` via service_role PostgREST.

Uses strictly ``requests``, ``pydantic``, and Python stdlib.
"""

from __future__ import annotations

import argparse
from collections.abc import Callable, Sequence
from datetime import datetime, timezone
import html
import logging
import math
import os
import random
import re
import sys
import time
from typing import Any

from pydantic import BaseModel, Field
import requests

logger = logging.getLogger("chunk_transcripts")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768

DEFAULT_LIMIT = 200
DEFAULT_BATCH_SIZE = 10
POSTGREST_IN_BATCH_SIZE = 40
POSTGREST_PAGE_SIZE = 500
DEFAULT_HTTP_TIMEOUT_SECONDS = 60
DEFAULT_POSTGREST_RETRIES = 3
_TRANSIENT_POSTGREST_STATUSES = {502, 503, 504}

TARGET_CHUNK_CHARS = 1800
HARD_MAX_CHUNK_CHARS = 2400
DB_MAX_CHUNK_CHARS = 3000
MIN_CHUNK_CHARS = 20
DEFAULT_OVERLAP_SEGMENTS = 2

MAX_GEMINI_RETRIES = 5
MAX_GEMINI_BACKOFF_SECONDS = 60.0
_TRANSIENT_GEMINI_STATUSES = {408, 429, 500, 502, 503, 504}
PACE_MIN_SECONDS = 0.25
PACE_MAX_SECONDS = 0.6


class GeminiDailyQuotaExhausted(RuntimeError):
    """Raised when Gemini reports daily quota exhaustion or exhausts 429 retries."""


class GeminiTransientUnavailableError(RuntimeError):
    """Raised when Gemini remains unavailable after exhausting transient retries."""


class PublishedStudySignalRow(BaseModel):
    """Projected row from ``public.studies`` for deterministic signal ranking."""

    id: str
    youtube_video_id: str
    published_at: str
    duration_seconds: int | None = None
    has_research_anchor: bool = False
    cites_meta_analysis: bool = False
    cites_human_rct: bool = False
    matched_guideline_slugs: list[str] = Field(default_factory=list)
    is_trained_population: bool = False
    upvote_count: int = 0
    comment_count: int = 0


class CreatorVideoLookupRow(BaseModel):
    """Projected row from ``public.creator_videos``."""

    id: str
    external_video_id: str
    duration_seconds: int | None = None


class TranscriptSegment(BaseModel):
    """Normalized caption segment."""

    text: str
    start: float = Field(ge=0.0)
    duration: float = Field(default=0.0, ge=0.0)


class TranscriptChunkDraft(BaseModel):
    """Pre-embedding transcript chunk validated against DB invariants."""

    study_id: str
    video_id: str
    youtube_video_id: str
    chunk_index: int = Field(ge=0)
    start_seconds: int = Field(ge=0)
    end_seconds: int = Field(ge=0)
    chunk_text: str = Field(min_length=MIN_CHUNK_CHARS, max_length=DB_MAX_CHUNK_CHARS)


class ChunkRunSummary(BaseModel):
    """CLI execution summary."""

    eligible_videos: int = 0
    selected_videos: int = 0
    skipped_already_chunked: int = 0
    skipped_short_transcript: int = 0
    processed_videos: int = 0
    chunks_generated: int = 0
    chunks_upserted: int = 0
    dry_run: bool = False
    quota_exhausted: bool = False


def batched_ids(items: Sequence[str], batch_size: int = POSTGREST_IN_BATCH_SIZE) -> list[list[str]]:
    """Split IDs into chunks of at most ``min(batch_size, 40)`` to prevent 414 URI Too Long."""
    safe_size = max(1, min(int(batch_size), POSTGREST_IN_BATCH_SIZE))
    return [list(items[i : i + safe_size]) for i in range(0, len(items), safe_size)]


def compute_signal_score(study: PublishedStudySignalRow) -> float:
    """Compute deterministic quality/signal score matching SPEC R4."""
    guideline_count = min(len(study.matched_guideline_slugs or []), 5)
    return (
        3.0 * float(bool(study.has_research_anchor))
        + 2.0 * float(bool(study.cites_meta_analysis))
        + 2.0 * float(bool(study.cites_human_rct))
        + 2.0 * float(guideline_count)
        + 1.0 * float(bool(study.is_trained_population))
        + 0.5 * float(study.upvote_count or 0)
        + 0.5 * float(study.comment_count or 0)
    )


def _parse_published_sort_timestamp(published_at: str) -> float:
    raw = (published_at or "").strip()
    if not raw:
        return 0.0
    normalized = raw[:-1] + "+00:00" if raw.endswith("Z") else raw
    try:
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except ValueError:
        return 0.0


def rank_studies_for_chunking(
    eligible_studies: Sequence[PublishedStudySignalRow],
    limit: int = DEFAULT_LIMIT,
) -> list[PublishedStudySignalRow]:
    """Deterministically rank eligible (published + transcribed) studies and slice top ``limit``."""
    if limit <= 0:
        return []
    ranked = sorted(
        eligible_studies,
        key=lambda s: (
            compute_signal_score(s),
            _parse_published_sort_timestamp(s.published_at),
            s.id,
        ),
        reverse=True,
    )
    return ranked[:limit]


def _normalize_caption_text(raw_text: str) -> str:
    decoded = html.unescape(raw_text or "")
    return re.sub(r"\s+", " ", decoded).strip()


def clamp_chunk_timestamps(
    raw_start: float,
    raw_end: float,
    duration_seconds: int | None = None,
) -> tuple[int, int]:
    """Clamp ``start_seconds`` (>= 0) first, then ``end_seconds`` (>= start_seconds, <= duration)."""
    start_floor = max(0, int(math.floor(raw_start)))
    end_ceil = max(0, int(math.ceil(raw_end)))
    if duration_seconds is not None and duration_seconds >= 0:
        clamped_start = min(start_floor, duration_seconds)
        clamped_end = max(clamped_start, min(end_ceil, duration_seconds))
        return clamped_start, clamped_end
    clamped_start = start_floor
    clamped_end = max(clamped_start, end_ceil)
    return clamped_start, clamped_end


def _split_oversized_text(text: str, max_chars: int) -> list[str]:
    """Split an unusually long single segment cleanly at word boundaries <= ``max_chars``."""
    words = text.split(" ")
    parts: list[str] = []
    current: list[str] = []
    current_len = 0

    for word in words:
        if not word:
            continue
        if len(word) > max_chars:
            if current:
                parts.append(" ".join(current))
                current = []
                current_len = 0
            for i in range(0, len(word), max_chars):
                parts.append(word[i : i + max_chars])
            continue
        added_len = len(word) if not current else len(word) + 1
        if current and current_len + added_len > max_chars:
            parts.append(" ".join(current))
            current = [word]
            current_len = len(word)
        else:
            current.append(word)
            current_len += added_len

    if current:
        parts.append(" ".join(current))
    return parts


def chunk_transcript_segments(
    segments: Sequence[TranscriptSegment | dict[str, Any]],
    *,
    study_id: str,
    video_id: str,
    youtube_video_id: str,
    duration_seconds: int | None = None,
    target_chars: int = TARGET_CHUNK_CHARS,
    max_chars: int = HARD_MAX_CHUNK_CHARS,
    overlap_segments: int = DEFAULT_OVERLAP_SEGMENTS,
) -> list[TranscriptChunkDraft]:
    """Decode, normalize, chunk, overlap, merge <20-char tails, and clamp timestamps."""
    safe_target = max(MIN_CHUNK_CHARS, min(target_chars, max_chars))
    safe_max = max(MIN_CHUNK_CHARS, min(max_chars, DB_MAX_CHUNK_CHARS))

    cleaned_segments: list[tuple[str, float, float]] = []
    for raw_seg in segments:
        if isinstance(raw_seg, TranscriptSegment):
            raw_text = raw_seg.text
            raw_start = raw_seg.start
            raw_dur = raw_seg.duration
        elif isinstance(raw_seg, dict):
            raw_text = str(raw_seg.get("text", ""))
            try:
                raw_start = float(raw_seg.get("start", 0.0) or 0.0)
            except (TypeError, ValueError):
                raw_start = 0.0
            try:
                raw_dur = float(raw_seg.get("duration", 0.0) or 0.0)
            except (TypeError, ValueError):
                raw_dur = 0.0
        else:
            continue

        norm_text = _normalize_caption_text(raw_text)
        if not norm_text:
            continue

        seg_start = max(0.0, raw_start)
        seg_end = seg_start + max(0.0, raw_dur)

        if len(norm_text) <= safe_max:
            cleaned_segments.append((norm_text, seg_start, seg_end))
        else:
            pieces = _split_oversized_text(norm_text, safe_max)
            total_len = max(1, len(norm_text))
            offset_cursor = 0
            seg_span = max(0.0, seg_end - seg_start)
            for piece in pieces:
                piece_start = seg_start + (seg_span * (offset_cursor / total_len))
                offset_cursor += len(piece) + 1
                piece_end = seg_start + (seg_span * min(1.0, offset_cursor / total_len))
                cleaned_segments.append((piece, piece_start, max(piece_start, piece_end)))

    if not cleaned_segments:
        return []

    # Build overlapping windows as (start_seg_idx, end_seg_idx) inclusive
    windows: list[tuple[int, int]] = []
    n = len(cleaned_segments)
    idx = 0
    while idx < n:
        cur_end = idx
        cur_len = len(cleaned_segments[idx][0])
        while cur_end + 1 < n:
            next_text = cleaned_segments[cur_end + 1][0]
            projected_len = cur_len + 1 + len(next_text)
            if projected_len > safe_max:
                break
            if cur_len >= safe_target:
                break
            cur_end += 1
            cur_len = projected_len

        windows.append((idx, cur_end))
        if cur_end >= n - 1:
            break

        window_len = cur_end - idx + 1
        overlap = max(0, min(overlap_segments, window_len - 1))
        # Ensure overlap does not consume more than half the chunk's chars
        while overlap > 0:
            overlap_chars = sum(
                len(cleaned_segments[j][0])
                for j in range(cur_end - overlap + 1, cur_end + 1)
            )
            if overlap_chars <= safe_target // 2:
                break
            overlap -= 1
        next_idx = cur_end + 1 - overlap
        idx = max(idx + 1, next_idx)

    # Materialize chunk records and merge any trailing (or short) < 20-char chunks
    merged_windows: list[tuple[int, int]] = list(windows)
    while len(merged_windows) > 1:
        last_start, last_end = merged_windows[-1]
        last_text = " ".join(cleaned_segments[j][0] for j in range(last_start, last_end + 1)).strip()
        if len(last_text) >= MIN_CHUNK_CHARS:
            break
        prev_start, prev_end = merged_windows[-2]
        combined_end = max(prev_end, last_end)
        combined_text = " ".join(cleaned_segments[j][0] for j in range(prev_start, combined_end + 1)).strip()
        if len(combined_text) <= DB_MAX_CHUNK_CHARS:
            merged_windows[-2] = (prev_start, combined_end)
            merged_windows.pop()
        else:
            # Cannot merge within DB cap; drop tiny trailing fragment
            merged_windows.pop()

    drafts: list[TranscriptChunkDraft] = []
    for seg_start_idx, seg_end_idx in merged_windows:
        text = " ".join(cleaned_segments[j][0] for j in range(seg_start_idx, seg_end_idx + 1)).strip()
        if len(text) < MIN_CHUNK_CHARS:
            continue
        if len(text) > DB_MAX_CHUNK_CHARS:
            text = text[:DB_MAX_CHUNK_CHARS].rstrip()
        if len(text) < MIN_CHUNK_CHARS:
            continue

        raw_start = cleaned_segments[seg_start_idx][1]
        raw_end = max(cleaned_segments[j][2] for j in range(seg_start_idx, seg_end_idx + 1))
        start_sec, end_sec = clamp_chunk_timestamps(
            raw_start,
            raw_end,
            duration_seconds=duration_seconds,
        )
        drafts.append(
            TranscriptChunkDraft(
                study_id=study_id,
                video_id=video_id,
                youtube_video_id=youtube_video_id,
                chunk_index=len(drafts),
                start_seconds=start_sec,
                end_seconds=end_sec,
                chunk_text=text,
            )
        )

    return drafts


class PostgrestChunkClient:
    """Service-role PostgREST client for transcript chunking & backfill."""

    def __init__(
        self,
        supabase_url: str,
        service_role_key: str,
        session: requests.Session | None = None,
        timeout: int = DEFAULT_HTTP_TIMEOUT_SECONDS,
        max_retries: int = DEFAULT_POSTGREST_RETRIES,
        sleep_fn: Callable[[float], None] = time.sleep,
        rng: random.Random | None = None,
    ) -> None:
        self.rest_url = f"{supabase_url.rstrip('/')}/rest/v1"
        self.service_role_key = service_role_key
        self.session = session or requests.Session()
        self.timeout = timeout
        self.max_retries = max_retries
        self.sleep_fn = sleep_fn
        self.rng = rng or random.Random()

    def _headers(
        self,
        prefer: str | None = None,
        *,
        close_connection: bool = False,
    ) -> dict[str, str]:
        headers = {
            "apikey": self.service_role_key,
            "Authorization": f"Bearer {self.service_role_key}",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer
        if close_connection:
            headers["Connection"] = "close"
        return headers

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        prefer: str | None = None,
        json_body: Any = None,
    ) -> requests.Response:
        url = f"{self.rest_url}/{path.lstrip('/')}"
        sender = getattr(self.session, method.lower())

        for attempt in range(self.max_retries + 1):
            headers = self._headers(prefer=prefer, close_connection=attempt > 0)
            kwargs: dict[str, Any] = {
                "params": params,
                "headers": headers,
                "timeout": self.timeout,
            }
            if json_body is not None:
                kwargs["json"] = json_body

            try:
                resp = sender(url, **kwargs)
            except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
                if attempt >= self.max_retries:
                    raise
                backoff = (2**attempt) + self.rng.uniform(0.0, 1.0)
                logger.warning(
                    "PostgREST %s %s failed (%s); retrying in %.2fs.",
                    method.upper(),
                    path,
                    exc,
                    backoff,
                )
                self.sleep_fn(backoff)
                continue

            if resp.status_code in _TRANSIENT_POSTGREST_STATUSES:
                if attempt >= self.max_retries:
                    resp.raise_for_status()
                backoff = (2**attempt) + self.rng.uniform(0.0, 1.0)
                logger.warning(
                    "PostgREST %s %s returned HTTP %s; retrying in %.2fs.",
                    method.upper(),
                    path,
                    resp.status_code,
                    backoff,
                )
                self.sleep_fn(backoff)
                continue

            if resp.status_code >= 400:
                snippet = (resp.text or "")[:400]
                logger.error(
                    "PostgREST %s %s failed HTTP %s: %s",
                    method.upper(),
                    path,
                    resp.status_code,
                    snippet,
                )
                resp.raise_for_status()
            return resp

        raise RuntimeError("Unreachable PostgREST retry state.")

    def fetch_published_studies(self) -> list[PublishedStudySignalRow]:
        """Paginate all published ``public.studies`` rows with explicit signal columns."""
        rows: list[PublishedStudySignalRow] = []
        offset = 0
        while True:
            resp = self._request(
                "GET",
                "studies",
                params={
                    "select": (
                        "id,youtube_video_id,published_at,duration_seconds,"
                        "has_research_anchor,cites_meta_analysis,cites_human_rct,"
                        "matched_guideline_slugs,is_trained_population,"
                        "upvote_count,comment_count"
                    ),
                    "publication_status": "eq.published",
                    "youtube_video_id": "not.is.null",
                    "order": "published_at.desc,id.desc",
                    "limit": str(POSTGREST_PAGE_SIZE),
                    "offset": str(offset),
                },
            )
            batch = [PublishedStudySignalRow.model_validate(item) for item in resp.json()]
            rows.extend(batch)
            if len(batch) < POSTGREST_PAGE_SIZE:
                break
            offset += POSTGREST_PAGE_SIZE
        return rows

    def fetch_creator_videos_by_external_ids(
        self,
        external_ids: Sequence[str],
        *,
        in_batch_size: int = POSTGREST_IN_BATCH_SIZE,
    ) -> dict[str, CreatorVideoLookupRow]:
        """Fetch ``creator_videos`` rows in <= 40-ID ``in.(...)`` batches."""
        result: dict[str, CreatorVideoLookupRow] = {}
        unique_ids = list(dict.fromkeys(eid for eid in external_ids if eid))
        for batch in batched_ids(unique_ids, in_batch_size):
            resp = self._request(
                "GET",
                "creator_videos",
                params={
                    "select": "id,external_video_id,duration_seconds",
                    "external_video_id": f"in.({','.join(batch)})",
                },
            )
            for item in resp.json():
                row = CreatorVideoLookupRow.model_validate(item)
                result[row.external_video_id] = row
        return result

    def fetch_transcripts_by_video_ids(
        self,
        video_ids: Sequence[str],
        *,
        in_batch_size: int = POSTGREST_IN_BATCH_SIZE,
    ) -> dict[str, list[TranscriptSegment]]:
        """Fetch non-empty ``video_transcripts.segments`` in <= 40-ID ``in.(...)`` batches."""
        result: dict[str, list[TranscriptSegment]] = {}
        unique_ids = list(dict.fromkeys(vid for vid in video_ids if vid))
        for batch in batched_ids(unique_ids, in_batch_size):
            resp = self._request(
                "GET",
                "video_transcripts",
                params={
                    "select": "video_id,segments",
                    "video_id": f"in.({','.join(batch)})",
                },
            )
            for item in resp.json():
                if not isinstance(item, dict):
                    continue
                vid = item.get("video_id")
                raw_segments = item.get("segments")
                if not isinstance(vid, str) or not isinstance(raw_segments, list) or not raw_segments:
                    continue
                parsed_segments: list[TranscriptSegment] = []
                for seg in raw_segments:
                    if not isinstance(seg, dict):
                        continue
                    text = str(seg.get("text", "")).strip()
                    if not text:
                        continue
                    try:
                        parsed_segments.append(
                            TranscriptSegment(
                                text=text,
                                start=max(0.0, float(seg.get("start", 0.0) or 0.0)),
                                duration=max(0.0, float(seg.get("duration", 0.0) or 0.0)),
                            )
                        )
                    except (TypeError, ValueError):
                        continue
                if parsed_segments:
                    result[vid] = parsed_segments
        return result

    def fetch_already_chunked_video_ids(
        self,
        video_ids: Sequence[str],
        *,
        in_batch_size: int = POSTGREST_IN_BATCH_SIZE,
    ) -> set[str]:
        """Return ``video_id``s that already have rows in ``public.video_transcript_chunks``."""
        chunked: set[str] = set()
        unique_ids = list(dict.fromkeys(vid for vid in video_ids if vid))
        for batch in batched_ids(unique_ids, in_batch_size):
            resp = self._request(
                "GET",
                "video_transcript_chunks",
                params={
                    "select": "video_id",
                    "video_id": f"in.({','.join(batch)})",
                },
            )
            for item in resp.json():
                if isinstance(item, dict) and isinstance(item.get("video_id"), str):
                    chunked.add(item["video_id"])
        return chunked

    def delete_chunks_for_video(self, video_id: str) -> None:
        """Delete existing chunks for ``video_id`` prior to ``--force`` re-upsert."""
        self._request(
            "DELETE",
            "video_transcript_chunks",
            params={"video_id": f"eq.{video_id}"},
            prefer="return=minimal",
        )

    def upsert_chunks(self, rows: Sequence[dict[str, Any]]) -> None:
        """Upsert chunk rows into ``public.video_transcript_chunks``."""
        if not rows:
            return
        self._request(
            "POST",
            "video_transcript_chunks",
            params={"on_conflict": "video_id,chunk_index"},
            prefer="resolution=merge-duplicates,return=minimal",
            json_body=list(rows),
        )


def _is_daily_quota_error(status_code: int, body_text: str) -> bool:
    lowered = (body_text or "").lower()
    has_resource_exhausted = "resource_exhausted" in lowered
    has_daily_indicator = any(
        marker in lowered
        for marker in ("daily", "per day", "requestsperday", "quota_exceeded", "limit: 0")
    )
    if has_resource_exhausted and (has_daily_indicator or "quota" in lowered):
        return True
    if status_code == 429 and has_daily_indicator:
        return True
    return False


def _gemini_retry_backoff(
    attempt: int,
    rng: random.Random,
    retry_after_header: str | None = None,
) -> float:
    if retry_after_header:
        try:
            retry_after = float(retry_after_header.strip())
            if retry_after >= 0:
                return min(MAX_GEMINI_BACKOFF_SECONDS, retry_after) + rng.uniform(0.0, 1.5)
        except ValueError:
            pass
    base = min(MAX_GEMINI_BACKOFF_SECONDS, float(2 ** (attempt + 1)))
    return base + rng.uniform(0.0, 1.5)


def embed_chunk_with_gemini(
    session: requests.Session,
    api_key: str,
    chunk_text: str,
    *,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
    timeout: int = DEFAULT_HTTP_TIMEOUT_SECONDS,
) -> list[float]:
    """Generate a 768-dim embedding via ``gemini-embedding-001`` with 429/5xx retry backoff."""
    active_rng = rng or random.Random()
    url = f"{GEMINI_API_BASE}/models/{GEMINI_EMBEDDING_MODEL}:embedContent"
    headers = {
        "x-goog-api-key": api_key,
        "Content-Type": "application/json",
    }
    payload = {
        "model": f"models/{GEMINI_EMBEDDING_MODEL}",
        "content": {"parts": [{"text": chunk_text}]},
        "taskType": "RETRIEVAL_DOCUMENT",
        "outputDimensionality": EMBEDDING_DIMENSIONS,
    }

    for attempt in range(MAX_GEMINI_RETRIES + 1):
        try:
            resp = session.post(url, headers=headers, json=payload, timeout=timeout)
        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
            if attempt >= MAX_GEMINI_RETRIES:
                raise GeminiTransientUnavailableError(
                    f"Gemini embedding request failed after {MAX_GEMINI_RETRIES} retries: {exc}"
                ) from exc
            backoff = _gemini_retry_backoff(attempt, active_rng)
            logger.warning(
                "Gemini embedContent network error (%s) attempt %d/%d; retrying in %.2fs.",
                exc,
                attempt + 1,
                MAX_GEMINI_RETRIES,
                backoff,
            )
            sleep_fn(backoff)
            continue

        if 200 <= resp.status_code < 300:
            data = resp.json()
            values = data.get("embedding", {}).get("values")
            if not isinstance(values, list) or len(values) != EMBEDDING_DIMENSIONS:
                raise RuntimeError(
                    f"Expected {EMBEDDING_DIMENSIONS}-dim embedding, got "
                    f"{len(values) if isinstance(values, list) else type(values).__name__}."
                )
            return [float(v) for v in values]

        body_text = resp.text or ""
        if _is_daily_quota_error(resp.status_code, body_text):
            raise GeminiDailyQuotaExhausted(
                f"Gemini daily quota exhausted (HTTP {resp.status_code}): {body_text[:200]}"
            )

        if resp.status_code in _TRANSIENT_GEMINI_STATUSES:
            if attempt >= MAX_GEMINI_RETRIES:
                if resp.status_code == 429:
                    raise GeminiDailyQuotaExhausted(
                        f"Gemini HTTP 429 persisted after {MAX_GEMINI_RETRIES} retries."
                    )
                raise GeminiTransientUnavailableError(
                    f"Gemini HTTP {resp.status_code} persisted after {MAX_GEMINI_RETRIES} retries."
                )
            retry_after = resp.headers.get("Retry-After") if getattr(resp, "headers", None) else None
            backoff = _gemini_retry_backoff(attempt, active_rng, retry_after_header=retry_after)
            logger.warning(
                "Gemini embedContent returned HTTP %s (attempt %d/%d); retrying in %.2fs.",
                resp.status_code,
                attempt + 1,
                MAX_GEMINI_RETRIES,
                backoff,
            )
            sleep_fn(backoff)
            continue

        resp.raise_for_status()

    raise RuntimeError("Unreachable Gemini embedding retry state.")


def format_halfvec_literal(values: Sequence[float]) -> str:
    """Format a 768-dim float vector as PostgREST halfvec text literal ``[v1,v2,...]``."""
    return "[" + ",".join(f"{float(v):.6f}" for v in values) + "]"


GEMINI_EMBED_BATCH_SIZE = 50


def embed_chunks_batch_with_gemini(
    session: requests.Session,
    api_key: str,
    chunk_texts: Sequence[str],
    *,
    batch_size: int = GEMINI_EMBED_BATCH_SIZE,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
    timeout: int = DEFAULT_HTTP_TIMEOUT_SECONDS,
) -> list[list[float]]:
    """Embed chunks via ``batchEmbedContents`` (<= 50/req) with 429/5xx retry backoff."""
    if not chunk_texts:
        return []
    safe_batch = max(1, min(int(batch_size), 100))
    active_rng = rng or random.Random()
    url = f"{GEMINI_API_BASE}/models/{GEMINI_EMBEDDING_MODEL}:batchEmbedContents"
    headers = {
        "x-goog-api-key": api_key,
        "Content-Type": "application/json",
    }

    all_embeddings: list[list[float]] = []
    for batch_idx, offset in enumerate(range(0, len(chunk_texts), safe_batch)):
        if batch_idx > 0:
            sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))
        batch_texts = list(chunk_texts[offset : offset + safe_batch])
        payload = {
            "requests": [
                {
                    "model": f"models/{GEMINI_EMBEDDING_MODEL}",
                    "content": {"parts": [{"text": text}]},
                    "taskType": "RETRIEVAL_DOCUMENT",
                    "outputDimensionality": EMBEDDING_DIMENSIONS,
                }
                for text in batch_texts
            ]
        }

        for attempt in range(MAX_GEMINI_RETRIES + 1):
            try:
                resp = session.post(url, headers=headers, json=payload, timeout=timeout)
            except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
                if attempt >= MAX_GEMINI_RETRIES:
                    raise GeminiTransientUnavailableError(
                        f"Gemini batchEmbedContents request failed after {MAX_GEMINI_RETRIES} retries: {exc}"
                    ) from exc
                backoff = _gemini_retry_backoff(attempt, active_rng)
                logger.warning(
                    "Gemini batchEmbedContents network error (%s) attempt %d/%d; retrying in %.2fs.",
                    exc,
                    attempt + 1,
                    MAX_GEMINI_RETRIES,
                    backoff,
                )
                sleep_fn(backoff)
                continue

            if 200 <= resp.status_code < 300:
                data = resp.json()
                raw_embeddings = data.get("embeddings")
                if not isinstance(raw_embeddings, list) or len(raw_embeddings) != len(batch_texts):
                    raise RuntimeError(
                        f"Expected {len(batch_texts)} batch embeddings, got "
                        f"{len(raw_embeddings) if isinstance(raw_embeddings, list) else type(raw_embeddings).__name__}."
                    )
                for item in raw_embeddings:
                    values = item.get("values") if isinstance(item, dict) else None
                    if not isinstance(values, list) or len(values) != EMBEDDING_DIMENSIONS:
                        raise RuntimeError(
                            f"Expected {EMBEDDING_DIMENSIONS}-dim batch embedding item, got "
                            f"{len(values) if isinstance(values, list) else type(values).__name__}."
                        )
                    all_embeddings.append([float(v) for v in values])
                break

            body_text = resp.text or ""
            if _is_daily_quota_error(resp.status_code, body_text):
                raise GeminiDailyQuotaExhausted(
                    f"Gemini daily quota exhausted (HTTP {resp.status_code}): {body_text[:200]}"
                )

            if resp.status_code in _TRANSIENT_GEMINI_STATUSES:
                if attempt >= MAX_GEMINI_RETRIES:
                    if resp.status_code == 429:
                        raise GeminiDailyQuotaExhausted(
                            f"Gemini HTTP 429 persisted after {MAX_GEMINI_RETRIES} retries."
                        )
                    raise GeminiTransientUnavailableError(
                        f"Gemini HTTP {resp.status_code} persisted after {MAX_GEMINI_RETRIES} retries."
                    )
                retry_after = resp.headers.get("Retry-After") if getattr(resp, "headers", None) else None
                backoff = _gemini_retry_backoff(attempt, active_rng, retry_after_header=retry_after)
                logger.warning(
                    "Gemini batchEmbedContents returned HTTP %s (attempt %d/%d); retrying in %.2fs.",
                    resp.status_code,
                    attempt + 1,
                    MAX_GEMINI_RETRIES,
                    backoff,
                )
                sleep_fn(backoff)
                continue

            resp.raise_for_status()

    return all_embeddings


def run_chunk_backfill(
    supabase_url: str,
    service_role_key: str,
    gemini_api_key: str | None = None,
    *,
    limit: int = DEFAULT_LIMIT,
    batch_size: int = DEFAULT_BATCH_SIZE,
    dry_run: bool = False,
    force: bool = False,
    session: requests.Session | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
) -> ChunkRunSummary:
    """Execute pre-filtered top-N selection, chunking, embedding, and upsert."""
    if limit < 1:
        raise ValueError(f"--limit must be >= 1 (got {limit})")
    if batch_size < 1:
        raise ValueError(f"--batch-size must be >= 1 (got {batch_size})")
    if not dry_run and not (gemini_api_key and gemini_api_key.strip()):
        raise ValueError("GEMINI_API_KEY is required when --dry-run is false.")

    active_session = session or requests.Session()
    active_rng = rng or random.Random()
    pg = PostgrestChunkClient(
        supabase_url=supabase_url,
        service_role_key=service_role_key,
        session=active_session,
        sleep_fn=sleep_fn,
        rng=active_rng,
    )

    summary = ChunkRunSummary(dry_run=dry_run)

    # 1. Fetch published studies, join creator_videos -> video_transcripts BEFORE slicing top N.
    published_studies = pg.fetch_published_studies()
    if not published_studies:
        return summary

    videos_by_ext = pg.fetch_creator_videos_by_external_ids(
        [s.youtube_video_id for s in published_studies]
    )
    transcripts_by_video = pg.fetch_transcripts_by_video_ids(
        [v.id for v in videos_by_ext.values()]
    )

    eligible_studies: list[PublishedStudySignalRow] = []
    for study in published_studies:
        video = videos_by_ext.get(study.youtube_video_id)
        if video is None:
            continue
        segments = transcripts_by_video.get(video.id)
        if not segments:
            continue
        eligible_studies.append(study)

    summary.eligible_videos = len(eligible_studies)
    if not eligible_studies:
        return summary

    # 2. Slice deterministic top-N ONLY AFTER transcript availability join.
    selected_studies = rank_studies_for_chunking(eligible_studies, limit=limit)
    summary.selected_videos = len(selected_studies)

    already_chunked: set[str] = set()
    if not force:
        selected_video_ids = [
            videos_by_ext[s.youtube_video_id].id
            for s in selected_studies
            if s.youtube_video_id in videos_by_ext
        ]
        already_chunked = pg.fetch_already_chunked_video_ids(selected_video_ids)

    for study in selected_studies:
        video = videos_by_ext[study.youtube_video_id]
        if not force and video.id in already_chunked:
            summary.skipped_already_chunked += 1
            continue

        segments = transcripts_by_video[video.id]
        effective_duration = (
            study.duration_seconds
            if study.duration_seconds is not None
            else video.duration_seconds
        )
        drafts = chunk_transcript_segments(
            segments,
            study_id=study.id,
            video_id=video.id,
            youtube_video_id=study.youtube_video_id,
            duration_seconds=effective_duration,
        )
        if not drafts:
            summary.skipped_short_transcript += 1
            continue

        summary.chunks_generated += len(drafts)

        if dry_run:
            summary.processed_videos += 1
            continue

        try:
            if summary.processed_videos > 0:
                sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))
            embeddings = embed_chunks_batch_with_gemini(
                session=active_session,
                api_key=gemini_api_key or "",
                chunk_texts=[draft.chunk_text for draft in drafts],
                sleep_fn=sleep_fn,
                rng=active_rng,
            )
            upsert_payloads = [
                {
                    "study_id": draft.study_id,
                    "video_id": draft.video_id,
                    "youtube_video_id": draft.youtube_video_id,
                    "chunk_index": draft.chunk_index,
                    "start_seconds": draft.start_seconds,
                    "end_seconds": draft.end_seconds,
                    "chunk_text": draft.chunk_text,
                    "embedding": format_halfvec_literal(embedding),
                }
                for draft, embedding in zip(drafts, embeddings, strict=True)
            ]

            if force:
                pg.delete_chunks_for_video(video.id)

            for i in range(0, len(upsert_payloads), batch_size):
                pg.upsert_chunks(upsert_payloads[i : i + batch_size])
                summary.chunks_upserted += len(upsert_payloads[i : i + batch_size])

            summary.processed_videos += 1

        except GeminiDailyQuotaExhausted as exc:
            logger.warning("Stopping backfill cleanly on Gemini quota exhaustion: %s", exc)
            summary.quota_exhausted = True
            break

    return summary


def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Chunk & embed top published creator transcripts into video_transcript_chunks."
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_LIMIT,
        help=f"Maximum number of highest-signal transcribed videos to index (default {DEFAULT_LIMIT}).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_BATCH_SIZE,
        help=f"Upsert batch size per PostgREST request (default {DEFAULT_BATCH_SIZE}).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        default=False,
        help="Select and chunk videos without calling Gemini embeddings or writing to Supabase.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        default=False,
        help="Delete and re-embed existing chunks for selected videos.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    parser = _build_arg_parser()
    args = parser.parse_args(argv)

    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    gemini_api_key = os.environ.get("GEMINI_API_KEY", "").strip() or None

    if not supabase_url or not service_role_key:
        logger.error("Missing required SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.")
        return 1
    if not args.dry_run and not gemini_api_key:
        logger.error("Missing required GEMINI_API_KEY (or pass --dry-run).")
        return 1

    try:
        summary = run_chunk_backfill(
            supabase_url=supabase_url,
            service_role_key=service_role_key,
            gemini_api_key=gemini_api_key,
            limit=args.limit,
            batch_size=args.batch_size,
            dry_run=args.dry_run,
            force=args.force,
        )
        logger.info("Chunk backfill summary: %s", summary.model_dump_json())
        return 0
    except Exception as exc:
        logger.exception("Chunk backfill failed: %s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
