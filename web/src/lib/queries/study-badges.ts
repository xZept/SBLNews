import type { BadgeProps } from "@/components/ui/badge";
import type { PixelEmblemIcon } from "@/components/ui/pixel-emblem-tile";
import type { StudyDesignType, StudySummary } from "@/lib/queries/projections";

const STUDY_DESIGN_LABELS: Record<StudyDesignType, string> = {
  meta_analysis: "Meta-Analysis",
  systematic_review: "Systematic Review",
  rct: "RCT",
  controlled_trial: "Controlled Trial",
  cohort_observational: "Cohort / Obs.",
  acute_crossover: "Acute Crossover",
  animal_in_vitro: "Animal / In-Vitro",
  review_commentary: "Review",
};

export function formatStudyDesign(design: StudyDesignType): string {
  return STUDY_DESIGN_LABELS[design] ?? design;
}

export function getStudyDesignBadgeVariant(
  design: StudyDesignType
): BadgeProps["variant"] {
  if (design === "meta_analysis" || design === "systematic_review") {
    return "meta";
  }
  if (design === "rct" || design === "controlled_trial") {
    return "rct";
  }
  return "default";
}

export interface StudyEmblemConfig {
  bgClassName: string;
  icon: PixelEmblemIcon;
  label: string;
}

export function getStudyEmblemConfig(
  study: Pick<
    StudySummary,
    "study_design" | "duration_weeks" | "is_trained_population"
  >
): StudyEmblemConfig {
  const label = formatStudyDesign(study.study_design);

  if (
    study.study_design === "meta_analysis" ||
    study.study_design === "systematic_review"
  ) {
    return {
      bgClassName: "bg-badge-meta",
      icon: "scroll",
      label,
    };
  }

  if (study.study_design === "rct" && (study.duration_weeks ?? 0) >= 8) {
    return {
      bgClassName: "bg-badge-rct",
      icon: "flask",
      label,
    };
  }

  if (study.is_trained_population === true) {
    return {
      bgClassName: "bg-badge-trained",
      icon: "barbell",
      label,
    };
  }

  if (
    study.study_design === "rct" ||
    study.study_design === "controlled_trial"
  ) {
    return {
      bgClassName: "bg-badge-rct",
      icon: "flask",
      label,
    };
  }

  return {
    bgClassName: "bg-badge-neutral",
    icon: "document",
    label,
  };
}
