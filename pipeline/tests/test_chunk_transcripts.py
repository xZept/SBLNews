"""Unit tests for pipeline/chunk_transcripts.py."""

from __future__ import annotations

import random
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest

from chunk_transcripts import (
    POSTGREST_IN_BATCH_SIZE,
    PublishedStudySignalRow,
    TranscriptSegment,
    batched_ids,
    chunk_transcript_segments,
    clamp_chunk_timestamps,
    compute_signal_score,
    embed_chunk_with_gemini,
    embed_chunks_batch_with_gemini,
    rank_studies_for_chunking,
    run_chunk_backfill,
)


class _FakeResponse:
    def __init__(self, status_code: int, payload: Any = None, text: str = "", headers: dict[str, str] | None = None):
        self.status_code = status_code
        self._payload = payload
        self.text = text
        self.headers = headers or {}

    def json(self) -> Any:
        return self._payload

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}: {self.text}")


class _FakeSession:
    def __init__(
        self,
        *,
        studies: list[dict[str, Any]] | None = None,
        creator_videos: list[dict[str, Any]] | None = None,
        transcripts: list[dict[str, Any]] | None = None,
        existing_chunk_video_ids: list[str] | None = None,
        gemini_responses: list[_FakeResponse] | None = None,
    ) -> None:
        self.studies = studies or []
        self.creator_videos = creator_videos or []
        self.transcripts = transcripts or []
        self.existing_chunk_video_ids = existing_chunk_video_ids or []
        self.gemini_responses = list(gemini_responses or [])

        self.in_batch_sizes: list[tuple[str, int]] = []
        self.deleted_video_ids: list[str] = []
        self.upserted_rows: list[dict[str, Any]] = []
        self.gemini_calls: int = 0

    def _extract_in_ids(self, expr: str) -> list[str]:
        assert expr.startswith("in.(") and expr.endswith(")")
        inner = expr[4:-1]
        return [item for item in inner.split(",") if item]

    def get(self, url: str, params: dict[str, str] | None = None, headers: dict[str, str] | None = None, timeout: int = 60) -> _FakeResponse:
        params = params or {}
        path = urlparse(url).path.rsplit("/", 1)[-1]
        if path == "studies":
            offset = int(params.get("offset", "0"))
            limit = int(params.get("limit", "500"))
            return _FakeResponse(200, self.studies[offset : offset + limit])
        if path == "creator_videos":
            ids = self._extract_in_ids(params["external_video_id"])
            self.in_batch_sizes.append(("creator_videos", len(ids)))
            return _FakeResponse(
                200,
                [v for v in self.creator_videos if v["external_video_id"] in ids],
            )
        if path == "video_transcripts":
            ids = self._extract_in_ids(params["video_id"])
            self.in_batch_sizes.append(("video_transcripts", len(ids)))
            return _FakeResponse(
                200,
                [t for t in self.transcripts if t["video_id"] in ids],
            )
        if path == "video_transcript_chunks":
            ids = self._extract_in_ids(params["video_id"])
            self.in_batch_sizes.append(("video_transcript_chunks", len(ids)))
            return _FakeResponse(
                200,
                [{"video_id": vid} for vid in self.existing_chunk_video_ids if vid in ids],
            )
        raise AssertionError(f"Unexpected GET {url}")

    def delete(self, url: str, params: dict[str, str] | None = None, headers: dict[str, str] | None = None, timeout: int = 60) -> _FakeResponse:
        params = params or {}
        vid_expr = params.get("video_id", "")
        assert vid_expr.startswith("eq.")
        self.deleted_video_ids.append(vid_expr[3:])
        return _FakeResponse(204, None)

    def post(self, url: str, params: dict[str, str] | None = None, headers: dict[str, str] | None = None, json: Any = None, timeout: int = 60) -> _FakeResponse:
        if "generativelanguage.googleapis.com" in url:
            self.gemini_calls += 1
            if self.gemini_responses:
                return self.gemini_responses.pop(0)
            if ":batchEmbedContents" in url:
                req_count = len((json or {}).get("requests", []))
                return _FakeResponse(
                    200,
                    {"embeddings": [{"values": [0.01] * 768} for _ in range(req_count)]},
                )
            return _FakeResponse(200, {"embedding": {"values": [0.01] * 768}})
        path = urlparse(url).path.rsplit("/", 1)[-1]
        if path == "video_transcript_chunks":
            assert isinstance(json, list)
            self.upserted_rows.extend(json)
            return _FakeResponse(201, None)
        raise AssertionError(f"Unexpected POST {url}")


def _make_study(
    idx: int,
    *,
    has_research_anchor: bool = False,
    cites_meta_analysis: bool = False,
    cites_human_rct: bool = False,
    slugs: int = 0,
    is_trained: bool = False,
    upvotes: int = 0,
    comments: int = 0,
    published_at: str = "2026-10-01",
    duration_seconds: int | None = 900,
) -> dict[str, Any]:
    return {
        "id": f"00000000-0000-4000-8000-{idx:012d}",
        "youtube_video_id": f"vid{idx:08d}",
        "published_at": published_at,
        "duration_seconds": duration_seconds,
        "has_research_anchor": has_research_anchor,
        "cites_meta_analysis": cites_meta_analysis,
        "cites_human_rct": cites_human_rct,
        "matched_guideline_slugs": [f"slug-{i}" for i in range(slugs)],
        "is_trained_population": is_trained,
        "upvote_count": upvotes,
        "comment_count": comments,
    }


def test_chunk_transcript_segments_decodes_overlaps_merges_and_clamps() -> None:
    # Build enough segments to force > 1800 chars, plus HTML entities and a tiny <20-char tail.
    segs: list[TranscriptSegment] = []
    t = 0.0
    for i in range(25):
        segs.append(
            TranscriptSegment(
                text=f"Segment {i}: Jeff&#39;s &amp; crew cover progressive overload, 1-2 RIR, and sets per session in detail.",
                start=t,
                duration=8.0,
            )
        )
        t += 8.0
    # Trailing tiny segment (< 20 chars) + over-duration timestamp
    segs.append(TranscriptSegment(text="Thanks!", start=995.0, duration=20.0))

    drafts = chunk_transcript_segments(
        segs,
        study_id="00000000-0000-4000-8000-000000000001",
        video_id="10000000-0000-4000-8000-000000000001",
        youtube_video_id="dQw4w9WgXcQ",
        duration_seconds=1000,
    )

    assert len(drafts) >= 2
    # HTML entities decoded and whitespace normalized
    assert "Jeff's & crew" in drafts[0].chunk_text
    assert "&#39;" not in drafts[0].chunk_text

    # Sequential chunk indices, char_length 20..2400 (merged tail "Thanks!" into final chunk)
    assert [d.chunk_index for d in drafts] == list(range(len(drafts)))
    for d in drafts:
        assert 20 <= len(d.chunk_text) <= 2400
        assert 0 <= d.start_seconds <= d.end_seconds <= 1000
    assert drafts[-1].chunk_text.endswith("Thanks!")

    # Overlap check: second chunk starts before first chunk ends
    assert drafts[1].start_seconds < drafts[0].end_seconds


def test_chunk_transcript_segments_skips_too_short_transcripts() -> None:
    drafts = chunk_transcript_segments(
        [TranscriptSegment(text="Short clip.", start=0.0, duration=5.0)],
        study_id="00000000-0000-4000-8000-000000000001",
        video_id="10000000-0000-4000-8000-000000000001",
        youtube_video_id="dQw4w9WgXcQ",
        duration_seconds=60,
    )
    assert drafts == []


def test_clamp_chunk_timestamps_clamps_start_before_end() -> None:
    assert clamp_chunk_timestamps(-5.0, 12.2, 600) == (0, 13)
    assert clamp_chunk_timestamps(650.0, 700.0, 600) == (600, 600)
    assert clamp_chunk_timestamps(100.0, 90.0, None) == (100, 100)


def test_signal_score_and_deterministic_ranking() -> None:
    high = PublishedStudySignalRow.model_validate(
        _make_study(
            1,
            has_research_anchor=True,
            cites_meta_analysis=True,
            cites_human_rct=True,
            slugs=6,  # capped at 5 -> 2*5 = 10
            is_trained=True,
            upvotes=4,
            comments=2,
        )
    )
    # 3 + 2 + 2 + 10 + 1 + 2 + 1 = 21.0
    assert compute_signal_score(high) == 21.0

    older = PublishedStudySignalRow.model_validate(_make_study(2, published_at="2026-01-01"))
    newer = PublishedStudySignalRow.model_validate(_make_study(3, published_at="2026-11-01"))
    ranked = rank_studies_for_chunking([older, high, newer], limit=2)
    assert [r.id for r in ranked] == [high.id, newer.id]


def test_pre_rank_filter_excludes_untranscribed_studies_and_batches_in_queries() -> None:
    # 95 studies total: top-scoring #1 has NO transcript, #2 has NO creator_videos row,
    # remaining 93 have transcripts -> slicing limit=50 must NOT lose slots to #1 or #2,
    # and all in.(...) queries must batch <= 40 IDs per request.
    studies = [
        _make_study(1, has_research_anchor=True, cites_meta_analysis=True, upvotes=100),
        _make_study(2, has_research_anchor=True, cites_human_rct=True, upvotes=90),
    ]
    creator_videos = [
        {"id": "20000000-0000-4000-8000-000000000001", "external_video_id": "vid00000001", "duration_seconds": 600},
    ]
    transcripts: list[dict[str, Any]] = [
        # Empty segments -> ineligible!
        {"video_id": "20000000-0000-4000-8000-000000000001", "segments": []},
    ]

    for idx in range(3, 96):
        studies.append(_make_study(idx, upvotes=idx))
        vid_uuid = f"20000000-0000-4000-8000-{idx:012d}"
        creator_videos.append(
            {"id": vid_uuid, "external_video_id": f"vid{idx:08d}", "duration_seconds": 600}
        )
        transcripts.append(
            {
                "video_id": vid_uuid,
                "segments": [
                    {
                        "text": "Progressive overload and mechanical tension drive long-term hypertrophy gains.",
                        "start": 10.0,
                        "duration": 15.0,
                    }
                ],
            }
        )

    session = _FakeSession(
        studies=studies,
        creator_videos=creator_videos,
        transcripts=transcripts,
    )

    summary = run_chunk_backfill(
        supabase_url="https://example.supabase.co",
        service_role_key="service-key",
        limit=50,
        dry_run=True,
        session=session,
        sleep_fn=lambda _: None,
    )

    assert summary.eligible_videos == 93
    assert summary.selected_videos == 50
    assert summary.processed_videos == 50
    assert session.gemini_calls == 0
    assert session.upserted_rows == []
    assert all(size <= POSTGREST_IN_BATCH_SIZE for _, size in session.in_batch_sizes)
    assert len(batched_ids([str(i) for i in range(95)], 50)[0]) <= 40


def test_skip_existing_and_force_deletes_old_chunks_before_upsert() -> None:
    studies = [_make_study(1, upvotes=10), _make_study(2, upvotes=5)]
    creator_videos = [
        {"id": "20000000-0000-4000-8000-000000000001", "external_video_id": "vid00000001", "duration_seconds": 400},
        {"id": "20000000-0000-4000-8000-000000000002", "external_video_id": "vid00000002", "duration_seconds": 400},
    ]
    transcripts = [
        {
            "video_id": "20000000-0000-4000-8000-000000000001",
            "segments": [{"text": "Training closer to failure increases motor unit recruitment.", "start": 5, "duration": 10}],
        },
        {
            "video_id": "20000000-0000-4000-8000-000000000002",
            "segments": [{"text": "Resting 2 to 3 minutes between heavy compound sets preserves volume.", "start": 12, "duration": 10}],
        },
    ]

    # Without --force: video 1 skipped, video 2 embedded & upserted
    session = _FakeSession(
        studies=studies,
        creator_videos=creator_videos,
        transcripts=transcripts,
        existing_chunk_video_ids=["20000000-0000-4000-8000-000000000001"],
    )
    summary = run_chunk_backfill(
        supabase_url="https://example.supabase.co",
        service_role_key="service-key",
        gemini_api_key="gem-key",
        limit=10,
        force=False,
        session=session,
        sleep_fn=lambda _: None,
        rng=random.Random(1),
    )
    assert summary.skipped_already_chunked == 1
    assert summary.processed_videos == 1
    assert session.deleted_video_ids == []
    assert len(session.upserted_rows) == 1
    assert session.upserted_rows[0]["video_id"] == "20000000-0000-4000-8000-000000000002"
    assert session.upserted_rows[0]["embedding"].startswith("[")

    # With --force: both videos deleted before upsert (zero orphans on fewer chunks)
    force_session = _FakeSession(
        studies=studies,
        creator_videos=creator_videos,
        transcripts=transcripts,
        existing_chunk_video_ids=["20000000-0000-4000-8000-000000000001"],
    )
    force_summary = run_chunk_backfill(
        supabase_url="https://example.supabase.co",
        service_role_key="service-key",
        gemini_api_key="gem-key",
        limit=10,
        force=True,
        session=force_session,
        sleep_fn=lambda _: None,
        rng=random.Random(1),
    )
    assert force_summary.skipped_already_chunked == 0
    assert force_summary.processed_videos == 2
    assert set(force_session.deleted_video_ids) == {
        "20000000-0000-4000-8000-000000000001",
        "20000000-0000-4000-8000-000000000002",
    }
    assert len(force_session.upserted_rows) == 2


def test_embed_chunk_with_gemini_retries_429_and_5xx() -> None:
    sleeps: list[float] = []
    session = _FakeSession(
        gemini_responses=[
            _FakeResponse(429, text="rate limited", headers={"Retry-After": "1"}),
            _FakeResponse(503, text="upstream busy"),
            _FakeResponse(200, {"embedding": {"values": [0.25] * 768}}),
        ]
    )
    vec = embed_chunk_with_gemini(
        session=session,  # type: ignore[arg-type]
        api_key="gem-key",
        chunk_text="Valid hypertrophy chunk text exceeding twenty chars.",
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )
    assert len(vec) == 768
    assert session.gemini_calls == 3
    assert len(sleeps) == 2


def test_embed_chunks_batch_with_gemini_batches_and_retries() -> None:
    sleeps: list[float] = []
    texts = [f"Chunk text number {i} covering resistance training volume." for i in range(65)]
    session = _FakeSession(
        gemini_responses=[
            _FakeResponse(503, text="transient busy"),
            _FakeResponse(200, {"embeddings": [{"values": [0.1] * 768} for _ in range(50)]}),
            _FakeResponse(200, {"embeddings": [{"values": [0.2] * 768} for _ in range(15)]}),
        ]
    )
    vecs = embed_chunks_batch_with_gemini(
        session=session,  # type: ignore[arg-type]
        api_key="gem-key",
        chunk_texts=texts,
        batch_size=50,
        sleep_fn=sleeps.append,
        rng=random.Random(0),
    )
    assert len(vecs) == 65
    assert all(len(v) == 768 for v in vecs)
    assert vecs[0][0] == 0.1
    assert vecs[-1][0] == 0.2
    assert session.gemini_calls == 3
    assert len(sleeps) == 2
