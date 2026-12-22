"""Unit tests for zero-credit ``--reanalyze`` mode in ``pipeline/ingest_apify.py``."""

from __future__ import annotations

import json
import random
from typing import Any
from unittest.mock import patch

import pytest

import ingest_apify as ingest

SUPABASE_URL = "https://example.supabase.co"
SERVICE_ROLE_KEY = "service-role-secret"
GEMINI_API_KEY = "gemini-secret"

_VALID_EMBEDDING = [0.01] * ingest.EMBEDDING_DIMENSIONS


class _FakeResponse:
    def __init__(
        self,
        status_code: int = 200,
        json_data: Any = None,
        headers: dict[str, str] | None = None,
        text: str = "",
    ) -> None:
        self.status_code = status_code
        self._json_data = json_data
        self.headers = headers or {}
        self.text = text or (json.dumps(json_data) if json_data is not None else "")

    def json(self) -> Any:
        return self._json_data

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            import requests

            raise requests.exceptions.HTTPError(
                f"HTTP {self.status_code}: {self.text}",
                response=self,
            )


class _RecordingSession:
    """Fake ``requests.Session`` recording every HTTP call and dispatching stubbed responses."""

    def __init__(self, handler) -> None:
        self._handler = handler
        self.calls: list[dict[str, Any]] = []

    def _record(self, method: str, url: str, **kwargs: Any) -> _FakeResponse:
        call = {"method": method, "url": url, **kwargs}
        self.calls.append(call)
        return self._handler(call)

    def get(self, url: str, **kwargs: Any) -> _FakeResponse:
        return self._record("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> _FakeResponse:
        return self._record("POST", url, **kwargs)

    def patch(self, url: str, **kwargs: Any) -> _FakeResponse:
        return self._record("PATCH", url, **kwargs)

    def head(self, url: str, **kwargs: Any) -> _FakeResponse:
        return self._record("HEAD", url, **kwargs)

    def close(self) -> None:
        return None


def _creator_row() -> dict[str, Any]:
    return {
        "id": "creator-1",
        "creator_slug": "hypertrophy-academy",
        "display_name": "Hypertrophy Academy (Dxklan)",
        "platform": "youtube",
        "handle": "@dxklan",
        "youtube_channel_id": "UC1234567890",
    }


def _guideline_row() -> dict[str, Any]:
    return {
        "id": "guideline-1",
        "slug": "training-intensity-and-rir",
        "hub": "Execution, Selection & Intensity",
        "variable_name": "Training Intensity & RIR",
        "evidence_grade": "A",
        "consensus_summary": "Train most working sets within 0-3 RIR for hypertrophy.",
        "practical_prescription": "Leave 1-3 reps in reserve on most compounds.",
    }


def _study_row(
    study_id: str = "study-1",
    yt_id: str = "abcDEF12345",
    status: str = "published",
) -> dict[str, Any]:
    return {
        "id": study_id,
        "youtube_video_id": yt_id,
        "channel_id": "UC1234567890",
        "creator_name": "Hypertrophy Academy (Dxklan)",
        "publication_status": status,
        "published_at": "2025-11-01",
        "duration_seconds": 600,
    }


def _creator_video_row(
    video_id: str = "cv-1",
    yt_id: str = "abcDEF12345",
    title: str = "Chest Hypertrophy Basics",
) -> dict[str, Any]:
    return {
        "id": video_id,
        "creator_id": "creator-1",
        "external_video_id": yt_id,
        "title": title,
        "description": "References: https://pubmed.ncbi.nlm.nih.gov/38123456/",
        "published_at": "2025-11-01T00:00:00+00:00",
        "duration_seconds": 600,
        "status": "published",
    }


def _transcript_row(
    video_id: str = "cv-1",
    provider: str = "seemuapps",
    segments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "video_id": video_id,
        "provider": provider,
        "is_auto_generated": True,
        "segments": segments
        if segments is not None
        else [{"start": 0.0, "duration": 4.0, "text": "Training close to failure drives growth."}],
    }


def _actionable_gemini_response(include_diff: bool = False) -> dict[str, Any]:
    diffs = []
    if include_diff:
        diffs.append(
            {
                "guideline_slug": "training-intensity-and-rir",
                "drift_type": "update_proposal",
                "drift_rationale": "New synthesis suggests slightly lower RIR on isolations.",
                "supporting_claims": ["Isolation sets performed to 0-1 RIR performed well."],
                "proposed_practical_prescription": "Use 0-2 RIR on isolations and 1-3 on compounds.",
                "proposed_consensus_summary": None,
                "proposed_evidence_grade": "A",
            }
        )
    extraction = {
        "is_actionable_training_advice": True,
        "references_visual_context": False,
        "primary_hub": "Execution, Selection & Intensity",
        "summary_takeaway": "Training working sets close to failure supports hypertrophy when recovery is managed well.",
        "extracted_claims": [
            {
                "claim": "Performing working sets with 1-2 RIR builds similar muscle with lower fatigue.",
                "variable_slug": "training-intensity-and-rir",
                "evidence_context": "Synthesized from resistance-trained cohort comparisons.",
            }
        ],
        "limitations": ["Individual fatigue tolerance varies across exercises."],
        "matched_guideline_slugs": ["training-intensity-and-rir"],
        "cites_meta_analysis": False,
        "cites_human_rct": True,
        "is_trained_population": True,
        "referenced_dois_or_pmids": ["38123456"],
        "proposed_guideline_diffs": diffs,
    }
    return {
        "candidates": [
            {"content": {"parts": [{"text": json.dumps(extraction)}]}}
        ]
    }


def _non_actionable_gemini_response() -> dict[str, Any]:
    extraction = {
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
    return {
        "candidates": [
            {"content": {"parts": [{"text": json.dumps(extraction)}]}}
        ]
    }


def _make_handler(
    *,
    studies: list[dict[str, Any]],
    creator_videos: list[dict[str, Any]],
    transcripts: list[dict[str, Any]],
    gemini_responses: list[_FakeResponse] | None = None,
    invalidate_return: int = 3,
):
    pending_gemini = list(gemini_responses or [])

    def handler(call: dict[str, Any]) -> _FakeResponse:
        method = call["method"]
        url = call["url"]
        if "apify" in url or "supadata" in url:
            raise AssertionError(f"Unexpected external caption provider call: {url}")
        if url.endswith("/rest/v1/creators"):
            return _FakeResponse(200, [_creator_row()])
        if url.endswith("/rest/v1/guidelines"):
            return _FakeResponse(200, [_guideline_row()])
        if url.endswith("/rest/v1/studies") and method == "GET":
            return _FakeResponse(200, studies)
        if url.endswith("/rest/v1/studies") and method == "PATCH":
            return _FakeResponse(204, None)
        if url.endswith("/rest/v1/creator_videos") and method == "GET":
            return _FakeResponse(200, creator_videos)
        if url.endswith("/rest/v1/creator_videos") and method == "HEAD":
            return _FakeResponse(200, None, headers={"Content-Range": "0-0/4"})
        if url.endswith("/rest/v1/video_transcripts") and method == "GET":
            return _FakeResponse(200, transcripts)
        if url.endswith("/rest/v1/guideline_diffs") and method == "POST":
            return _FakeResponse(201, None)
        if url.endswith("/rest/v1/consensus_drift_alerts") and method == "POST":
            return _FakeResponse(201, None)
        if url.endswith("/rest/v1/rpc/invalidate_ai_search_cache") and method == "POST":
            return _FakeResponse(200, invalidate_return)
        if url.endswith("/rest/v1/pipeline_runs") and method == "POST":
            return _FakeResponse(201, [{"id": "run-1"}])
        if ":generateContent" in url:
            if pending_gemini:
                return pending_gemini.pop(0)
            return _FakeResponse(200, _actionable_gemini_response())
        if ":embedContent" in url:
            return _FakeResponse(200, {"embedding": {"values": _VALID_EMBEDDING}})
        raise AssertionError(f"Unhandled request in test: {method} {url}")

    return handler


@pytest.mark.parametrize("provider", ["seemuapps", "supreme_coder", "supadata"])
def test_cached_transcript_row_accepts_all_three_providers(provider: str) -> None:
    row = ingest.CachedTranscriptRow.model_validate(_transcript_row(provider=provider))
    assert row.provider == provider
    assert len(row.segments) == 1


def test_reanalyze_makes_zero_apify_or_supadata_calls_and_preserves_visibility() -> None:
    session = _RecordingSession(
        _make_handler(
            studies=[_study_row()],
            creator_videos=[_creator_video_row()],
            transcripts=[_transcript_row(provider="seemuapps")],
        )
    )
    with patch.object(
        ingest,
        "fetch_transcripts_waterfall",
        side_effect=AssertionError("fetch_transcripts_waterfall must never be called"),
    ):
        summary = ingest.run_reanalysis(
            supabase_url=SUPABASE_URL,
            service_role_key=SERVICE_ROLE_KEY,
            gemini_api_key=GEMINI_API_KEY,
            max_videos=5,
            creator_slug="hypertrophy-academy",
            status="published",
            invalidate_cache=False,
            session=session,
            sleep_fn=lambda _s: None,
            rng=random.Random(42),
        )

    assert summary.run_mode == "reanalyze"
    assert summary.reanalyzed_count == 1
    assert summary.skipped_no_transcript == 0
    assert summary.supreme_coder_ok == 0
    assert summary.supadata_ok == 0
    assert summary.seemuapps_ok == 0

    patch_calls = [c for c in session.calls if c["method"] == "PATCH" and c["url"].endswith("/studies")]
    assert len(patch_calls) == 1
    patch_body = patch_calls[0]["json"]
    for protected in (
        "publication_status",
        "upvote_count",
        "comment_count",
        "ingestion_source",
        "youtube_video_id",
    ):
        assert protected not in patch_body
    assert patch_body["primary_hub"] == "Execution, Selection & Intensity"
    assert len(patch_body["embedding"]) == ingest.EMBEDDING_DIMENSIONS

    # Verify invalidate-cache RPC was NOT called when invalidate_cache=False.
    rpc_calls = [c for c in session.calls if "invalidate_ai_search_cache" in c["url"]]
    assert rpc_calls == []


def test_patch_study_extraction_rejects_protected_columns() -> None:
    pg = ingest.PostgrestClient(SUPABASE_URL, SERVICE_ROLE_KEY, session=_RecordingSession(lambda c: _FakeResponse()))
    with pytest.raises(ValueError, match="protected columns"):
        pg.patch_study_extraction("study-1", {"publication_status": "pending"})


def test_missing_or_empty_transcripts_skip_cleanly_without_aborting() -> None:
    studies = [
        _study_row("study-missing-cv", "noCV0000001"),
        _study_row("study-missing-tx", "noTX0000002"),
        _study_row("study-empty-seg", "emptySeg003"),
        _study_row("study-ok", "validVid004"),
    ]
    creator_videos = [
        _creator_video_row("cv-no-tx", "noTX0000002"),
        _creator_video_row("cv-empty", "emptySeg003"),
        _creator_video_row("cv-ok", "validVid004"),
    ]
    transcripts = [
        _transcript_row("cv-empty", provider="supreme_coder", segments=[]),
        _transcript_row("cv-ok", provider="supadata"),
    ]
    session = _RecordingSession(
        _make_handler(studies=studies, creator_videos=creator_videos, transcripts=transcripts)
    )
    summary = ingest.run_reanalysis(
        supabase_url=SUPABASE_URL,
        service_role_key=SERVICE_ROLE_KEY,
        gemini_api_key=GEMINI_API_KEY,
        max_videos=10,
        session=session,
        sleep_fn=lambda _s: None,
        rng=random.Random(1),
    )

    assert summary.reanalyzed_count == 1
    assert summary.skipped_no_transcript == 3
    patch_calls = [c for c in session.calls if c["method"] == "PATCH" and c["url"].endswith("/studies")]
    assert len(patch_calls) == 1
    assert patch_calls[0]["params"] == {"id": "eq.study-ok"}


def test_non_actionable_extraction_leaves_existing_study_untouched() -> None:
    session = _RecordingSession(
        _make_handler(
            studies=[_study_row()],
            creator_videos=[_creator_video_row()],
            transcripts=[_transcript_row()],
            gemini_responses=[_FakeResponse(200, _non_actionable_gemini_response())],
        )
    )
    summary = ingest.run_reanalysis(
        supabase_url=SUPABASE_URL,
        service_role_key=SERVICE_ROLE_KEY,
        gemini_api_key=GEMINI_API_KEY,
        invalidate_cache=True,
        session=session,
        sleep_fn=lambda _s: None,
        rng=random.Random(7),
    )

    assert summary.reanalyzed_count == 0
    assert summary.skipped_irrelevant == 1
    patch_calls = [c for c in session.calls if c["method"] == "PATCH" and c["url"].endswith("/studies")]
    assert patch_calls == []
    # Cache invalidation MUST NOT be called when reanalyzed_count == 0.
    rpc_calls = [c for c in session.calls if "invalidate_ai_search_cache" in c["url"]]
    assert rpc_calls == []


def test_daily_quota_exhaustion_stops_gracefully_and_records_telemetry() -> None:
    studies = [_study_row("study-1", "vid11111111"), _study_row("study-2", "vid22222222")]
    creator_videos = [
        _creator_video_row("cv-1", "vid11111111"),
        _creator_video_row("cv-2", "vid22222222"),
    ]
    transcripts = [_transcript_row("cv-1"), _transcript_row("cv-2")]
    quota_err = _FakeResponse(
        429,
        text='{"error":{"status":"RESOURCE_EXHAUSTED","message":"RequestsPerDay quota exceeded"}}',
    )
    session = _RecordingSession(
        _make_handler(
            studies=studies,
            creator_videos=creator_videos,
            transcripts=transcripts,
            gemini_responses=[
                _FakeResponse(200, _actionable_gemini_response()),
                quota_err,
            ],
        )
    )
    summary = ingest.run_reanalysis(
        supabase_url=SUPABASE_URL,
        service_role_key=SERVICE_ROLE_KEY,
        gemini_api_key=GEMINI_API_KEY,
        max_videos=5,
        session=session,
        sleep_fn=lambda _s: None,
        rng=random.Random(3),
    )

    assert summary.run_mode == "reanalyze"
    assert summary.reanalyzed_count == 1
    run_calls = [c for c in session.calls if c["method"] == "POST" and c["url"].endswith("/pipeline_runs")]
    assert len(run_calls) == 1
    assert run_calls[0]["json"]["run_mode"] == "reanalyze"
    assert run_calls[0]["json"]["reanalyzed_count"] == 1


def test_diffs_and_drift_alerts_use_ignore_duplicates() -> None:
    session = _RecordingSession(
        _make_handler(
            studies=[_study_row()],
            creator_videos=[_creator_video_row()],
            transcripts=[_transcript_row()],
            gemini_responses=[_FakeResponse(200, _actionable_gemini_response(include_diff=True))],
        )
    )
    summary = ingest.run_reanalysis(
        supabase_url=SUPABASE_URL,
        service_role_key=SERVICE_ROLE_KEY,
        gemini_api_key=GEMINI_API_KEY,
        session=session,
        sleep_fn=lambda _s: None,
        rng=random.Random(11),
    )
    assert summary.reanalyzed_count == 1

    diff_calls = [c for c in session.calls if c["method"] == "POST" and c["url"].endswith("/guideline_diffs")]
    alert_calls = [
        c for c in session.calls if c["method"] == "POST" and c["url"].endswith("/consensus_drift_alerts")
    ]
    assert len(diff_calls) == 1
    assert diff_calls[0]["headers"]["Prefer"] == "resolution=ignore-duplicates,return=minimal"
    assert len(alert_calls) == 1
    assert alert_calls[0]["headers"]["Prefer"] == "resolution=ignore-duplicates,return=minimal"


def test_invalidate_cache_invokes_rpc_when_reanalyzed_count_at_least_one() -> None:
    session = _RecordingSession(
        _make_handler(
            studies=[_study_row()],
            creator_videos=[_creator_video_row()],
            transcripts=[_transcript_row()],
            invalidate_return=4,
        )
    )
    summary = ingest.run_reanalysis(
        supabase_url=SUPABASE_URL,
        service_role_key=SERVICE_ROLE_KEY,
        gemini_api_key=GEMINI_API_KEY,
        creator_slug="hypertrophy-academy",
        invalidate_cache=True,
        session=session,
        sleep_fn=lambda _s: None,
        rng=random.Random(5),
    )
    assert summary.reanalyzed_count == 1

    rpc_calls = [c for c in session.calls if c["url"].endswith("/rpc/invalidate_ai_search_cache")]
    assert len(rpc_calls) == 1
    payload = rpc_calls[0]["json"]
    assert payload["p_clear_all"] is False
    assert payload["p_channel_id"] == "UC1234567890"
    assert payload["p_study_ids"] == ["study-1"]
    assert "hypertrophy academy" in payload["p_creator_tokens"]
    assert "dxklan" in payload["p_creator_tokens"]
    assert "declan" in payload["p_creator_tokens"]


def test_collect_creator_tokens_derives_aliases_and_ignores_placeholder_handles() -> None:
    hypertrophy = ingest.CreatorRow(
        id="creator-1",
        creator_slug="hypertrophy-academy",
        display_name="Hypertrophy Academy (Dxklan)",
        handle="@dxklan",
        youtube_channel_id="UC1234567890",
    )
    keenan = ingest.CreatorRow(
        id="creator-2",
        creator_slug="keenan-malloy",
        display_name="Keenan Malloy (The Muscle Nerd)",
        handle="Pending Resolve...",
        youtube_channel_id="UC2222222222",
    )
    keenan_dup = ingest.CreatorRow(
        id="creator-3",
        creator_slug="keenan-lifts",
        display_name="Keenan Lifts",
        handle="@keenanlifts",
        youtube_channel_id="UC3333333333",
    )

    ha_tokens = ingest._collect_creator_tokens(hypertrophy, "", all_creators=[hypertrophy, keenan])
    assert "hypertrophy academy" in ha_tokens
    assert "dxklan" in ha_tokens
    assert "declan" in ha_tokens
    assert "hypertrophy" not in ha_tokens  # stopword first token excluded

    keenan_unique_tokens = ingest._collect_creator_tokens(
        keenan, "", all_creators=[hypertrophy, keenan]
    )
    assert "keenan malloy" in keenan_unique_tokens
    assert "the muscle nerd" in keenan_unique_tokens
    assert "keenan" in keenan_unique_tokens
    assert not any("pending resolve" in tok for tok in keenan_unique_tokens)

    keenan_ambiguous_tokens = ingest._collect_creator_tokens(
        keenan, "", all_creators=[hypertrophy, keenan, keenan_dup]
    )
    assert "keenan" not in keenan_ambiguous_tokens
    assert "keenan malloy" in keenan_ambiguous_tokens

    fallback_tokens = ingest._collect_creator_tokens(None, "Hypertrophy Academy (Dxklan)")
    assert "hypertrophy academy" in fallback_tokens
    assert "dxklan" in fallback_tokens
    assert "declan" in fallback_tokens


def test_cli_flags_dispatch_to_run_reanalysis(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", SERVICE_ROLE_KEY)
    monkeypatch.setenv("GEMINI_API_KEY", GEMINI_API_KEY)
    dummy_summary = ingest.PipelineRunSummary(
        run_mode="reanalyze",
        reanalyzed_count=2,
        skipped_no_transcript=1,
        started_at="2026-12-22T00:00:00+00:00",
        finished_at="2026-12-22T00:00:10+00:00",
    )
    with patch.object(ingest, "run_reanalysis", return_value=dummy_summary) as mock_reanalyze:
        code = ingest.main(
            [
                "--reanalyze",
                "--max-videos",
                "5",
                "--creator",
                "hypertrophy-academy",
                "--status",
                "all",
                "--invalidate-cache",
            ]
        )
    assert code == 0
    mock_reanalyze.assert_called_once()
    kwargs = mock_reanalyze.call_args.kwargs
    assert kwargs["max_videos"] == 5
    assert kwargs["creator_slug"] == "hypertrophy-academy"
    assert kwargs["status"] == "all"
    assert kwargs["invalidate_cache"] is True
