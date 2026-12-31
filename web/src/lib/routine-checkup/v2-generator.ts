import type { CanonicalMuscleGroup } from "@/lib/routine-checkup/muscle-map";
import type {
  ParsedExerciseEntry,
  ParsedSplitDraft,
  ParsedTrainingDay,
} from "@/lib/routine-checkup/pre-parser";
import {
  SESSION_WARNING_SET_LIMIT,
  WEEKLY_EXCESSIVE_SET_LIMIT,
  type VolumeAnalyticsResult,
} from "@/lib/routine-checkup/volume-analytics";

export interface V2Adjustment {
  kind: "cap-session" | "cap-weekly" | "redistribute" | "add-missing-muscle";
  muscleGroup: CanonicalMuscleGroup;
  dayLabel: string | null;
  message: string;
}

export interface V2GenerationResult {
  v2Draft: ParsedSplitDraft;
  adjustments: V2Adjustment[];
}

const REDISTRIBUTION_DAY_CAP = 4;
const REDISTRIBUTION_WEEKLY_CAP = 16;

const DEFAULT_MISSING_EXERCISE_BY_MUSCLE: Partial<
  Record<
    CanonicalMuscleGroup,
    { exerciseName: string; sets: number; reps: string; rirRpe: string }
  >
> = {
  Chest: {
    exerciseName: "Incline Dumbbell Press",
    sets: 3,
    reps: "8-12",
    rirRpe: "1-2 RIR",
  },
  Back: {
    exerciseName: "Chest-Supported Row",
    sets: 3,
    reps: "8-12",
    rirRpe: "1-2 RIR",
  },
  Quads: {
    exerciseName: "Hack Squat or Leg Press",
    sets: 3,
    reps: "8-12",
    rirRpe: "1-2 RIR",
  },
  Hamstrings: {
    exerciseName: "Seated Leg Curl",
    sets: 3,
    reps: "10-12",
    rirRpe: "1-2 RIR",
  },
  Glutes: {
    exerciseName: "Barbell Hip Thrust",
    sets: 2,
    reps: "8-12",
    rirRpe: "1-2 RIR",
  },
  Shoulders: {
    exerciseName: "Dumbbell Lateral Raise",
    sets: 3,
    reps: "12-15",
    rirRpe: "1-2 RIR",
  },
  Biceps: {
    exerciseName: "Incline Dumbbell Curl",
    sets: 2,
    reps: "10-12",
    rirRpe: "1-2 RIR",
  },
  Triceps: {
    exerciseName: "Overhead Cable Tricep Extension",
    sets: 2,
    reps: "10-12",
    rirRpe: "1-2 RIR",
  },
};

function cloneDraft(draft: ParsedSplitDraft): ParsedSplitDraft {
  return {
    ...draft,
    days: draft.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((ex) => ({ ...ex })),
    })),
  };
}

function sumMuscleSetsOnDay(
  day: ParsedTrainingDay,
  muscle: CanonicalMuscleGroup
): number {
  return day.exercises.reduce((sum, ex) => {
    if (ex.muscleGroup !== muscle) return sum;
    return sum + (ex.sets !== null && ex.sets > 0 ? ex.sets : 0);
  }, 0);
}

function sumWeeklyMuscleSets(
  days: readonly ParsedTrainingDay[],
  muscle: CanonicalMuscleGroup,
  weekMultiplier: number
): number {
  return (
    days.reduce((sum, day) => sum + sumMuscleSetsOnDay(day, muscle), 0) *
    weekMultiplier
  );
}

function trimMuscleSetsFromDay(
  day: ParsedTrainingDay,
  muscle: CanonicalMuscleGroup,
  setsToRemove: number
): number {
  let remaining = setsToRemove;
  for (let i = day.exercises.length - 1; i >= 0 && remaining > 0; i--) {
    const ex = day.exercises[i];
    if (ex.muscleGroup !== muscle || ex.sets === null || ex.sets <= 0) {
      continue;
    }
    const cut = Math.min(ex.sets, remaining);
    ex.sets -= cut;
    remaining -= cut;
  }
  day.exercises = day.exercises.filter(
    (ex) => ex.sets === null || ex.sets > 0
  );
  return setsToRemove - remaining;
}

function pickCompatibleDayForMuscle(
  days: readonly ParsedTrainingDay[],
  muscle: CanonicalMuscleGroup,
  excludeDayIdx = -1
): number {
  const isLower =
    muscle === "Quads" ||
    muscle === "Hamstrings" ||
    muscle === "Glutes" ||
    muscle === "Calves";
  const isPush = muscle === "Chest" || muscle === "Shoulders" || muscle === "Triceps";
  const isPull = muscle === "Back" || muscle === "Biceps";

  const scored = days
    .map((day, idx) => {
      if (idx === excludeDayIdx) return null;
      const label = day.dayLabel.toLowerCase();
      let affinity = 0;
      if (isLower) {
        if (/\b(lower|legs?|quads?|hams?|glutes?|full)\b/.test(label)) affinity += 10;
        if (/\b(upper|push|pull|chest|back|arms?)\b/.test(label)) affinity -= 5;
      } else if (isPush) {
        if (/\b(push|upper|chest|shoulders?|full)\b/.test(label)) affinity += 10;
        if (/\b(lower|legs?|pull)\b/.test(label)) affinity -= 5;
      } else if (isPull) {
        if (/\b(pull|upper|back|arms?|full)\b/.test(label)) affinity += 10;
        if (/\b(lower|legs?|push)\b/.test(label)) affinity -= 5;
      }
      // Prefer days with fewer total exercises
      const score = affinity * 100 - day.exercises.length;
      return { idx, score };
    })
    .filter((x): x is { idx: number; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.idx ?? -1;
}

/**
 * Pure, deterministic v2 split generator:
 * 1. Caps single-session muscle volume > 8 sets down to 8.
 * 2. Redistributes trimmed sets only if another day has < 4 sets for that
 *    muscle and weekly volume stays <= 16.
 * 3. Caps any muscle exceeding 20 weekly direct sets down to 20.
 * 4. Adds concrete exercises (2-3 sets @ 1-2 RIR) for missingMajorMuscles
 *    when days.length >= 2.
 */
export function generateDeterministicV2Split(
  draft: ParsedSplitDraft,
  analytics: VolumeAnalyticsResult
): V2GenerationResult {
  const v2Draft = cloneDraft(draft);
  const adjustments: V2Adjustment[] = [];
  const weekMultiplier =
    v2Draft.days.length === 1 &&
    v2Draft.weeklyFrequency !== null &&
    v2Draft.weeklyFrequency > 1
      ? v2Draft.weeklyFrequency
      : 1;

  const trimmedPoolByMuscle = new Map<CanonicalMuscleGroup, number>();

  // 1. Cap single-session muscle sets > 8 down to 8
  for (let dayIdx = 0; dayIdx < v2Draft.days.length; dayIdx++) {
    const day = v2Draft.days[dayIdx];
    const musclesOnDay = Array.from(
      new Set(
        day.exercises
          .map((ex) => ex.muscleGroup)
          .filter(
            (m) => m !== "Full Body" && m !== "Other / Unclassified"
          )
      )
    );

    for (const muscle of musclesOnDay) {
      const daySets = sumMuscleSetsOnDay(day, muscle);
      if (daySets > SESSION_WARNING_SET_LIMIT) {
        const excess = daySets - SESSION_WARNING_SET_LIMIT;
        const removed = trimMuscleSetsFromDay(day, muscle, excess);
        if (removed > 0) {
          trimmedPoolByMuscle.set(
            muscle,
            (trimmedPoolByMuscle.get(muscle) ?? 0) + removed
          );
          adjustments.push({
            kind: "cap-session",
            muscleGroup: muscle,
            dayLabel: day.dayLabel,
            message: `Capped ${muscle} on ${day.dayLabel} from ${daySets} to ${daySets - removed} direct sets (<= ${SESSION_WARNING_SET_LIMIT}/session).`,
          });
        }
      }
    }
  }

  // 2. Redistribute trimmed sets to another day (< 4 sets, weekly <= 16)
  if (v2Draft.days.length >= 2) {
    for (const [muscle, trimmedSets] of trimmedPoolByMuscle.entries()) {
      let remainingToPlace = trimmedSets;
      if (remainingToPlace <= 0) continue;

      const currentWeekly = sumWeeklyMuscleSets(
        v2Draft.days,
        muscle,
        weekMultiplier
      );
      if (currentWeekly >= REDISTRIBUTION_WEEKLY_CAP) continue;

      const maxWeeklyHeadroom = REDISTRIBUTION_WEEKLY_CAP - currentWeekly;
      remainingToPlace = Math.min(remainingToPlace, maxWeeklyHeadroom);

      // Prefer days that already train this muscle with 1..3 sets
      for (const targetDay of v2Draft.days) {
        if (remainingToPlace <= 0) break;
        const existingDaySets = sumMuscleSetsOnDay(targetDay, muscle);
        if (existingDaySets > 0 && existingDaySets < REDISTRIBUTION_DAY_CAP) {
          const roomOnDay = REDISTRIBUTION_DAY_CAP - existingDaySets;
          const add = Math.min(remainingToPlace, roomOnDay);
          if (add > 0) {
            const firstMatch = targetDay.exercises.find(
              (ex) => ex.muscleGroup === muscle
            );
            if (firstMatch) {
              firstMatch.sets = (firstMatch.sets ?? 0) + add;
              remainingToPlace -= add;
              adjustments.push({
                kind: "redistribute",
                muscleGroup: muscle,
                dayLabel: targetDay.dayLabel,
                message: `Redistributed ${add} ${muscle} ${add === 1 ? "set" : "sets"} to ${targetDay.dayLabel} (now ${existingDaySets + add} sets).`,
              });
            }
          }
        }
      }
    }
  }

  // 3. Cap weekly sets > 20 down to 20
  const trackedMuscles = Array.from(
    new Set(
      v2Draft.days.flatMap((d) =>
        d.exercises
          .map((ex) => ex.muscleGroup)
          .filter((m) => m !== "Full Body" && m !== "Other / Unclassified")
      )
    )
  );

  for (const muscle of trackedMuscles) {
    let weeklySets = sumWeeklyMuscleSets(v2Draft.days, muscle, weekMultiplier);
    if (weeklySets <= WEEKLY_EXCESSIVE_SET_LIMIT) continue;

    // Trim from days with the highest sets for that muscle first
    const dayIndices = v2Draft.days
      .map((day, idx) => ({ idx, sets: sumMuscleSetsOnDay(day, muscle) }))
      .filter((d) => d.sets > 0)
      .sort((a, b) => b.sets - a.sets);

    let totalRemovedWeekly = 0;
    for (const { idx } of dayIndices) {
      if (weeklySets <= WEEKLY_EXCESSIVE_SET_LIMIT) break;
      const day = v2Draft.days[idx];
      const daySets = sumMuscleSetsOnDay(day, muscle);
      const neededWeeklyCut = weeklySets - WEEKLY_EXCESSIVE_SET_LIMIT;
      const setsToCutFromDay = Math.min(
        daySets,
        Math.ceil(neededWeeklyCut / weekMultiplier)
      );
      const removed = trimMuscleSetsFromDay(day, muscle, setsToCutFromDay);
      if (removed > 0) {
        weeklySets -= removed * weekMultiplier;
        totalRemovedWeekly += removed * weekMultiplier;
      }
    }

    if (totalRemovedWeekly > 0) {
      adjustments.push({
        kind: "cap-weekly",
        muscleGroup: muscle,
        dayLabel: null,
        message: `Capped weekly ${muscle} volume to ${weeklySets} direct sets (<= ${WEEKLY_EXCESSIVE_SET_LIMIT}/week).`,
      });
    }
  }

  // 4. Add concrete exercises (2-3 sets @ 1-2 RIR) for missing major muscles when days.length >= 2
  if (v2Draft.days.length >= 2 && analytics.missingMajorMuscles.length > 0) {
    for (const missingMuscle of analytics.missingMajorMuscles) {
      // Check in case a prior step already populated it
      if (sumWeeklyMuscleSets(v2Draft.days, missingMuscle, weekMultiplier) > 0) {
        continue;
      }
      const template = DEFAULT_MISSING_EXERCISE_BY_MUSCLE[missingMuscle];
      if (!template) continue;

      const targetDayIdx = pickCompatibleDayForMuscle(
        v2Draft.days,
        missingMuscle
      );
      if (targetDayIdx < 0) continue;

      const targetDay = v2Draft.days[targetDayIdx];
      const newEntry: ParsedExerciseEntry = {
        id: `${targetDay.id}-v2-${missingMuscle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        exerciseName: template.exerciseName,
        muscleGroup: missingMuscle,
        muscleUncertain: false,
        sets: template.sets,
        reps: template.reps,
        rirRpe: template.rirRpe,
      };
      targetDay.exercises.push(newEntry);

      adjustments.push({
        kind: "add-missing-muscle",
        muscleGroup: missingMuscle,
        dayLabel: targetDay.dayLabel,
        message: `Added ${template.exerciseName} (${template.sets}x${template.reps} @ ${template.rirRpe}) on ${targetDay.dayLabel} to cover missing ${missingMuscle}.`,
      });
    }
  }

  return { v2Draft, adjustments };
}
