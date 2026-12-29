/**
 * Deterministic YouTube timestamp validation, clamping, formatting, and
 * outbound/embed URL helpers for `?t=<seconds>` jumps.
 */

const MAX_FALLBACK_DURATION_SECONDS = 12 * 3600; // 12h defensive upper bound

/**
 * Validates and clamps a raw timestamp offset to `0 <= t <= durationSeconds`
 * (when video duration is known). Returns `null` for missing, non-numeric,
 * negative, or out-of-range values that cannot be safely anchored.
 */
export function sanitizeTimestampSeconds(
  rawSeconds: unknown,
  durationSeconds?: number | null
): number | null {
  if (rawSeconds === null || rawSeconds === undefined || rawSeconds === "") {
    return null;
  }

  const parsed =
    typeof rawSeconds === "number"
      ? rawSeconds
      : typeof rawSeconds === "string"
        ? Number(rawSeconds.trim())
        : Number.NaN;

  if (!Number.isFinite(parsed)) {
    return null;
  }

  const floored = Math.floor(parsed);
  if (floored < 0) {
    return null;
  }

  const maxAllowed =
    typeof durationSeconds === "number" &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0
      ? Math.floor(durationSeconds)
      : MAX_FALLBACK_DURATION_SECONDS;

  if (floored > maxAllowed) {
    return maxAllowed;
  }

  return floored;
}

/**
 * Formats integer seconds into compact `MM:SS` or `H:MM:SS` pill text.
 */
export function formatTimestampLabel(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/**
 * Builds a canonical outbound YouTube URL with `&t=<seconds>s` when valid.
 */
export function buildYouTubeTimestampUrl(
  baseUrl: string,
  startSeconds?: number | null,
  durationSeconds?: number | null
): string {
  const safeSeconds = sanitizeTimestampSeconds(startSeconds, durationSeconds);
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "#";
    }
    if (safeSeconds !== null && safeSeconds > 0) {
      parsed.searchParams.set("t", `${safeSeconds}s`);
    }
    return parsed.toString();
  } catch {
    return "#";
  }
}

/**
 * Builds the privacy-enhanced YouTube embed URL with optional `start` seek.
 */
export function buildYouTubeEmbedUrl(
  youtubeVideoId: string,
  startSeconds?: number | null,
  autoplay = false
): string {
  const params = new URLSearchParams({ rel: "0" });
  const safeSeconds = sanitizeTimestampSeconds(startSeconds);
  if (safeSeconds !== null && safeSeconds > 0) {
    params.set("start", String(safeSeconds));
    if (autoplay) {
      params.set("autoplay", "1");
    }
  }
  return `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?${params.toString()}`;
}
