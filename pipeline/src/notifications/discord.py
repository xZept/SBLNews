import logging
import time
from typing import Any, Callable

import httpx

logger = logging.getLogger(__name__)

DISCORD_TIMEOUT_SECONDS = 5.0
DISCORD_EMBED_COLOR = 3718648
DISCORD_RETRY_DELAY_SECONDS = 1.0
MAX_DISCORD_FIELD_CHARS = 1024


def _format_items_field(items: list[dict[str, Any]]) -> str:
    if not items:
        return "No item details provided."

    lines: list[str] = []
    for item in items:
        creator = str(item.get("creator_name") or "Creator").strip()
        title = str(item.get("title") or "Untitled Video").strip()
        raw_slugs = item.get("slugs") or []
        slug_str = ", ".join(f"`{str(slug).strip()}`" for slug in raw_slugs if str(slug).strip())
        line = f"• **{creator}** — *{title}*"
        if slug_str:
            line = f"{line} ({slug_str})"
        lines.append(line)

    joined = "\n".join(lines)
    if len(joined) <= MAX_DISCORD_FIELD_CHARS:
        return joined
    return joined[: MAX_DISCORD_FIELD_CHARS - 3].rstrip() + "..."


def send_discord_review_alert(
    webhook_url: str | None,
    *,
    queued_pending_videos: int,
    queued_drift_alerts: int,
    credits_used: int,
    credits_cap: int,
    items: list[dict[str, Any]],
    client: httpx.Client | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> bool:
    """Send a non-fatal Discord webhook embed when pending videos or drift alerts are queued."""
    cleaned_url = webhook_url.strip() if isinstance(webhook_url, str) else ""
    if not cleaned_url:
        return False
    if queued_pending_videos <= 0 and queued_drift_alerts <= 0:
        return False

    payload = {
        "username": "SBL News HITL Queue",
        "embeds": [
            {
                "title": "New Creator Video Review Items Queued",
                "color": DISCORD_EMBED_COLOR,
                "fields": [
                    {
                        "name": "Consensus Drift Diffs",
                        "value": f"{queued_drift_alerts} pending",
                        "inline": True,
                    },
                    {
                        "name": "Pending Videos",
                        "value": f"{queued_pending_videos} pending",
                        "inline": True,
                    },
                    {
                        "name": "Monthly Caption Credits",
                        "value": f"{credits_used} / {credits_cap} used",
                        "inline": True,
                    },
                    {
                        "name": "Items",
                        "value": _format_items_field(items),
                    },
                ],
            }
        ],
    }

    owns_client = client is None
    active_client = (
        httpx.Client(timeout=DISCORD_TIMEOUT_SECONDS) if owns_client else client
    )

    try:
        for attempt in range(2):
            try:
                resp = active_client.post(
                    cleaned_url,
                    json=payload,
                    headers={"Content-Type": "application/json"},
                    timeout=DISCORD_TIMEOUT_SECONDS,
                )
                if 200 <= resp.status_code < 300:
                    return True

                should_retry = resp.status_code == 429 or resp.status_code >= 500
                if should_retry and attempt == 0:
                    sleep_fn(DISCORD_RETRY_DELAY_SECONDS)
                    continue

                logger.warning(
                    "Discord webhook returned HTTP %d; skipping alert.",
                    resp.status_code,
                )
                return False
            except (httpx.TimeoutException, httpx.RequestError) as exc:
                if attempt == 0:
                    sleep_fn(DISCORD_RETRY_DELAY_SECONDS)
                    continue
                logger.warning(
                    "Discord webhook failed after retry (%s); skipping alert.",
                    type(exc).__name__,
                )
                return False
            except Exception as exc:
                logger.warning("Unexpected Discord webhook error (%s); skipping alert.", exc)
                return False
        return False
    finally:
        if owns_client:
            active_client.close()
