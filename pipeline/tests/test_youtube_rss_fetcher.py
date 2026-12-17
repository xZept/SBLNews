from datetime import datetime, timedelta, timezone
import httpx
import pytest

from src.fetchers.youtube_rss import (
    derive_uulf_feed_url,
    fetch_channel_uulf_videos,
    parse_youtube_video_id,
)


def _sample_atom_feed(published_iso: str) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"
      xmlns:media="http://search.yahoo.com/mrss/"
      xmlns="http://www.w3.org/2005/Atom">
  <title>Jeff Nippard</title>
  <author>
    <name>Jeff Nippard</name>
  </author>
  <entry>
    <yt:videoid>dQw4w9WgXcQ</yt:videoid>
    <title>How Many Sets Per Session Actually Grow Muscle</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"/>
    <published>{published_iso}</published>
    <media:group>
      <media:description>Study link: https://doi.org/10.1007/s40279-024-02000-1</media:description>
    </media:group>
  </entry>
  <entry>
    <yt:videoid>shortVid123</yt:videoid>
    <title>Quick 45s Tip</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/shortVid123"/>
    <published>{published_iso}</published>
  </entry>
</feed>"""


def test_derive_uulf_feed_url_replaces_uc_prefix_with_uulf() -> None:
    url = derive_uulf_feed_url("UCSoSg7Zhjsjl1-Vo7coevDA")
    assert (
        url
        == "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFSoSg7Zhjsjl1-Vo7coevDA"
    )

    with pytest.raises(ValueError):
        derive_uulf_feed_url("PL1234567890")


def test_parse_youtube_video_id_accepts_long_form_and_rejects_shorts() -> None:
    assert parse_youtube_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert parse_youtube_video_id("https://youtu.be/dQw4w9WgXcQ?t=42") == "dQw4w9WgXcQ"
    assert parse_youtube_video_id("https://www.youtube.com/live/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert parse_youtube_video_id("https://www.youtube.com/shorts/dQw4w9WgXcQ") is None
    assert parse_youtube_video_id("https://example.com/watch?v=dQw4w9WgXcQ") is None


def test_fetch_channel_uulf_videos_excludes_shorts_and_parses_long_form() -> None:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    old_iso = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")

    feed_xml = _sample_atom_feed(now_iso).replace(
        "</feed>",
        f"""
  <entry>
    <yt:videoid>oldVideo123</yt:videoid>
    <title>Old Video Outside Lookback</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=oldVideo123"/>
    <published>{old_iso}</published>
  </entry>
</feed>""",
    )

    def handler(request: httpx.Request) -> httpx.Response:
        assert "playlist_id=UULFSoSg7Zhjsjl1-Vo7coevDA" in str(request.url)
        return httpx.Response(200, text=feed_xml)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = fetch_channel_uulf_videos(
        "UCSoSg7Zhjsjl1-Vo7coevDA",
        lookback_days=7,
        client=client,
    )

    assert result.status == "ok"
    assert result.channel_name == "Jeff Nippard"
    assert len(result.videos) == 1
    assert result.videos[0].youtube_video_id == "dQw4w9WgXcQ"
    assert "doi.org/10.1007/s40279-024-02000-1" in result.videos[0].description_text


def test_fetch_channel_uulf_videos_bounded_retry_isolation() -> None:
    attempts = 0
    sleep_calls: list[float] = []

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(404, text="Not Found")

    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = fetch_channel_uulf_videos(
        "UCSoSg7Zhjsjl1-Vo7coevDA",
        client=client,
        sleep_fn=sleep_calls.append,
        max_attempts=3,
    )

    assert attempts == 3
    assert sleep_calls == [1.5, 3.0]
    assert result.status == "error_404"
    assert result.videos == []


def test_fetch_channel_uulf_videos_handles_timeout_gracefully() -> None:
    attempts = 0
    sleep_calls: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("timed out", request=request)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = fetch_channel_uulf_videos(
        "UCZMLNVZW6RVGzyYOfos4TYg",
        client=client,
        sleep_fn=sleep_calls.append,
        max_attempts=3,
    )

    assert attempts == 3
    assert result.status == "timeout"
    assert result.videos == []
