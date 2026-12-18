"""Unit tests for the two-tier Apify YouTube transcript waterfall."""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock

import pytest
import requests

from providers.apify_transcripts import (
    ACTOR_RUN_ITEMS_URL_TEMPLATE,
    ACTOR_RUN_URL_TEMPLATE,
    POLL_INTERVAL_SECONDS,
    TIER1_ACTOR_URL,
    TIER1_BATCH_SIZE,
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
    for call in list(session.post.call_args_list) + list(session.get.call_args_list):
        url = call.args[0] if call.args else call.kwargs["url"]
        headers = call.kwargs["headers"]
        params = call.kwargs.get("params") or {}
        assert "token=" not in url
        assert "token" not in params
        assert headers["Authorization"] == f"Bearer {expected_token}"
        assert headers["Content-Type"] == "application/json"


def _make_async_session(
    run_handler: Any,
) -> tuple[MagicMock, list[float]]:
    """Build a mocked requests.Session supporting Apify's async run + poll + dataset/items flow.

    ``run_handler(call_index, url, payload)`` returns a tuple:
      ``(start_status_code, poll_statuses, items_payload, items_status_code)``
    or raises an exception / returns a non-2xx start response when ``start_status_code != 201``.
    """
    session = MagicMock(spec=requests.Session)
    sleep_calls: list[float] = []
    runs: dict[str, dict[str, Any]] = {}
    post_counter = 0

    def fake_post(url: str, json: dict[str, Any], headers: dict[str, str], timeout: int) -> MagicMock:
        nonlocal post_counter
        post_counter += 1
        outcome = run_handler(post_counter, url, json)
        if isinstance(outcome, Exception):
            raise outcome
        if isinstance(outcome, MagicMock):
            return outcome

        start_status_code, poll_statuses, items_payload, items_status_code = outcome
        if start_status_code >= 400:
            return _mock_response(start_status_code, text=f"HTTP {start_status_code}")

        run_id = f"run_{post_counter}"
        runs[run_id] = {
            "poll_statuses": list(poll_statuses),
            "items_payload": items_payload,
            "items_status_code": items_status_code,
        }
        return _mock_response(start_status_code, {"data": {"id": run_id, "status": "READY"}})

    def fake_get(url: str, headers: dict[str, str], timeout: int) -> MagicMock:
        for run_id, state in runs.items():
            if url == ACTOR_RUN_URL_TEMPLATE.format(run_id=run_id):
                next_status = state["poll_statuses"].pop(0) if state["poll_statuses"] else "SUCCEEDED"
                return _mock_response(200, {"data": {"id": run_id, "status": next_status}})
            if url == ACTOR_RUN_ITEMS_URL_TEMPLATE.format(run_id=run_id):
                return _mock_response(state["items_status_code"], state["items_payload"])
        raise AssertionError(f"Unexpected GET url: {url}")

    session.post.side_effect = fake_post
    session.get.side_effect = fake_get
    return session, sleep_calls


def test_tier1_strict_5_url_chunking_async_polling_and_bearer_auth() -> None:
    assert TIER1_BATCH_SIZE == 5
    video_ids = [_vid(i) for i in range(13)]

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        assert url == TIER1_ACTOR_URL
        assert payload["languages"] == ["en"]
        assert payload["preferManualCaptions"] is True
        assert payload["proxyMode"] == "auto"
        items = [
            {
                "videoUrl": v_url,
                "transcript": [{"text": "Hypertrophy requires mechanical tension.", "start": 0.5, "duration": 3.2}],
            }
            for v_url in payload["videoUrls"]
        ]
        # Poll RUNNING once then SUCCEEDED
        return (201, ["RUNNING", "SUCCEEDED"], items, 200)

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(
        video_ids,
        token="test-secret-token",
        session=session,
        sleep_fn=sleep_calls.append,
    )

    assert isinstance(result, WaterfallResult)
    assert session.post.call_count == 3
    chunk_sizes = [len(call.kwargs["json"]["videoUrls"]) for call in session.post.call_args_list]
    assert chunk_sizes == [5, 5, 3]
    # Each of the 3 runs polled twice (READY -> RUNNING -> SUCCEEDED) + 1 dataset/items GET
    assert session.get.call_count == 9
    assert sleep_calls == [POLL_INTERVAL_SECONDS] * 6
    assert result.seemuapps_ok == 13
    assert result.supreme_coder_ok == 0
    assert len(result.transcripts) == 13
    assert result.no_transcript == {}
    assert result.transcript_failed == {}
    _assert_bearer_only(session, "test-secret-token")


def test_unconditional_dataset_read_on_failed_and_timed_out_runs() -> None:
    v_partial_ok = _vid(1)
    v_dropped_on_failed = _vid(2)
    v_timed_out = _vid(3)
    video_ids = [v_partial_ok, v_dropped_on_failed, v_timed_out]

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        if call_idx == 1:
            assert url == TIER1_ACTOR_URL
            # Tier 1 run ends in FAILED, but still wrote partial item for v_partial_ok
            return (
                201,
                ["FAILED"],
                [
                    {
                        "videoUrl": f"https://www.youtube.com/watch?v={v_partial_ok}",
                        "transcript": [{"text": "Partial success before failure.", "start": 0.0, "duration": 2.0}],
                    }
                ],
                200,
            )
        assert url == TIER2_ACTOR_URL
        # Tier 2 ends in TIMED-OUT with empty dataset items -> all routed videos marked transcript_failed
        return (201, ["TIMED-OUT"], [], 200)

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(
        video_ids,
        token="tok-unconditional",
        session=session,
        sleep_fn=sleep_calls.append,
    )

    assert result.seemuapps_ok == 1
    assert v_partial_ok in result.transcripts
    assert v_dropped_on_failed in result.transcript_failed
    assert v_timed_out in result.transcript_failed
    assert "TIMED-OUT" in result.transcript_failed[v_dropped_on_failed]
    # Verify dataset/items was read on both FAILED and TIMED-OUT runs
    get_urls = [c.args[0] for c in session.get.call_args_list]
    assert ACTOR_RUN_ITEMS_URL_TEMPLATE.format(run_id="run_1") in get_urls
    assert ACTOR_RUN_ITEMS_URL_TEMPLATE.format(run_id="run_2") in get_urls
    _assert_bearer_only(session, "tok-unconditional")


def test_permanent_no_transcript_never_routes_to_tier2() -> None:
    v_disabled = _vid(1)
    v_phrases = _vid(2)
    v_langs_str = _vid(3)
    v_langs_dict = _vid(4)
    video_ids = [v_disabled, v_phrases, v_langs_str, v_langs_dict]

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        assert url == TIER1_ACTOR_URL
        return (
            201,
            ["SUCCEEDED"],
            [
                {"videoId": v_disabled, "error": "Subtitles are disabled for this video"},
                {"videoId": v_phrases, "message": "No captions available"},
                {"videoId": v_langs_str, "availableLanguages": ["es", "fr-FR"]},
                {"videoId": v_langs_dict, "availableLanguages": [{"code": "de"}, {"languageCode": "ja"}]},
            ],
            200,
        )

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(video_ids, token="tok-123", session=session, sleep_fn=sleep_calls.append)

    assert session.post.call_count == 1
    assert session.post.call_args_list[0].args[0] == TIER1_ACTOR_URL
    assert result.seemuapps_ok == 0
    assert result.supreme_coder_ok == 0
    assert result.transcripts == {}
    assert result.transcript_failed == {}
    assert set(result.no_transcript.keys()) == set(video_ids)
    _assert_bearer_only(session, "tok-123")


def test_video_unplayable_and_bot_check_classified_as_transient_not_no_transcript() -> None:
    v_unplayable = _vid(1)
    v_bot_check = _vid(2)
    video_ids = [v_unplayable, v_bot_check]

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        if call_idx == 1:
            assert url == TIER1_ACTOR_URL
            return (
                201,
                ["SUCCEEDED"],
                [
                    {
                        "inputUrl": f"https://www.youtube.com/watch?v={v_unplayable}",
                        "videoId": v_unplayable,
                        "errorCode": "VideoUnplayable",
                        "error": "Video is unplayable via current proxy",
                    },
                    {
                        "inputUrl": f"https://www.youtube.com/watch?v={v_bot_check}",
                        "videoId": v_bot_check,
                        "errorCode": "BotDetection",
                        "error": "Sign in to confirm you're not a bot",
                    },
                ],
                200,
            )

        assert url == TIER2_ACTOR_URL
        return (
            201,
            ["SUCCEEDED"],
            [
                {
                    "inputUrl": f"https://www.youtube.com/watch?v={v_unplayable}",
                    "videoId": v_unplayable,
                    "errorCode": "VideoUnplayable",
                    "error": "VideoUnplayable",
                },
                {
                    "inputUrl": f"https://www.youtube.com/watch?v={v_bot_check}",
                    "videoId": v_bot_check,
                    "error": "Sign in to confirm you're not a bot",
                },
            ],
            200,
        )

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(video_ids, token="tok-transient", session=session, sleep_fn=sleep_calls.append)

    assert session.post.call_count == 2
    assert result.no_transcript == {}
    assert set(result.transcript_failed.keys()) == {v_unplayable, v_bot_check}
    assert "VideoUnplayable" in result.transcript_failed[v_unplayable]
    assert "Sign in to confirm you're not a bot" in result.transcript_failed[v_bot_check]


def test_transient_failures_and_dropped_urls_route_to_tier2_in_25_batches() -> None:
    # 13 videos across 3 Tier 1 chunks (5, 5, 3) + 14 more -> 27 total
    # All 27 fail transiently in Tier 1 -> Tier 2 batches of 25 and 2.
    video_ids = [_vid(i) for i in range(27)]

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        if url == TIER1_ACTOR_URL:
            if call_idx == 1:
                return _mock_response(429, text="Rate limited")
            if call_idx == 2:
                return requests.Timeout("Tier 1 timed out")
            if call_idx == 3:
                return (
                    201,
                    ["SUCCEEDED"],
                    [
                        {"videoUrl": payload["videoUrls"][0], "error": "Sign in to confirm you're not a bot"},
                        {"videoUrl": payload["videoUrls"][1], "errorCode": "VideoUnplayable", "error": "Unplayable"},
                    ],
                    200,
                )
            return (201, ["FAILED"], [], 200)

        assert url == TIER2_ACTOR_URL
        assert payload["outputFormat"] == "json"
        items = [
            {
                "videoUrl": entry["url"],
                "languageCode": "en",
                "snippetCount": 1,
                "videoDetails": {"videoId": entry["url"].split("v=")[-1]},
                "transcript": [{"text": "Progressive overload drives adaptation.", "start": 1.5, "duration": 2.5}],
            }
            for entry in payload["urls"]
        ]
        return (201, ["SUCCEEDED"], items, 200)

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(video_ids, token="tok-tier2", session=session, sleep_fn=sleep_calls.append)

    tier1_calls = [c for c in session.post.call_args_list if c.args[0] == TIER1_ACTOR_URL]
    tier2_calls = [c for c in session.post.call_args_list if c.args[0] == TIER2_ACTOR_URL]
    assert len(tier1_calls) == 6  # 5, 5, 5, 5, 5, 2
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

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        if call_idx == 1:
            assert url == TIER1_ACTOR_URL
            return _mock_response(503, text="Service unavailable")

        assert url == TIER2_ACTOR_URL
        return (
            201,
            ["SUCCEEDED"],
            [
                {
                    "videoUrl": f"https://www.youtube.com/watch?v={v_ok}",
                    "languageCode": "en",
                    "snippetCount": 1,
                    "videoDetails": {"isAutoGenerated": True},
                    "transcript": [{"text": "Train close to failure.", "start": 10.0, "duration": 4.0}],
                },
                {"inputUrl": f"https://www.youtube.com/watch?v={v_perm}", "videoId": v_perm, "error": "Transcript is disabled"},
                {"inputUrl": f"https://www.youtube.com/watch?v={v_err}", "videoId": v_err, "errorCode": "UpstreamError", "error": "502 bad gateway from upstream"},
            ],
            200,
        )

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall(video_ids, token="tok-mixed", session=session, sleep_fn=sleep_calls.append)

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

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        if call_idx == 1:
            assert url == TIER1_ACTOR_URL
            return (
                201,
                ["SUCCEEDED"],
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
                200,
            )
        assert url == TIER2_ACTOR_URL
        return (
            201,
            ["SUCCEEDED"],
            [
                {
                    "videoUrl": f"https://www.youtube.com/watch?v={v_t2}",
                    "languageCode": "en",
                    "snippetCount": 1,
                    "isAutoGenerated": False,
                    "transcript": [{"text": "Set volume matters.", "offset": 1250, "dur": 2500}],
                }
            ],
            200,
        )

    session, sleep_calls = _make_async_session(handler)
    result = fetch_transcripts_waterfall([v_t1, v_t2], token="tok-norm", session=session, sleep_fn=sleep_calls.append)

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

    def handler(call_idx: int, url: str, payload: dict[str, Any]) -> Any:
        return (
            201,
            ["SUCCEEDED"],
            [{"videoId": _vid(1), "transcript": [{"text": "Hello", "start": 0.0, "duration": 1.0}]}],
            200,
        )

    monkeypatch.setenv("APIFY_API_TOKEN", "fallback-token")
    session, sleep_calls = _make_async_session(handler)
    fetch_transcripts_waterfall([_vid(1)], session=session, sleep_fn=sleep_calls.append)
    _assert_bearer_only(session, "fallback-token")

    monkeypatch.setenv("APIFY_TOKEN", "primary-token")
    session2, sleep_calls2 = _make_async_session(handler)
    fetch_transcripts_waterfall([_vid(1)], session=session2, sleep_fn=sleep_calls2.append)
    _assert_bearer_only(session2, "primary-token")
