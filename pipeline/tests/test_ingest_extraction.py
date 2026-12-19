"""Unit tests for ``pipeline/ingest_apify.py`` (T019–T022a).

Zero live network calls: uses a deterministic fake ``requests.Session`` and
``sleep_fn`` injection.
"""

from __future__ import annotations

import json
import random
from typing import Any

import pytest
from pydantic import ValidationError
import requests

import ingest_apify
from ingest_apify import (
    CANONICAL_19_GUIDELINE_SLUGS,
    EMBEDDING_DIMENSIONS,
    GeminiVideoExtraction,
    main,
    run_ingestion,
)


class FakeResponse:
    """Minimal ``requests.Response`` double for PostgREST, Apify, Gemini, and Discord."""

    def __init__(
        self,
        status_code: int = 200,
        json_data: Any = None,
        text: str = "",
        headers: dict[str, str] | None = None,
    ) -> None:
        self.status_code = status_code
        self._json_data = json_data
        self.text = text if text else (json.dumps(json_data) if json_data is not None else "")
        self.headers = headers or {}

    def json(self) -> Any:
        if self._json_data is not None:
            return self._json_data
        return json.loads(self.text)

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            err = requests.HTTPError(f"HTTP {self.status_code}: {self.text}")
            err.response = self
            raise err


class RecordedRequest:
    """Captured HTTP call made through ``FakeSession``."""

    def __init__(
        self,
        method: str,
        url: str,
        params: dict[str, Any] | None,
        headers: dict[str, str] | None,
        json_body: Any,
    ) -> None:
        self.method = method
        self.url = url
        self.params = params or {}
        self.headers = headers or {}
        self.json_body = json_body


class FakeSession:
    """Deterministic ``requests.Session`` router with strict PostgREST projection checks."""

    def __init__(self, handler: Any) -> None:
        self._handler = handler
        self.calls: list[RecordedRequest] = []

    def __enter__(self) -> FakeSession:
        return self

    def __exit__(self, *args: Any) -> None:
        return None

    def _dispatch(
        self,
        method: str,
        url: str,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
        json: Any = None,
        timeout: int | None = None,
    ) -> FakeResponse:
        req = RecordedRequest(method, url, params, headers, json)
        self.calls.append(req)
        return self._handler(req)

    def get(self, url: str, **kwargs: Any) -> FakeResponse:
        return self._dispatch("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> FakeResponse:
        return self._dispatch("POST", url, **kwargs)

    def patch(self, url: str, **kwargs: Any) -> FakeResponse:
        return self._dispatch("PATCH", url, **kwargs)

    def head(self, url: str, **kwargs: Any) -> FakeResponse:
        return self._dispatch("HEAD", url, **kwargs)


def _sample_creators() -> list[dict[str, Any]]:
    return [
        {
            "id": "11111111-1111-1111-1111-111111111111",
            "creator_slug": "hypertrophy-academy",
            "display_name": "Hypertrophy Academy",
            "platform": "youtube",
            "handle": "@HypertrophyAcademy",
            "youtube_channel_id": "UCSoSg7Zhjsjl1-Vo7coevDA",
        }
    ]


def _sample_guidelines() -> list[dict[str, Any]]:
    return [
        {
            "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
            "slug": "sets-per-session",
            "hub": "Program Design & Volume",
            "variable_name": "Sets per Session",
            "evidence_grade": "B",
            "consensus_summary": "Moderate per-session volume maximizes stimulus without excess fatigue.",
            "practical_prescription": "Perform 4-8 hard sets per muscle group per session.",
        },
        {
            "id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
            "slug": "training-intensity-and-rir",
            "hub": "Execution, Selection & Intensity",
            "variable_name": "Training Intensity & RIR",
            "evidence_grade": "A",
            "consensus_summary": "Training within 0-3 RIR drives robust hypertrophy.",
            "practical_prescription": "Take most working sets to 1-2 RIR.",
        },
    ]


def _actionable_gemini_payload() -> dict[str, Any]:
    return {
        "is_actionable_training_advice": True,
        "references_visual_context": True,
        "primary_hub": "Program Design & Volume",
        "summary_takeaway": (
            "Limiting per-session muscle volume to 6-8 hard sets near failure optimizes "
            "hypertrophy while keeping intra-session fatigue manageable."
        ),
        "extracted_claims": [
            {
                "claim": "Performing 6-8 hard sets per muscle per session yields strong hypertrophy.",
                "variable_slug": "sets-per-session",
                "evidence_context": "Synthesized from recent resistance-trained volume trials.",
            },
            {
                "claim": "Keeping 1-2 reps in reserve preserves bar speed across later sets.",
                "variable_slug": "training-intensity-and-rir",
                "evidence_context": "Observed in trained lifters performing compound lifts.",
            },
        ],
        "limitations": ["Applies primarily to resistance-trained adults."],
        "matched_guideline_slugs": ["sets-per-session", "training-intensity-and-rir"],
        "cites_meta_analysis": False,
        "cites_human_rct": True,
        "is_trained_population": True,
        "referenced_dois_or_pmids": ["10.1007/s40279-024-00001-1", "PMID: 38123456"],
        "proposed_guideline_diffs": [
            {
                "guideline_slug": "sets-per-session",
                "drift_type": "update_proposal",
                "drift_rationale": "New trained-lifter trial refines upper bound to 6-8 hard sets.",
                "supporting_claims": [
                    "Performing 6-8 hard sets per muscle per session yields strong hypertrophy."
                ],
                "proposed_practical_prescription": "Target 6-8 hard sets per muscle per session.",
                "proposed_consensus_summary": None,
                "proposed_evidence_grade": "A",
            }
        ],
    }


def _non_actionable_gemini_payload() -> dict[str, Any]:
    return {
        "is_actionable_training_advice": False,
        "references_visual_context": False,
        "primary_hub": None,
        "summary_takeaway": None,
        "extracted_claims": [],
        "limitations": [],
        "matched_guideline_slugs": [],
        "cites_meta_analysis": False,
        "cites_human_rct": False,
        "is_trained_population": False,
        "referenced_dois_or_pmids": [],
        "proposed_guideline_diffs": [],
    }


def _assert_explicit_postgrest_projection(calls: list[RecordedRequest]) -> None:
    """Verify zero bare SELECT * calls on Supabase PostgREST."""
    for call in calls:
        if "/rest/v1/" not in call.url:
            continue
        select = call.params.get("select", "")
        assert "*" not in select, f"Prohibited wildcard select in {call.url}: {select!r}"
        if call.method in {"GET", "HEAD"}:
            assert select, f"Missing explicit ?select= on {call.method} {call.url}"
        elif call.method in {"POST", "PATCH"}:
            prefer = call.headers.get("Prefer", "")
            has_minimal = "return=minimal" in prefer
            has_explicit_rep = "return=representation" in prefer and bool(select)
            assert has_minimal or has_explicit_rep, (
                f"Write without explicit projection or return=minimal: {call.method} {call.url} Prefer={prefer!r}"
            )


def test_gemini_schema_validation_and_canonical_slugs() -> None:
    """Validate actionable vs non-actionable invariants and strict 19-slug enforcement."""
    valid_actionable = GeminiVideoExtraction.model_validate(_actionable_gemini_payload())
    assert valid_actionable.is_actionable_training_advice is True
    assert len(valid_actionable.extracted_claims) == 2
    assert all(c.variable_slug in CANONICAL_19_GUIDELINE_SLUGS for c in valid_actionable.extracted_claims)

    valid_non_actionable = GeminiVideoExtraction.model_validate(_non_actionable_gemini_payload())
    assert valid_non_actionable.is_actionable_training_advice is False
    assert valid_non_actionable.extracted_claims == []

    # Non-canonical slug must be rejected.
    bad_slug_payload = _actionable_gemini_payload()
    bad_slug_payload["extracted_claims"][0]["variable_slug"] = "not-a-canonical-slug"
    with pytest.raises(ValidationError):
        GeminiVideoExtraction.model_validate(bad_slug_payload)

    # Non-actionable with claims must be rejected.
    bad_non_actionable = _non_actionable_gemini_payload()
    bad_non_actionable["extracted_claims"] = _actionable_gemini_payload()["extracted_claims"][:1]
    with pytest.raises(ValidationError):
        GeminiVideoExtraction.model_validate(bad_non_actionable)


def test_actionable_vs_non_actionable_routing_and_zero_transcript_leakage() -> None:
    """Verify actionable -> pending + diffs + studies + embedding, non-actionable -> skipped_irrelevant,
    and zero raw transcript leakage into summary_json, studies, diffs, or embeddings."""
    raw_secret_transcript_a = "SECRET_VERBATIM_PHRASE_ALPHA perform six hard sets per session"
    raw_secret_transcript_b = "SECRET_VERBATIM_PHRASE_BETA buy my cereal sponsor code"

    discovered_rows = [
        {
            "id": "vid-actionable-1",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "dQw4w9WgXcQ",
            "title": "Optimal Sets Per Session",
            "description": "Study link: https://doi.org/10.1007/s40279-024-00001-1",
            "published_at": "2026-12-18T10:00:00Z",
            "duration_seconds": 620,
        },
        {
            "id": "vid-irrelevant-2",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "jNQXAC9IVRw",
            "title": "Morning Routine Chat",
            "description": "Just chatting about breakfast.",
            "published_at": "2026-12-17T10:00:00Z",
            "duration_seconds": 450,
        },
    ]

    gemini_call_index = {"count": 0}
    embedding_requests: list[dict[str, Any]] = []
    creator_video_patches: list[tuple[str, dict[str, Any]]] = []
    studies_upserts: list[dict[str, Any]] = []
    diff_upserts: list[list[dict[str, Any]]] = []
    alert_upserts: list[list[dict[str, Any]]] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.url.endswith("/rest/v1/creators"):
            return FakeResponse(200, _sample_creators())
        if req.url.endswith("/rest/v1/guidelines"):
            return FakeResponse(200, _sample_guidelines())
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            if req.params.get("status") == "eq.transcribed":
                return FakeResponse(200, [])
            return FakeResponse(200, discovered_rows)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "0-0/0"})
        if "supreme_coder~youtube-transcript-scraper" in req.url:
            assert req.headers.get("Authorization") == "Bearer apify-test-token"
            return FakeResponse(201, {"data": {"id": "run-supreme-1", "status": "SUCCEEDED"}})
        if req.url.endswith("/actor-runs/run-supreme-1/dataset/items") and req.method == "GET":
            assert req.headers.get("Authorization") == "Bearer apify-test-token"
            return FakeResponse(
                200,
                [
                    {
                        "videoUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                        "languageCode": "en",
                        "snippetCount": 1,
                        "transcript": [{"text": raw_secret_transcript_a, "start": 0.0, "duration": 5.0}],
                    },
                    {
                        "videoUrl": "https://www.youtube.com/watch?v=jNQXAC9IVRw",
                        "languageCode": "en",
                        "snippetCount": 1,
                        "transcript": [{"text": raw_secret_transcript_b, "start": 0.0, "duration": 5.0}],
                    },
                ],
            )
        if req.url.endswith("/rest/v1/video_transcripts") and req.method == "POST":
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "PATCH":
            creator_video_patches.append((req.params.get("id", ""), req.json_body))
            return FakeResponse(204)
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            assert req.headers.get("x-goog-api-key") == "gemini-test-key"
            idx = gemini_call_index["count"]
            gemini_call_index["count"] += 1
            payload = _actionable_gemini_payload() if idx == 0 else _non_actionable_gemini_payload()
            return FakeResponse(
                200,
                {"candidates": [{"content": {"parts": [{"text": json.dumps(payload)}]}}]},
            )
        if "gemini-embedding-001:embedContent" in req.url:
            embedding_requests.append(req.json_body)
            return FakeResponse(200, {"embedding": {"values": [0.01] * EMBEDDING_DIMENSIONS}})
        if req.url.endswith("/rest/v1/guideline_diffs") and req.method == "POST":
            diff_upserts.append(req.json_body)
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/studies") and req.method == "POST":
            studies_upserts.append(req.json_body)
            return FakeResponse(201, [{"id": "study-uuid-1"}])
        if req.url.endswith("/rest/v1/consensus_drift_alerts") and req.method == "POST":
            alert_upserts.append(req.json_body)
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            return FakeResponse(201, [{"id": "run-uuid-1"}])
        if "discord.test" in req.url:
            return FakeResponse(204)
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-secret",
        gemini_api_key="gemini-test-key",
        apify_token="apify-test-token",
        max_videos=10,
        discord_webhook_url="https://discord.test/webhook",
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
        rng=random.Random(42),
    )

    assert summary.seemuapps_ok == 0
    assert summary.supreme_coder_ok == 2
    assert summary.supadata_ok == 0
    assert summary.pending == 1
    assert summary.skipped_irrelevant == 1
    assert summary.remaining_discovered == 0

    # Embedding called ONLY for the 1 actionable video, and contains zero raw transcript text.
    assert len(embedding_requests) == 1
    emb_text = embedding_requests[0]["content"]["parts"][0]["text"]
    assert embedding_requests[0]["outputDimensionality"] == 768
    assert "SECRET_VERBATIM_PHRASE_ALPHA" not in emb_text

    # Verify studies upsert has 768-dim embedding, pending status, and zero raw transcript text.
    assert len(studies_upserts) == 1
    study = studies_upserts[0]
    assert study["publication_status"] == "pending"
    assert len(study["embedding"]) == 768
    assert "SECRET_VERBATIM_PHRASE_ALPHA" not in json.dumps(study)

    # Verify guideline_diffs & consensus_drift_alerts synced without raw transcript text.
    assert len(diff_upserts) == 1
    assert len(alert_upserts) == 1
    assert "SECRET_VERBATIM_PHRASE_ALPHA" not in json.dumps(diff_upserts)
    assert "SECRET_VERBATIM_PHRASE_ALPHA" not in json.dumps(alert_upserts)

    # Verify creator_videos patches: no raw transcript text in summary_json.
    final_patches = [p for p in creator_video_patches if p[1].get("status") in {"pending", "skipped_irrelevant"}]
    assert len(final_patches) == 2
    serialized_patches = json.dumps(final_patches)
    assert "SECRET_VERBATIM_PHRASE_ALPHA" not in serialized_patches
    assert "SECRET_VERBATIM_PHRASE_BETA" not in serialized_patches

    _assert_explicit_postgrest_projection(session.calls)


def test_transcribed_queue_resumption_without_apify_call() -> None:
    """Drain pre-existing `transcribed` videos from cached `video_transcripts` without calling Apify."""
    transcribed_rows = [
        {
            "id": "vid-transcribed-1",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "abc12345678",
            "title": "Cached Transcript Video",
            "description": "",
            "published_at": "2026-12-18T12:00:00Z",
            "duration_seconds": 500,
        }
    ]

    def handler(req: RecordedRequest) -> FakeResponse:
        if "apify.com" in req.url:
            raise AssertionError("Apify should NOT be called when resuming transcribed rows within budget!")
        if req.url.endswith("/rest/v1/creators"):
            return FakeResponse(200, _sample_creators())
        if req.url.endswith("/rest/v1/guidelines"):
            return FakeResponse(200, _sample_guidelines())
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            if req.params.get("status") == "eq.transcribed":
                return FakeResponse(200, transcribed_rows)
            return FakeResponse(200, [])
        if req.url.endswith("/rest/v1/video_transcripts") and req.method == "GET":
            return FakeResponse(
                200,
                [
                    {
                        "video_id": "vid-transcribed-1",
                        "provider": "supreme_coder",
                        "is_auto_generated": False,
                        "segments": [{"text": "Cached training advice.", "start": 0.0, "duration": 3.0}],
                    }
                ],
            )
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            return FakeResponse(
                200,
                {
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(_non_actionable_gemini_payload())}]}}
                    ]
                },
            )
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "PATCH":
            return FakeResponse(204)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "0-0/3"})
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            return FakeResponse(201, [{"id": "run-uuid-2"}])
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-secret",
        gemini_api_key="gemini-test-key",
        apify_token=None,
        max_videos=1,
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
    )

    assert summary.skipped_irrelevant == 1
    assert summary.seemuapps_ok == 0
    assert summary.supreme_coder_ok == 0
    assert summary.supadata_ok == 0
    assert summary.remaining_discovered == 3
    _assert_explicit_postgrest_projection(session.calls)


def test_429_503_backoff_and_clean_daily_quota_exit(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify transient 503 retry backoff and clean exit 0 on Gemini daily quota exhaustion."""
    transcribed_rows = [
        {
            "id": "vid-1",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "vid00000001",
            "title": "First Video",
            "description": "",
            "published_at": "2026-12-18T12:00:00Z",
            "duration_seconds": 400,
        },
        {
            "id": "vid-2",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "vid00000002",
            "title": "Second Video",
            "description": "",
            "published_at": "2026-12-18T11:00:00Z",
            "duration_seconds": 420,
        },
    ]

    gemini_attempts = {"count": 0}
    pipeline_runs_posted: list[dict[str, Any]] = []
    discord_payloads: list[dict[str, Any]] = []
    sleep_durations: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.url.endswith("/rest/v1/creators"):
            return FakeResponse(200, _sample_creators())
        if req.url.endswith("/rest/v1/guidelines"):
            return FakeResponse(200, _sample_guidelines())
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            if req.params.get("status") == "eq.transcribed":
                return FakeResponse(200, transcribed_rows)
            return FakeResponse(200, [])
        if req.url.endswith("/rest/v1/video_transcripts") and req.method == "GET":
            return FakeResponse(
                200,
                [
                    {
                        "video_id": "vid-1",
                        "provider": "supreme_coder",
                        "is_auto_generated": False,
                        "segments": [{"text": "Video one text", "start": 0.0, "duration": 2.0}],
                    },
                    {
                        "video_id": "vid-2",
                        "provider": "supadata",
                        "is_auto_generated": False,
                        "segments": [{"text": "Video two text", "start": 0.0, "duration": 2.0}],
                    },
                ],
            )
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            attempt = gemini_attempts["count"]
            gemini_attempts["count"] += 1
            if attempt == 0:
                return FakeResponse(503, text="Service Unavailable")
            if attempt == 1:
                return FakeResponse(
                    200,
                    {
                        "candidates": [
                            {"content": {"parts": [{"text": json.dumps(_non_actionable_gemini_payload())}]}}
                        ]
                    },
                )
            return FakeResponse(
                429,
                text='{"error":{"status":"RESOURCE_EXHAUSTED","message":"GenerateRequestsPerDayPerProjectPerModel quota exceeded"}}',
            )
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "PATCH":
            return FakeResponse(204)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "0-0/5"})
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            pipeline_runs_posted.append(req.json_body)
            return FakeResponse(201, [{"id": "run-quota-exit"}])
        if "discord.test" in req.url:
            discord_payloads.append(req.json_body)
            return FakeResponse(204)
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-secret",
        gemini_api_key="gemini-test-key",
        max_videos=10,
        discord_webhook_url="https://discord.test/webhook",
        session=session,  # type: ignore[arg-type]
        sleep_fn=sleep_durations.append,
        rng=random.Random(7),
    )

    # First video succeeded after 503 retry; second video hit daily quota and broke cleanly.
    assert summary.skipped_irrelevant == 1
    assert summary.remaining_discovered == 5
    assert len(pipeline_runs_posted) == 1
    assert len(discord_payloads) == 1
    assert "quota" in discord_payloads[0]["embeds"][0]["description"].lower()
    # Sleep called for 503 backoff (~1.0-2.0s) and between-video pacing (6.0-8.0s).
    assert any(1.0 <= d <= 2.0 for d in sleep_durations)
    assert any(6.0 <= d <= 8.0 for d in sleep_durations)

    # Also verify CLI main() returns exit code 0 on daily quota exhaustion.
    gemini_attempts["count"] = 0
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-test-key")
    monkeypatch.setenv("APIFY_TOKEN", "apify-test-token")
    monkeypatch.setattr(ingest_apify.requests, "Session", lambda: FakeSession(handler))
    monkeypatch.setattr(ingest_apify.time, "sleep", lambda _: None)
    assert main(["--max-videos", "10"]) == 0


def test_zero_video_run_and_non_fatal_discord_failure() -> None:
    """Verify 0-video run logs `pipeline_runs` and survives Discord webhook failures."""
    pipeline_runs_posted: list[dict[str, Any]] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.url.endswith("/rest/v1/creators"):
            return FakeResponse(200, _sample_creators())
        if req.url.endswith("/rest/v1/guidelines"):
            return FakeResponse(200, _sample_guidelines())
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            return FakeResponse(200, [])
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "*/0"})
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            pipeline_runs_posted.append(req.json_body)
            return FakeResponse(201, [{"id": "run-zero"}])
        if "discord.test" in req.url:
            raise requests.ConnectionError("Discord unreachable")
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-secret",
        gemini_api_key="gemini-test-key",
        max_videos=100,
        discord_webhook_url="https://discord.test/webhook",
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
    )

    assert summary.seemuapps_ok == 0
    assert summary.supreme_coder_ok == 0
    assert summary.supadata_ok == 0
    assert summary.no_transcript == 0
    assert summary.transcript_failed == 0
    assert summary.pending == 0
    assert summary.skipped_irrelevant == 0
    assert summary.remaining_discovered == 0
    assert len(pipeline_runs_posted) == 1
    _assert_explicit_postgrest_projection(session.calls)
