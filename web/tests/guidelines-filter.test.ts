import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("../src/components/guidelines/admin-add-variable-panel", () => ({
  AdminAddVariablePanel: () => null,
}));

vi.mock("../src/components/guidelines/admin-variable-card-actions", () => ({
  AdminVariableCardActions: () => null,
}));

import {
  GuidelinesDirectoryClient,
  filterGuidelines,
} from "../src/components/guidelines/guidelines-directory-client";
import type { GuidelineWithAnchors } from "../src/lib/queries/guidelines";

const SAMPLE_GUIDELINES: GuidelineWithAnchors[] = [
  {
    id: "g-1",
    slug: "weekly-set-volume",
    variable_name: "Weekly Set Volume",
    hub: "Program Design & Volume",
    evidence_grade: "A",
    practical_prescription: "10–20 hard sets per muscle group per week",
    consensus_summary:
      "Dose-response meta-analyses show hypertrophy scales with weekly volume.",
    anchor_study_ids: [],
    research_anchors: [],
    changelog: [],
    display_order: 1,
    updated_at: "2026-12-01T00:00:00.000Z",
    anchorStudies: [],
  },
  {
    id: "g-2",
    slug: "range-of-motion",
    variable_name: "Range of Motion",
    hub: "Execution, Selection & Intensity",
    evidence_grade: "B",
    practical_prescription: "Emphasize stretched-position lengthened partials",
    consensus_summary:
      "Training through long muscle lengths produces equal or greater growth.",
    anchor_study_ids: [],
    research_anchors: [],
    changelog: [],
    display_order: 2,
    updated_at: "2026-12-02T00:00:00.000Z",
    anchorStudies: [],
  },
  {
    id: "g-3",
    slug: "protein-intake",
    variable_name: "Daily Protein Intake",
    hub: "Recovery, Nutrition & Progress",
    evidence_grade: "A",
    practical_prescription: "1.6–2.2 g/kg bodyweight per day",
    consensus_summary:
      "Adequate daily protein maximizes muscle protein synthesis during blocks.",
    anchor_study_ids: [],
    research_anchors: [],
    changelog: [],
    display_order: 3,
    updated_at: "2026-12-03T00:00:00.000Z",
    anchorStudies: [],
  },
];

describe("filterGuidelines", () => {
  it("returns all guidelines when query is blank/whitespace and hub is all", () => {
    expect(filterGuidelines(SAMPLE_GUIDELINES, "", "all")).toHaveLength(3);
    expect(filterGuidelines(SAMPLE_GUIDELINES, "   ", "all")).toHaveLength(3);
  });

  it("matches case-insensitively with trimmed whitespace across variable_name, hub, practical_prescription, and consensus_summary", () => {
    // variable_name
    expect(
      filterGuidelines(SAMPLE_GUIDELINES, "  WEEKLY set ", "all").map(
        (g) => g.slug
      )
    ).toEqual(["weekly-set-volume"]);

    // hub
    expect(
      filterGuidelines(SAMPLE_GUIDELINES, "  execution, selection  ", "all").map(
        (g) => g.slug
      )
    ).toEqual(["range-of-motion"]);

    // practical_prescription
    expect(
      filterGuidelines(SAMPLE_GUIDELINES, "  LENGTHENED PARTIALS ", "all").map(
        (g) => g.slug
      )
    ).toEqual(["range-of-motion"]);

    // consensus_summary
    expect(
      filterGuidelines(SAMPLE_GUIDELINES, "  protein synthesis  ", "all").map(
        (g) => g.slug
      )
    ).toEqual(["protein-intake"]);
  });

  it("filters by hub pill and combines with search query", () => {
    expect(
      filterGuidelines(SAMPLE_GUIDELINES, "", "Recovery, Nutrition & Progress").map(
        (g) => g.slug
      )
    ).toEqual(["protein-intake"]);

    expect(
      filterGuidelines(
        SAMPLE_GUIDELINES,
        "hypertrophy",
        "Recovery, Nutrition & Progress"
      )
    ).toEqual([]);
  });
});

describe("GuidelinesDirectoryClient", () => {
  it("renders live match count and all hub filter pills", () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidelinesDirectoryClient, {
        guidelines: SAMPLE_GUIDELINES,
      })
    );

    expect(html).toContain("3 of 3 VARIABLES");
    expect(html).toContain(">All<");
    expect(html).toContain("Program Design &amp; Volume");
    expect(html).toContain("Execution, Selection &amp; Intensity");
    expect(html).toContain("Recovery, Nutrition &amp; Progress");
    expect(html).toContain("Weekly Set Volume");
    expect(html).not.toContain("Clear filters");
  });

  it("renders updated live match count and Clear filters when filtered to a subset", () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidelinesDirectoryClient, {
        guidelines: SAMPLE_GUIDELINES,
        initialQuery: "  lengthened  ",
      })
    );

    expect(html).toContain("1 of 3 VARIABLES");
    expect(html).toContain("Range of Motion");
    expect(html).not.toContain("Weekly Set Volume");
    expect(html).toContain("Clear filters");
  });

  it("renders zero-match empty state with reset control when nothing matches", () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidelinesDirectoryClient, {
        guidelines: SAMPLE_GUIDELINES,
        initialQuery: "nonexistent-variable-xyz",
      })
    );

    expect(html).toContain("0 of 3 VARIABLES");
    expect(html).toContain("No matching guideline variables found");
    expect(html).toContain("Reset filters");
  });
});
