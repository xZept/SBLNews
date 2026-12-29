import { describe, expect, it } from "vitest";
import {
  buildGymFloorBullets,
  getConfidenceBadge,
  getConfidenceDisplayLabel,
} from "../src/lib/copy";
import { parseDisplayMode } from "../src/lib/display-mode";
import {
  normalizeFeedTimeRange,
  parseFeedUrlParams,
} from "../src/lib/validations/search";

describe("Display mode & plain-English copy helpers (Bundle 1)", () => {
  it("defaults invalid or missing display mode values to gym-floor", () => {
    expect(parseDisplayMode(undefined)).toBe("gym-floor");
    expect(parseDisplayMode(null)).toBe("gym-floor");
    expect(parseDisplayMode("unknown")).toBe("gym-floor");
    expect(parseDisplayMode("gym-floor")).toBe("gym-floor");
    expect(parseDisplayMode("nerd")).toBe("nerd");
  });

  it("maps GRADE A-D to plain-English confidence badges in Gym-Floor Mode and exact GRADE labels in Nerd Mode", () => {
    expect(getConfidenceBadge("A").plainLabel).toBe("Strong Proof");
    expect(getConfidenceBadge("B").plainLabel).toBe("Strong Proof");
    expect(getConfidenceBadge("C").plainLabel).toBe("Mixed Evidence");
    expect(getConfidenceBadge("D").plainLabel).toBe("Early Debate");

    expect(getConfidenceDisplayLabel("A", "gym-floor")).toBe("Strong Proof");
    expect(getConfidenceDisplayLabel("A", "nerd")).toBe("GRADE A");
    expect(getConfidenceDisplayLabel("C", "gym-floor")).toBe("Mixed Evidence");
    expect(getConfidenceDisplayLabel("C", "nerd")).toBe("GRADE C");
    expect(getConfidenceDisplayLabel("D", "gym-floor")).toBe("Early Debate");
    expect(getConfidenceDisplayLabel("D", "nerd")).toBe("GRADE D");
  });

  it("builds at most 3 Gym-Floor action bullets from extracted claims or summary sentences", () => {
    const fromClaims = buildGymFloorBullets("Fallback summary.", [
      { claim: "Do 10-20 hard sets per week.", variable_slug: "sets-per-session", evidence_context: "Meta-analysis" },
      { claim: "Rest 2-3 minutes on compounds.", variable_slug: "managing-intra-session-fatigue", evidence_context: "RCTs" },
      { claim: "Train within 1-3 RIR.", variable_slug: "training-intensity-and-rir", evidence_context: "Meta-analysis" },
      { claim: "Fourth claim should be truncated.", variable_slug: "supplementation", evidence_context: "Review" },
    ]);
    expect(fromClaims).toHaveLength(3);
    expect(fromClaims[0]).toBe("Do 10-20 hard sets per week.");

    const fromSummary = buildGymFloorBullets(
      "First practical sentence. Second practical sentence. Third practical sentence. Fourth sentence."
    );
    expect(fromSummary).toHaveLength(3);
    expect(fromSummary[2]).toBe("Third practical sentence.");
  });

  it("maps deprecated legacy time-range params (hour, day) cleanly to week", () => {
    expect(normalizeFeedTimeRange("hour")).toBe("week");
    expect(normalizeFeedTimeRange("day")).toBe("week");
    expect(normalizeFeedTimeRange("week")).toBe("week");
    expect(normalizeFeedTimeRange("month")).toBe("month");
    expect(normalizeFeedTimeRange("year")).toBe("year");
    expect(normalizeFeedTimeRange("all")).toBe("all");
    expect(normalizeFeedTimeRange("invalid")).toBe("all");

    expect(parseFeedUrlParams("?t=hour&sort=top")).toEqual({
      sort: "top",
      timeRange: "week",
    });
    expect(parseFeedUrlParams("?t=day")).toEqual({
      sort: "new",
      timeRange: "week",
    });
  });
});
