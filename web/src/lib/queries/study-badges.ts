import type { BadgeProps } from "@/components/ui/badge";
import type { PixelEmblemIcon } from "@/components/ui/pixel-emblem-tile";
import type {
  DisplayModeType,
  GuidelineHubType,
  StudySummary,
} from "@/lib/queries/projections";

export type CreatorVideoBadgeKey =
  | "has_research_anchor"
  | "cites_meta_analysis"
  | "cites_human_rct"
  | "is_trained_population";

export interface CreatorVideoBadge {
  key: CreatorVideoBadgeKey;
  label: string;
  variant: NonNullable<BadgeProps["variant"]>;
  bgClassName: string;
}

const CREATOR_VIDEO_BADGE_DEFINITIONS: ReadonlyArray<{
  key: CreatorVideoBadgeKey;
  label: string;
  variant: NonNullable<BadgeProps["variant"]>;
  bgClassName: string;
}> = [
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
];

/**
 * Maps creator-video boolean evidence attributes to Principle III pastel badge
 * tokens (`#BBF7D0`, `#A7F3D0`, `#BAE6FD`, `#FDE68A`).
 * Shows plain-English `Intermediate+` in Gym-Floor Mode and `Trained Population`
 * in Nerd Mode.
 */
export function getCreatorVideoBadges(
  study: Pick<
    StudySummary,
    | "has_research_anchor"
    | "cites_meta_analysis"
    | "cites_human_rct"
    | "is_trained_population"
  >,
  mode: DisplayModeType = "gym-floor"
): CreatorVideoBadge[] {
  return CREATOR_VIDEO_BADGE_DEFINITIONS.filter((def) => Boolean(study[def.key])).map(
    (def) => {
      if (def.key === "is_trained_population") {
        return {
          ...def,
          label: mode === "nerd" ? "Trained Population" : "Intermediate+",
        };
      }
      return def;
    }
  );
}

const HUB_BADGE_VARIANTS: Record<
  GuidelineHubType,
  NonNullable<BadgeProps["variant"]>
> = {
  "Program Design & Volume": "rct",
  "Execution, Selection & Intensity": "abstract",
  "Recovery, Nutrition & Progress": "meta",
};

const HUB_SHORT_LABELS: Record<GuidelineHubType, string> = {
  "Program Design & Volume": "Program Design & Volume",
  "Execution, Selection & Intensity": "Execution & Intensity",
  "Recovery, Nutrition & Progress": "Recovery & Nutrition",
};

export function formatGuidelineHub(
  hub: GuidelineHubType,
  compact = false
): string {
  if (compact) {
    return HUB_SHORT_LABELS[hub] ?? hub;
  }
  return hub;
}

export function getHubBadgeVariant(
  hub: GuidelineHubType
): NonNullable<BadgeProps["variant"]> {
  return HUB_BADGE_VARIANTS[hub] ?? "default";
}

export function formatGuidelineSlug(slug: string): string {
  return slug
    .split("-")
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Resolves a canonical guideline display label from the slug lookup map,
 * falling back to title-casing the slug when missing or empty.
 */
export function resolveGuidelineLabel(
  slug: string,
  nameBySlug?: Readonly<Record<string, string>>
): string {
  const canonical = nameBySlug?.[slug]?.trim();
  if (canonical) {
    return canonical;
  }
  return formatGuidelineSlug(slug);
}

export interface StudyEmblemConfig {
  bgClassName: string;
  icon: PixelEmblemIcon;
  label: string;
}

/**
 * Selects the pixel-art emblem tile and Principle III pastel background token
 * for a creator-video feed or detail card.
 */
export function getStudyEmblemConfig(
  study: Pick<
    StudySummary,
    | "primary_hub"
    | "has_research_anchor"
    | "cites_meta_analysis"
    | "cites_human_rct"
    | "is_trained_population"
  >
): StudyEmblemConfig {
  if (study.cites_meta_analysis) {
    return {
      bgClassName: "bg-badge-meta",
      icon: "scroll",
      label: "Cites Meta-Analysis",
    };
  }

  if (study.cites_human_rct) {
    return {
      bgClassName: "bg-badge-rct",
      icon: "flask",
      label: "Cites Human RCT",
    };
  }

  if (study.has_research_anchor) {
    return {
      bgClassName: "bg-badge-fulltext",
      icon: "shield",
      label: "Research Anchored",
    };
  }

  if (study.is_trained_population) {
    return {
      bgClassName: "bg-badge-trained",
      icon: "barbell",
      label: "Intermediate+",
    };
  }

  if (study.primary_hub === "Execution, Selection & Intensity") {
    return {
      bgClassName: "bg-badge-abstract",
      icon: "lightning",
      label: study.primary_hub,
    };
  }

  if (study.primary_hub === "Recovery, Nutrition & Progress") {
    return {
      bgClassName: "bg-badge-meta",
      icon: "recovery",
      label: study.primary_hub,
    };
  }

  return {
    bgClassName: "bg-badge-rct",
    icon: "barbell",
    label: study.primary_hub,
  };
}
