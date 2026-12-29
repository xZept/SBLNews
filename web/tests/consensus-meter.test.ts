import * as React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  summarizeGuidelineConsensus,
  type CreatorConsensusQuote,
} from "@/lib/queries/consensus";
import { ConsensusMeter } from "@/components/guidelines/consensus-meter";

function makeQuote(
  overrides: Partial<CreatorConsensusQuote> & {
    creatorName: string;
    studyId: string;
  }
): CreatorConsensusQuote {
  return {
    guidelineSlug: "training-to-failure-long-term",
    studyTitle: "Training To Failure Breakdown",
    primaryUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    publishedAt: "2026-01-10T00:00:00Z",
    durationSeconds: 720,
    quoteText: "Keep heavy compounds at 1-2 RIR and push isolations close to failure.",
    startSeconds: 185,
    stance: "agrees",
    ...overrides,
  };
}

describe("summarizeGuidelineConsensus", () => {
  it("flags 0 creators as insufficient data", () => {
    const result = summarizeGuidelineConsensus("weekly-set-volume", []);
    expect(result.hasEnoughData).toBe(false);
    expect(result.totalCreators).toBe(0);
    expect(result.summaryLabel).toBe("Limited consensus data yet");
  });

  it("flags 1 creator as insufficient data and deduplicates duplicate videos from same creator", () => {
    const result = summarizeGuidelineConsensus("weekly-set-volume", [
      makeQuote({ creatorName: "Jeff Nippard", studyId: "study-1" }),
      makeQuote({ creatorName: "jeff nippard", studyId: "study-2" }),
    ]);
    expect(result.hasEnoughData).toBe(false);
    expect(result.totalCreators).toBe(1);
    expect(result.summaryLabel).toBe("Limited consensus data yet");
  });

  it("computes unanimous agreement across multiple distinct creators", () => {
    const result = summarizeGuidelineConsensus("training-to-failure-long-term", [
      makeQuote({ creatorName: "Jeff Nippard", studyId: "s1", stance: "agrees" }),
      makeQuote({ creatorName: "Dr. Milo Wolf", studyId: "s2", stance: "agrees" }),
      makeQuote({ creatorName: "House of Hypertrophy", studyId: "s3", stance: "agrees" }),
    ]);

    expect(result.hasEnoughData).toBe(true);
    expect(result.totalCreators).toBe(3);
    expect(result.agreeCount).toBe(3);
    expect(result.agreePercent).toBe(100);
    expect(result.summaryLabel).toBe("3 of 3 creators agree");
  });

  it("computes split consensus with dissent and nuance counts", () => {
    const result = summarizeGuidelineConsensus("training-to-failure-long-term", [
      makeQuote({ creatorName: "Creator A", studyId: "s1", stance: "agrees" }),
      makeQuote({ creatorName: "Creator B", studyId: "s2", stance: "agrees" }),
      makeQuote({ creatorName: "Creator C", studyId: "s3", stance: "nuanced" }),
      makeQuote({ creatorName: "Creator D", studyId: "s4", stance: "dissents" }),
    ]);

    expect(result.hasEnoughData).toBe(true);
    expect(result.agreeCount).toBe(2);
    expect(result.nuancedCount).toBe(1);
    expect(result.dissentCount).toBe(1);
    expect(result.agreePercent).toBe(50);
    expect(result.summaryLabel).toBe("2 of 4 agree — 1 nuanced, 1 dissents");
  });
});

describe("ConsensusMeter component", () => {
  it("renders honest fallback when fewer than 2 creators exist", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsensusMeter, {
        consensus: null,
        topicLabel: "Training to Failure",
      })
    );
    expect(html).toContain("Limited consensus data yet");
    expect(html).toContain("Training to Failure");
  });

  it("renders agreement bar, creator quotes, and timestamped breakdown links", () => {
    const consensus = summarizeGuidelineConsensus(
      "training-to-failure-long-term",
      [
        makeQuote({
          creatorName: "Jeff Nippard",
          studyId: "study-a",
          stance: "agrees",
          startSeconds: 185,
        }),
        makeQuote({
          creatorName: "Dr. Mike Israetel",
          studyId: "study-b",
          stance: "dissents",
          startSeconds: null,
          quoteText: "Stopping 2 reps shy preserves weekly volume across mesocycles.",
        }),
      ]
    );

    const html = renderToStaticMarkup(
      React.createElement(ConsensusMeter, {
        consensus,
        topicLabel: "Training to Failure",
      })
    );

    expect(html).toContain("1 of 2 creators agree — 1 dissents");
    expect(html).toContain("Jeff Nippard");
    expect(html).toContain("Dr. Mike Israetel");
    expect(html).toContain("/study/study-a?t=185");
    expect(html).toContain("3:05");
    expect(html).toContain("/study/study-b");
    expect(html).toContain("Dissents");
  });
});
