import { describe, expect, it } from "vitest";
import {
  getCreatorVideoBadges,
  getStudyEmblemConfig,
  resolveGuidelineLabel,
} from "../src/lib/queries/study-badges";

describe("getStudyEmblemConfig", () => {
  it("prioritizes cites_meta_analysis with Meta-Analysis scroll emblem", () => {
    const emblem = getStudyEmblemConfig({
      primary_hub: "Program Design & Volume",
      has_research_anchor: true,
      cites_meta_analysis: true,
      cites_human_rct: true,
      is_trained_population: true,
    });
    expect(emblem).toEqual({
      bgClassName: "bg-badge-meta",
      icon: "scroll",
      label: "Cites Meta-Analysis",
    });
  });

  it("maps cites_human_rct to RCT flask emblem when no meta-analysis is cited", () => {
    const emblem = getStudyEmblemConfig({
      primary_hub: "Program Design & Volume",
      has_research_anchor: true,
      cites_meta_analysis: false,
      cites_human_rct: true,
      is_trained_population: true,
    });
    expect(emblem).toEqual({
      bgClassName: "bg-badge-rct",
      icon: "flask",
      label: "Cites Human RCT",
    });
  });

  it("maps has_research_anchor to shield emblem when no meta-analysis or RCT is cited", () => {
    const emblem = getStudyEmblemConfig({
      primary_hub: "Execution, Selection & Intensity",
      has_research_anchor: true,
      cites_meta_analysis: false,
      cites_human_rct: false,
      is_trained_population: true,
    });
    expect(emblem).toEqual({
      bgClassName: "bg-badge-fulltext",
      icon: "shield",
      label: "Research Anchored",
    });
  });

  it("maps is_trained_population to Trained barbell emblem when no research flags are set", () => {
    const emblem = getStudyEmblemConfig({
      primary_hub: "Recovery, Nutrition & Progress",
      has_research_anchor: false,
      cites_meta_analysis: false,
      cites_human_rct: false,
      is_trained_population: true,
    });
    expect(emblem).toEqual({
      bgClassName: "bg-badge-trained",
      icon: "barbell",
      label: "Intermediate+",
    });
  });

  it("falls back to primary_hub emblems when all evidence flags are false", () => {
    expect(
      getStudyEmblemConfig({
        primary_hub: "Execution, Selection & Intensity",
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
        is_trained_population: false,
      })
    ).toEqual({
      bgClassName: "bg-badge-abstract",
      icon: "lightning",
      label: "Execution, Selection & Intensity",
    });

    expect(
      getStudyEmblemConfig({
        primary_hub: "Recovery, Nutrition & Progress",
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
        is_trained_population: false,
      })
    ).toEqual({
      bgClassName: "bg-badge-meta",
      icon: "recovery",
      label: "Recovery, Nutrition & Progress",
    });

    expect(
      getStudyEmblemConfig({
        primary_hub: "Program Design & Volume",
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
        is_trained_population: false,
      })
    ).toEqual({
      bgClassName: "bg-badge-rct",
      icon: "barbell",
      label: "Program Design & Volume",
    });
  });
});

describe("getCreatorVideoBadges", () => {
  it("returns all matching creator-video evidence badges in definition order", () => {
    const badges = getCreatorVideoBadges({
      has_research_anchor: true,
      cites_meta_analysis: true,
      cites_human_rct: true,
      is_trained_population: true,
    });

    expect(badges).toEqual([
      {
        key: "has_research_anchor",
        label: "Research Anchored",
        variant: "fulltext",
        bgClassName: "bg-badge-fulltext",
      },
      {
        key: "cites_meta_analysis",
        label: "Cites Meta-Analysis",
        variant: "meta",
        bgClassName: "bg-badge-meta",
      },
      {
        key: "cites_human_rct",
        label: "Cites Human RCT",
        variant: "rct",
        bgClassName: "bg-badge-rct",
      },
      {
        key: "is_trained_population",
        label: "Intermediate+",
        variant: "trained",
        bgClassName: "bg-badge-trained",
      },
    ]);

    const nerdBadges = getCreatorVideoBadges(
      {
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
        is_trained_population: true,
      },
      "nerd"
    );
    expect(nerdBadges[0]?.label).toBe("Trained Population");
  });

  it("filters out false flags and returns empty array when none are set", () => {
    expect(
      getCreatorVideoBadges({
        has_research_anchor: false,
        cites_meta_analysis: true,
        cites_human_rct: false,
        is_trained_population: true,
      }).map((b) => b.key)
    ).toEqual(["cites_meta_analysis", "is_trained_population"]);

    expect(
      getCreatorVideoBadges({
        has_research_anchor: false,
        cites_meta_analysis: false,
        cites_human_rct: false,
        is_trained_population: false,
      })
    ).toEqual([]);
  });
});

describe("resolveGuidelineLabel", () => {
  it("returns the canonical variable_name when slug exists in nameBySlug map", () => {
    const map = {
      "volume-dose": "Weekly Set Volume",
      "rir-proximity-to-failure": "Proximity to Failure (RIR)",
    };

    expect(resolveGuidelineLabel("volume-dose", map)).toBe("Weekly Set Volume");
    expect(resolveGuidelineLabel("rir-proximity-to-failure", map)).toBe(
      "Proximity to Failure (RIR)"
    );
  });

  it("falls back to title-cased slug when map is omitted, slug is missing, or mapped value is blank", () => {
    expect(resolveGuidelineLabel("lengthened-partials")).toBe(
      "Lengthened Partials"
    );
    expect(
      resolveGuidelineLabel("legacy-custom-slug", {
        "volume-dose": "Weekly Set Volume",
      })
    ).toBe("Legacy Custom Slug");
    expect(
      resolveGuidelineLabel("blank-entry", {
        "blank-entry": "   ",
      })
    ).toBe("Blank Entry");
  });
});
