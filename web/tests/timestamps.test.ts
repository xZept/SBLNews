import { describe, expect, it } from "vitest";
import {
  buildYouTubeEmbedUrl,
  buildYouTubeTimestampUrl,
  formatTimestampLabel,
  sanitizeTimestampSeconds,
} from "../src/lib/ai-search/timestamps";

describe("YouTube timestamp validation, clamping, and URL building", () => {
  it("clamps valid timestamps to [0, durationSeconds] and returns null for invalid/negative values", () => {
    expect(sanitizeTimestampSeconds(null, 600)).toBeNull();
    expect(sanitizeTimestampSeconds(undefined, 600)).toBeNull();
    expect(sanitizeTimestampSeconds(-5, 600)).toBeNull();
    expect(sanitizeTimestampSeconds("abc", 600)).toBeNull();
    expect(sanitizeTimestampSeconds(0, 600)).toBe(0);
    expect(sanitizeTimestampSeconds(125.9, 600)).toBe(125);
    expect(sanitizeTimestampSeconds(999, 600)).toBe(600);
    expect(sanitizeTimestampSeconds("245", 600)).toBe(245);
  });

  it("formats seconds into compact MM:SS and H:MM:SS labels", () => {
    expect(formatTimestampLabel(0)).toBe("0:00");
    expect(formatTimestampLabel(65)).toBe("1:05");
    expect(formatTimestampLabel(754)).toBe("12:34");
    expect(formatTimestampLabel(3661)).toBe("1:01:01");
  });

  it("builds safe outbound ?t=s and privacy-enhanced embed ?start= URLs", () => {
    expect(
      buildYouTubeTimestampUrl(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        252,
        600
      )
    ).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=252s");

    expect(
      buildYouTubeTimestampUrl(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        null,
        600
      )
    ).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    expect(buildYouTubeTimestampUrl("javascript:alert(1)", 10)).toBe("#");

    expect(buildYouTubeEmbedUrl("dQw4w9WgXcQ", 252, true)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=252&autoplay=1"
    );
    expect(buildYouTubeEmbedUrl("dQw4w9WgXcQ", null, false)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
    );
  });
});
