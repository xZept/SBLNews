"""Unit tests for YouTube discovery, metadata resolution, and deterministic pre-filtering."""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock, patch

import pytest

import discover_youtube as dy


def _make_response(json_data: Any = None, status_code: int = 200) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    resp.raise_for_status.return_value = None
    return resp


class TestIso8601DurationParser:
    @pytest.mark.parametrize(
        ("duration_str", "expected_seconds"),
        [
            ("PT3M0S", 180),
            ("PT3M1S", 181),
            ("PT1H2M3S", 3723),
            ("PT45S", 45),
            ("PT0S", 0),
            ("P1DT2H3M4S", 93784),
            ("P2D", 172800),
        ],
    )
    def test_valid_durations(self, duration_str: str, expected_seconds: int) -> None:
        assert dy.parse_iso8601_duration(duration_str) == expected_seconds

    @pytest.mark.parametrize("bad_duration", ["", "P", "PT", "INVALID", "3M10S"])
    def test_invalid_durations_raise(self, bad_duration: str) -> None:
        with pytest.raises(ValueError):
            dy.parse_iso8601_duration(bad_duration)


class TestDeterministicPreFilter:
    @pytest.mark.parametrize("seconds", [0, 45, 179, 180])
    def test_shorts_threshold_skipped_short(self, seconds: int) -> None:
        assert dy.classify_video_status("How Many Sets Per Muscle?", seconds) == "skipped_short"

    def test_above_threshold_eligible_discovered(self) -> None:
        assert dy.classify_video_status("Mechanical Tension Explained", 181) == "discovered"

    @pytest.mark.parametrize(
        "title",
        [
            "What Is In My GYM BAG 2026",
            "Trying Viral TikTokShop Lifting Straps",
            "Why I Ended Up In The Emergency Room",
            "My 25th Birthday Full Day Of Eating",
            "How To Scale Online Coaching In 2026",
        ],
    )
    def test_case_insensitive_blocklist_skipped_irrelevant(self, title: str) -> None:
        assert dy.classify_video_status(title, 600) == "skipped_irrelevant"

    def test_short_takes_precedence_over_blocklist(self) -> None:
        assert dy.classify_video_status("My Birthday Vlog", 120) == "skipped_short"


class TestPendingMetadataResolution:
    def test_resolves_pending_metadata_and_preserves_immutable_slug(self) -> None:
        session = MagicMock()
        session.get.return_value = _make_response(
            {
                "items": [
                    {
                        "id": "UC2vtoPWPQ9monjgRl_yZR5w",
                        "snippet": {
                            "title": "Science Based Lifter 5",
                            "customUrl": "@sblifter5",
                        },
                        "contentDetails": {
                            "relatedPlaylists": {
                                "uploads": "UU2vtoPWPQ9monjgRl_yZR5w",
                            }
                        },
                    }
                ]
            }
        )
        session.patch.return_value = _make_response(
            [
                {
                    "id": "creator-uuid-5",
                    "uploads_playlist_id": "UU2vtoPWPQ9monjgRl_yZR5w",
                    "display_name": "Science Based Lifter 5",
                    "handle": "@sblifter5",
                }
            ]
        )

        creator = dy.CreatorRow(
            id="creator-uuid-5",
            creator_slug="creator-5",
            display_name="Pending Resolve 5",
            platform="youtube",
            handle="Pending Resolve 5",
            youtube_channel_id="UC2vtoPWPQ9monjgRl_yZR5w",
            uploads_playlist_id=None,
            is_active=True,
        )

        resolved = dy.resolve_pending_creators(
            session=session,
            supabase_url="https://example.supabase.co",
            service_role_key="service-role-key",
            youtube_api_key="yt-key",
            creators=[creator],
        )

        assert len(resolved) == 1
        assert resolved[0].creator_slug == "creator-5"
        assert resolved[0].display_name == "Science Based Lifter 5"
        assert resolved[0].handle == "@sblifter5"
        assert resolved[0].uploads_playlist_id == "UU2vtoPWPQ9monjgRl_yZR5w"

        patch_call = session.patch.call_args
        assert patch_call.kwargs["params"]["select"] == "id,uploads_playlist_id,display_name,handle"
        patch_json = patch_call.kwargs["json"]
        assert "creator_slug" not in patch_json
        assert patch_json["uploads_playlist_id"] == "UU2vtoPWPQ9monjgRl_yZR5w"

    def test_missing_custom_url_falls_back_within_120_chars(self) -> None:
        session = MagicMock()
        long_title = "A" * 150
        session.get.return_value = _make_response(
            {
                "items": [
                    {
                        "id": "UCGlWEW-B0qyCGaq0FUgWLEw",
                        "snippet": {"title": long_title},
                        "contentDetails": {
                            "relatedPlaylists": {"uploads": "UUGlWEW-B0qyCGaq0FUgWLEw"}
                        },
                    }
                ]
            }
        )
        session.patch.return_value = _make_response([])

        creator = dy.CreatorRow(
            id="creator-uuid-6",
            creator_slug="creator-6",
            display_name="Pending Resolve 6",
            platform="youtube",
            handle="Pending Resolve 6",
            youtube_channel_id="UCGlWEW-B0qyCGaq0FUgWLEw",
            uploads_playlist_id=None,
            is_active=True,
        )

        resolved = dy.resolve_pending_creators(
            session=session,
            supabase_url="https://example.supabase.co",
            service_role_key="service-role-key",
            youtube_api_key="yt-key",
            creators=[creator],
        )

        assert len(resolved[0].display_name) == 120
        assert len(resolved[0].handle) == 120
        assert resolved[0].creator_slug == "creator-6"


class TestUpsertAndIncrementalDiscovery:
    def test_upsert_sends_ignore_duplicates_prefer_header(self) -> None:
        session = MagicMock()
        session.post.return_value = _make_response(status_code=201)

        row = dy.DiscoveredVideoRow(
            creator_id="creator-uuid-1",
            external_video_id="dQw4w9WgXcQ",
            title="Hypertrophy Volume Meta-Analysis",
            description="DOI: 10.1000/xyz",
            published_at="2026-12-18T12:00:00Z",
            duration_seconds=720,
            status="discovered",
        )

        dy.upsert_discovered_videos(
            session=session,
            supabase_url="https://example.supabase.co",
            service_role_key="service-role-key",
            rows=[row],
        )

        post_call = session.post.call_args
        assert post_call.kwargs["params"] == {"on_conflict": "external_video_id"}
        assert (
            post_call.kwargs["headers"]["Prefer"]
            == "resolution=ignore-duplicates,return=minimal"
        )

    def test_incremental_mode_stops_at_known_video(self) -> None:
        session = MagicMock()
        session.get.side_effect = [
            # 1. Existing creator_videos lookup
            _make_response(
                [
                    {
                        "external_video_id": "knownVid001",
                        "published_at": "2026-12-17T10:00:00Z",
                        "status": "approved",
                    }
                ]
            ),
            # 2. playlistItems.list (returns 1 new + 1 known, plus nextPageToken that must NOT be fetched)
            _make_response(
                {
                    "nextPageToken": "SHOULD_NOT_FETCH_PAGE_2",
                    "items": [
                        {
                            "contentDetails": {
                                "videoId": "newVideo001",
                                "videoPublishedAt": "2026-12-18T10:00:00Z",
                            }
                        },
                        {
                            "contentDetails": {
                                "videoId": "knownVid001",
                                "videoPublishedAt": "2026-12-17T10:00:00Z",
                            }
                        },
                    ],
                }
            ),
            # 3. videos.list for newVideo001 only
            _make_response(
                {
                    "items": [
                        {
                            "id": "newVideo001",
                            "snippet": {
                                "title": "Lengthened Partials Update",
                                "description": "Study breakdown",
                                "publishedAt": "2026-12-18T10:00:00Z",
                            },
                            "contentDetails": {"duration": "PT8M15S"},
                        }
                    ]
                }
            ),
        ]
        session.post.return_value = _make_response(status_code=201)

        creator = dy.CreatorRow(
            id="creator-uuid-1",
            creator_slug="hypertrophy-academy",
            display_name="Hypertrophy Academy",
            platform="youtube",
            handle="@hypertrophyacademy",
            youtube_channel_id="UCSoSg7Zhjsjl1-Vo7coevDA",
            uploads_playlist_id="UUSoSg7Zhjsjl1-Vo7coevDA",
            is_active=True,
        )

        count = dy.discover_creator_videos(
            session=session,
            supabase_url="https://example.supabase.co",
            service_role_key="service-role-key",
            youtube_api_key="yt-key",
            creator=creator,
            mode="incremental",
        )

        assert count == 1
        assert session.get.call_count == 3
        posted_rows = session.post.call_args.kwargs["json"]
        assert len(posted_rows) == 1
        assert posted_rows[0]["external_video_id"] == "newVideo001"
        assert posted_rows[0]["status"] == "discovered"


class TestCliEntrypoint:
    def test_missing_env_vars_exits_with_code_1(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("SUPABASE_URL", raising=False)
        monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
        monkeypatch.delenv("YOUTUBE_API_KEY", raising=False)

        assert dy.main([]) == 1

    def test_activate_all_flag_patches_creators_and_exits_0(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
        monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key")
        monkeypatch.setenv("YOUTUBE_API_KEY", "yt-key")

        mock_session = MagicMock()
        mock_session.__enter__.return_value = mock_session
        mock_session.__exit__.return_value = False
        mock_session.patch.return_value = _make_response()
        mock_session.get.return_value = _make_response([])

        with patch("discover_youtube.requests.Session", return_value=mock_session):
            exit_code = dy.main(["--activate-all"])

        assert exit_code == 0
        mock_session.patch.assert_called_once()
        assert mock_session.patch.call_args.kwargs["json"] == {"is_active": True}
