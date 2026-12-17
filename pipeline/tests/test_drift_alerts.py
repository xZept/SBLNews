from datetime import date
from typing import Any

import httpx

from src.extraction.gemini_extractor import validate_extraction_result
from src.models import (
    CANONICAL_19_GUIDELINE_SLUGS,
    CreatorVideoExtractionSchema,
    ExtractedClaim,
    ProposedGuidelineDiff,
    RawCreatorVideoRecord,
)
from src.notifications.discord import send_discord_review_alert
from src.storage.supabase_store import SupabaseStore


class _FakeResponse:
    def __init__(self, data: Any) -> None:
        self.data = data


class _FakeTableQuery:
    def __init__(self, table_name: str, client: "_FakeSupabaseClient") -> None:
        self.table_name = table_name
        self.client = client
        self._op = "select"
        self._payload: Any = None
        self._filters: dict[str, Any] = {}
        self._order: tuple[str, bool] | None = None

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "select"
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters[col] = val
        return self

    def gt(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters[f"{col}__gt"] = val
        return self

    def gte(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters[f"{col}__gte"] = val
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeTableQuery":
        self._filters[col] = vals
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._order = (col, desc)
        return self

    def limit(self, _count: int) -> "_FakeTableQuery":
        return self

    def upsert(self, payload: dict[str, Any], **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "upsert"
        self._payload = payload
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "_FakeTableQuery":
        self._op = "delete"
        return self

    def execute(self) -> _FakeResponse:
        self.client.operations.append((self.table_name, self._op, self._payload))
        if self.table_name == "studies" and self._op == "upsert":
            return _FakeResponse([{"id": "study-uuid-123"}])
        if self.table_name == "guidelines" and self._op == "select":
            rows = list(self.client.guideline_rows)
            if self._order is not None:
                col, desc = self._order
                rows = sorted(rows, key=lambda r: r.get(col, 0), reverse=desc)
            return _FakeResponse(rows)
        if self.table_name == "consensus_drift_alerts" and self._op == "upsert":
            return _FakeResponse([{"id": "alert-uuid-1"}])
        return _FakeResponse([])


class _FakeSupabaseClient:
    def __init__(self, guideline_rows: list[dict[str, Any]] | None = None) -> None:
        self.operations: list[tuple[str, str, Any]] = []
        self.guideline_rows: list[dict[str, Any]] = (
            [
                {
                    "id": "guideline-uuid-sets",
                    "slug": "sets-per-session",
                    "hub": "Program Design & Volume",
                    "variable_name": "Sets per Session",
                    "evidence_grade": "A",
                    "consensus_summary": "Current summary.",
                    "practical_prescription": "3-8 hard sets.",
                    "display_order": 5,
                }
            ]
            if guideline_rows is None
            else guideline_rows
        )

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(name, self)


def test_creator_video_and_proposed_diffs_never_mutate_guidelines() -> None:
    fake_client = _FakeSupabaseClient()
    store = SupabaseStore(client=fake_client)

    baselines = store.fetch_guideline_baselines()
    slug_to_id = {row["slug"]: row["id"] for row in baselines}

    video = RawCreatorVideoRecord(
        youtube_video_id="dQw4w9WgXcQ",
        channel_id="UCSoSg7Zhjsjl1-Vo7coevDA",
        creator_name="Jeff Nippard",
        channel_url="https://www.youtube.com/channel/UCSoSg7Zhjsjl1-Vo7coevDA",
        title="Optimal Sets Per Session for Hypertrophy",
        publication_year=2026,
        published_at=date(2026, 12, 10),
        primary_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        video_embed_url="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        description_text="https://doi.org/10.1007/s40279-024-02000-1",
        ingestion_source="scheduled_rss",
    )
    extraction = CreatorVideoExtractionSchema(
        primary_hub="Program Design & Volume",
        summary_takeaway=(
            "Per-session hypertrophy plateaus around 6 to 8 hard sets per muscle group. "
            "Exceeding this threshold increases fatigue without proportional growth."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim="Cap per-session muscle volume around 6-8 hard sets.",
                variable_slug="sets-per-session",
                evidence_context="Synthesizes per-session dose-response data.",
            )
        ],
        limitations=["Most studies used 8-12 week durations."],
        matched_guideline_slugs=["sets-per-session"],
        cites_meta_analysis=True,
        cites_human_rct=True,
        is_trained_population=True,
        referenced_dois_or_pmids=["10.1007/s40279-024-02000-1"],
        proposed_guideline_diffs=[
            ProposedGuidelineDiff(
                guideline_slug="sets-per-session",
                drift_type="update_proposal",
                drift_rationale="Refines upper per-session cap to 6-8 hard sets.",
                supporting_claims=["Cap per-session muscle volume around 6-8 hard sets."],
                proposed_practical_prescription="3-8 hard sets / muscle / session",
                proposed_consensus_summary="Updated non-verbatim consensus summary.",
                proposed_evidence_grade="A",
            )
        ],
    )
    validated = validate_extraction_result(
        extraction=extraction,
        video=video,
        guideline_baselines=[{"slug": s} for s in CANONICAL_19_GUIDELINE_SLUGS],
    )

    study_id = store.upsert_creator_video(
        video=video,
        extraction=validated,
        embedding=[0.01] * 768,
        publication_status="published",
    )
    alerts_created = store.insert_proposed_guideline_diffs(
        study_id=study_id,
        diffs=validated.extraction.proposed_guideline_diffs,
        slug_to_guideline_id=slug_to_id,
    )

    assert study_id == "study-uuid-123"
    assert alerts_created == 1

    guideline_writes = [
        op
        for op in fake_client.operations
        if op[0] == "guidelines" and op[1] in ("insert", "update", "upsert", "delete")
    ]
    assert guideline_writes == []

    alert_writes = [
        op for op in fake_client.operations if op[0] == "consensus_drift_alerts"
    ]
    assert len(alert_writes) == 1
    assert alert_writes[0][2]["status"] == "pending"
    assert alert_writes[0][2]["guideline_id"] == "guideline-uuid-sets"
    assert alert_writes[0][2]["trigger_study_id"] == "study-uuid-123"
    assert alert_writes[0][2]["drift_type"] == "update_proposal"


def test_discord_review_alert_skips_when_nothing_queued_or_no_webhook() -> None:
    called = False

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        return httpx.Response(204)

    client = httpx.Client(transport=httpx.MockTransport(handler))

    assert (
        send_discord_review_alert(
            None,
            queued_pending_videos=1,
            queued_drift_alerts=1,
            credits_used=10,
            credits_cap=95,
            items=[],
            client=client,
        )
        is False
    )
    assert (
        send_discord_review_alert(
            "https://discord.com/api/webhooks/test/token",
            queued_pending_videos=0,
            queued_drift_alerts=0,
            credits_used=10,
            credits_cap=95,
            items=[],
            client=client,
        )
        is False
    )
    assert called is False


def test_discord_review_alert_retries_once_on_429_and_succeeds() -> None:
    attempts = 0
    sleep_calls: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(429, text="rate limited")
        body = request.content.decode("utf-8")
        assert "New Creator Video Review Items Queued" in body
        assert "14 / 95 used" in body
        return httpx.Response(204)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    ok = send_discord_review_alert(
        "https://discord.com/api/webhooks/test/token",
        queued_pending_videos=1,
        queued_drift_alerts=2,
        credits_used=14,
        credits_cap=95,
        items=[
            {
                "creator_name": "Jeff Nippard",
                "title": "Optimal Sets Per Session",
                "slugs": ["sets-per-session"],
            }
        ],
        client=client,
        sleep_fn=sleep_calls.append,
    )

    assert ok is True
    assert attempts == 2
    assert len(sleep_calls) == 1


def test_matched_slugs_with_empty_proposed_diffs_inserts_zero_drift_alerts() -> None:
    fake_client = _FakeSupabaseClient()
    store = SupabaseStore(client=fake_client)
    baselines = store.fetch_guideline_baselines()
    slug_to_id = {row["slug"]: row["id"] for row in baselines}

    video = RawCreatorVideoRecord(
        youtube_video_id="dQw4w9WgXcQ",
        channel_id="UCSoSg7Zhjsjl1-Vo7coevDA",
        creator_name="Jeff Nippard",
        channel_url="https://www.youtube.com/channel/UCSoSg7Zhjsjl1-Vo7coevDA",
        title="Volume Basics That Confirm Existing Consensus",
        publication_year=2026,
        published_at=date(2026, 12, 10),
        primary_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        video_embed_url="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        ingestion_source="scheduled_rss",
    )
    extraction = CreatorVideoExtractionSchema(
        primary_hub="Program Design & Volume",
        summary_takeaway=(
            "This video reinforces existing per-session volume recommendations without "
            "proposing any new thresholds or conflicting evidence."
        ),
        extracted_claims=[
            ExtractedClaim(
                claim="Keep hard sets per session within 3-8 sets per muscle group.",
                variable_slug="sets-per-session",
                evidence_context="Consistent with existing consensus.",
            )
        ],
        limitations=["General hypertrophy context."],
        matched_guideline_slugs=["sets-per-session"],
        proposed_guideline_diffs=[],
    )
    validated = validate_extraction_result(
        extraction=extraction,
        video=video,
        guideline_baselines=[{"slug": s} for s in CANONICAL_19_GUIDELINE_SLUGS],
    )

    study_id = store.upsert_creator_video(
        video=video,
        extraction=validated,
        embedding=[0.01] * 768,
        publication_status="published",
    )
    alerts_created = store.insert_proposed_guideline_diffs(
        study_id=study_id,
        diffs=validated.extraction.proposed_guideline_diffs,
        slug_to_guideline_id=slug_to_id,
    )

    assert alerts_created == 0
    assert validated.extraction.matched_guideline_slugs == ["sets-per-session"]
    alert_writes = [
        op for op in fake_client.operations if op[0] == "consensus_drift_alerts"
    ]
    assert alert_writes == []
