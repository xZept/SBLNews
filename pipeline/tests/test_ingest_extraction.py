"""Unit tests for ``pipeline/ingest_apify.py`` (T019–T022a).

Zero live network calls: uses a deterministic fake ``requests.Session`` and
``sleep_fn`` injection.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import random
from types import SimpleNamespace
from typing import Any

import pytest
from pydantic import ValidationError
import requests

import ingest_apify
from ingest_apify import (
    CANONICAL_19_GUIDELINE_SLUGS,
    DEFAULT_POSTGREST_RETRIES,
    EMBEDDING_DIMENSIONS,
    GeminiVideoExtraction,
    PipelineRunSummary,
    PostgrestClient,
    _resolve_non_negative_int_env,
    main,
    run_ingestion,
    send_discord_summary,
)
from providers.apify_transcripts import NormalizedTranscript, NormalizedTranscriptSegment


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


def test_gemini_schema_validation_and_dynamic_slug_syntax() -> None:
    """Validate actionable vs non-actionable invariants and dynamic slug syntax rules."""
    valid_actionable = GeminiVideoExtraction.model_validate(_actionable_gemini_payload())
    assert valid_actionable.is_actionable_training_advice is True
    assert len(valid_actionable.extracted_claims) == 2
    assert all(c.variable_slug in CANONICAL_19_GUIDELINE_SLUGS for c in valid_actionable.extracted_claims)

    valid_non_actionable = GeminiVideoExtraction.model_validate(_non_actionable_gemini_payload())
    assert valid_non_actionable.is_actionable_training_advice is False
    assert valid_non_actionable.extracted_claims == []

    # Live/custom SBL slugs with valid slug syntax must be accepted by Pydantic.
    custom_slugs = [
        "periodization-training-blocks",
        "range-of-motion-lengthened-partials",
        "tempo-eccentric-control",
        "progressive-overload-methods",
        "warm-up-ramp-up-sets",
        "sleep-stress-management",
    ]
    custom_payload = _actionable_gemini_payload()
    custom_payload["matched_guideline_slugs"] = custom_slugs
    custom_payload["extracted_claims"] = [
        {
            "claim": f"Valid structured training claim for {slug}.",
            "variable_slug": slug,
            "evidence_context": "Synthesized from resistance-training literature.",
        }
        for slug in custom_slugs
    ]
    custom_payload["proposed_guideline_diffs"] = [
        {
            "guideline_slug": "range-of-motion-lengthened-partials",
            "drift_type": "update_proposal",
            "drift_rationale": "New trial highlights benefits of lengthened partials for hypertrophy.",
            "supporting_claims": [
                "Valid structured training claim for range-of-motion-lengthened-partials."
            ],
            "proposed_practical_prescription": "Emphasize controlled lengthened-range loading.",
            "proposed_consensus_summary": None,
            "proposed_evidence_grade": "B",
        }
    ]
    valid_custom = GeminiVideoExtraction.model_validate(custom_payload)
    assert valid_custom.matched_guideline_slugs == custom_slugs
    assert [c.variable_slug for c in valid_custom.extracted_claims] == custom_slugs
    assert valid_custom.proposed_guideline_diffs[0].guideline_slug == "range-of-motion-lengthened-partials"

    # Malformed slug syntax must be rejected.
    bad_slug_payload = _actionable_gemini_payload()
    bad_slug_payload["extracted_claims"][0]["variable_slug"] = "Not A Valid Slug!"
    with pytest.raises(ValidationError):
        GeminiVideoExtraction.model_validate(bad_slug_payload)

    # Non-actionable with claims must be rejected.
    bad_non_actionable = _non_actionable_gemini_payload()
    bad_non_actionable["extracted_claims"] = _actionable_gemini_payload()["extracted_claims"][:1]
    with pytest.raises(ValidationError):
        GeminiVideoExtraction.model_validate(bad_non_actionable)


def test_extract_video_with_gemini_uses_live_guidelines_and_drops_unrecognized_slugs() -> None:
    """Verify prompt injects live/new SBL slugs and post-extraction filters out unrecognized slugs."""
    new_sbl_slugs = [
        "periodization-training-blocks",
        "range-of-motion-lengthened-partials",
        "tempo-eccentric-control",
        "progressive-overload-methods",
        "warm-up-ramp-up-sets",
        "sleep-stress-management",
    ]
    live_guidelines = [
        ingest_apify.GuidelineRow(
            id=f"00000000-0000-0000-0000-00000000000{i}",
            slug=slug,
            hub="Program Design & Volume",
            variable_name=slug.replace("-", " ").title(),
            evidence_grade="B",
            consensus_summary=f"Baseline summary for {slug}.",
            practical_prescription=f"Practical guidance for {slug}.",
        )
        for i, slug in enumerate(new_sbl_slugs)
    ]
    video = ingest_apify.CreatorVideoRow(
        id="vid-live-slugs",
        creator_id="11111111-1111-1111-1111-111111111111",
        external_video_id="liveslug001",
        title="Lengthened Partials and Tempo Control",
        description="Covering all 6 new training variables.",
        published_at="2026-12-19T12:00:00Z",
        duration_seconds=600,
    )

    assert "19 canonical" not in ingest_apify.SYSTEM_INSTRUCTION.lower()
    prompt = ingest_apify._build_extraction_prompt(
        video, "Hypertrophy Academy", "Sample transcript text.", live_guidelines
    )
    assert "19 canonical" not in prompt.lower()
    for slug in new_sbl_slugs:
        assert slug in prompt

    gemini_payload = {
        "is_actionable_training_advice": True,
        "references_visual_context": False,
        "primary_hub": "Execution, Selection & Intensity",
        "summary_takeaway": (
            "Controlling eccentric tempo and utilizing lengthened partials across periodized "
            "blocks can enhance hypertrophy when paired with adequate sleep and warm-up sets."
        ),
        "extracted_claims": [
            {
                "claim": f"Actionable evidence-based guidance for {slug}.",
                "variable_slug": slug,
                "evidence_context": "Supported by recent hypertrophy research.",
            }
            for slug in new_sbl_slugs
        ]
        + [
            {
                "claim": "Hallucinated variable claim not present in live guidelines.",
                "variable_slug": "unrecognized-hallucinated-slug",
                "evidence_context": "Should be dropped cleanly.",
            }
        ],
        "limitations": ["Applies to resistance-trained adults."],
        "matched_guideline_slugs": new_sbl_slugs + ["unrecognized-hallucinated-slug"],
        "cites_meta_analysis": False,
        "cites_human_rct": True,
        "is_trained_population": True,
        "referenced_dois_or_pmids": [],
        "proposed_guideline_diffs": [
            {
                "guideline_slug": "tempo-eccentric-control",
                "drift_type": "update_proposal",
                "drift_rationale": "Refines controlled eccentric cadence guidance.",
                "supporting_claims": ["Actionable evidence-based guidance for tempo-eccentric-control."],
            },
            {
                "guideline_slug": "unrecognized-hallucinated-slug",
                "drift_type": "conflict_detected",
                "drift_rationale": "Should be dropped because slug is not in live guidelines.",
                "supporting_claims": ["Hallucinated variable claim not present in live guidelines."],
            },
        ],
    }

    captured_requests: list[RecordedRequest] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        captured_requests.append(req)
        return FakeResponse(
            200,
            {"candidates": [{"content": {"parts": [{"text": json.dumps(gemini_payload)}]}}]},
        )

    extraction = ingest_apify.extract_video_with_gemini(
        session=FakeSession(handler),  # type: ignore[arg-type]
        api_key="gemini-test-key",
        video=video,
        creator_name="Hypertrophy Academy",
        transcript_text="Sample transcript text.",
        guidelines=live_guidelines,
        sleep_fn=lambda _: None,
    )

    assert len(captured_requests) == 1
    assert extraction.matched_guideline_slugs == new_sbl_slugs
    assert [c.variable_slug for c in extraction.extracted_claims] == new_sbl_slugs
    assert [d.guideline_slug for d in extraction.proposed_guideline_diffs] == ["tempo-eccentric-control"]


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
            if req.params.get("status") == "eq.discovered":
                return FakeResponse(200, discovered_rows)
            return FakeResponse(200, [])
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
    # Sleep called for 503 backoff (~2.0-4.0s) and between-video pacing (6.0-8.0s).
    assert any(2.0 <= d <= 4.0 for d in sleep_durations)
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


def test_fetch_retryable_failed_videos_projection_and_filters() -> None:
    """Verify explicit projection, cooldown cutoff, max_retries, ordering, and creator filter."""
    now_utc = datetime(2026, 12, 19, 12, 0, 0, tzinfo=timezone.utc)
    expected_cutoff = "2026-12-18T12:00:00+00:00"

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            return FakeResponse(
                200,
                [
                    {
                        "id": "vid-retry-1",
                        "creator_id": "11111111-1111-1111-1111-111111111111",
                        "external_video_id": "retry000001",
                        "title": "Retryable Video",
                        "description": "",
                        "published_at": "2026-12-15T10:00:00Z",
                        "duration_seconds": 360,
                        "status": "transcript_failed",
                        "transcript_retry_count": 2,
                    }
                ],
            )
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    pg = PostgrestClient("https://example.supabase.co", "service-role-secret", session=session)  # type: ignore[arg-type]

    assert pg.fetch_retryable_failed_videos(limit=0, max_retries=3, cooldown_hours=24, now_utc=now_utc) == []
    assert pg.fetch_retryable_failed_videos(limit=5, max_retries=0, cooldown_hours=24, now_utc=now_utc) == []
    assert session.calls == []

    rows = pg.fetch_retryable_failed_videos(
        limit=7,
        max_retries=3,
        cooldown_hours=24,
        now_utc=now_utc,
        creator_id="11111111-1111-1111-1111-111111111111",
    )
    assert len(rows) == 1
    assert rows[0].status == "transcript_failed"
    assert rows[0].transcript_retry_count == 2

    req = session.calls[0]
    assert req.params["select"] == (
        "id,creator_id,external_video_id,title,description,"
        "published_at,duration_seconds,status,transcript_retry_count"
    )
    assert req.params["status"] == "eq.transcript_failed"
    assert req.params["transcript_retry_count"] == "lt.3"
    assert req.params["or"] == (
        f"(last_transcript_attempt_at.is.null,last_transcript_attempt_at.lte.{expected_cutoff})"
    )
    assert req.params["order"] == "last_transcript_attempt_at.asc.nullsfirst,published_at.desc"
    assert req.params["limit"] == "7"
    assert req.params["creator_id"] == "eq.11111111-1111-1111-1111-111111111111"
    _assert_explicit_postgrest_projection(session.calls)


def test_resolve_non_negative_int_env_validation(monkeypatch: pytest.MonkeyPatch) -> None:
    """Validate non-negative integer config resolution and reject bool/negative/non-int."""
    monkeypatch.delenv("MAX_TRANSCRIPT_RETRIES", raising=False)
    assert _resolve_non_negative_int_env("MAX_TRANSCRIPT_RETRIES", 3) == 3
    assert _resolve_non_negative_int_env("MAX_TRANSCRIPT_RETRIES", 3, override=0) == 0

    monkeypatch.setenv("MAX_TRANSCRIPT_RETRIES", "5")
    assert _resolve_non_negative_int_env("MAX_TRANSCRIPT_RETRIES", 3) == 5

    for bad_override in (-1, True, False, "2"):
        with pytest.raises(ValueError):
            _resolve_non_negative_int_env("MAX_TRANSCRIPT_RETRIES", 3, override=bad_override)  # type: ignore[arg-type]

    for bad_env in ("-2", "abc", "1.5"):
        monkeypatch.setenv("MAX_TRANSCRIPT_RETRIES", bad_env)
        with pytest.raises(ValueError):
            _resolve_non_negative_int_env("MAX_TRANSCRIPT_RETRIES", 3)


def test_budget_priority_single_waterfall_and_retry_state_transitions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify budget order (transcribed -> discovered -> transcript_failed), single waterfall call,
    and state transitions for retry success, retry failure, initial failure, and permanent no-caption."""
    transcribed_rows = [
        {
            "id": "vid-cached-1",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "cached00001",
            "title": "Cached Video",
            "description": "",
            "published_at": "2026-12-18T12:00:00Z",
            "duration_seconds": 300,
        }
    ]
    discovered_rows = [
        {
            "id": "vid-disc-fail",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "discfail001",
            "title": "Discovered Initial Failure",
            "description": "",
            "published_at": "2026-12-18T11:00:00Z",
            "duration_seconds": 300,
        }
    ]
    retry_rows = [
        {
            "id": "vid-retry-ok",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "retryok0001",
            "title": "Retry Succeeds",
            "description": "",
            "published_at": "2026-12-17T10:00:00Z",
            "duration_seconds": 400,
            "status": "transcript_failed",
            "transcript_retry_count": 1,
        },
        {
            "id": "vid-retry-fail",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "retryfail01",
            "title": "Retry Fails Again",
            "description": "",
            "published_at": "2026-12-16T10:00:00Z",
            "duration_seconds": 400,
            "status": "transcript_failed",
            "transcript_retry_count": 1,
        },
        {
            "id": "vid-retry-nocap",
            "creator_id": "11111111-1111-1111-1111-111111111111",
            "external_video_id": "retrynocap1",
            "title": "Retry Permanent No Caption",
            "description": "",
            "published_at": "2026-12-15T10:00:00Z",
            "duration_seconds": 400,
            "status": "transcript_failed",
            "transcript_retry_count": 2,
        },
    ]

    waterfall_calls: list[list[str]] = []
    waterfall_eligible_ids: list[set[str] | None] = []
    queue_limits: dict[str, str] = {}
    patches_by_id: dict[str, list[dict[str, Any]]] = {}
    pipeline_runs_posted: list[dict[str, Any]] = []
    discord_payloads: list[dict[str, Any]] = []

    def fake_waterfall(video_ids: list[str], **kwargs: Any) -> Any:
        waterfall_calls.append(list(video_ids))
        waterfall_eligible_ids.append(kwargs.get("supadata_eligible_ids"))
        ok_transcript = ingest_apify.NormalizedTranscript(
            external_video_id="retryok0001",
            provider="supadata",
            is_auto_generated=False,
            segments=[
                ingest_apify.NormalizedTranscriptSegment(
                    text="Perform 6-8 hard sets per session.",
                    start=0.0,
                    duration=4.0,
                )
            ],
        )
        return SimpleNamespace(
            transcripts={"retryok0001": ok_transcript},
            no_transcript={"retrynocap1": "Supadata 206: transcript-unavailable"},
            transcript_failed={
                "discfail001": "Tier 1 batch error",
                "retryfail01": "Supadata cap reached",
            },
            supreme_coder_ok=0,
            supadata_ok=1,
            supadata_capped=1,
        )

    monkeypatch.setattr(ingest_apify, "fetch_transcripts_waterfall", fake_waterfall)

    gemini_call_index = {"count": 0}

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.url.endswith("/rest/v1/creators"):
            return FakeResponse(200, _sample_creators())
        if req.url.endswith("/rest/v1/guidelines"):
            return FakeResponse(200, _sample_guidelines())
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "GET":
            status_filter = req.params.get("status", "")
            queue_limits[status_filter] = req.params.get("limit", "")
            if status_filter == "eq.transcribed":
                return FakeResponse(200, transcribed_rows)
            if status_filter == "eq.discovered":
                return FakeResponse(200, discovered_rows)
            if status_filter == "eq.transcript_failed":
                return FakeResponse(200, retry_rows)
            return FakeResponse(200, [])
        if req.url.endswith("/rest/v1/video_transcripts") and req.method == "GET":
            return FakeResponse(
                200,
                [
                    {
                        "video_id": "vid-cached-1",
                        "provider": "supreme_coder",
                        "is_auto_generated": False,
                        "segments": [{"text": "Cached banter.", "start": 0.0, "duration": 2.0}],
                    }
                ],
            )
        if req.url.endswith("/rest/v1/video_transcripts") and req.method == "POST":
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "PATCH":
            vid = req.params.get("id", "").removeprefix("eq.")
            patches_by_id.setdefault(vid, []).append(req.json_body)
            return FakeResponse(204)
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            idx = gemini_call_index["count"]
            gemini_call_index["count"] += 1
            payload = _non_actionable_gemini_payload() if idx == 0 else _actionable_gemini_payload()
            return FakeResponse(
                200,
                {"candidates": [{"content": {"parts": [{"text": json.dumps(payload)}]}}]},
            )
        if "gemini-embedding-001:embedContent" in req.url:
            return FakeResponse(200, {"embedding": {"values": [0.01] * EMBEDDING_DIMENSIONS}})
        if req.url.endswith("/rest/v1/guideline_diffs") and req.method == "POST":
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/studies") and req.method == "POST":
            return FakeResponse(201, [{"id": "study-retry-1"}])
        if req.url.endswith("/rest/v1/consensus_drift_alerts") and req.method == "POST":
            return FakeResponse(201)
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "0-0/0"})
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            pipeline_runs_posted.append(req.json_body)
            return FakeResponse(201, [{"id": "run-retry-1"}])
        if "discord.test" in req.url:
            discord_payloads.append(req.json_body)
            return FakeResponse(204)
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    session = FakeSession(handler)
    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-secret",
        gemini_api_key="gemini-test-key",
        apify_token="apify-test-token",
        supadata_api_key="supadata-test-key",
        max_videos=5,
        discord_webhook_url="https://discord.test/webhook",
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
        rng=random.Random(1),
        max_transcript_retries=3,
        transcript_retry_cooldown_hours=24,
    )

    # Budget allocation: 5 total -> 1 transcribed, 4 remaining for discovered (got 1), 3 remaining for retry.
    assert queue_limits["eq.transcribed"] == "5"
    assert queue_limits["eq.discovered"] == "4"
    assert queue_limits["eq.transcript_failed"] == "3"

    # Single waterfall invocation combining discovered + retry videos.
    assert waterfall_calls == [["discfail001", "retryok0001", "retryfail01", "retrynocap1"]]
    # Only final-retry video (transcript_retry_count == max_retries - 1 == 2) is Supadata-eligible.
    assert waterfall_eligible_ids == [{"retrynocap1"}]

    # Retry success: transcribed (clears last_error, stamps attempt) -> pending.
    retry_ok_patches = patches_by_id["vid-retry-ok"]
    assert retry_ok_patches[0]["status"] == "transcribed"
    assert retry_ok_patches[0]["last_error"] is None
    assert "last_transcript_attempt_at" in retry_ok_patches[0]
    assert retry_ok_patches[1]["status"] == "pending"

    # Retry failure: increments transcript_retry_count (1 -> 2) and stamps attempt.
    retry_fail_patch = patches_by_id["vid-retry-fail"][0]
    assert retry_fail_patch["status"] == "transcript_failed"
    assert retry_fail_patch["transcript_retry_count"] == 2
    assert "last_transcript_attempt_at" in retry_fail_patch

    # Initial failure: sets transcript_retry_count = 0 and stamps attempt.
    disc_fail_patch = patches_by_id["vid-disc-fail"][0]
    assert disc_fail_patch["status"] == "transcript_failed"
    assert disc_fail_patch["transcript_retry_count"] == 0
    assert "last_transcript_attempt_at" in disc_fail_patch

    # Retry hitting permanent no-caption: transitions immediately to no_transcript and stamps attempt.
    retry_nocap_patch = patches_by_id["vid-retry-nocap"][0]
    assert retry_nocap_patch["status"] == "no_transcript"
    assert "last_transcript_attempt_at" in retry_nocap_patch
    assert "transcript_retry_count" not in retry_nocap_patch

    # Telemetry summary & pipeline_runs payload include supadata_capped and retried_count.
    assert summary.supadata_ok == 1
    assert summary.supadata_capped == 1
    assert summary.retried_count == 3
    assert summary.no_transcript == 1
    assert summary.transcript_failed == 2
    assert summary.pending == 1
    assert summary.skipped_irrelevant == 1
    assert pipeline_runs_posted[0]["supadata_capped"] == 1
    assert pipeline_runs_posted[0]["retried_count"] == 3

    # Discord embed includes Tier 2 (supadata / capped) and Retried Failed.
    fields = {f["name"]: f["value"] for f in discord_payloads[0]["embeds"][0]["fields"]}
    assert fields["Tier 2 (supadata / capped)"] == "1 / 1"
    assert fields["Retried Failed"] == "3"

    _assert_explicit_postgrest_projection(session.calls)


def test_discord_summary_includes_supadata_capped_and_retried_count() -> None:
    """Verify send_discord_summary renders new telemetry fields."""
    discord_payloads: list[dict[str, Any]] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        discord_payloads.append(req.json_body)
        return FakeResponse(204)

    summary = PipelineRunSummary(
        supreme_coder_ok=12,
        supadata_ok=2,
        supadata_capped=4,
        no_transcript=1,
        transcript_failed=3,
        retried_count=5,
        pending=10,
        skipped_irrelevant=2,
        remaining_discovered=8,
        started_at="2026-12-19T10:00:00+00:00",
        finished_at="2026-12-19T10:02:05+00:00",
    )
    send_discord_summary(FakeSession(handler), "https://discord.test/webhook", summary)  # type: ignore[arg-type]

    assert len(discord_payloads) == 1
    fields = {f["name"]: f["value"] for f in discord_payloads[0]["embeds"][0]["fields"]}
    assert fields["Tier 2 (supadata / capped)"] == "2 / 4"
    assert fields["Retried Failed"] == "5"
    assert fields["Duration"] == "125s"


class _ClosingFakeSession(FakeSession):
    """FakeSession variant that records connection-pool close() resets."""

    def __init__(self, handler: Any) -> None:
        super().__init__(handler)
        self.close_calls = 0

    def close(self) -> None:
        self.close_calls += 1


def _sample_transcript() -> NormalizedTranscript:
    return NormalizedTranscript(
        external_video_id="dQw4w9WgXcQ",
        provider="supreme_coder",
        is_auto_generated=False,
        segments=[NormalizedTranscriptSegment(start=0.0, duration=2.5, text="Train hard.")],
    )


def test_postgrest_upsert_transcript_retries_on_connection_error_and_resets_pool() -> None:
    """Verify ConnectionError write timeout triggers pool reset, Connection: close, backoff, and retry."""
    attempts = 0
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise requests.exceptions.ConnectionError(
                ("Connection aborted.", TimeoutError("The write operation timed out"))
            )
        return FakeResponse(201)

    session = _ClosingFakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=session,  # type: ignore[arg-type]
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )

    client.upsert_video_transcript("vid-1", _sample_transcript())

    assert attempts == 2
    assert session.close_calls == 1
    assert len(sleeps) == 1
    assert 1.0 <= sleeps[0] <= 2.0
    assert "Connection" not in session.calls[0].headers
    assert session.calls[1].headers.get("Connection") == "close"
    _assert_explicit_postgrest_projection(session.calls)


def test_postgrest_retries_on_timeout_for_reads_and_patches() -> None:
    """Verify Timeout is retried on fetch_discovered_videos and update_creator_video."""
    attempts = 0
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal attempts
        attempts += 1
        if attempts in (1, 3):
            raise requests.exceptions.ReadTimeout("timed out")
        if req.method == "GET":
            return FakeResponse(200, json_data=[])
        return FakeResponse(204)

    session = _ClosingFakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=session,  # type: ignore[arg-type]
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )

    assert client.fetch_discovered_videos(limit=5) == []
    client.update_creator_video("vid-1", {"status": "pending"})

    assert attempts == 4
    assert session.close_calls == 2
    assert len(sleeps) == 2


@pytest.mark.parametrize("status_code", [502, 503, 504])
def test_postgrest_retries_on_transient_gateway_statuses(status_code: int) -> None:
    """Verify HTTP 502/503/504 trigger pool reset, backoff, and retry until 2xx."""
    attempts = 0
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return FakeResponse(status_code, text="Bad Gateway")
        return FakeResponse(200, json_data=[])

    session = _ClosingFakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=session,  # type: ignore[arg-type]
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )

    assert client.fetch_creators() == []
    assert attempts == 2
    assert session.close_calls == 1
    assert len(sleeps) == 1
    assert session.calls[1].headers.get("Connection") == "close"


@pytest.mark.parametrize("status_code", [400, 401, 404, 422])
def test_postgrest_does_not_retry_non_transient_http_errors(status_code: int) -> None:
    """Verify non-transient 4xx responses fail immediately without retry or pool reset."""
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        return FakeResponse(status_code, text="client error")

    session = _ClosingFakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=session,  # type: ignore[arg-type]
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )

    with pytest.raises(requests.HTTPError):
        client.fetch_creators()

    assert len(session.calls) == 1
    assert session.close_calls == 0
    assert sleeps == []


def test_postgrest_raises_after_exhausting_retries() -> None:
    """Verify ConnectionError, Timeout, and 503 are raised once max_retries is exhausted."""
    for exc_or_status in (
        requests.exceptions.ConnectionError("reset"),
        requests.exceptions.Timeout("timeout"),
        503,
    ):
        sleeps: list[float] = []

        def handler(req: RecordedRequest, target: Any = exc_or_status) -> FakeResponse:
            if isinstance(target, int):
                return FakeResponse(target, text="unavailable")
            raise target

        session = _ClosingFakeSession(handler)
        client = PostgrestClient(
            "https://example.supabase.co",
            "service-key",
            session=session,  # type: ignore[arg-type]
            sleep_fn=sleeps.append,
            rng=random.Random(0),
        )

        expected_exc = requests.HTTPError if isinstance(exc_or_status, int) else type(exc_or_status)
        with pytest.raises(expected_exc):
            client.upsert_video_transcript("vid-1", _sample_transcript())

        assert len(session.calls) == DEFAULT_POSTGREST_RETRIES + 1
        assert session.close_calls == DEFAULT_POSTGREST_RETRIES
        assert len(sleeps) == DEFAULT_POSTGREST_RETRIES


def test_postgrest_insert_pipeline_run_does_not_retry_timeout_but_retries_connection_error() -> None:
    """Verify plain telemetry insert avoids duplicate rows on Timeout while retrying ConnectionError."""
    summary = PipelineRunSummary(
        started_at="2026-12-19T10:00:00+00:00",
        finished_at="2026-12-19T10:02:00+00:00",
    )

    # Timeout: fail immediately without retrying.
    timeout_sleeps: list[float] = []

    def timeout_handler(req: RecordedRequest) -> FakeResponse:
        raise requests.exceptions.ReadTimeout("read timed out")

    timeout_session = _ClosingFakeSession(timeout_handler)
    timeout_client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=timeout_session,  # type: ignore[arg-type]
        sleep_fn=timeout_sleeps.append,
        rng=random.Random(0),
    )
    with pytest.raises(requests.exceptions.Timeout):
        timeout_client.insert_pipeline_run(summary)
    assert len(timeout_session.calls) == 1
    assert timeout_session.close_calls == 0
    assert timeout_sleeps == []

    # ConnectionError: safe to retry (socket died before completing write).
    conn_attempts = 0
    conn_sleeps: list[float] = []

    def conn_handler(req: RecordedRequest) -> FakeResponse:
        nonlocal conn_attempts
        conn_attempts += 1
        if conn_attempts == 1:
            raise requests.exceptions.ConnectionError("connection dropped")
        return FakeResponse(201, json_data=[{"id": "run-123"}])

    conn_session = _ClosingFakeSession(conn_handler)
    conn_client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=conn_session,  # type: ignore[arg-type]
        sleep_fn=conn_sleeps.append,
        rng=random.Random(0),
    )
    assert conn_client.insert_pipeline_run(summary) == "run-123"
    assert conn_attempts == 2
    assert conn_session.close_calls == 1
    assert len(conn_sleeps) == 1


def test_postgrest_tolerates_session_without_close_method() -> None:
    """Verify FakeSession instances without close() do not raise AttributeError on retry."""
    attempts = 0

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise requests.exceptions.ConnectionError("stale socket")
        return FakeResponse(200, json_data=[])

    session = FakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        "service-key",
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
        rng=random.Random(0),
    )
    assert client.fetch_creators() == []
    assert attempts == 2


def test_postgrest_logs_400_body_without_leaking_secrets(caplog: pytest.LogCaptureFixture) -> None:
    """Verify HTTP 400 logs PostgREST body snippet and never logs API key or auth headers."""
    secret_key = "super-secret-service-role-key-do-not-log"
    error_body = (
        '{"code":"PGRST204","details":null,"hint":null,'
        '"message":"Could not find the \'last_transcript_attempt_at\' column of \'creator_videos\' in the schema cache"}'
    )

    def handler(req: RecordedRequest) -> FakeResponse:
        return FakeResponse(400, text=error_body)

    session = FakeSession(handler)
    client = PostgrestClient(
        "https://example.supabase.co",
        secret_key,
        session=session,  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
        rng=random.Random(0),
    )

    with caplog.at_level("ERROR", logger="ingest_apify"):
        with pytest.raises(requests.HTTPError) as exc_info:
            client.update_creator_video(
                "71621e8f-630b-4e48-9e70-e252caac9492",
                {
                    "status": "transcribed",
                    "last_error": None,
                    "last_transcript_attempt_at": "2026-12-20T15:40:55+00:00",
                },
            )

    assert "PGRST204" in str(exc_info.value)
    assert "last_transcript_attempt_at" in str(exc_info.value)
    assert exc_info.value.response is not None
    assert "PGRST204" in caplog.text
    assert secret_key not in caplog.text
    assert "Authorization" not in caplog.text
    assert "apikey" not in caplog.text


def test_step2_schema_error_pgrst204_fails_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify PGRST204 schema drift on update_creator_video aborts immediately on the first row."""
    from providers.apify_transcripts import WaterfallResult

    videos = [
        {
            "id": "vid-1",
            "creator_id": "c-1",
            "external_video_id": "aaaaaaaaaaa",
            "title": "Video 1",
            "description": "",
            "published_at": "2026-12-20T00:00:00Z",
            "duration_seconds": 600,
        },
        {
            "id": "vid-2",
            "creator_id": "c-1",
            "external_video_id": "bbbbbbbbbbb",
            "title": "Video 2",
            "description": "",
            "published_at": "2026-12-19T00:00:00Z",
            "duration_seconds": 600,
        },
    ]
    patch_calls: list[str] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.method == "GET" and req.url.endswith("/creators"):
            return FakeResponse(200, json_data=_sample_creators())
        if req.method == "GET" and req.url.endswith("/guidelines"):
            return FakeResponse(200, json_data=[])
        if req.method == "GET" and req.url.endswith("/creator_videos"):
            if req.params.get("status") == "eq.discovered":
                return FakeResponse(200, json_data=videos)
            return FakeResponse(200, json_data=[])
        if req.method == "POST" and req.url.endswith("/video_transcripts"):
            return FakeResponse(201, text="")
        if req.method == "PATCH" and req.url.endswith("/creator_videos"):
            patch_calls.append(str(req.params.get("id", "")))
            return FakeResponse(
                400,
                text='{"code":"PGRST204","message":"Could not find column last_transcript_attempt_at"}',
            )
        raise AssertionError(f"Unexpected request: {req.method} {req.url} {req.params}")

    fake_waterfall = WaterfallResult(
        transcripts={
            "aaaaaaaaaaa": NormalizedTranscript(
                external_video_id="aaaaaaaaaaa",
                provider="supreme_coder",
                is_auto_generated=False,
                segments=[NormalizedTranscriptSegment(text="train hard", start=0.0, duration=5.0)],
            ),
            "bbbbbbbbbbb": NormalizedTranscript(
                external_video_id="bbbbbbbbbbb",
                provider="supreme_coder",
                is_auto_generated=False,
                segments=[NormalizedTranscriptSegment(text="rest well", start=0.0, duration=5.0)],
            ),
        },
        supreme_coder_ok=2,
    )
    monkeypatch.setattr(ingest_apify, "fetch_transcripts_waterfall", lambda *a, **kw: fake_waterfall)

    with pytest.raises(requests.HTTPError, match="PGRST204"):
        run_ingestion(
            supabase_url="https://example.supabase.co",
            service_role_key="service-key",
            gemini_api_key="gemini-key",
            apify_token="apify-key",
            max_videos=10,
            session=FakeSession(handler),  # type: ignore[arg-type]
            sleep_fn=lambda _: None,
            rng=random.Random(0),
        )

    assert patch_calls == ["eq.vid-1"]


def test_step2_isolates_row_specific_400_and_strips_nul_bytes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify non-schema 400 skips only the bad row and NUL bytes are stripped from last_error."""
    from providers.apify_transcripts import WaterfallResult

    videos = [
        {
            "id": "vid-bad",
            "creator_id": "c-1",
            "external_video_id": "aaaaaaaaaaa",
            "title": "Bad Video",
            "description": "",
            "published_at": "2026-12-20T00:00:00Z",
            "duration_seconds": 600,
        },
        {
            "id": "vid-nul-no-tx",
            "creator_id": "c-1",
            "external_video_id": "bbbbbbbbbbb",
            "title": "No Transcript Video",
            "description": "",
            "published_at": "2026-12-19T00:00:00Z",
            "duration_seconds": 600,
        },
        {
            "id": "vid-nul-fail",
            "creator_id": "c-1",
            "external_video_id": "ccccccccccc",
            "title": "Failed Video",
            "description": "",
            "published_at": "2026-12-18T00:00:00Z",
            "duration_seconds": 600,
        },
    ]
    patches: dict[str, dict[str, Any]] = {}

    def handler(req: RecordedRequest) -> FakeResponse:
        if req.method == "GET" and req.url.endswith("/creators"):
            return FakeResponse(200, json_data=_sample_creators())
        if req.method == "GET" and req.url.endswith("/guidelines"):
            return FakeResponse(200, json_data=[])
        if req.method == "GET" and req.url.endswith("/creator_videos"):
            if req.params.get("status") == "eq.discovered":
                return FakeResponse(200, json_data=videos)
            return FakeResponse(200, json_data=[])
        if req.method == "POST" and req.url.endswith("/video_transcripts"):
            return FakeResponse(201, text="")
        if req.method == "PATCH" and req.url.endswith("/creator_videos"):
            vid_filter = str(req.params.get("id", ""))
            patches[vid_filter] = dict(req.json_body)
            if vid_filter == "eq.vid-bad":
                return FakeResponse(400, text='{"code":"23514","message":"row constraint failed"}')
            return FakeResponse(204, text="")
        if req.method == "HEAD" and req.url.endswith("/creator_videos"):
            return FakeResponse(200, text="", headers={"Content-Range": "*/0"})
        if req.method == "POST" and req.url.endswith("/pipeline_runs"):
            return FakeResponse(201, json_data=[{"id": "run-1"}])
        raise AssertionError(f"Unexpected request: {req.method} {req.url} {req.params}")

    fake_waterfall = WaterfallResult(
        transcripts={
            "aaaaaaaaaaa": NormalizedTranscript(
                external_video_id="aaaaaaaaaaa",
                provider="supreme_coder",
                is_auto_generated=False,
                segments=[NormalizedTranscriptSegment(text="train hard", start=0.0, duration=5.0)],
            ),
        },
        no_transcript={"bbbbbbbbbbb": "captions\x00disabled"},
        transcript_failed={"ccccccccccc": "upstream\x00error"},
        supreme_coder_ok=1,
    )
    monkeypatch.setattr(ingest_apify, "fetch_transcripts_waterfall", lambda *a, **kw: fake_waterfall)

    summary = run_ingestion(
        supabase_url="https://example.supabase.co",
        service_role_key="service-key",
        gemini_api_key="gemini-key",
        apify_token="apify-key",
        max_videos=10,
        session=FakeSession(handler),  # type: ignore[arg-type]
        sleep_fn=lambda _: None,
        rng=random.Random(0),
    )

    assert "eq.vid-bad" in patches
    assert patches["eq.vid-nul-no-tx"]["last_error"] == "captionsdisabled"
    assert "\x00" not in patches["eq.vid-nul-no-tx"]["last_error"]
    assert patches["eq.vid-nul-fail"]["last_error"] == "upstreamerror"
    assert "\x00" not in patches["eq.vid-nul-fail"]["last_error"]
    assert summary.no_transcript == 1
    assert summary.transcript_failed == 1


@pytest.mark.parametrize("status_code", [408, 500, 502, 503, 504])
def test_gemini_retry_handles_transient_statuses_and_raises_unavailable(
    status_code: int,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify _post_gemini_with_retry retries 408/5xx with capped backoff, logs safely, and raises GeminiTransientUnavailableError."""
    secret_key = "super-secret-gemini-api-key-do-not-log"
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        return FakeResponse(status_code, text='{"error":{"message":"temporarily overloaded"}}')

    session = FakeSession(handler)
    with caplog.at_level("WARNING", logger="ingest_apify"):
        with pytest.raises(ingest_apify.GeminiTransientUnavailableError):
            ingest_apify._post_gemini_with_retry(
                session=session,  # type: ignore[arg-type]
                url="https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
                api_key=secret_key,
                payload={"contents": []},
                sleep_fn=sleeps.append,
                rng=random.Random(0),
            )

    assert len(session.calls) == ingest_apify.MAX_GEMINI_RETRIES + 1
    assert len(sleeps) == ingest_apify.MAX_GEMINI_RETRIES
    assert all(s <= ingest_apify.MAX_GEMINI_BACKOFF_SECONDS + 2.0 for s in sleeps)
    assert str(status_code) in caplog.text
    assert secret_key not in caplog.text
    assert "x-goog-api-key" not in caplog.text


def test_gemini_retry_handles_network_errors_and_retry_after(
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify ConnectionError/Timeout retry with pool reset and numeric Retry-After header is honored."""
    secret_key = "gemini-network-secret"
    attempts = 0
    sleeps: list[float] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise requests.exceptions.ConnectionError("connection dropped")
        if attempts == 2:
            raise requests.exceptions.ReadTimeout("timed out")
        if attempts == 3:
            return FakeResponse(503, text="overloaded", headers={"Retry-After": "12"})
        return FakeResponse(200, json_data={"ok": True})

    session = _ClosingFakeSession(handler)
    with caplog.at_level("WARNING", logger="ingest_apify"):
        result = ingest_apify._post_gemini_with_retry(
            session=session,  # type: ignore[arg-type]
            url="https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
            api_key=secret_key,
            payload={"contents": []},
            sleep_fn=sleeps.append,
            rng=random.Random(0),
        )

    assert result == {"ok": True}
    assert attempts == 4
    assert session.close_calls == 1
    assert len(sleeps) == 3
    assert 2.0 <= sleeps[0] <= 4.0
    assert 4.0 <= sleeps[1] <= 6.0
    assert 12.0 <= sleeps[2] <= 14.0
    assert secret_key not in caplog.text


@pytest.mark.parametrize("fail_stage", ["extract", "embed"])
def test_run_ingestion_circuit_breaks_cleanly_on_gemini_503(
    fail_stage: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify sustained Gemini 503 circuit-breaks Step 3, records telemetry + Discord alert, and exits 0."""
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

    extract_calls = 0
    pipeline_runs_posted: list[dict[str, Any]] = []
    discord_payloads: list[dict[str, Any]] = []

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal extract_calls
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
                        "provider": "supreme_coder",
                        "is_auto_generated": False,
                        "segments": [{"text": "Video two text", "start": 0.0, "duration": 2.0}],
                    },
                ],
            )
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            extract_calls += 1
            if fail_stage == "extract":
                return FakeResponse(503, text="Service Unavailable")
            return FakeResponse(
                200,
                {
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(_actionable_gemini_payload())}]}}
                    ]
                },
            )
        if "gemini-embedding-001:embedContent" in req.url:
            return FakeResponse(503, text="Service Unavailable")
        if req.url.endswith("/rest/v1/creator_videos") and req.method == "HEAD":
            return FakeResponse(200, headers={"Content-Range": "0-0/4"})
        if req.url.endswith("/rest/v1/pipeline_runs") and req.method == "POST":
            pipeline_runs_posted.append(req.json_body)
            return FakeResponse(201, [{"id": "run-503-exit"}])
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
        sleep_fn=lambda _: None,
        rng=random.Random(0),
    )

    assert summary.pending == 0
    assert summary.remaining_discovered == 4
    assert len(pipeline_runs_posted) == 1
    assert len(discord_payloads) == 1
    assert "unavailability" in discord_payloads[0]["embeds"][0]["description"].lower()
    # Must circuit-break after vid-1 instead of grinding through vid-2.
    assert extract_calls == ingest_apify.MAX_GEMINI_RETRIES + 1 if fail_stage == "extract" else extract_calls == 1

    # Also verify CLI main() returns exit code 0.
    extract_calls = 0
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-test-key")
    monkeypatch.setattr(ingest_apify.requests, "Session", lambda: FakeSession(handler))
    monkeypatch.setattr(ingest_apify.time, "sleep", lambda _: None)
    assert main(["--max-videos", "10"]) == 0


@pytest.mark.parametrize("status_code", [401, 403, 404])
def test_gemini_fatal_4xx_fails_fast_and_is_not_swallowed_as_postgrest_error(
    status_code: int,
) -> None:
    """Verify non-retryable Gemini 4xx errors propagate out of run_ingestion() on the first video."""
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
    gemini_calls = 0

    def handler(req: RecordedRequest) -> FakeResponse:
        nonlocal gemini_calls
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
                        "provider": "supreme_coder",
                        "is_auto_generated": False,
                        "segments": [{"text": "Video two text", "start": 0.0, "duration": 2.0}],
                    },
                ],
            )
        if "gemini-3.5-flash-lite:generateContent" in req.url:
            gemini_calls += 1
            return FakeResponse(status_code, text='{"error":{"message":"invalid key or model"}}')
        raise AssertionError(f"Unexpected request: {req.method} {req.url}")

    with pytest.raises(requests.HTTPError):
        run_ingestion(
            supabase_url="https://example.supabase.co",
            service_role_key="service-role-secret",
            gemini_api_key="bad-key",
            max_videos=10,
            session=FakeSession(handler),  # type: ignore[arg-type]
            sleep_fn=lambda _: None,
            rng=random.Random(0),
        )

    assert gemini_calls == 1
