"""Unit tests for the two-tier Apify YouTube transcript waterfall."""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock

import pytest
import requests

from providers.apify_transcripts import (
    TIER1_ACTOR_URL,
    TIER2_ACTOR_URL,
    NormalizedTranscript,
    WaterfallResult,
    fetch_transcripts_waterfall,
)


def _vid(index: int) -> str:
    """Generate a deterministic valid 11-character YouTube video ID."""
    return f"vid{index:08d}"


def _mock_response(status_code: int = 200, json_data: Any = None, text: str = "") -> MagicMock:
    resp = MagicMock(spec=requests.Response)
    resp.status_code = status_code
    resp.text = text
    resp.json.return_value = json_data if json_data is not None else []
    return resp


def _assert_bearer_only(session: MagicMock, expected_token: str) -> None:
    """Assert every Apify request uses Bearer auth header and never ?token= in URL."""
    assert session.post.call_count > 0
    for call in session.post.call_args_list:
        url = call.args[0] if call.args else call.kwargs["url"]
        headers = call.kwargs["headers"]
        params = call.kwargs.get("params") or {}
        assert "token=" not in url
        assert "token" not in params
        assert headers["Authorization"] == f"Bearer {expected_token}"
        assert headers["Content-Type"] == "application/json"


def test_tier1_strict_10_url_chunking_and_bearer_auth() -> None:
    video_ids = [_vid(i) for i in range(23)]
    session = MagicMock(spec=requests.Session)

    def fake_post(url: str, json: dict[str, Any], headers: dict[str, str], timeout: int) -> MagicMock:
        assert url == TIER1_ACTOR_URL
        assert json["languages"] == ["en"]
        assert json["preferManualCaptions"] is True
        assert json["proxyMode"] == "auto"
        items = [
            {
                "videoUrl": v_url,
                "transcript": [{"text": "Hypertrophy requires mechanical tension.", "start": 0.5, "duration": 3.2}],
            }
            for v_url in json["videoUrls"]
        ]
        return _mock_response(200, items)

    session.post.side_effect = fake_post

    result = fetch_transcripts_waterfall(video_ids, token="test-secret-token", session=session)

    assert isinstance(result, WaterfallResult)
    assert session.post.call_count == 3
    chunk_sizes = [len(call.kwargs["json"]["videoUrls"]) for call in session.post.call_args_list]
    assert chunk_sizes == [10, 10, 3]
    assert result.seemuapps_ok == 23
    assert result.supreme_coder_ok == 0
    assert len(result.transcripts) == 23
    assert result.no_transcript == {}
    assert result.transcript_failed == {}
    _assert_bearer_only(session, "test-secret-token")


def test_permanent_no_transcript_never_routes_to_tier2() -> None:
    v_disabled = _vid(1)
    v_phrases = _vid(2)
    v_langs_str = _vid(3)
    v_langs_dict = _vid(4)
    video_ids = [v_disabled, v_phrases, v_langs_str, v_langs_dict]

    session = MagicMock(spec=requests.Session)
    session.post.return_value = _mock_response(
        200,
        [
            {"videoId": v_disabled, "error": "Subtitles are disabled for this video"},
            {"videoId": v_phrases, "message": "No captions available"},
            {"videoId": v_langs_str, "availableLanguages": ["es", "fr-FR"]},
            {"videoId": v_langs_dict, "availableLanguages": [{"code": "de"}, {"languageCode": "ja"}]},
        ],
    )

    result = fetch_transcripts_waterfall(video_ids, token="tok-123", session=session)

    assert session.post.call_count == 1
    assert session.post.call_args_list[0].args[0] == TIER1_ACTOR_URL
    assert result.seemuapps_ok == 0
    assert result.supreme_coder_ok == 0
    assert result.transcripts == {}
    assert result.transcript_failed == {}
    assert set(result.no_transcript.keys()) == set(video_ids)
    _assert_bearer_only(session, "tok-123")


def test_transient_failures_and_dropped_urls_route_to_tier2_in_25_batches() -> None:
    # 27 videos:
    # - Chunk 1 (0..9): HTTP 429 -> 10 transient
    # - Chunk 2 (10..19): RequestException (Timeout) -> 10 transient
    # - Chunk 3 (20..26): 2 proxy errors + 5 dropped URLs -> 7 transient
    # Total transient = 27 -> Tier 2 batches of 25 and 2.
    video_ids = [_vid(i) for i in range(27)]
    session = MagicMock(spec=requests.Session)
    call_idx = 0

    def fake_post(url: str, json: dict[str, Any], headers: dict[str, str], timeout: int) -> MagicMock:
        nonlocal call_idx
        call_idx += 1
        if call_idx == 1:
            assert url == TIER1_ACTOR_URL
            return _mock_response(429, text="Rate limited")
        if call_idx == 2:
            assert url == TIER1_ACTOR_URL
            raise requests.Timeout("Tier 1 timed out")
        if call_idx == 3:
            assert url == TIER1_ACTOR_URL
            # Return proxy errors for first 2, drop remaining 5
            return _mock_response(
                200,
                [
                    {"videoUrl": json["videoUrls"][0], "error": "Proxy blocked by YouTube bot check"},
                    {"videoUrl": json["videoUrls"][1], "error": "Network connection reset"},
                ],
            )

        assert url == TIER2_ACTOR_URL
        assert json["outputFormat"] == "json"
        items = [
            {
                "url": entry["url"],
                "segments": [{"text": "Progressive overload drives adaptation.", "offset": 1500, "dur": 2500}],
            }
            for entry in json["urls"]
        ]
        return _mock_response(200, items)

    session.post.side_effect = fake_post

    result = fetch_transcripts_waterfall(video_ids, token="tok-tier2", session=session)

    tier1_calls = [c for c in session.post.call_args_list if c.args[0] == TIER1_ACTOR_URL]
    tier2_calls = [c for c in session.post.call_args_list if c.args[0] == TIER2_ACTOR_URL]
    assert len(tier1_calls) == 3
    assert len(tier2_calls) == 2
    assert [len(c.kwargs["json"]["urls"]) for c in tier2_calls] == [25, 2]
    assert result.seemuapps_ok == 0
    assert result.supreme_coder_ok == 27
    assert len(result.transcripts) == 27
    assert result.no_transcript == {}
    assert result.transcript_failed == {}
    _assert_bearer_only(session, "tok-tier2")


def test_tier2_permanent_and_failed_outcomes() -> None:
    v_ok = _vid(1)
    v_perm = _vid(2)
    v_dropped = _vid(3)
    v_err = _vid(4)
    video_ids = [v_ok, v_perm, v_dropped, v_err]

    session = MagicMock(spec=requests.Session)
    session.post.side_effect = [
        # Tier 1 returns 503 for the whole chunk
        _mock_response(503, text="Service unavailable"),
        # Tier 2 returns 1 ok, 1 permanent no_transcript, 1 error payload, and drops v_dropped
        _mock_response(
            200,
            [
                {
                    "videoId": v_ok,
                    "isAutoGenerated": True,
                    "segments": [{"text": "Train close to failure.", "start": 10.0, "duration": 4.0}],
                },
                {"videoId": v_perm, "error": "Transcript is disabled"},
                {"videoId": v_err, "error": "502 bad gateway from upstream"},
            ],
        ),
    ]

    result = fetch_transcripts_waterfall(video_ids, token="tok-mixed", session=session)

    assert result.supreme_coder_ok == 1
    assert v_ok in result.transcripts
    assert result.transcripts[v_ok].provider == "supreme_coder"
    assert result.transcripts[v_ok].is_auto_generated is True
    assert v_perm in result.no_transcript
    assert v_dropped in result.transcript_failed
    assert "Dropped URL from Tier 2" in result.transcript_failed[v_dropped]
    assert v_err in result.transcript_failed
    assert "502 bad gateway" in result.transcript_failed[v_err]


def test_identical_normalized_contract_across_both_providers() -> None:
    v_t1 = _vid(10)
    v_t2 = _vid(20)
    session = MagicMock(spec=requests.Session)
    session.post.side_effect = [
        # Tier 1: v_t1 succeeds, v_t2 has transient error
        _mock_response(
            200,
            [
                {
                    "videoId": v_t1,
                    "isAutoGenerated": False,
                    "transcript": [{"text": "Set volume matters.", "start": 1.25, "duration": 2.5}],
                },
                {
                    "videoId": v_t2,
                    "availableLanguages": [{"code": "en-US"}],
                    "error": "Proxy timeout",
                },
            ],
        ),
        # Tier 2: v_t2 succeeds with offset/dur in ms
        _mock_response(
            200,
            [
                {
                    "url": f"https://www.youtube.com/watch?v={v_t2}",
                    "isAutoGenerated": False,
                    "segments": [{"text": "Set volume matters.", "offset": 1250, "dur": 2500}],
                }
            ],
        ),
    ]

    result = fetch_transcripts_waterfall([v_t1, v_t2], token="tok-norm", session=session)

    t1 = result.transcripts[v_t1]
    t2 = result.transcripts[v_t2]
    assert isinstance(t1, NormalizedTranscript)
    assert isinstance(t2, NormalizedTranscript)
    assert t1.provider == "seemuapps"
    assert t2.provider == "supreme_coder"
    assert t1.segments == t2.segments
    assert t1.segments[0].start == 1.25
    assert t1.segments[0].duration == 2.5


def test_token_resolution_env_and_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("APIFY_TOKEN", raising=False)
    monkeypatch.delenv("APIFY_API_TOKEN", raising=False)

    with pytest.raises(ValueError, match="APIFY_TOKEN"):
        fetch_transcripts_waterfall([_vid(1)])

    monkeypatch.setenv("APIFY_API_TOKEN", "fallback-token")
    session = MagicMock(spec=requests.Session)
    session.post.return_value = _mock_response(
        200,
        [{"videoId": _vid(1), "transcript": [{"text": "Hello", "start": 0.0, "duration": 1.0}]}],
    )
    fetch_transcripts_waterfall([_vid(1)], session=session)
    _assert_bearer_only(session, "fallback-token")

    monkeypatch.setenv("APIFY_TOKEN", "primary-token")
    session.post.reset_mock()
    fetch_transcripts_waterfall([_vid(1)], session=session)
    _assert_bearer_only(session, "primary-token")
