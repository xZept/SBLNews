import type { BadgeProps } from "@/components/ui/badge";
import type {
  DisplayModeType,
  EvidenceGradeType,
  ExtractedClaim,
} from "@/lib/queries/projections";

export const APP_COPY = {
  playbookTitle: "TRAINING PLAYBOOK",
  playbookNavLabel: "Playbook",
  playbookDescriptionSuffix:
    "practical training variables organized across 3 hubs—plain-English takeaways backed by curated creator breakdowns and human-verified research anchors.",
  videoBreakdownEyebrow: "VIDEO BREAKDOWN • ACTION GUIDE",
  videoBreakdownNerdEyebrow: "VIDEO BREAKDOWN • EVIDENCE RECORD",
  keyTakeawaysHeading: "Key Takeaways",
  gymFloorActionHeading: "What to Actually Do",
  experienceLevelLabel: "Experience Level",
  experienceLevelTooltip: "Academic filter: Trained Population focus",
  savedNavLabel: "Saved",
  savedLibraryHeading: "Saved Library",
} as const;

export type ExperienceLevelFilter = "all" | "beginner" | "intermediate";

export const EXPERIENCE_LEVEL_OPTIONS: ReadonlyArray<{
  value: ExperienceLevelFilter;
  label: string;
  nerdHint: string;
}> = [
  {
    value: "all",
    label: "All Levels",
    nerdHint: "All lifting experience levels",
  },
  {
    value: "beginner",
    label: "Beginner",
    nerdHint: "General / novice-accessible focus",
  },
  {
    value: "intermediate",
    label: "Intermediate+",
    nerdHint: "Trained Population focus",
  },
];

export interface ConfidenceBadgePresentation {
  plainLabel: "Strong Proof" | "Mixed Evidence" | "Early Debate";
  gradeLabel: `GRADE ${EvidenceGradeType}`;
  gradeDetail: string;
  variant: NonNullable<BadgeProps["variant"]>;
}

const CONFIDENCE_BY_GRADE: Record<EvidenceGradeType, ConfidenceBadgePresentation> = {
  A: {
    plainLabel: "Strong Proof",
    gradeLabel: "GRADE A",
    gradeDetail: "GRADE A · Strong meta-analytic consensus",
    variant: "meta",
  },
  B: {
    plainLabel: "Strong Proof",
    gradeLabel: "GRADE B",
    gradeDetail: "GRADE B · Consistent controlled trials",
    variant: "rct",
  },
  C: {
    plainLabel: "Mixed Evidence",
    gradeLabel: "GRADE C",
    gradeDetail: "GRADE C · Emerging / mixed evidence",
    variant: "trained",
  },
  D: {
    plainLabel: "Early Debate",
    gradeLabel: "GRADE D",
    gradeDetail: "GRADE D · Preliminary / early debate",
    variant: "abstract",
  },
};

export function getConfidenceBadge(
  grade: EvidenceGradeType
): ConfidenceBadgePresentation {
  return CONFIDENCE_BY_GRADE[grade];
}

export function getConfidenceDisplayLabel(
  grade: EvidenceGradeType,
  mode: DisplayModeType
): string {
  const badge = getConfidenceBadge(grade);
  return mode === "nerd" ? badge.gradeLabel : badge.plainLabel;
}

/**
 * Extracts up to 3 crisp, gym-floor-ready action bullets from a video's
 * structured claims, falling back to sentences from `summary_takeaway`.
 */
export function buildGymFloorBullets(
  summaryTakeaway: string,
  extractedClaims?: readonly ExtractedClaim[],
  maxBullets = 3
): string[] {
  const fromClaims = (extractedClaims ?? [])
    .map((item) => item.claim.trim())
    .filter((text) => text.length > 0)
    .slice(0, maxBullets);

  if (fromClaims.length > 0) {
    return fromClaims;
  }

  const sentences = summaryTakeaway
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return sentences.slice(0, maxBullets);
}
