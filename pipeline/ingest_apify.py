"""Two-tier Apify transcript ingestion and paced Gemini extraction CLI.

Drains pre-transcribed ``creator_videos`` first (using cached ``video_transcripts``
without re-calling Apify), dequeues ``discovered`` videos up to ``--max-videos``,
fetches English transcripts via ``providers.apify_transcripts.fetch_transcripts_waterfall``,
runs paced Gemini ``v1beta`` REST structured extraction (``gemini-3.5-flash-lite``) and
768-dim embeddings (``gemini-embedding-001``), syncs ``guideline_diffs`` + ``/admin/review``
bridge tables, and records ``pipeline_runs`` telemetry + Discord webhook summary.

Uses strictly ``requests``, ``pydantic``, Python stdlib, and ``providers.apify_transcripts``.
"""

from __future__ import annotations

import argparse
from collections.abc import Callable, Sequence
from datetime import datetime, timedelta, timezone
import json
import logging
import os
import random
import re
import sys
import time
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    Field,
    HttpUrl,
    StringConstraints,
    ValidationError,
    model_validator,
)
import requests

from providers.apify_transcripts import (
    NormalizedTranscript,
    NormalizedTranscriptSegment,
    fetch_transcripts_waterfall,
)

logger = logging.getLogger("ingest_apify")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
GEMINI_EXTRACTION_MODEL = "gemini-3.5-flash-lite"
GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768

DEFAULT_HTTP_TIMEOUT_SECONDS = 60
DEFAULT_POSTGREST_RETRIES = 3
_TRANSIENT_POSTGREST_STATUSES = {502, 503, 504}
_POSTGREST_ERROR_BODY_MAX_CHARS = 500
_POSTGREST_SCHEMA_ERROR_CODES = ("PGRST204", "PGRST205", "42703", "42P01")
MAX_TRANSCRIPT_CHARS = 60_000
MAX_DESCRIPTION_CHARS = 2_500

PACE_MIN_SECONDS = 6.0
PACE_MAX_SECONDS = 8.0
MAX_GEMINI_RETRIES = 5
MAX_GEMINI_BACKOFF_SECONDS = 60.0
_TRANSIENT_GEMINI_STATUSES = {408, 429, 500, 502, 503, 504}

DEFAULT_MAX_TRANSCRIPT_RETRIES = 3
DEFAULT_TRANSCRIPT_RETRY_COOLDOWN_HOURS = 24

GuidelineHubLiteral = Literal[
    "Program Design & Volume",
    "Execution, Selection & Intensity",
    "Recovery, Nutrition & Progress",
]
EvidenceGradeLiteral = Literal["A", "B", "C", "D"]
DriftTypeLiteral = Literal["update_proposal", "conflict_detected"]
ClaimStanceLiteral = Literal["agrees", "dissents", "nuanced"]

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
    "1. is_actionable_training_advice: false when the video is exclusively sponsor reads, "
    "lifestyle/banter, entertainment, or coaching-business advice; true when it provides "
    "actionable resistance-training, hypertrophy, strength, recovery, or nutrition advice.\n"
    "2. references_visual_context: true when understanding key claims depends on visual "
    "demonstrations, form cues, or graphs shown on screen.\n"
    "3. When is_actionable_training_advice is false, set primary_hub=null, summary_takeaway=null, "
    "extracted_claims=[], limitations=[], matched_guideline_slugs=[], proposed_guideline_diffs=[].\n"
    "4. When is_actionable_training_advice is true:\n"
    "   - summary_takeaway: 2-3 concise, original, non-verbatim sentences (20-650 chars). "
    "Never quote transcript lines verbatim.\n"
    "   - extracted_claims: 1-8 concise, non-verbatim practical or mechanistic training claims "
    "with evidence_context, each mapped to one of the active guideline variable_slug values "
    "listed in the prompt. When transcript timestamp markers like [125s] are present, include "
    "the integer start_seconds where the creator begins discussing that claim (or null if unclear). "
    "Optionally set stance ('agrees', 'dissents', or 'nuanced') relative to the mapped guideline baseline.\n"
    "   - limitations: 1-5 scope caveats, population boundaries, or evidence limitations.\n"
    "   - referenced_dois_or_pmids: only explicit DOIs or PubMed IDs cited or shown.\n"
    "   - cites_meta_analysis, cites_human_rct, is_trained_population: true only when explicitly "
    "supported by the video's synthesis.\n"
    "   - proposed_guideline_diffs: HIGH-PRECISION ONLY. Emit a diff ONLY when the video "
    "materially updates, refines, or conflicts with the provided guideline baselines. "
    "If the video aligns with existing baselines without material change, return []."
)


class GeminiDailyQuotaExhausted(RuntimeError):
    """Raised when Gemini reports daily quota exhaustion or exhausts 429 retries."""


class GeminiTransientUnavailableError(RuntimeError):
    """Raised when Gemini remains unavailable after exhausting transient retries."""


class CreatorRow(BaseModel):
    """Projected row from ``public.creators``."""

    id: str
    creator_slug: str
    display_name: str
    platform: Literal["youtube"] = "youtube"
    handle: str
    youtube_channel_id: str


class CreatorVideoRow(BaseModel):
    """Projected queue row from ``public.creator_videos``."""

    id: str
    creator_id: str
    external_video_id: str
    title: str
    description: str = ""
    published_at: str
    duration_seconds: int
    status: str = "discovered"
    transcript_retry_count: int = Field(default=0, ge=0)


class CachedTranscriptRow(BaseModel):
    """Projected row from ``public.video_transcripts``."""

    video_id: str
    provider: Literal["seemuapps", "supreme_coder", "supadata"]
    is_auto_generated: bool = False
    segments: list[NormalizedTranscriptSegment] = Field(min_length=1)


class StudyForReanalysisRow(BaseModel):
    """Projected row from ``public.studies`` for cached-transcript re-analysis."""

    id: str
    youtube_video_id: str
    channel_id: str | None = None
    creator_name: str
    publication_status: str
    published_at: str
    duration_seconds: int | None = None


_REANALYSIS_FORBIDDEN_STUDY_COLUMNS: frozenset[str] = frozenset(
    {
        "publication_status",
        "upvote_count",
        "comment_count",
        "ingestion_source",
        "youtube_video_id",
    }
)


class GuidelineRow(BaseModel):
    """Projected baseline row from ``public.guidelines``."""

    id: str
    slug: str
    hub: str
    variable_name: str
    evidence_grade: str
    consensus_summary: str
    practical_prescription: str


class ResearchAnchor(BaseModel):
    """Normalized DOI or PubMed reference anchor."""

    label: str = Field(min_length=2, max_length=160)
    url: HttpUrl
    doi: str | None = None
    pubmed_id: str | None = None


class ExtractedClaim(BaseModel):
    """Single non-verbatim training claim mapped to one active guideline variable slug."""

    claim: str = Field(min_length=10, max_length=320)
    variable_slug: GuidelineSlugStr
    evidence_context: str = Field(min_length=5, max_length=320)
    start_seconds: int | None = Field(default=None, ge=0)
    stance: ClaimStanceLiteral | None = Field(default=None)


class ProposedGuidelineDiff(BaseModel):
    """Proposed guideline update or conflict alert emitted by Gemini."""

    guideline_slug: GuidelineSlugStr
    drift_type: DriftTypeLiteral = "update_proposal"
    drift_rationale: str = Field(min_length=15, max_length=600)
    supporting_claims: list[str] = Field(min_length=1, max_length=5)
    proposed_practical_prescription: str | None = Field(default=None, max_length=300)
    proposed_consensus_summary: str | None = Field(default=None, max_length=800)
    proposed_evidence_grade: EvidenceGradeLiteral | None = None


class GeminiVideoExtraction(BaseModel):
    """Structured Gemini ``v1beta`` response schema for creator video synthesis."""

    is_actionable_training_advice: bool
    references_visual_context: bool
    primary_hub: GuidelineHubLiteral | None = None
    summary_takeaway: str | None = None
    extracted_claims: list[ExtractedClaim] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    matched_guideline_slugs: list[GuidelineSlugStr] = Field(default_factory=list)
    cites_meta_analysis: bool = False
    cites_human_rct: bool = False
    is_trained_population: bool = False
    referenced_dois_or_pmids: list[str] = Field(default_factory=list)
    proposed_guideline_diffs: list[ProposedGuidelineDiff] = Field(default_factory=list)

    @model_validator(mode="after")
    def _validate_actionability_invariants(self) -> GeminiVideoExtraction:
        if not self.is_actionable_training_advice:
            if self.extracted_claims:
                raise ValueError(
                    "extracted_claims must be empty when is_actionable_training_advice is False."
                )
            return self

        if self.primary_hub is None:
            raise ValueError(
                "primary_hub is required when is_actionable_training_advice is True."
            )
        takeaway = (self.summary_takeaway or "").strip()
        if not (20 <= len(takeaway) <= 650):
            raise ValueError(
                "summary_takeaway must be 20..650 characters when is_actionable_training_advice is True."
            )
        self.summary_takeaway = takeaway
        if not (1 <= len(self.extracted_claims) <= 8):
            raise ValueError(
                "extracted_claims must contain 1..8 items when is_actionable_training_advice is True."
            )
        return self


class PipelineRunSummary(BaseModel):
    """Telemetry ledger row for ``public.pipeline_runs``."""

    seemuapps_ok: int = Field(default=0, ge=0)
    supreme_coder_ok: int = Field(default=0, ge=0)
    supadata_ok: int = Field(default=0, ge=0)
    supadata_capped: int = Field(default=0, ge=0)
    no_transcript: int = Field(default=0, ge=0)
    transcript_failed: int = Field(default=0, ge=0)
    retried_count: int = Field(default=0, ge=0)
    pending: int = Field(default=0, ge=0)
    skipped_irrelevant: int = Field(default=0, ge=0)
    remaining_discovered: int = Field(default=0, ge=0)
    run_mode: Literal["ingest", "reanalyze"] = "ingest"
    reanalyzed_count: int = Field(default=0, ge=0)
    skipped_no_transcript: int = Field(default=0, ge=0)
    started_at: str
    finished_at: str


def _truncate_error_body(text: str | None, max_chars: int = _POSTGREST_ERROR_BODY_MAX_CHARS) -> str:
    """Return a bounded, single-line snippet of an HTTP error body without touching headers."""
    if not text:
        return ""
    cleaned = text.replace("\x00", "").strip()
    if len(cleaned) <= max_chars:
        return cleaned
    return f"{cleaned[:max_chars]}..."


def _sanitize_db_text(value: str, max_chars: int = 500) -> str:
    """Strip Postgres-unsafe NUL bytes and bound error text length."""
    return value.replace("\x00", "")[:max_chars]


def _is_postgrest_schema_error(exc: requests.exceptions.HTTPError) -> bool:
    """Return True when a PostgREST HTTP error indicates schema/cache drift affecting all rows."""
    resp = getattr(exc, "response", None)
    body = getattr(resp, "text", "") or ""
    if body:
        try:
            payload = json.loads(body)
            if isinstance(payload, dict) and str(payload.get("code", "")).upper() in _POSTGREST_SCHEMA_ERROR_CODES:
                return True
        except ValueError:
            pass
    haystack = f"{body} {exc}".upper()
    return any(code in haystack for code in _POSTGREST_SCHEMA_ERROR_CODES)


def _raise_for_status_with_body(
    method: str,
    path: str,
    resp: requests.Response,
) -> None:
    """Log PostgREST error body (never request headers/secrets) and raise HTTPError."""
    if resp.status_code < 400:
        return
    body_snippet = _truncate_error_body(getattr(resp, "text", ""))
    logger.error(
        "PostgREST %s %s failed with HTTP %s: %s",
        method.upper(),
        path,
        resp.status_code,
        body_snippet or "<empty body>",
    )
    try:
        resp.raise_for_status()
    except requests.exceptions.HTTPError as exc:
        if body_snippet and body_snippet not in str(exc):
            raise requests.exceptions.HTTPError(
                f"{exc} | body={body_snippet}",
                response=resp,
            ) from exc
        raise


class PostgrestClient:
    """Explicit-projection Supabase PostgREST client over ``requests.Session``."""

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

    def _reset_connection_pool(self) -> None:
        """Close pooled keep-alive sockets so the next request opens a fresh connection."""
        close_fn = getattr(self.session, "close", None)
        if callable(close_fn):
            close_fn()

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        prefer: str | None = None,
        json_body: Any = None,
        retry_on_timeout: bool = True,
    ) -> requests.Response:
        """Send a PostgREST request with socket-reset and backoff on transient failures."""
        url = f"{self.rest_url}/{path.lstrip('/')}"
        sender = getattr(self.session, method.lower())
        retryable_exceptions: tuple[type[BaseException], ...] = (
            (requests.exceptions.ConnectionError, requests.exceptions.Timeout)
            if retry_on_timeout
            else (requests.exceptions.ConnectionError,)
        )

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
            except retryable_exceptions as exc:
                if attempt >= self.max_retries:
                    raise
                self._reset_connection_pool()
                backoff = (2**attempt) + self.rng.uniform(0.0, 1.0)
                logger.warning(
                    "PostgREST %s %s failed with %s (attempt %d/%d); resetting pool and retrying in %.2fs.",
                    method.upper(),
                    path,
                    exc,
                    attempt + 1,
                    self.max_retries,
                    backoff,
                )
                self.sleep_fn(backoff)
                continue

            if resp.status_code in _TRANSIENT_POSTGREST_STATUSES:
                if attempt >= self.max_retries:
                    _raise_for_status_with_body(method, path, resp)
                self._reset_connection_pool()
                backoff = (2**attempt) + self.rng.uniform(0.0, 1.0)
                logger.warning(
                    "PostgREST %s %s returned HTTP %s (attempt %d/%d); resetting pool and retrying in %.2fs.",
                    method.upper(),
                    path,
                    resp.status_code,
                    attempt + 1,
                    self.max_retries,
                    backoff,
                )
                self.sleep_fn(backoff)
                continue

            _raise_for_status_with_body(method, path, resp)
            return resp

        raise RuntimeError("Unreachable PostgREST retry state.")

    def fetch_creators(self, creator_slug: str | None = None) -> list[CreatorRow]:
        """Fetch creators with explicit column projection."""
        params: dict[str, str] = {
            "select": "id,creator_slug,display_name,platform,handle,youtube_channel_id",
        }
        if creator_slug:
            params["creator_slug"] = f"eq.{creator_slug}"
        resp = self._request("GET", "creators", params=params)
        return [CreatorRow.model_validate(row) for row in resp.json()]

    def fetch_transcribed_videos(
        self,
        limit: int,
        creator_id: str | None = None,
    ) -> list[CreatorVideoRow]:
        """Drain ``status = 'transcribed'`` videos ordered by ``published_at DESC``."""
        if limit <= 0:
            return []
        params: dict[str, str] = {
            "select": "id,creator_id,external_video_id,title,description,published_at,duration_seconds",
            "status": "eq.transcribed",
            "order": "published_at.desc",
            "limit": str(limit),
        }
        if creator_id:
            params["creator_id"] = f"eq.{creator_id}"
        resp = self._request("GET", "creator_videos", params=params)
        return [CreatorVideoRow.model_validate(row) for row in resp.json()]

    def fetch_discovered_videos(
        self,
        limit: int,
        creator_id: str | None = None,
    ) -> list[CreatorVideoRow]:
        """Dequeue ``status = 'discovered'`` videos ordered by ``published_at DESC``."""
        if limit <= 0:
            return []
        params: dict[str, str] = {
            "select": "id,creator_id,external_video_id,title,description,published_at,duration_seconds",
            "status": "eq.discovered",
            "order": "published_at.desc",
            "limit": str(limit),
        }
        if creator_id:
            params["creator_id"] = f"eq.{creator_id}"
        resp = self._request("GET", "creator_videos", params=params)
        return [CreatorVideoRow.model_validate(row) for row in resp.json()]

    def fetch_retryable_failed_videos(
        self,
        limit: int,
        max_retries: int,
        cooldown_hours: int,
        now_utc: datetime | None = None,
        creator_id: str | None = None,
    ) -> list[CreatorVideoRow]:
        """Dequeue retry-eligible ``status = 'transcript_failed'`` videos."""
        if limit <= 0 or max_retries <= 0:
            return []
        cutoff = (now_utc or datetime.now(timezone.utc)) - timedelta(hours=cooldown_hours)
        cutoff_iso = cutoff.isoformat()
        params: dict[str, str] = {
            "select": (
                "id,creator_id,external_video_id,title,description,"
                "published_at,duration_seconds,status,transcript_retry_count"
            ),
            "status": "eq.transcript_failed",
            "transcript_retry_count": f"lt.{max_retries}",
            "or": f"(last_transcript_attempt_at.is.null,last_transcript_attempt_at.lte.{cutoff_iso})",
            "order": "last_transcript_attempt_at.asc.nullsfirst,published_at.desc",
            "limit": str(limit),
        }
        if creator_id:
            params["creator_id"] = f"eq.{creator_id}"
        resp = self._request("GET", "creator_videos", params=params)
        return [CreatorVideoRow.model_validate(row) for row in resp.json()]

    def fetch_cached_transcripts(
        self,
        video_ids: list[str],
        *,
        skip_invalid: bool = False,
    ) -> dict[str, CachedTranscriptRow]:
        """Read cached normalized segments from ``public.video_transcripts``."""
        if not video_ids:
            return {}
        params = {
            "select": "video_id,provider,is_auto_generated,segments",
            "video_id": f"in.({','.join(video_ids)})",
        }
        resp = self._request("GET", "video_transcripts", params=params)
        result: dict[str, CachedTranscriptRow] = {}
        for raw_row in resp.json():
            try:
                row = CachedTranscriptRow.model_validate(raw_row)
            except ValidationError as exc:
                if not skip_invalid:
                    raise
                logger.warning(
                    "Skipping invalid cached transcript row for video_id=%s: %s",
                    raw_row.get("video_id") if isinstance(raw_row, dict) else "<unknown>",
                    exc,
                )
                continue
            result[row.video_id] = row
        return result

    def fetch_studies_for_reanalysis(
        self,
        limit: int,
        status: Literal["published", "pending", "all"] = "published",
        channel_id: str | None = None,
    ) -> list[StudyForReanalysisRow]:
        """Fetch existing ``public.studies`` rows for zero-credit cached re-analysis."""
        if limit <= 0:
            return []
        status_filter_map = {
            "published": "eq.published",
            "pending": "eq.pending",
            "all": "in.(published,pending)",
        }
        if status not in status_filter_map:
            raise ValueError(
                f"Invalid reanalysis status {status!r}; expected one of published, pending, all."
            )
        params: dict[str, str] = {
            "select": (
                "id,youtube_video_id,channel_id,creator_name,"
                "publication_status,published_at,duration_seconds"
            ),
            "publication_status": status_filter_map[status],
            "youtube_video_id": "not.is.null",
            "order": "published_at.desc",
            "limit": str(limit),
        }
        if channel_id:
            params["channel_id"] = f"eq.{channel_id}"
        resp = self._request("GET", "studies", params=params)
        return [StudyForReanalysisRow.model_validate(row) for row in resp.json()]

    def fetch_creator_videos_by_external_ids(
        self,
        external_ids: list[str],
    ) -> dict[str, CreatorVideoRow]:
        """Fetch ``public.creator_videos`` rows keyed by ``external_video_id``."""
        if not external_ids:
            return {}
        params = {
            "select": (
                "id,creator_id,external_video_id,title,description,"
                "published_at,duration_seconds,status"
            ),
            "external_video_id": f"in.({','.join(external_ids)})",
        }
        resp = self._request("GET", "creator_videos", params=params)
        rows = [CreatorVideoRow.model_validate(row) for row in resp.json()]
        return {row.external_video_id: row for row in rows}

    def patch_study_extraction(self, study_id: str, fields: dict[str, Any]) -> None:
        """Column-scoped PATCH on ``public.studies`` preserving visibility and community fields."""
        forbidden = _REANALYSIS_FORBIDDEN_STUDY_COLUMNS.intersection(fields.keys())
        if forbidden:
            raise ValueError(
                f"patch_study_extraction refused to modify protected columns: {sorted(forbidden)}"
            )
        self._request(
            "PATCH",
            "studies",
            params={"id": f"eq.{study_id}"},
            prefer="return=minimal",
            json_body=fields,
        )

    def insert_guideline_diffs_ignore_duplicates(
        self,
        diffs_payload: list[dict[str, Any]],
    ) -> None:
        """Insert pending guideline diffs without overwriting resolved records."""
        if not diffs_payload:
            return
        self._request(
            "POST",
            "guideline_diffs",
            params={"on_conflict": "creator_video_id,guideline_id"},
            prefer="resolution=ignore-duplicates,return=minimal",
            json_body=diffs_payload,
        )

    def insert_consensus_drift_alerts_ignore_duplicates(
        self,
        alerts_payload: list[dict[str, Any]],
    ) -> None:
        """Insert pending drift alerts without overwriting resolved records."""
        if not alerts_payload:
            return
        self._request(
            "POST",
            "consensus_drift_alerts",
            params={"on_conflict": "guideline_id,trigger_study_id"},
            prefer="resolution=ignore-duplicates,return=minimal",
            json_body=alerts_payload,
        )

    def invalidate_ai_search_cache(
        self,
        channel_id: str | None = None,
        study_ids: list[str] | None = None,
        creator_tokens: list[str] | None = None,
        clear_all: bool = False,
    ) -> int:
        """Invoke ``public.invalidate_ai_search_cache`` RPC and return deleted row count."""
        payload = {
            "p_channel_id": channel_id,
            "p_study_ids": study_ids,
            "p_creator_tokens": creator_tokens,
            "p_clear_all": clear_all,
        }
        resp = self._request(
            "POST",
            "rpc/invalidate_ai_search_cache",
            json_body=payload,
        )
        data = resp.json()
        return data if isinstance(data, int) and not isinstance(data, bool) else 0

    def upsert_video_transcript(self, video_id: str, transcript: NormalizedTranscript) -> None:
        """Upsert private normalized caption segments into ``public.video_transcripts``."""
        payload = {
            "video_id": video_id,
            "provider": transcript.provider,
            "is_auto_generated": transcript.is_auto_generated,
            "segments": [seg.model_dump(mode="json") for seg in transcript.segments],
        }
        self._request(
            "POST",
            "video_transcripts",
            params={"on_conflict": "video_id"},
            prefer="resolution=merge-duplicates,return=minimal",
            json_body=payload,
        )

    def update_creator_video(self, video_id: str, fields: dict[str, Any]) -> None:
        """Patch status, summary_json, or diagnostics on ``public.creator_videos``."""
        self._request(
            "PATCH",
            "creator_videos",
            params={"id": f"eq.{video_id}"},
            prefer="return=minimal",
            json_body=fields,
        )

    def fetch_guidelines(self) -> list[GuidelineRow]:
        """Fetch active guideline baselines with explicit projection."""
        resp = self._request(
            "GET",
            "guidelines",
            params={
                "select": (
                    "id,slug,hub,variable_name,evidence_grade,"
                    "consensus_summary,practical_prescription"
                )
            },
        )
        return [GuidelineRow.model_validate(row) for row in resp.json()]

    def upsert_guideline_diffs(self, diffs_payload: list[dict[str, Any]]) -> None:
        """Upsert proposed guideline diffs into ``public.guideline_diffs``."""
        if not diffs_payload:
            return
        self._request(
            "POST",
            "guideline_diffs",
            params={"on_conflict": "creator_video_id,guideline_id"},
            prefer="resolution=merge-duplicates,return=minimal",
            json_body=diffs_payload,
        )

    def upsert_study_for_review(self, payload: dict[str, Any]) -> str:
        """Upsert non-verbatim study synthesis into ``public.studies`` for ``/admin/review``."""
        resp = self._request(
            "POST",
            "studies",
            params={
                "on_conflict": "youtube_video_id",
                "select": "id",
            },
            prefer="resolution=merge-duplicates,return=representation",
            json_body=payload,
        )
        data = resp.json()
        if not isinstance(data, list) or not data or "id" not in data[0]:
            raise RuntimeError("PostgREST upsert into public.studies did not return id.")
        return str(data[0]["id"])

    def upsert_consensus_drift_alerts(self, alerts_payload: list[dict[str, Any]]) -> None:
        """Upsert pending drift alerts into ``public.consensus_drift_alerts``."""
        if not alerts_payload:
            return
        self._request(
            "POST",
            "consensus_drift_alerts",
            params={"on_conflict": "guideline_id,trigger_study_id"},
            prefer="resolution=merge-duplicates,return=minimal",
            json_body=alerts_payload,
        )

    def count_remaining_discovered(self) -> int:
        """Count remaining ``status = 'discovered'`` rows via ``HEAD`` + ``Prefer: count=exact``."""
        resp = self._request(
            "HEAD",
            "creator_videos",
            params={"select": "id", "status": "eq.discovered"},
            prefer="count=exact",
        )
        content_range = resp.headers.get("Content-Range") or resp.headers.get("content-range") or ""
        if "/" in content_range:
            total_part = content_range.split("/", 1)[1].strip()
            if total_part.isdigit():
                return int(total_part)
        return 0

    def insert_pipeline_run(self, summary: PipelineRunSummary) -> str:
        """Insert run telemetry into ``public.pipeline_runs``."""
        resp = self._request(
            "POST",
            "pipeline_runs",
            params={"select": "id"},
            prefer="return=representation",
            json_body=summary.model_dump(mode="json"),
            retry_on_timeout=False,
        )
        data = resp.json()
        if isinstance(data, list) and data and "id" in data[0]:
            return str(data[0]["id"])
        return ""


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
    if start_seconds is None:
        return None
    if start_seconds < 0:
        return None
    if duration_seconds is not None and duration_seconds > 0 and start_seconds > duration_seconds:
        return duration_seconds
    return start_seconds


def _segments_to_text(segments: Sequence[NormalizedTranscriptSegment]) -> str:
    """Join normalized caption segments with compact timestamp anchors in memory for Gemini synthesis only."""
    parts: list[str] = []
    last_marker: int | None = None
    for seg in segments:
        text = seg.text.strip()
        if not text:
            continue
        sec = int(max(0, seg.start))
        if last_marker is None or (sec - last_marker) >= 15:
            parts.append(f"[{sec}s] {text}")
            last_marker = sec
        else:
            parts.append(text)
    return " ".join(parts)


def _resolve_active_slugs(guidelines: Sequence[GuidelineRow]) -> frozenset[str]:
    """Return active guideline slugs from live rows, falling back to default slugs if empty."""
    live_slugs = frozenset(row.slug.strip() for row in guidelines if row.slug and row.slug.strip())
    return live_slugs if live_slugs else frozenset(CANONICAL_19_GUIDELINE_SLUGS)


def _format_guideline_baselines(guidelines: Sequence[GuidelineRow]) -> str:
    if not guidelines:
        return "Active Guideline Slugs:\n" + ", ".join(CANONICAL_19_GUIDELINE_SLUGS)

    lines = ["Current Published Guideline Baselines:"]
    for row in sorted(guidelines, key=lambda r: r.slug):
        slug = row.slug.strip()
        if not slug:
            continue
        lines.append(
            f"- {slug} [{row.hub} | Grade {row.evidence_grade}]: "
            f"Prescription: {row.practical_prescription.strip()} | "
            f"Summary: {row.consensus_summary.strip()}"
        )
    return "\n".join(lines)


def _build_extraction_prompt(
    video: CreatorVideoRow,
    creator_name: str,
    transcript_text: str,
    guidelines: Sequence[GuidelineRow],
) -> str:
    active_slugs = sorted(_resolve_active_slugs(guidelines))
    baselines_block = _format_guideline_baselines(guidelines)
    description_snippet = video.description[:MAX_DESCRIPTION_CHARS].strip()
    transcript_snippet = transcript_text[:MAX_TRANSCRIPT_CHARS]
    return (
        f"Creator: {creator_name}\n"
        f"Title: {video.title}\n"
        f"Published Date: {video.published_at}\n"
        f"Active Guideline Slugs (use ONLY these for matched_guideline_slugs, variable_slug, and guideline_slug): "
        f"{', '.join(active_slugs)}\n\n"
        f"{baselines_block}\n\n"
        f"Video Description:\n{description_snippet}\n\n"
        f"Transcript (process in-memory; synthesize non-verbatim only):\n{transcript_snippet}"
    )


def _is_daily_quota_error(status_code: int, body_text: str) -> bool:
    """Detect Gemini daily quota exhaustion from HTTP error payloads."""
    lowered = body_text.lower()
    has_resource_exhausted = "resource_exhausted" in lowered
    has_daily_indicator = any(
        marker in lowered
        for marker in (
            "daily",
            "per day",
            "requestsperday",
            "quota_exceeded",
            "limit: 0",
        )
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
    """Compute capped exponential backoff with jitter, honoring numeric Retry-After."""
    if retry_after_header:
        try:
            retry_after = float(retry_after_header.strip())
            if retry_after >= 0:
                return min(MAX_GEMINI_BACKOFF_SECONDS, retry_after) + rng.uniform(0.0, 2.0)
        except ValueError:
            pass
    base = min(MAX_GEMINI_BACKOFF_SECONDS, float(2 ** (attempt + 1)))
    return base + rng.uniform(0.0, 2.0)


def _post_gemini_with_retry(
    session: requests.Session,
    url: str,
    api_key: str,
    payload: dict[str, Any],
    sleep_fn: Callable[[float], None],
    rng: random.Random,
    timeout: int = DEFAULT_HTTP_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """POST to Gemini ``v1beta`` REST API with capped backoff and transient circuit-breaking."""
    headers = {
        "x-goog-api-key": api_key,
        "Content-Type": "application/json",
    }
    endpoint = url.split("/models/", 1)[-1] if "/models/" in url else url

    for attempt in range(MAX_GEMINI_RETRIES + 1):
        try:
            resp = session.post(url, headers=headers, json=payload, timeout=timeout)
        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
            if attempt >= MAX_GEMINI_RETRIES:
                raise GeminiTransientUnavailableError(
                    f"Gemini request to {endpoint} failed after {MAX_GEMINI_RETRIES} retries: {exc}"
                ) from exc
            if isinstance(exc, requests.exceptions.ConnectionError):
                close_fn = getattr(session, "close", None)
                if callable(close_fn):
                    close_fn()
            backoff = _gemini_retry_backoff(attempt, rng)
            logger.warning(
                "Gemini POST %s failed with %s (attempt %d/%d); retrying in %.2fs.",
                endpoint,
                exc,
                attempt + 1,
                MAX_GEMINI_RETRIES,
                backoff,
            )
            sleep_fn(backoff)
            continue

        if 200 <= resp.status_code < 300:
            return resp.json()

        body_text = resp.text or ""
        body_snippet = _truncate_error_body(body_text, max_chars=200)
        if _is_daily_quota_error(resp.status_code, body_text):
            raise GeminiDailyQuotaExhausted(
                f"Gemini daily quota exhausted (HTTP {resp.status_code}): {body_snippet}"
            )

        if resp.status_code in _TRANSIENT_GEMINI_STATUSES:
            if attempt >= MAX_GEMINI_RETRIES:
                if resp.status_code == 429:
                    raise GeminiDailyQuotaExhausted(
                        f"Gemini HTTP 429 persisted after {MAX_GEMINI_RETRIES} retries."
                    )
                logger.error(
                    "Gemini POST %s failed with HTTP %s after %d retries: %s",
                    endpoint,
                    resp.status_code,
                    MAX_GEMINI_RETRIES,
                    body_snippet or "<empty body>",
                )
                raise GeminiTransientUnavailableError(
                    f"Gemini HTTP {resp.status_code} persisted for {endpoint} after "
                    f"{MAX_GEMINI_RETRIES} retries: {body_snippet or '<empty body>'}"
                )
            retry_after = resp.headers.get("Retry-After") if getattr(resp, "headers", None) else None
            backoff = _gemini_retry_backoff(attempt, rng, retry_after_header=retry_after)
            logger.warning(
                "Gemini POST %s returned HTTP %s (attempt %d/%d); retrying in %.2fs.",
                endpoint,
                resp.status_code,
                attempt + 1,
                MAX_GEMINI_RETRIES,
                backoff,
            )
            sleep_fn(backoff)
            continue

        logger.error(
            "Gemini POST %s failed with non-retryable HTTP %s: %s",
            endpoint,
            resp.status_code,
            body_snippet or "<empty body>",
        )
        resp.raise_for_status()

    raise RuntimeError("Unreachable Gemini retry state.")


def extract_video_with_gemini(
    session: requests.Session,
    api_key: str,
    video: CreatorVideoRow,
    creator_name: str,
    transcript_text: str,
    guidelines: Sequence[GuidelineRow],
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
) -> GeminiVideoExtraction:
    """Invoke ``gemini-3.5-flash-lite:generateContent`` and validate structured output."""
    if not transcript_text.strip():
        raise ValueError(f"Transcript text cannot be empty for video {video.external_video_id}")

    active_rng = rng or random.Random()
    prompt = _build_extraction_prompt(video, creator_name, transcript_text, guidelines)
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": GeminiVideoExtraction.model_json_schema(),
            "temperature": 0.1,
        },
    }
    url = f"{GEMINI_API_BASE}/models/{GEMINI_EXTRACTION_MODEL}:generateContent"
    data = _post_gemini_with_retry(session, url, api_key, payload, sleep_fn, active_rng)

    try:
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError) as exc:
        raise RuntimeError(
            f"Malformed Gemini generateContent response for {video.external_video_id}: {exc}"
        ) from exc

    extraction = GeminiVideoExtraction.model_validate_json(raw_text)

    # Filter extracted slugs against live active_slugs while preserving order.
    active_slugs = _resolve_active_slugs(guidelines)
    filtered_matched = list(
        dict.fromkeys(slug for slug in extraction.matched_guideline_slugs if slug in active_slugs)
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
        diff for diff in extraction.proposed_guideline_diffs if diff.guideline_slug in active_slugs
    ]
    return extraction.model_copy(
        update={
            "matched_guideline_slugs": filtered_matched,
            "extracted_claims": filtered_claims,
            "proposed_guideline_diffs": filtered_diffs,
        }
    )


def build_non_verbatim_embedding_text(
    video: CreatorVideoRow,
    creator_name: str,
    summary_takeaway: str,
    claims_search_text: str,
) -> str:
    """Construct embedding input strictly from non-verbatim metadata and synthesis."""
    parts = [
        video.title.strip(),
        creator_name.strip(),
        summary_takeaway.strip(),
        claims_search_text.strip(),
    ]
    return "\n".join(part for part in parts if part)


def generate_embedding_with_gemini(
    session: requests.Session,
    api_key: str,
    embedding_text: str,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
) -> list[float]:
    """Generate a 768-dim embedding via ``gemini-embedding-001:embedContent``."""
    active_rng = rng or random.Random()
    url = f"{GEMINI_API_BASE}/models/{GEMINI_EMBEDDING_MODEL}:embedContent"
    payload = {
        "content": {"parts": [{"text": embedding_text}]},
        "outputDimensionality": EMBEDDING_DIMENSIONS,
    }
    data = _post_gemini_with_retry(session, url, api_key, payload, sleep_fn, active_rng)
    values = data.get("embedding", {}).get("values")
    if not isinstance(values, list) or len(values) != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Expected {EMBEDDING_DIMENSIONS}-dim embedding, got {type(values).__name__} "
            f"(len={len(values) if isinstance(values, list) else 'N/A'})."
        )
    return [float(v) for v in values]


def _parse_published_date(published_at: str) -> datetime:
    normalized = published_at.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    return datetime.fromisoformat(normalized)


def _build_non_verbatim_summary_json(
    extraction: GeminiVideoExtraction,
    research_anchors: list[ResearchAnchor],
    claims_search_text: str,
) -> dict[str, Any]:
    """Build ``creator_videos.summary_json`` strictly without raw transcript text."""
    return {
        "primary_hub": extraction.primary_hub,
        "summary_takeaway": extraction.summary_takeaway,
        "extracted_claims": [c.model_dump(mode="json") for c in extraction.extracted_claims],
        "limitations": list(extraction.limitations),
        "matched_guideline_slugs": list(extraction.matched_guideline_slugs),
        "research_anchors": [a.model_dump(mode="json") for a in research_anchors],
        "cites_meta_analysis": extraction.cites_meta_analysis,
        "cites_human_rct": extraction.cites_human_rct,
        "is_trained_population": extraction.is_trained_population,
        "claims_search_text": claims_search_text,
    }


def send_discord_summary(
    session: requests.Session,
    webhook_url: str | None,
    summary: PipelineRunSummary,
    quota_exhausted: bool = False,
    gemini_unavailable: bool = False,
) -> None:
    """Post a compact run summary embed to Discord (non-fatal if unset or failing)."""
    if not webhook_url or not webhook_url.strip():
        return

    try:
        started_dt = _parse_published_date(summary.started_at)
        finished_dt = _parse_published_date(summary.finished_at)
        duration_sec = max(0, int((finished_dt - started_dt).total_seconds()))
    except ValueError:
        duration_sec = 0

    if summary.run_mode == "reanalyze":
        description = "Completed zero-credit cached-transcript re-analysis run."
        if quota_exhausted:
            description = (
                "Re-analysis stopped early on Gemini daily quota exhaustion; "
                "completed updates preserved."
            )
        elif gemini_unavailable:
            description = (
                "Re-analysis stopped early due to sustained Gemini unavailability (5xx/network); "
                "completed updates preserved."
            )
        fields = [
            {"name": "Re-analyzed", "value": str(summary.reanalyzed_count), "inline": True},
            {
                "name": "Skipped (No Transcript)",
                "value": str(summary.skipped_no_transcript),
                "inline": True,
            },
            {
                "name": "Skipped Irrelevant",
                "value": str(summary.skipped_irrelevant),
                "inline": True,
            },
            {"name": "Duration", "value": f"{duration_sec}s", "inline": True},
        ]
        title = "SBL News — Re-analysis Telemetry"
    else:
        description = "Completed daily YouTube creator ingestion run."
        if quota_exhausted:
            description = (
                "Stopped early on Gemini daily quota exhaustion; "
                "remaining transcribed rows preserved for next run."
            )
        elif gemini_unavailable:
            description = (
                "Stopped early due to sustained Gemini service unavailability (5xx/network); "
                "remaining transcribed rows preserved for next run."
            )
        fields = [
            {"name": "Tier 1 (supreme_coder)", "value": str(summary.supreme_coder_ok), "inline": True},
            {
                "name": "Tier 2 (supadata / capped)",
                "value": f"{summary.supadata_ok} / {summary.supadata_capped}",
                "inline": True,
            },
            {
                "name": "No Transcript / Failed",
                "value": f"{summary.no_transcript} / {summary.transcript_failed}",
                "inline": True,
            },
            {"name": "Retried Failed", "value": str(summary.retried_count), "inline": True},
            {
                "name": "Pending Review / Skipped Irrelevant",
                "value": f"{summary.pending} / {summary.skipped_irrelevant}",
                "inline": True,
            },
            {
                "name": "Remaining Discovered Backlog",
                "value": str(summary.remaining_discovered),
                "inline": True,
            },
            {"name": "Duration", "value": f"{duration_sec}s", "inline": True},
        ]
        title = "SBL News — YouTube Ingestion Telemetry"

    payload = {
        "embeds": [
            {
                "title": title,
                "description": description,
                "color": 15105570 if (quota_exhausted or gemini_unavailable) else 3066993,
                "fields": fields,
            }
        ]
    }
    try:
        resp = session.post(webhook_url.strip(), json=payload, timeout=15)
        if not (200 <= resp.status_code < 300):
            logger.warning("Discord webhook returned HTTP %s (non-fatal).", resp.status_code)
    except requests.RequestException as exc:
        logger.warning("Discord webhook failed (non-fatal): %s", exc)


def _resolve_non_negative_int_env(
    env_name: str,
    default: int,
    override: int | None = None,
) -> int:
    """Resolve a non-negative integer config value from override or environment."""
    if override is not None:
        if isinstance(override, bool) or not isinstance(override, int) or override < 0:
            raise ValueError(f"{env_name} must be an integer >= 0 (got {override!r}).")
        return override

    raw = os.environ.get(env_name)
    if raw is None or not raw.strip():
        return default

    try:
        value = int(raw.strip())
    except ValueError as exc:
        raise ValueError(f"{env_name} must be an integer >= 0 (got {raw!r}).") from exc

    if value < 0:
        raise ValueError(f"{env_name} must be an integer >= 0 (got {value!r}).")
    return value


def run_ingestion(
    supabase_url: str,
    service_role_key: str,
    gemini_api_key: str,
    apify_token: str | None = None,
    supadata_api_key: str | None = None,
    max_videos: int = 100,
    creator_slug: str | None = None,
    discord_webhook_url: str | None = None,
    session: requests.Session | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
    max_transcript_retries: int | None = None,
    transcript_retry_cooldown_hours: int | None = None,
) -> PipelineRunSummary:
    """Execute the full transcript-drain, transcript waterfall, Gemini extraction, and telemetry run."""
    max_retries = _resolve_non_negative_int_env(
        "MAX_TRANSCRIPT_RETRIES",
        DEFAULT_MAX_TRANSCRIPT_RETRIES,
        override=max_transcript_retries,
    )
    cooldown_hours = _resolve_non_negative_int_env(
        "TRANSCRIPT_RETRY_COOLDOWN_HOURS",
        DEFAULT_TRANSCRIPT_RETRY_COOLDOWN_HOURS,
        override=transcript_retry_cooldown_hours,
    )

    started_at = datetime.now(timezone.utc).isoformat()
    active_session = session or requests.Session()
    active_rng = rng or random.Random()
    pg = PostgrestClient(
        supabase_url,
        service_role_key,
        session=active_session,
        sleep_fn=sleep_fn,
        rng=active_rng,
    )

    supreme_coder_ok = 0
    supadata_ok = 0
    supadata_capped = 0
    no_transcript = 0
    transcript_failed = 0
    retried_count = 0
    pending = 0
    skipped_irrelevant = 0
    quota_exhausted = False
    gemini_unavailable = False

    creators = pg.fetch_creators(creator_slug=creator_slug)
    if creator_slug and not creators:
        raise ValueError(f"Creator slug {creator_slug!r} not found in public.creators.")
    creators_by_id = {c.id: c for c in creators}
    target_creator_id = creators[0].id if creator_slug else None

    guidelines = pg.fetch_guidelines()
    guidelines_by_slug = {g.slug: g for g in guidelines}

    extraction_queue: list[tuple[CreatorVideoRow, str]] = []

    # Step 1: Drain existing `transcribed` videos first using cached `video_transcripts`.
    transcribed_videos = pg.fetch_transcribed_videos(limit=max_videos, creator_id=target_creator_id)
    if transcribed_videos:
        cached_map = pg.fetch_cached_transcripts([v.id for v in transcribed_videos])
        for video in transcribed_videos:
            cached = cached_map.get(video.id)
            if cached is None:
                logger.warning("Missing cached transcript for transcribed video %s", video.id)
                continue
            extraction_queue.append((video, _segments_to_text(cached.segments)))

    # Step 2: Dequeue `discovered` and retry-eligible `transcript_failed` videos within budget.
    remaining_budget = max(0, max_videos - len(transcribed_videos))
    if remaining_budget > 0:
        discovered_videos = pg.fetch_discovered_videos(
            limit=remaining_budget,
            creator_id=target_creator_id,
        )
        retry_budget = max(0, remaining_budget - len(discovered_videos))
        retry_videos = (
            pg.fetch_retryable_failed_videos(
                limit=retry_budget,
                max_retries=max_retries,
                cooldown_hours=cooldown_hours,
                creator_id=target_creator_id,
            )
            if retry_budget > 0 and max_retries > 0
            else []
        )
        retried_count = len(retry_videos)
        retry_video_ids = {v.id for v in retry_videos}
        candidate_videos = discovered_videos + retry_videos

        if candidate_videos:
            # Gate Tier 2 (Supadata) to final retry attempts only so first-attempt
            # Apify proxy blocks get fresh-IP Tier 1 retries before spending credits.
            supadata_eligible_ids: set[str] | None = (
                {
                    v.external_video_id
                    for v in retry_videos
                    if v.transcript_retry_count >= max_retries - 1
                }
                if max_retries > 0
                else None
            )
            waterfall = fetch_transcripts_waterfall(
                [v.external_video_id for v in candidate_videos],
                token=apify_token,
                supadata_api_key=supadata_api_key,
                session=active_session,
                sleep_fn=sleep_fn,
                supadata_eligible_ids=supadata_eligible_ids,
            )
            attempt_at = datetime.now(timezone.utc).isoformat()
            supreme_coder_ok += waterfall.supreme_coder_ok
            supadata_ok += waterfall.supadata_ok
            supadata_capped += waterfall.supadata_capped

            for video in candidate_videos:
                ext_id = video.external_video_id
                try:
                    if ext_id in waterfall.no_transcript:
                        pg.update_creator_video(
                            video.id,
                            {
                                "status": "no_transcript",
                                "last_error": _sanitize_db_text(waterfall.no_transcript[ext_id]),
                                "last_transcript_attempt_at": attempt_at,
                            },
                        )
                        no_transcript += 1
                    elif ext_id in waterfall.transcript_failed:
                        next_retry_count = (
                            video.transcript_retry_count + 1
                            if video.id in retry_video_ids
                            else 0
                        )
                        pg.update_creator_video(
                            video.id,
                            {
                                "status": "transcript_failed",
                                "last_error": _sanitize_db_text(waterfall.transcript_failed[ext_id]),
                                "last_transcript_attempt_at": attempt_at,
                                "transcript_retry_count": next_retry_count,
                            },
                        )
                        transcript_failed += 1
                    elif ext_id in waterfall.transcripts:
                        transcript = waterfall.transcripts[ext_id]
                        pg.upsert_video_transcript(video.id, transcript)
                        pg.update_creator_video(
                            video.id,
                            {
                                "status": "transcribed",
                                "last_error": None,
                                "last_transcript_attempt_at": attempt_at,
                            },
                        )
                        extraction_queue.append((video, _segments_to_text(transcript.segments)))
                except requests.exceptions.HTTPError as exc:
                    if _is_postgrest_schema_error(exc):
                        logger.error(
                            "Fatal PostgREST schema error while persisting video %s (%s): %s",
                            video.id,
                            ext_id,
                            exc,
                        )
                        raise
                    logger.error(
                        "Row-level PostgREST error while persisting video %s (%s); skipping row: %s",
                        video.id,
                        ext_id,
                        exc,
                    )
                    continue

    # Step 3: Paced Gemini extraction & /admin/review bridge sync.
    gemini_calls_made = 0
    for video, transcript_text in extraction_queue:
        creator = creators_by_id.get(video.creator_id)
        creator_name = creator.display_name if creator else "Unknown Creator"
        channel_id = creator.youtube_channel_id if creator else None

        if gemini_calls_made > 0:
            sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))

        try:
            extraction = extract_video_with_gemini(
                session=active_session,
                api_key=gemini_api_key,
                video=video,
                creator_name=creator_name,
                transcript_text=transcript_text,
                guidelines=guidelines,
                sleep_fn=sleep_fn,
                rng=active_rng,
            )
            gemini_calls_made += 1

            if not extraction.is_actionable_training_advice:
                summary_json = _build_non_verbatim_summary_json(extraction, [], "")
                try:
                    pg.update_creator_video(
                        video.id,
                        {
                            "status": "skipped_irrelevant",
                            "is_actionable_training_advice": False,
                            "references_visual_context": extraction.references_visual_context,
                            "summary_json": summary_json,
                            "last_error": None,
                        },
                    )
                except requests.exceptions.HTTPError as exc:
                    if _is_postgrest_schema_error(exc):
                        logger.error(
                            "Fatal PostgREST schema error during extraction for video %s (%s): %s",
                            video.id,
                            video.external_video_id,
                            exc,
                        )
                        raise
                    logger.error(
                        "Row-level PostgREST error during extraction for video %s (%s); skipping row: %s",
                        video.id,
                        video.external_video_id,
                        exc,
                    )
                    continue
                skipped_irrelevant += 1
                continue

            research_anchors = normalize_research_anchors(
                extraction.referenced_dois_or_pmids,
                video.description,
            )
            claims_search_text = build_claims_search_text(extraction.extracted_claims)
            summary_json = _build_non_verbatim_summary_json(
                extraction,
                research_anchors,
                claims_search_text,
            )

            embedding_text = build_non_verbatim_embedding_text(
                video=video,
                creator_name=creator_name,
                summary_takeaway=extraction.summary_takeaway or "",
                claims_search_text=claims_search_text,
            )
            sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))
            embedding = generate_embedding_with_gemini(
                session=active_session,
                api_key=gemini_api_key,
                embedding_text=embedding_text,
                sleep_fn=sleep_fn,
                rng=active_rng,
            )
            gemini_calls_made += 1

            try:
                pg.update_creator_video(
                    video.id,
                    {
                        "status": "pending",
                        "is_actionable_training_advice": True,
                        "references_visual_context": extraction.references_visual_context,
                        "summary_json": summary_json,
                        "last_error": None,
                    },
                )

                # Persist proposed guideline diffs in `public.guideline_diffs`.
                diffs_payload: list[dict[str, Any]] = []
                for diff in extraction.proposed_guideline_diffs:
                    guideline = guidelines_by_slug.get(diff.guideline_slug)
                    if guideline is None:
                        continue
                    diffs_payload.append(
                        {
                            "creator_video_id": video.id,
                            "guideline_id": guideline.id,
                            "guideline_slug": diff.guideline_slug,
                            "drift_type": diff.drift_type,
                            "drift_rationale": diff.drift_rationale,
                            "supporting_claims": list(diff.supporting_claims),
                            "proposed_consensus_summary": diff.proposed_consensus_summary,
                            "proposed_practical_prescription": diff.proposed_practical_prescription,
                            "proposed_evidence_grade": diff.proposed_evidence_grade,
                            "status": "pending",
                        }
                    )
                pg.upsert_guideline_diffs(diffs_payload)

                # Mirror non-verbatim synthesis + 768-dim vector into `/admin/review` bridge.
                published_dt = _parse_published_date(video.published_at)
                channel_url = (
                    f"https://www.youtube.com/channel/{channel_id}"
                    if channel_id
                    else "https://www.youtube.com/"
                )
                study_payload: dict[str, Any] = {
                    "youtube_video_id": video.external_video_id,
                    "channel_id": channel_id,
                    "creator_name": creator_name,
                    "channel_url": channel_url,
                    "title": video.title,
                    "publication_year": published_dt.year,
                    "published_at": published_dt.date().isoformat(),
                    "primary_url": f"https://www.youtube.com/watch?v={video.external_video_id}",
                    "video_embed_url": f"https://www.youtube.com/embed/{video.external_video_id}",
                    "duration_seconds": video.duration_seconds,
                    "primary_hub": extraction.primary_hub,
                    "matched_guideline_slugs": list(extraction.matched_guideline_slugs),
                    "summary_takeaway": extraction.summary_takeaway,
                    "extracted_claims": [c.model_dump(mode="json") for c in extraction.extracted_claims],
                    "limitations": list(extraction.limitations),
                    "research_anchors": [a.model_dump(mode="json") for a in research_anchors],
                    "cites_meta_analysis": extraction.cites_meta_analysis,
                    "cites_human_rct": extraction.cites_human_rct,
                    "is_trained_population": extraction.is_trained_population,
                    "ingestion_source": "scheduled_rss",
                    "publication_status": "pending",
                    "claims_search_text": claims_search_text,
                    "embedding": embedding,
                }
                study_id = pg.upsert_study_for_review(study_payload)

                alerts_payload: list[dict[str, Any]] = []
                for diff in extraction.proposed_guideline_diffs:
                    guideline = guidelines_by_slug.get(diff.guideline_slug)
                    if guideline is None:
                        continue
                    alerts_payload.append(
                        {
                            "guideline_id": guideline.id,
                            "trigger_study_id": study_id,
                            "drift_type": diff.drift_type,
                            "drift_rationale": diff.drift_rationale,
                            "supporting_claims": list(diff.supporting_claims),
                            "proposed_consensus_summary": diff.proposed_consensus_summary,
                            "proposed_practical_prescription": diff.proposed_practical_prescription,
                            "proposed_evidence_grade": diff.proposed_evidence_grade,
                            "status": "pending",
                        }
                    )
                pg.upsert_consensus_drift_alerts(alerts_payload)
            except requests.exceptions.HTTPError as exc:
                if _is_postgrest_schema_error(exc):
                    logger.error(
                        "Fatal PostgREST schema error during extraction for video %s (%s): %s",
                        video.id,
                        video.external_video_id,
                        exc,
                    )
                    raise
                logger.error(
                    "Row-level PostgREST error during extraction for video %s (%s); skipping row: %s",
                    video.id,
                    video.external_video_id,
                    exc,
                )
                continue
            pending += 1

        except GeminiDailyQuotaExhausted as exc:
            logger.warning("Gemini daily quota exhausted; stopping cleanly: %s", exc)
            quota_exhausted = True
            break
        except GeminiTransientUnavailableError as exc:
            logger.warning(
                "Gemini temporarily unavailable after retries; stopping cleanly "
                "and preserving remaining transcribed rows: %s",
                exc,
            )
            gemini_unavailable = True
            break

    # Step 4: Telemetry & Discord summary (always executed, including 0-video runs).
    remaining_discovered = pg.count_remaining_discovered()
    finished_at = datetime.now(timezone.utc).isoformat()
    summary = PipelineRunSummary(
        seemuapps_ok=0,
        supreme_coder_ok=supreme_coder_ok,
        supadata_ok=supadata_ok,
        supadata_capped=supadata_capped,
        no_transcript=no_transcript,
        transcript_failed=transcript_failed,
        retried_count=retried_count,
        pending=pending,
        skipped_irrelevant=skipped_irrelevant,
        remaining_discovered=remaining_discovered,
        started_at=started_at,
        finished_at=finished_at,
    )
    pg.insert_pipeline_run(summary)
    send_discord_summary(
        active_session,
        discord_webhook_url,
        summary,
        quota_exhausted=quota_exhausted,
        gemini_unavailable=gemini_unavailable,
    )
    return summary


_MIN_CREATOR_ALIAS_LENGTH = 3

# Mirrors STOPWORD_TOKENS in web/src/lib/ai-search/creator-detection.ts so
# targeted --invalidate-cache invalidates the same single-creator queries.
_CREATOR_TOKEN_STOPWORDS: frozenset[str] = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "best",
        "big",
        "body",
        "build",
        "building",
        "chest",
        "coach",
        "core",
        "day",
        "days",
        "do",
        "doc",
        "does",
        "dr",
        "evidence",
        "exercise",
        "exercises",
        "fat",
        "fit",
        "fitness",
        "for",
        "form",
        "from",
        "full",
        "gain",
        "gains",
        "get",
        "growth",
        "guide",
        "gym",
        "high",
        "how",
        "hypertrophy",
        "in",
        "intensity",
        "is",
        "it",
        "lab",
        "leg",
        "legs",
        "lift",
        "lifting",
        "low",
        "mass",
        "max",
        "min",
        "more",
        "muscle",
        "muscles",
        "natural",
        "new",
        "not",
        "nutrition",
        "of",
        "on",
        "one",
        "optimal",
        "or",
        "peak",
        "plan",
        "power",
        "pro",
        "program",
        "progressive",
        "protein",
        "rep",
        "reps",
        "research",
        "rest",
        "rom",
        "routine",
        "science",
        "set",
        "sets",
        "should",
        "sleep",
        "split",
        "strength",
        "studies",
        "study",
        "the",
        "this",
        "tips",
        "to",
        "train",
        "trained",
        "training",
        "upper",
        "volume",
        "vs",
        "week",
        "weekly",
        "what",
        "why",
        "with",
        "workout",
        "workouts",
        "you",
        "your",
    }
)

# Mirrors STATIC_NICKNAME_OVERRIDES in web/src/lib/ai-search/creator-detection.ts.
_CREATOR_STATIC_NICKNAME_OVERRIDES: tuple[tuple[tuple[str, ...], tuple[str, ...]], ...] = (
    (
        ("hypertrophy-academy", "hypertrophy academy", "dxklan", "hypertrophyacademy"),
        ("declan",),
    ),
)


def _normalize_creator_text(value: str) -> str:
    return re.sub(r"\s+", " ", value.lower()).strip()


def _extract_base_and_parentheticals(display_name: str) -> tuple[str, list[str]]:
    parentheticals: list[str] = []

    def _capture(match: re.Match[str]) -> str:
        normalized = _normalize_creator_text(match.group(1))
        if len(normalized) >= _MIN_CREATOR_ALIAS_LENGTH:
            parentheticals.append(normalized)
        return " "

    base = _normalize_creator_text(re.sub(r"\(([^)]+)\)", _capture, display_name))
    return base, parentheticals


def _extract_first_creator_token(display_name_base: str) -> str | None:
    cleaned = _normalize_creator_text(re.sub(r"[^a-zA-Z0-9\s]", " ", display_name_base))
    first = cleaned.split(" ", 1)[0] if cleaned else ""
    if len(first) < _MIN_CREATOR_ALIAS_LENGTH or first in _CREATOR_TOKEN_STOPWORDS:
        return None
    return first


def _is_placeholder_handle(handle: str) -> bool:
    normalized = _normalize_creator_text(handle).lstrip("@")
    return normalized.startswith("pending resolve")


def _add_creator_alias_if_valid(target: set[str], raw: str | None) -> None:
    if not raw:
        return
    normalized = _normalize_creator_text(raw)
    if len(normalized) < _MIN_CREATOR_ALIAS_LENGTH or normalized in _CREATOR_TOKEN_STOPWORDS:
        return
    target.add(normalized)


def _get_creator_override_aliases(
    *,
    display_name: str,
    creator_slug: str = "",
    handle: str = "",
) -> list[str]:
    normalized_slug = _normalize_creator_text(creator_slug)
    normalized_name = _normalize_creator_text(display_name)
    normalized_handle = (
        ""
        if _is_placeholder_handle(handle)
        else _normalize_creator_text(handle).lstrip("@")
    )
    aliases: list[str] = []
    for match_keys, override_aliases in _CREATOR_STATIC_NICKNAME_OVERRIDES:
        if any(
            normalized_slug == key
            or normalized_handle == key
            or key in normalized_name
            for key in match_keys
        ):
            aliases.extend(_normalize_creator_text(alias) for alias in override_aliases)
    return aliases


def _collect_creator_tokens(
    creator: CreatorRow | None,
    fallback_name: str,
    *,
    all_creators: Sequence[CreatorRow] | None = None,
) -> list[str]:
    """Derive case-insensitive search-invalidation tokens matching creator-detection.ts."""
    tokens: set[str] = set()
    display_name = (
        creator.display_name if creator is not None and creator.display_name.strip() else fallback_name
    )
    base, parentheticals = _extract_base_and_parentheticals(display_name)

    _add_creator_alias_if_valid(tokens, display_name)
    _add_creator_alias_if_valid(tokens, base)
    for part in parentheticals:
        _add_creator_alias_if_valid(tokens, part)

    creator_slug = creator.creator_slug if creator is not None else ""
    handle = creator.handle if creator is not None else ""

    if handle and not _is_placeholder_handle(handle):
        normalized_handle = _normalize_creator_text(handle)
        _add_creator_alias_if_valid(tokens, normalized_handle)
        _add_creator_alias_if_valid(tokens, normalized_handle.lstrip("@"))

    if creator_slug:
        normalized_slug = _normalize_creator_text(creator_slug)
        _add_creator_alias_if_valid(tokens, normalized_slug.replace("-", " "))
        _add_creator_alias_if_valid(tokens, normalized_slug)

    first_token = _extract_first_creator_token(base)
    if first_token:
        if all_creators is not None:
            owners: set[str] = set()
            for candidate in all_creators:
                cand_base, _ = _extract_base_and_parentheticals(candidate.display_name)
                if _extract_first_creator_token(cand_base) == first_token:
                    channel_key = candidate.youtube_channel_id.strip() or candidate.id
                    owners.add(channel_key)
            if len(owners) == 1:
                tokens.add(first_token)
        else:
            tokens.add(first_token)

    for override_alias in _get_creator_override_aliases(
        display_name=display_name,
        creator_slug=creator_slug,
        handle=handle,
    ):
        _add_creator_alias_if_valid(tokens, override_alias)

    return sorted(tokens)


def run_reanalysis(
    supabase_url: str,
    service_role_key: str,
    gemini_api_key: str,
    max_videos: int = 25,
    creator_slug: str | None = None,
    status: Literal["published", "pending", "all"] = "published",
    invalidate_cache: bool = False,
    discord_webhook_url: str | None = None,
    session: requests.Session | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
    rng: random.Random | None = None,
) -> PipelineRunSummary:
    """Re-extract existing ``public.studies`` from cached ``video_transcripts`` with 0 caption credits."""
    if status not in ("published", "pending", "all"):
        raise ValueError(
            f"Invalid reanalysis status {status!r}; expected one of published, pending, all."
        )

    started_at = datetime.now(timezone.utc).isoformat()
    active_session = session or requests.Session()
    active_rng = rng or random.Random()
    pg = PostgrestClient(
        supabase_url,
        service_role_key,
        session=active_session,
        sleep_fn=sleep_fn,
        rng=active_rng,
    )

    reanalyzed_count = 0
    skipped_no_transcript = 0
    skipped_irrelevant = 0
    quota_exhausted = False
    gemini_unavailable = False
    updated_study_ids: list[str] = []
    affected_creator_tokens: set[str] = set()

    creators = pg.fetch_creators(creator_slug=creator_slug)
    if creator_slug and not creators:
        raise ValueError(f"Creator slug {creator_slug!r} not found in public.creators.")
    creators_by_id = {c.id: c for c in creators}
    creators_by_channel_id = {c.youtube_channel_id: c for c in creators}
    target_channel_id = creators[0].youtube_channel_id if creator_slug else None

    guidelines = pg.fetch_guidelines()
    guidelines_by_slug = {g.slug: g for g in guidelines}

    studies = pg.fetch_studies_for_reanalysis(
        limit=max_videos,
        status=status,
        channel_id=target_channel_id,
    )
    ext_ids = [s.youtube_video_id for s in studies if s.youtube_video_id]
    videos_by_ext_id = pg.fetch_creator_videos_by_external_ids(ext_ids)
    cached_map = pg.fetch_cached_transcripts(
        [v.id for v in videos_by_ext_id.values()],
        skip_invalid=True,
    )

    gemini_calls_made = 0
    for study in studies:
        video = videos_by_ext_id.get(study.youtube_video_id)
        if video is None:
            logger.warning(
                "Skipping re-analysis for study %s (%s): missing creator_videos row.",
                study.id,
                study.youtube_video_id,
            )
            skipped_no_transcript += 1
            continue

        cached = cached_map.get(video.id)
        if cached is None or not cached.segments:
            logger.warning(
                "Skipping re-analysis for study %s (%s): missing cached video_transcripts.",
                study.id,
                study.youtube_video_id,
            )
            skipped_no_transcript += 1
            continue

        transcript_text = _segments_to_text(cached.segments)
        if not transcript_text.strip():
            logger.warning(
                "Skipping re-analysis for study %s (%s): cached transcript text is empty.",
                study.id,
                study.youtube_video_id,
            )
            skipped_no_transcript += 1
            continue

        creator = creators_by_id.get(video.creator_id) or (
            creators_by_channel_id.get(study.channel_id) if study.channel_id else None
        )
        creator_name = creator.display_name if creator else study.creator_name

        if gemini_calls_made > 0:
            sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))

        try:
            extraction = extract_video_with_gemini(
                session=active_session,
                api_key=gemini_api_key,
                video=video,
                creator_name=creator_name,
                transcript_text=transcript_text,
                guidelines=guidelines,
                sleep_fn=sleep_fn,
                rng=active_rng,
            )
            gemini_calls_made += 1

            if not extraction.is_actionable_training_advice:
                logger.info(
                    "Re-analysis returned non-actionable for study %s (%s); leaving existing row untouched.",
                    study.id,
                    study.youtube_video_id,
                )
                skipped_irrelevant += 1
                continue

            research_anchors = normalize_research_anchors(
                extraction.referenced_dois_or_pmids,
                video.description,
            )
            claims_search_text = build_claims_search_text(extraction.extracted_claims)
            embedding_text = build_non_verbatim_embedding_text(
                video=video,
                creator_name=creator_name,
                summary_takeaway=extraction.summary_takeaway or "",
                claims_search_text=claims_search_text,
            )
            sleep_fn(active_rng.uniform(PACE_MIN_SECONDS, PACE_MAX_SECONDS))
            embedding = generate_embedding_with_gemini(
                session=active_session,
                api_key=gemini_api_key,
                embedding_text=embedding_text,
                sleep_fn=sleep_fn,
                rng=active_rng,
            )
            gemini_calls_made += 1

            # Column-scoped PATCH: never touches publication_status, upvote_count,
            # comment_count, ingestion_source, or youtube_video_id.
            patch_fields: dict[str, Any] = {
                "primary_hub": extraction.primary_hub,
                "matched_guideline_slugs": list(extraction.matched_guideline_slugs),
                "summary_takeaway": extraction.summary_takeaway,
                "extracted_claims": [
                    c.model_dump(mode="json") for c in extraction.extracted_claims
                ],
                "limitations": list(extraction.limitations),
                "research_anchors": [a.model_dump(mode="json") for a in research_anchors],
                "cites_meta_analysis": extraction.cites_meta_analysis,
                "cites_human_rct": extraction.cites_human_rct,
                "is_trained_population": extraction.is_trained_population,
                "claims_search_text": claims_search_text,
                "embedding": embedding,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
            pg.patch_study_extraction(study.id, patch_fields)

            diffs_payload: list[dict[str, Any]] = []
            alerts_payload: list[dict[str, Any]] = []
            for diff in extraction.proposed_guideline_diffs:
                guideline = guidelines_by_slug.get(diff.guideline_slug)
                if guideline is None:
                    continue
                diffs_payload.append(
                    {
                        "creator_video_id": video.id,
                        "guideline_id": guideline.id,
                        "guideline_slug": diff.guideline_slug,
                        "drift_type": diff.drift_type,
                        "drift_rationale": diff.drift_rationale,
                        "supporting_claims": list(diff.supporting_claims),
                        "proposed_consensus_summary": diff.proposed_consensus_summary,
                        "proposed_practical_prescription": diff.proposed_practical_prescription,
                        "proposed_evidence_grade": diff.proposed_evidence_grade,
                        "status": "pending",
                    }
                )
                alerts_payload.append(
                    {
                        "guideline_id": guideline.id,
                        "trigger_study_id": study.id,
                        "drift_type": diff.drift_type,
                        "drift_rationale": diff.drift_rationale,
                        "supporting_claims": list(diff.supporting_claims),
                        "proposed_consensus_summary": diff.proposed_consensus_summary,
                        "proposed_practical_prescription": diff.proposed_practical_prescription,
                        "proposed_evidence_grade": diff.proposed_evidence_grade,
                        "status": "pending",
                    }
                )
            pg.insert_guideline_diffs_ignore_duplicates(diffs_payload)
            pg.insert_consensus_drift_alerts_ignore_duplicates(alerts_payload)

            reanalyzed_count += 1
            updated_study_ids.append(study.id)
            affected_creator_tokens.update(
                _collect_creator_tokens(creator, creator_name, all_creators=creators)
            )

        except GeminiDailyQuotaExhausted as exc:
            logger.warning("Gemini daily quota exhausted during re-analysis; stopping cleanly: %s", exc)
            quota_exhausted = True
            break
        except GeminiTransientUnavailableError as exc:
            logger.warning(
                "Gemini temporarily unavailable during re-analysis; stopping cleanly: %s",
                exc,
            )
            gemini_unavailable = True
            break
        except requests.exceptions.HTTPError as exc:
            if _is_postgrest_schema_error(exc):
                logger.error(
                    "Fatal PostgREST schema error during re-analysis for study %s (%s): %s",
                    study.id,
                    study.youtube_video_id,
                    exc,
                )
                raise
            logger.error(
                "Row-level PostgREST error during re-analysis for study %s (%s); leaving row untouched: %s",
                study.id,
                study.youtube_video_id,
                exc,
            )
            continue
        except Exception as exc:
            logger.error(
                "Row-level error during re-analysis for study %s (%s); leaving row untouched: %s",
                study.id,
                study.youtube_video_id,
                exc,
            )
            continue

    if invalidate_cache and reanalyzed_count >= 1:
        deleted_rows = pg.invalidate_ai_search_cache(
            channel_id=target_channel_id,
            study_ids=updated_study_ids,
            creator_tokens=sorted(affected_creator_tokens) or None,
            clear_all=False,
        )
        logger.info(
            "Invalidated %d AI search cache entries after re-analyzing %d studies.",
            deleted_rows,
            reanalyzed_count,
        )

    remaining_discovered = pg.count_remaining_discovered()
    finished_at = datetime.now(timezone.utc).isoformat()
    summary = PipelineRunSummary(
        seemuapps_ok=0,
        supreme_coder_ok=0,
        supadata_ok=0,
        supadata_capped=0,
        no_transcript=0,
        transcript_failed=0,
        retried_count=0,
        pending=0,
        skipped_irrelevant=skipped_irrelevant,
        remaining_discovered=remaining_discovered,
        run_mode="reanalyze",
        reanalyzed_count=reanalyzed_count,
        skipped_no_transcript=skipped_no_transcript,
        started_at=started_at,
        finished_at=finished_at,
    )
    pg.insert_pipeline_run(summary)
    send_discord_summary(
        active_session,
        discord_webhook_url,
        summary,
        quota_exhausted=quota_exhausted,
        gemini_unavailable=gemini_unavailable,
    )
    return summary


def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Ingest YouTube creator transcripts via Apify and extract structured claims with Gemini."
    )
    parser.add_argument(
        "--max-videos",
        type=int,
        default=100,
        help="Maximum number of videos to process in this run (>= 1, default 100).",
    )
    parser.add_argument(
        "--creator",
        type=str,
        default=None,
        help="Optional creator_slug filter restricting queued videos.",
    )
    parser.add_argument(
        "--reanalyze",
        action="store_true",
        default=False,
        help="Re-analyze existing studies from cached video_transcripts with 0 caption credits.",
    )
    parser.add_argument(
        "--status",
        choices=("published", "pending", "all"),
        default="published",
        help="Target publication_status when running with --reanalyze (default: published).",
    )
    parser.add_argument(
        "--invalidate-cache",
        action="store_true",
        default=False,
        help="Invalidate matching ai_search_cache entries when --reanalyze updates >= 1 study.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entrypoint for ``pipeline/ingest_apify.py``."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    parser = _build_arg_parser()
    args = parser.parse_args(argv)

    if args.max_videos < 1:
        logger.error("--max-videos must be >= 1 (got %s).", args.max_videos)
        return 1

    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    gemini_api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    apify_token = (
        os.environ.get("APIFY_TOKEN") or os.environ.get("APIFY_API_TOKEN") or ""
    ).strip() or None
    supadata_api_key = os.environ.get("SUPADATA_API_KEY", "").strip() or None
    discord_webhook_url = os.environ.get("DISCORD_WEBHOOK_URL", "").strip() or None

    if not supabase_url or not service_role_key or not gemini_api_key:
        logger.error(
            "Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY."
        )
        return 1

    try:
        if args.reanalyze:
            summary = run_reanalysis(
                supabase_url=supabase_url,
                service_role_key=service_role_key,
                gemini_api_key=gemini_api_key,
                max_videos=args.max_videos,
                creator_slug=args.creator.strip() if args.creator else None,
                status=args.status,
                invalidate_cache=args.invalidate_cache,
                discord_webhook_url=discord_webhook_url,
            )
        else:
            summary = run_ingestion(
                supabase_url=supabase_url,
                service_role_key=service_role_key,
                gemini_api_key=gemini_api_key,
                apify_token=apify_token,
                supadata_api_key=supadata_api_key,
                max_videos=args.max_videos,
                creator_slug=args.creator.strip() if args.creator else None,
                discord_webhook_url=discord_webhook_url,
            )
        logger.info("Pipeline run complete: %s", summary.model_dump_json())
        return 0
    except Exception as exc:
        logger.exception("Fatal ingestion error: %s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
