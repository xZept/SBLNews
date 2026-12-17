from datetime import datetime, timedelta, timezone
import logging
from typing import Any

from supabase import create_client

from src.extraction.gemini_extractor import CreatorVideoExtractionResult
from src.models import (
    CANONICAL_19_GUIDELINE_SLUGS,
    ProposedGuidelineDiff,
    RawCreatorVideoRecord,
)

logger = logging.getLogger(__name__)


class SupabaseStore:
    """Storage adapter for curated channels, creator videos, ledger, and drift alerts.

    By architecture and test contract, this class NEVER mutates `guidelines`.
    """

    def __init__(
        self,
        url: str | None = None,
        service_role_key: str | None = None,
        client: Any | None = None,
    ) -> None:
        if client is not None:
            self._client = client
        elif url and service_role_key:
            self._client = create_client(url, service_role_key)
        else:
            raise ValueError("Provide either `client` or (`url` and `service_role_key`)")

    def get_active_curated_channels(self) -> list[dict[str, Any]]:
        """Fetch active curated YouTube channels ordered by creation timestamp."""
        resp = (
            self._client.table("curated_channels")
            .select(
                "channel_id, uulf_playlist_id, display_name, channel_url, is_active, consecutive_failures"
            )
            .eq("is_active", True)
            .order("created_at", desc=False)
            .execute()
        )
        return list(resp.data or [])

    def update_channel_poll_status(
        self,
        channel_id: str,
        status: str,
        display_name: str | None = None,
        increment_failures: bool = False,
    ) -> None:
        """Update channel poll status, failure counter, and placeholder display_name."""
        now_iso = datetime.now(timezone.utc).isoformat()
        payload: dict[str, Any] = {
            "last_polled_at": now_iso,
            "last_poll_status": status,
            "updated_at": now_iso,
        }

        cleaned_name = display_name.strip()[:120] if isinstance(display_name, str) and display_name.strip() else None
        needs_existing_lookup = (status != "ok" and increment_failures) or cleaned_name is not None

        existing_row: dict[str, Any] = {}
        if needs_existing_lookup:
            existing_resp = (
                self._client.table("curated_channels")
                .select("display_name, consecutive_failures")
                .eq("channel_id", channel_id)
                .limit(1)
                .execute()
            )
            if existing_resp.data:
                existing_row = dict(existing_resp.data[0])

        if status == "ok":
            payload["consecutive_failures"] = 0
        elif increment_failures:
            current_failures = int(existing_row.get("consecutive_failures") or 0)
            payload["consecutive_failures"] = current_failures + 1

        if cleaned_name is not None:
            current_name = str(existing_row.get("display_name") or "")
            if current_name.startswith("Curated Creator (") and cleaned_name != current_name:
                payload["display_name"] = cleaned_name

        (
            self._client.table("curated_channels")
            .update(payload)
            .eq("channel_id", channel_id)
            .execute()
        )

    def get_existing_video_ids(self, video_ids: list[str]) -> set[str]:
        """Return subset of video_ids already persisted in public.studies."""
        if not video_ids:
            return set()
        resp = (
            self._client.table("studies")
            .select("youtube_video_id")
            .in_("youtube_video_id", video_ids)
            .execute()
        )
        return {
            row["youtube_video_id"]
            for row in (resp.data or [])
            if isinstance(row, dict) and row.get("youtube_video_id")
        }

    def get_recent_skipped_video_ids(
        self,
        video_ids: list[str],
        days: int = 7,
    ) -> set[str]:
        """Return subset of video_ids marked skipped_no_captions within the past `days` days."""
        if not video_ids:
            return set()
        cutoff_iso = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        resp = (
            self._client.table("video_ingestion_ledger")
            .select("youtube_video_id")
            .in_("youtube_video_id", video_ids)
            .eq("status", "skipped_no_captions")
            .gte("attempted_at", cutoff_iso)
            .execute()
        )
        return {
            row["youtube_video_id"]
            for row in (resp.data or [])
            if isinstance(row, dict) and row.get("youtube_video_id")
        }

    def reserve_supadata_credit(
        self,
        youtube_video_id: str,
        video_url: str,
        source: str = "scheduled_rss",
        monthly_cap: int = 95,
    ) -> dict[str, Any]:
        """Atomically reserve one Supadata native caption credit via RPC."""
        safe_cap = max(1, min(int(monthly_cap), 99))
        resp = self._client.rpc(
            "reserve_supadata_credit",
            {
                "p_youtube_video_id": youtube_video_id,
                "p_video_url": video_url,
                "p_source": source,
                "p_submitted_by": None,
                "p_monthly_cap": safe_cap,
            },
        ).execute()
        data = resp.data
        if isinstance(data, list) and data:
            return dict(data[0])
        if isinstance(data, dict):
            return dict(data)
        raise RuntimeError(
            f"reserve_supadata_credit returned empty response for {youtube_video_id}"
        )

    def finalize_supadata_credit(
        self,
        ledger_id: str,
        status: str,
        credits_charged: int,
        video_title: str | None = None,
        study_id: str | None = None,
        detail_message: str | None = None,
    ) -> None:
        """Finalize a reserved Supadata ledger row via RPC."""
        self._client.rpc(
            "finalize_supadata_credit",
            {
                "p_ledger_id": ledger_id,
                "p_status": status,
                "p_credits_charged": 1 if credits_charged > 0 else 0,
                "p_video_title": video_title,
                "p_study_id": study_id,
                "p_detail_message": detail_message,
            },
        ).execute()

    def get_monthly_credits_used(self, default_cap: int = 95) -> tuple[int, int]:
        """Return (used_this_month, cap) from public.video_ingestion_ledger."""
        billing_month = datetime.now(timezone.utc).strftime("%Y-%m")
        resp = (
            self._client.table("video_ingestion_ledger")
            .select("credits_charged")
            .eq("billing_month", billing_month)
            .gt("credits_charged", 0)
            .execute()
        )
        used = sum(int(row.get("credits_charged") or 0) for row in (resp.data or []))
        safe_cap = max(1, min(int(default_cap), 99))
        return used, safe_cap

    def fetch_guideline_baselines(self) -> list[dict[str, Any]]:
        """Read-only fetch of canonical guideline baselines for Gemini diff comparison."""
        resp = (
            self._client.table("guidelines")
            .select(
                "id, slug, hub, variable_name, evidence_grade, consensus_summary, practical_prescription"
            )
            .order("display_order", desc=False)
            .execute()
        )
        return list(resp.data or [])

    def fetch_active_guideline_slugs(self) -> list[str]:
        """Fetch active guideline slugs ordered by display_order, falling back to canonical 19."""
        try:
            resp = (
                self._client.table("guidelines")
                .select("slug")
                .order("display_order", desc=False)
                .execute()
            )
            slugs = [
                row["slug"].strip()
                for row in (resp.data or [])
                if isinstance(row, dict)
                and isinstance(row.get("slug"), str)
                and row["slug"].strip()
            ]
            if slugs:
                return slugs
            logger.warning(
                "No active guideline slugs returned from Supabase; falling back to canonical 19."
            )
        except Exception as exc:
            logger.warning(
                "Failed to fetch active guideline slugs from Supabase (%s); falling back to canonical 19.",
                exc,
            )
        return list(CANONICAL_19_GUIDELINE_SLUGS)

    def upsert_creator_video(
        self,
        video: RawCreatorVideoRecord,
        extraction: CreatorVideoExtractionResult,
        embedding: list[float],
        publication_status: str,
    ) -> str:
        """Upsert a creator video into public.studies on youtube_video_id without touching guidelines."""
        extracted = extraction.extraction
        payload: dict[str, Any] = {
            "youtube_video_id": video.youtube_video_id,
            "channel_id": video.channel_id,
            "creator_name": video.creator_name,
            "channel_url": str(video.channel_url),
            "title": video.title,
            "publication_year": video.publication_year,
            "published_at": video.published_at.isoformat(),
            "primary_url": str(video.primary_url),
            "video_embed_url": str(video.video_embed_url),
            "duration_seconds": video.duration_seconds,
            "primary_hub": extracted.primary_hub,
            "matched_guideline_slugs": list(extracted.matched_guideline_slugs),
            "summary_takeaway": extracted.summary_takeaway,
            "extracted_claims": [c.model_dump(mode="json") for c in extracted.extracted_claims],
            "limitations": list(extracted.limitations),
            "research_anchors": [a.model_dump(mode="json") for a in extraction.research_anchors],
            "cites_meta_analysis": extracted.cites_meta_analysis,
            "cites_human_rct": extracted.cites_human_rct,
            "is_trained_population": extracted.is_trained_population,
            "ingestion_source": video.ingestion_source,
            "publication_status": publication_status,
            "claims_search_text": extraction.claims_search_text,
            "embedding": embedding,
        }

        study_resp = (
            self._client.table("studies")
            .upsert(payload, on_conflict="youtube_video_id")
            .execute()
        )
        if not study_resp.data:
            raise RuntimeError(f"Failed to upsert creator video: {video.youtube_video_id}")
        return str(study_resp.data[0]["id"])

    def insert_proposed_guideline_diffs(
        self,
        study_id: str,
        diffs: list[ProposedGuidelineDiff],
        slug_to_guideline_id: dict[str, str],
    ) -> int:
        """Upsert pending consensus drift alerts without ever mutating public.guidelines."""
        alerts_created = 0
        for diff in diffs:
            guideline_id = slug_to_guideline_id.get(diff.guideline_slug)
            if not guideline_id:
                continue

            alert_payload: dict[str, Any] = {
                "guideline_id": guideline_id,
                "trigger_study_id": study_id,
                "drift_type": diff.drift_type,
                "drift_rationale": diff.drift_rationale,
                "supporting_claims": list(diff.supporting_claims),
                "proposed_consensus_summary": diff.proposed_consensus_summary,
                "proposed_practical_prescription": diff.proposed_practical_prescription,
                "proposed_evidence_grade": diff.proposed_evidence_grade,
                "status": "pending",
            }
            (
                self._client.table("consensus_drift_alerts")
                .upsert(alert_payload, on_conflict="guideline_id,trigger_study_id")
                .execute()
            )
            alerts_created += 1

        return alerts_created
