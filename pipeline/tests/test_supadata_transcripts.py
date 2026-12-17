import httpx
import pytest
from pydantic import ValidationError

from src.config import PipelineSettings
from src.fetchers.supadata_transcripts import (
    SUPADATA_MODE,
    SupadataTranscriptResult,
    fetch_native_transcript,
)


def test_supadata_mode_is_immutable_native() -> None:
    assert SUPADATA_MODE == "native"


def test_fetch_native_transcript_200_success_and_no_repr_leakage() -> None:
    secret_transcript = "SECRET_VERBATIM_TRANSCRIPT_LINE_DO_NOT_LOG"
    captured_params: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        for k, v in request.url.params.multi_items():
            captured_params[k] = v
        assert request.headers.get("x-api-key") == "supadata-test-key"
        return httpx.Response(200, json={"content": secret_transcript, "lang": "en"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = fetch_native_transcript("dQw4w9WgXcQ", api_key="supadata-test-key", client=client)

    assert captured_params["mode"] == "native"
    assert captured_params["text"] == "true"
    assert captured_params["lang"] == "en"
    assert res.status == "processed"
    assert res.credits_charged == 1
    assert res.transcript_text == secret_transcript
    assert secret_transcript not in repr(res)
    assert secret_transcript not in (res.detail_message or "")


@pytest.mark.parametrize("status_code", [206, 404])
def test_fetch_native_transcript_206_and_404_skip_with_zero_default_credits(
    status_code: int,
) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json={"error": "No captions"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = fetch_native_transcript("dQw4w9WgXcQ", api_key="supadata-test-key", client=client)

    assert res.status == "skipped_no_captions"
    assert res.credits_charged == 0
    assert res.transcript_text is None


def test_fetch_native_transcript_404_respects_explicit_credit_header() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, headers={"x-credits-used": "1"}, json={})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = fetch_native_transcript("dQw4w9WgXcQ", api_key="supadata-test-key", client=client)

    assert res.status == "skipped_no_captions"
    assert res.credits_charged == 1


def test_fetch_native_transcript_429_is_failed_transient_zero_credits() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(429, json={"error": "Rate limited"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = fetch_native_transcript("dQw4w9WgXcQ", api_key="supadata-test-key", client=client)

    assert res.status == "failed_transient"
    assert res.credits_charged == 0
    assert res.transcript_text is None


def test_supadata_result_repr_never_leaks_transcript() -> None:
    result = SupadataTranscriptResult(
        status="processed",
        transcript_text="VERBATIM_WORDS_MUST_NOT_APPEAR_IN_REPR",
        credits_charged=1,
        detail_message="Native captions retrieved",
    )
    assert "VERBATIM_WORDS_MUST_NOT_APPEAR_IN_REPR" not in repr(result)
    assert "transcript_len=38" in repr(result)


def test_monthly_credit_cap_enforced_strictly_below_100() -> None:
    settings = PipelineSettings(supadata_monthly_credit_cap=95)
    assert settings.supadata_monthly_credit_cap == 95

    with pytest.raises(ValidationError):
        PipelineSettings(supadata_monthly_credit_cap=100)
