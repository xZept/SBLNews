import type { CanonicalMuscleGroup } from "@/lib/routine-checkup/muscle-map";
import type { ParsedSplitDraft } from "@/lib/routine-checkup/pre-parser";
import type { ExperienceLevel } from "@/lib/routine-checkup/schema";

export const MAJOR_MUSCLE_GROUPS: readonly CanonicalMuscleGroup[] = [
  "Chest",
  "Back",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Shoulders",
  "Biceps",
  "Triceps",
] as const;

export const ACCESSORY_MUSCLE_GROUPS: readonly CanonicalMuscleGroup[] = [
  "Forearms",
  "Calves",
  "Core / Abs",
] as const;

export const TARGET_ANATOMICAL_MUSCLES: readonly CanonicalMuscleGroup[] = [
  ...MAJOR_MUSCLE_GROUPS,
  ...ACCESSORY_MUSCLE_GROUPS,
] as const;

export const SESSION_WARNING_SET_LIMIT = 8;
export const SESSION_JUNK_SET_THRESHOLD = 11;
export const WEEKLY_EXCESSIVE_SET_LIMIT = 20;

export const WEEKLY_OPTIMAL_RANGES: Record<
  ExperienceLevel,
  { min: number; max: number }
> = {
  beginner: { min: 6, max: 12 },
  intermediate: { min: 10, max: 20 },
};

export interface MuscleVolumeSummary {
  muscleGroup: CanonicalMuscleGroup;
  weeklyDirectSets: number;
  sessionsPerWeek: number;
  maxSetsInSingleSession: number;
  status: "missing" | "low" | "optimal" | "high" | "junk-risk";
  junkSessionDayLabels: string[];
}

export interface AntagonistRatioSummary {
  id: "push-pull" | "horizontal-push-pull" | "quad-hamstring" | "bicep-tricep";
  label: string;
  leftLabel: string;
  leftSets: number;
  rightLabel: string;
  rightSets: number;
  ratio: number | null;
  status: "balanced" | "skewed" | "one-sided" | "empty";
  guidance: string;
}

export interface VolumeAnalyticsResult {
  experienceLevel: ExperienceLevel;
  totalWeeklyDirectSets: number;
  unmappedOrFullBodySets: number;
  muscleBreakdown: MuscleVolumeSummary[];
  antagonistRatios: AntagonistRatioSummary[];
  junkVolumeFlags: Array<{
    muscleGroup: CanonicalMuscleGroup;
    scope: "session" | "weekly";
    dayLabel: string | null;
    sets: number;
    message: string;
  }>;
  missingMajorMuscles: CanonicalMuscleGroup[];
  missingAccessoryMuscles: CanonicalMuscleGroup[];
  unspecifiedRirExerciseCount: number;
}

const HORIZONTAL_PUSH_EXCLUDE_RE = /\b(dip|dips)\b/i;
const HORIZONTAL_PUSH_RE =
  /\b(bench|push[\s-]?up|chest\s+press|machine\s+press|smith\s+press|incline\s+(?:barbell|bb|dumbbell|db|smith|machine|cable)?\s*press|decline\s+(?:barbell|bb|dumbbell|db|smith|machine|cable)?\s*press|flat\s+(?:barbell|bb|dumbbell|db|smith|machine|cable)?\s*press|pec\s*deck|fly|flye|flyes|crossover)\b/i;

const HORIZONTAL_PULL_EXCLUDE_RE =
  /\b(pulldown|pull[\s-]?down|pull[\s-]?up|chin[\s-]?up|muscle[\s-]?up|shrug|pullover)\b/i;
const HORIZONTAL_PULL_RE =
  /\b(row|rows|face\s+pull|reverse\s+fly|reverse\s+flye|rear\s+delt\s+row)\b/i;

function isHorizontalPush(
  muscleGroup: CanonicalMuscleGroup,
  exerciseName: string
): boolean {
  if (muscleGroup !== "Chest") return false;
  if (HORIZONTAL_PUSH_EXCLUDE_RE.test(exerciseName)) return false;
  return HORIZONTAL_PUSH_RE.test(exerciseName);
}

function isHorizontalPull(
  muscleGroup: CanonicalMuscleGroup,
  exerciseName: string
): boolean {
  if (muscleGroup !== "Back") return false;
  if (HORIZONTAL_PULL_EXCLUDE_RE.test(exerciseName)) return false;
  return HORIZONTAL_PULL_RE.test(exerciseName);
}

function buildRatioSummary(params: {
  id: AntagonistRatioSummary["id"];
  label: string;
  leftLabel: string;
  leftSets: number;
  rightLabel: string;
  rightSets: number;
  minBalanced: number;
  maxBalanced: number;
  balancedGuidance: string;
  leftHeavyGuidance: string;
  rightHeavyGuidance: string;
  emptyGuidance: string;
}): AntagonistRatioSummary {
  const {
    id,
    label,
    leftLabel,
    leftSets,
    rightLabel,
    rightSets,
    minBalanced,
    maxBalanced,
  } = params;

  if (leftSets === 0 && rightSets === 0) {
    return {
      id,
      label,
      leftLabel,
      leftSets,
      rightLabel,
      rightSets,
      ratio: null,
      status: "empty",
      guidance: params.emptyGuidance,
    };
  }

  if (leftSets === 0 || rightSets === 0) {
    return {
      id,
      label,
      leftLabel,
      leftSets,
      rightLabel,
      rightSets,
      ratio: null,
      status: "one-sided",
      guidance:
        leftSets > 0 ? params.leftHeavyGuidance : params.rightHeavyGuidance,
    };
  }

  const ratio = Number((leftSets / rightSets).toFixed(2));
  const balanced = ratio >= minBalanced && ratio <= maxBalanced;

  return {
    id,
    label,
    leftLabel,
    leftSets,
    rightLabel,
    rightSets,
    ratio,
    status: balanced ? "balanced" : "skewed",
    guidance: balanced
      ? params.balancedGuidance
      : ratio > maxBalanced
        ? params.leftHeavyGuidance
        : params.rightHeavyGuidance,
  };
}

/**
 * Pure, deterministic, 100% direct-sets-only weekly volume and antagonist-balance
 * analyzer. Zero indirect/synergist attribution; Full Body and Other / Unclassified
 * sets are tracked separately in `unmappedOrFullBodySets`.
 */
export function computeVolumeAnalytics(
  draft: ParsedSplitDraft,
  experienceLevel: ExperienceLevel = "intermediate"
): VolumeAnalyticsResult {
  const weekMultiplier =
    draft.days.length === 1 &&
    draft.weeklyFrequency !== null &&
    draft.weeklyFrequency > 1
      ? draft.weeklyFrequency
      : 1;

  const optimalRange = WEEKLY_OPTIMAL_RANGES[experienceLevel];

  const weeklySetsByMuscle = new Map<CanonicalMuscleGroup, number>();
  const sessionsByMuscle = new Map<CanonicalMuscleGroup, number>();
  const maxSessionSetsByMuscle = new Map<CanonicalMuscleGroup, number>();
  const junkDayLabelsByMuscle = new Map<CanonicalMuscleGroup, string[]>();

  for (const muscle of TARGET_ANATOMICAL_MUSCLES) {
    weeklySetsByMuscle.set(muscle, 0);
    sessionsByMuscle.set(muscle, 0);
    maxSessionSetsByMuscle.set(muscle, 0);
    junkDayLabelsByMuscle.set(muscle, []);
  }

  let unmappedOrFullBodySets = 0;
  let horizontalPushPerCycle = 0;
  let horizontalPullPerCycle = 0;
  let unspecifiedRirExerciseCount = 0;

  const junkVolumeFlags: VolumeAnalyticsResult["junkVolumeFlags"] = [];

  for (const day of draft.days) {
    const daySetsByMuscle = new Map<CanonicalMuscleGroup, number>();

    for (const ex of day.exercises) {
      if (ex.rirRpe.trim().length === 0) {
        unspecifiedRirExerciseCount += 1;
      }

      const sets =
        ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1
          ? ex.sets
          : 0;
      if (sets === 0) continue;

      if (
        ex.muscleGroup === "Full Body" ||
        ex.muscleGroup === "Other / Unclassified"
      ) {
        unmappedOrFullBodySets += sets * weekMultiplier;
        continue;
      }

      daySetsByMuscle.set(
        ex.muscleGroup,
        (daySetsByMuscle.get(ex.muscleGroup) ?? 0) + sets
      );

      if (isHorizontalPush(ex.muscleGroup, ex.exerciseName)) {
        horizontalPushPerCycle += sets;
      } else if (isHorizontalPull(ex.muscleGroup, ex.exerciseName)) {
        horizontalPullPerCycle += sets;
      }
    }

    for (const [muscle, daySets] of daySetsByMuscle.entries()) {
      weeklySetsByMuscle.set(
        muscle,
        (weeklySetsByMuscle.get(muscle) ?? 0) + daySets * weekMultiplier
      );
      sessionsByMuscle.set(
        muscle,
        (sessionsByMuscle.get(muscle) ?? 0) + weekMultiplier
      );
      const prevMax = maxSessionSetsByMuscle.get(muscle) ?? 0;
      if (daySets > prevMax) {
        maxSessionSetsByMuscle.set(muscle, daySets);
      }
      if (daySets > SESSION_WARNING_SET_LIMIT) {
        const labels = junkDayLabelsByMuscle.get(muscle) ?? [];
        labels.push(day.dayLabel);
        junkDayLabelsByMuscle.set(muscle, labels);

        junkVolumeFlags.push({
          muscleGroup: muscle,
          scope: "session",
          dayLabel: day.dayLabel,
          sets: daySets,
          message:
            daySets >= SESSION_JUNK_SET_THRESHOLD
              ? `Junk-volume risk (>10 sets in one session): ${daySets} direct ${muscle} sets on ${day.dayLabel}.`
              : `High session volume (>8 sets in one session): ${daySets} direct ${muscle} sets on ${day.dayLabel}.`,
        });
      }
    }
  }

  const muscleBreakdown: MuscleVolumeSummary[] = TARGET_ANATOMICAL_MUSCLES.map(
    (muscleGroup) => {
      const weeklyDirectSets = weeklySetsByMuscle.get(muscleGroup) ?? 0;
      const sessionsPerWeek = sessionsByMuscle.get(muscleGroup) ?? 0;
      const maxSetsInSingleSession =
        maxSessionSetsByMuscle.get(muscleGroup) ?? 0;
      const junkSessionDayLabels =
        junkDayLabelsByMuscle.get(muscleGroup) ?? [];

      if (weeklyDirectSets > WEEKLY_EXCESSIVE_SET_LIMIT) {
        junkVolumeFlags.push({
          muscleGroup,
          scope: "weekly",
          dayLabel: null,
          sets: weeklyDirectSets,
          message: `Excessive weekly volume (>${WEEKLY_EXCESSIVE_SET_LIMIT} direct sets): ${weeklyDirectSets} sets/week for ${muscleGroup}.`,
        });
      }

      let status: MuscleVolumeSummary["status"];
      if (weeklyDirectSets === 0) {
        status = "missing";
      } else if (
        maxSetsInSingleSession >= SESSION_JUNK_SET_THRESHOLD ||
        weeklyDirectSets > WEEKLY_EXCESSIVE_SET_LIMIT
      ) {
        status = "junk-risk";
      } else if (
        maxSetsInSingleSession > SESSION_WARNING_SET_LIMIT ||
        weeklyDirectSets > optimalRange.max
      ) {
        status = "high";
      } else if (weeklyDirectSets < optimalRange.min) {
        status = "low";
      } else {
        status = "optimal";
      }

      return {
        muscleGroup,
        weeklyDirectSets,
        sessionsPerWeek,
        maxSetsInSingleSession,
        status,
        junkSessionDayLabels,
      };
    }
  );

  const totalWeeklyDirectSets = muscleBreakdown.reduce(
    (sum, item) => sum + item.weeklyDirectSets,
    0
  );

  const chestSets = weeklySetsByMuscle.get("Chest") ?? 0;
  const shoulderSets = weeklySetsByMuscle.get("Shoulders") ?? 0;
  const backSets = weeklySetsByMuscle.get("Back") ?? 0;
  const quadSets = weeklySetsByMuscle.get("Quads") ?? 0;
  const hamSets = weeklySetsByMuscle.get("Hamstrings") ?? 0;
  const bicepSets = weeklySetsByMuscle.get("Biceps") ?? 0;
  const tricepSets = weeklySetsByMuscle.get("Triceps") ?? 0;

  const horizontalPushSets = horizontalPushPerCycle * weekMultiplier;
  const horizontalPullSets = horizontalPullPerCycle * weekMultiplier;

  const antagonistRatios: AntagonistRatioSummary[] = [
    buildRatioSummary({
      id: "push-pull",
      label: "Push : Pull",
      leftLabel: "Chest + Shoulders",
      leftSets: chestSets + shoulderSets,
      rightLabel: "Back",
      rightSets: backSets,
      minBalanced: 0.67,
      maxBalanced: 1.5,
      balancedGuidance: "Push and pull direct volume are balanced (0.67–1.50).",
      leftHeavyGuidance:
        "Push volume outweighs Back direct sets — consider adding rows or pulldowns.",
      rightHeavyGuidance:
        "Pull volume outweighs Push direct sets — check if Chest/Shoulders match your priorities.",
      emptyGuidance: "No direct Chest, Shoulders, or Back sets detected yet.",
    }),
    buildRatioSummary({
      id: "horizontal-push-pull",
      label: "Horizontal Push : Pull",
      leftLabel: "Horiz. Push",
      leftSets: horizontalPushSets,
      rightLabel: "Horiz. Pull",
      rightSets: horizontalPullSets,
      minBalanced: 0.67,
      maxBalanced: 1.5,
      balancedGuidance:
        "Horizontal pressing and rowing volume are balanced (0.67–1.50).",
      leftHeavyGuidance:
        "Horizontal pressing exceeds rowing — add horizontal rows for scapular balance.",
      rightHeavyGuidance:
        "Horizontal rowing exceeds pressing — ensure chest pressing aligns with goals.",
      emptyGuidance:
        "No horizontal push or horizontal row movements detected yet.",
    }),
    buildRatioSummary({
      id: "quad-hamstring",
      label: "Quads : Hamstrings",
      leftLabel: "Quads",
      leftSets: quadSets,
      rightLabel: "Hamstrings",
      rightSets: hamSets,
      minBalanced: 0.8,
      maxBalanced: 1.8,
      balancedGuidance:
        "Quad and hamstring direct sets sit inside the 0.80–1.80 balance band.",
      leftHeavyGuidance:
        "Quad-dominant lower volume — add hinge or leg-curl sets for hamstring balance.",
      rightHeavyGuidance:
        "Hamstring-heavy lower volume — add squat/leg-press/extension sets if quad growth is a goal.",
      emptyGuidance: "No direct Quads or Hamstrings sets detected yet.",
    }),
    buildRatioSummary({
      id: "bicep-tricep",
      label: "Biceps : Triceps",
      leftLabel: "Biceps",
      leftSets: bicepSets,
      rightLabel: "Triceps",
      rightSets: tricepSets,
      minBalanced: 0.67,
      maxBalanced: 1.5,
      balancedGuidance:
        "Direct Biceps and Triceps arm isolation sets are balanced (0.67–1.50).",
      leftHeavyGuidance:
        "Direct Biceps sets exceed Triceps isolation — add overhead extensions or pushdowns.",
      rightHeavyGuidance:
        "Direct Triceps sets exceed Biceps curls — add curls if biceps are a priority.",
      emptyGuidance: "No direct Biceps or Triceps isolation sets detected yet.",
    }),
  ];

  const missingMajorMuscles = MAJOR_MUSCLE_GROUPS.filter(
    (m) => (weeklySetsByMuscle.get(m) ?? 0) === 0
  );
  const missingAccessoryMuscles = ACCESSORY_MUSCLE_GROUPS.filter(
    (m) => (weeklySetsByMuscle.get(m) ?? 0) === 0
  );

  return {
    experienceLevel,
    totalWeeklyDirectSets,
    unmappedOrFullBodySets,
    muscleBreakdown,
    antagonistRatios,
    junkVolumeFlags,
    missingMajorMuscles,
    missingAccessoryMuscles,
    unspecifiedRirExerciseCount,
  };
}
