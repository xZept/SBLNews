import { describe, expect, it } from "vitest";
import { getStudyEmblemConfig } from "../src/lib/queries/study-badges";

describe("getStudyEmblemConfig", () => {
  it("maps meta_analysis and systematic_review to Meta-Analysis scroll emblem", () => {
    const meta = getStudyEmblemConfig({
      study_design: "meta_analysis",
      duration_weeks: null,
      is_trained_population: true,
    });
    expect(meta.bgClassName).toBe("bg-badge-meta");
    expect(meta.icon).toBe("scroll");

    const sysRev = getStudyEmblemConfig({
      study_design: "systematic_review",
      duration_weeks: 12,
      is_trained_population: false,
    });
    expect(sysRev.bgClassName).toBe("bg-badge-meta");
    expect(sysRev.icon).toBe("scroll");
  });

  it("maps >=8-week RCTs to RCT flask emblem", () => {
    const longRct = getStudyEmblemConfig({
      study_design: "rct",
      duration_weeks: 8,
      is_trained_population: true,
    });
    expect(longRct.bgClassName).toBe("bg-badge-rct");
    expect(longRct.icon).toBe("flask");
  });

  it("maps trained-population non-meta/short studies to Trained barbell emblem", () => {
    const trainedShort = getStudyEmblemConfig({
      study_design: "rct",
      duration_weeks: 4,
      is_trained_population: true,
    });
    expect(trainedShort.bgClassName).toBe("bg-badge-trained");
    expect(trainedShort.icon).toBe("barbell");
  });

  it("maps general RCT/controlled trials to RCT flask and others to neutral document", () => {
    const controlled = getStudyEmblemConfig({
      study_design: "controlled_trial",
      duration_weeks: 10,
      is_trained_population: false,
    });
    expect(controlled.bgClassName).toBe("bg-badge-rct");
    expect(controlled.icon).toBe("flask");

    const cohort = getStudyEmblemConfig({
      study_design: "cohort_observational",
      duration_weeks: null,
      is_trained_population: false,
    });
    expect(cohort.bgClassName).toBe("bg-badge-neutral");
    expect(cohort.icon).toBe("document");
  });
});
