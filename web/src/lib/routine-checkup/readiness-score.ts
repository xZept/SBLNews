import type { ParsedExerciseEntry, ParsedSplitDraft } from "./pre-parser";

export interface ReadinessCriterion {
  key: "muscles" | "sets" | "reps" | "rirRpe" | "frequency";
  label: string;
  points: 0 | 20;
  maxPoints: 20;
  met: boolean;
  detail: string;
}

export interface ReadinessScoreResult {
  score: number;
  maxScore: 100;
  tier: "ready" | "partial" | "needs-details";
  tierLabel: string;
  allVariablesClean: boolean;
  criteria: readonly ReadinessCriterion[];
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

function hasValidSets(ex: ParsedExerciseEntry): boolean {
  return ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1;
}

function hasValidReps(ex: ParsedExerciseEntry): boolean {
  return ex.reps.trim().length > 0;
}

function hasValidRirRpe(ex: ParsedExerciseEntry): boolean {
  return ex.rirRpe.trim().length > 0;
}

function hasValidMuscle(ex: ParsedExerciseEntry): boolean {
  return !ex.muscleUncertain && ex.muscleGroup !== "Other / Unclassified";
}

function hasValidFrequency(weeklyFrequency: number | null): boolean {
  return (
    weeklyFrequency !== null &&
    Number.isInteger(weeklyFrequency) &&
    weeklyFrequency >= 1 &&
    weeklyFrequency <= 7
  );
}

export function computeReadinessScore(
  draft: ParsedSplitDraft
): ReadinessScoreResult {
  const allExercises = draft.days.flatMap((day) => day.exercises);
  const totalExercises = allExercises.length;
  const hasExercises = totalExercises > 0;

  const unclassifiedCount = allExercises.filter((ex) => !hasValidMuscle(ex)).length;
  const missingSetsCount = allExercises.filter((ex) => !hasValidSets(ex)).length;
  const missingRepsCount = allExercises.filter((ex) => !hasValidReps(ex)).length;
  const missingRirCount = allExercises.filter((ex) => !hasValidRirRpe(ex)).length;

  const musclesMet = hasExercises && unclassifiedCount === 0;
  const setsMet = hasExercises && missingSetsCount === 0;
  const repsMet = hasExercises && missingRepsCount === 0;
  const rirRpeMet = hasExercises && missingRirCount === 0;
  const frequencyMet = hasValidFrequency(draft.weeklyFrequency);

  const criteria: readonly ReadinessCriterion[] = [
    {
      key: "muscles",
      label: "Muscle(s) trained",
      points: musclesMet ? 20 : 0,
      maxPoints: 20,
      met: musclesMet,
      detail: !hasExercises
        ? "No exercises parsed"
        : musclesMet
          ? `All ${totalExercises} ${pluralize(totalExercises, "exercise")} mapped`
          : `${unclassifiedCount} ${pluralize(unclassifiedCount, "exercise")} unclassified`,
    },
    {
      key: "sets",
      label: "Sets",
      points: setsMet ? 20 : 0,
      maxPoints: 20,
      met: setsMet,
      detail: !hasExercises
        ? "No exercises parsed"
        : setsMet
          ? `Sets specified for all ${totalExercises} ${pluralize(totalExercises, "exercise")}`
          : `Missing on ${missingSetsCount} ${pluralize(missingSetsCount, "exercise")}`,
    },
    {
      key: "reps",
      label: "Reps",
      points: repsMet ? 20 : 0,
      maxPoints: 20,
      met: repsMet,
      detail: !hasExercises
        ? "No exercises parsed"
        : repsMet
          ? `Reps specified for all ${totalExercises} ${pluralize(totalExercises, "exercise")}`
          : `Missing on ${missingRepsCount} ${pluralize(missingRepsCount, "exercise")}`,
    },
    {
      key: "rirRpe",
      label: "Proximity to failure (RIR / RPE)",
      points: rirRpeMet ? 20 : 0,
      maxPoints: 20,
      met: rirRpeMet,
      detail: !hasExercises
        ? "No exercises parsed"
        : rirRpeMet
          ? `RIR/RPE specified for all ${totalExercises} ${pluralize(totalExercises, "exercise")}`
          : `Missing on ${missingRirCount} ${pluralize(missingRirCount, "exercise")}`,
    },
    {
      key: "frequency",
      label: "Weekly frequency",
      points: frequencyMet ? 20 : 0,
      maxPoints: 20,
      met: frequencyMet,
      detail: frequencyMet
        ? `${draft.weeklyFrequency} ${draft.weeklyFrequency === 1 ? "day" : "days"}/week`
        : "Not specified",
    },
  ];

  const score = criteria.reduce((sum, criterion) => sum + criterion.points, 0);

  let tier: ReadinessScoreResult["tier"];
  let tierLabel: string;
  if (score === 100) {
    tier = "ready";
    tierLabel = "Audit Ready";
  } else if (score >= 60) {
    tier = "partial";
    tierLabel = "Good — Minor Gaps";
  } else {
    tier = "needs-details";
    tierLabel = "Needs Details";
  }

  return {
    score,
    maxScore: 100,
    tier,
    tierLabel,
    allVariablesClean: score === 100,
    criteria,
  };
}
