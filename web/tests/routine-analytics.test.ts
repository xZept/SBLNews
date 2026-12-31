import { describe, expect, it } from "vitest";
import type { ParsedSplitDraft } from "../src/lib/routine-checkup/pre-parser";
import { generateDeterministicV2Split } from "../src/lib/routine-checkup/v2-generator";
import { computeVolumeAnalytics } from "../src/lib/routine-checkup/volume-analytics";

function makeDraft(overrides: Partial<ParsedSplitDraft> = {}): ParsedSplitDraft {
  return {
    detectedFormat: "freeform",
    weeklyFrequency: 4,
    days: [
      {
        id: "day-0",
        dayLabel: "Upper A",
        exercises: [
          {
            id: "d0-e0",
            exerciseName: "Barbell Bench Press",
            muscleGroup: "Chest",
            muscleUncertain: false,
            sets: 4,
            reps: "8",
            rirRpe: "2 RIR",
          },
          {
            id: "d0-e1",
            exerciseName: "Barbell Row",
            muscleGroup: "Back",
            muscleUncertain: false,
            sets: 4,
            reps: "10",
            rirRpe: "2 RIR",
          },
        ],
      },
    ],
    strippedBoilerplateCount: 0,
    ...overrides,
  };
}

describe("computeVolumeAnalytics (direct-sets-only)", () => {
  it("counts 100% direct sets only with zero synergist attribution and isolates Full Body / Unclassified", () => {
    const draft = makeDraft({
      weeklyFrequency: 2,
      days: [
        {
          id: "day-0",
          dayLabel: "Day 1",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Barbell Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 4,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "Deadlift",
              muscleGroup: "Full Body",
              muscleUncertain: false,
              sets: 3,
              reps: "5",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e2",
              exerciseName: "Unicorn Press",
              muscleGroup: "Other / Unclassified",
              muscleUncertain: true,
              sets: 2,
              reps: "12",
              rirRpe: "",
            },
          ],
        },
        {
          id: "day-1",
          dayLabel: "Day 2",
          exercises: [
            {
              id: "d1-e0",
              exerciseName: "Barbell Row",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 4,
              reps: "10",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
    });

    const analytics = computeVolumeAnalytics(draft, "intermediate");
    const byMuscle = new Map(
      analytics.muscleBreakdown.map((m) => [m.muscleGroup, m])
    );

    expect(byMuscle.get("Chest")?.weeklyDirectSets).toBe(4);
    expect(byMuscle.get("Back")?.weeklyDirectSets).toBe(4);
    // Zero indirect sets from Bench Press or Barbell Row or Deadlift
    expect(byMuscle.get("Triceps")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Shoulders")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Biceps")?.weeklyDirectSets).toBe(0);
    expect(byMuscle.get("Hamstrings")?.weeklyDirectSets).toBe(0);

    expect(analytics.totalWeeklyDirectSets).toBe(8);
    expect(analytics.unmappedOrFullBodySets).toBe(5);
    expect(analytics.unspecifiedRirExerciseCount).toBe(1);
  });

  it("scales 1-day templates by weeklyFrequency while keeping maxSetsInSingleSession per session", () => {
    const oneDayFullBody = makeDraft({
      weeklyFrequency: 3,
      days: [
        {
          id: "day-0",
          dayLabel: "Full Body",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Back Squat",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 4,
              reps: "6-8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "Romanian Deadlift",
              muscleGroup: "Hamstrings",
              muscleUncertain: false,
              sets: 3,
              reps: "8-10",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
    });

    const analytics = computeVolumeAnalytics(oneDayFullBody, "intermediate");
    const quads = analytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Quads"
    )!;
    const hams = analytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Hamstrings"
    )!;

    expect(quads.weeklyDirectSets).toBe(12);
    expect(quads.sessionsPerWeek).toBe(3);
    expect(quads.maxSetsInSingleSession).toBe(4);
    expect(quads.status).toBe("optimal");

    expect(hams.weeklyDirectSets).toBe(9);
    expect(hams.sessionsPerWeek).toBe(3);
    expect(hams.status).toBe("low");
  });

  it("flags >8 session warning, >=11 session junk-risk, and >20 weekly excessive volume", () => {
    const heavySplit = makeDraft({
      weeklyFrequency: 3,
      days: [
        {
          id: "day-0",
          dayLabel: "Push A",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 5,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "Incline DB Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 4,
              reps: "10",
              rirRpe: "2 RIR",
            },
          ],
        },
        {
          id: "day-1",
          dayLabel: "Leg Blast",
          exercises: [
            {
              id: "d1-e0",
              exerciseName: "Back Squat",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 6,
              reps: "6",
              rirRpe: "2 RIR",
            },
            {
              id: "d1-e1",
              exerciseName: "Leg Press",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 5,
              reps: "12",
              rirRpe: "1 RIR",
            },
          ],
        },
        {
          id: "day-2",
          dayLabel: "Pull A",
          exercises: [
            {
              id: "d2-e0",
              exerciseName: "Lat Pulldown",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 8,
              reps: "10",
              rirRpe: "2 RIR",
            },
            {
              id: "d2-e1",
              exerciseName: "Chest-Supported Row",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 7,
              reps: "10",
              rirRpe: "2 RIR",
            },
            {
              id: "d2-e2",
              exerciseName: "Seated Cable Row",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 7,
              reps: "12",
              rirRpe: "1 RIR",
            },
          ],
        },
      ],
    });

    const analytics = computeVolumeAnalytics(heavySplit, "intermediate");
    const byMuscle = new Map(
      analytics.muscleBreakdown.map((m) => [m.muscleGroup, m])
    );

    expect(byMuscle.get("Chest")?.maxSetsInSingleSession).toBe(9);
    expect(byMuscle.get("Chest")?.status).toBe("high");
    expect(byMuscle.get("Chest")?.junkSessionDayLabels).toEqual(["Push A"]);

    expect(byMuscle.get("Quads")?.maxSetsInSingleSession).toBe(11);
    expect(byMuscle.get("Quads")?.status).toBe("junk-risk");
    expect(byMuscle.get("Quads")?.junkSessionDayLabels).toEqual(["Leg Blast"]);

    expect(byMuscle.get("Back")?.weeklyDirectSets).toBe(22);
    expect(byMuscle.get("Back")?.status).toBe("junk-risk");

    expect(
      analytics.junkVolumeFlags.some(
        (f) => f.scope === "weekly" && f.muscleGroup === "Back" && f.sets === 22
      )
    ).toBe(true);
  });

  it("computes antagonist ratios including horizontal push:pull and reports missing muscles", () => {
    const split = makeDraft({
      weeklyFrequency: 2,
      days: [
        {
          id: "day-0",
          dayLabel: "Upper",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Barbell Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 6,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "Lat Pulldown",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 6,
              reps: "10",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e2",
              exerciseName: "Overhead Press",
              muscleGroup: "Shoulders",
              muscleUncertain: false,
              sets: 3,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e3",
              exerciseName: "Barbell Curl",
              muscleGroup: "Biceps",
              muscleUncertain: false,
              sets: 4,
              reps: "10",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e4",
              exerciseName: "Tricep Pushdown",
              muscleGroup: "Triceps",
              muscleUncertain: false,
              sets: 4,
              reps: "12",
              rirRpe: "2 RIR",
            },
          ],
        },
        {
          id: "day-1",
          dayLabel: "Lower",
          exercises: [
            {
              id: "d1-e0",
              exerciseName: "Back Squat",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 6,
              reps: "6",
              rirRpe: "2 RIR",
            },
            {
              id: "d1-e1",
              exerciseName: "Leg Curl",
              muscleGroup: "Hamstrings",
              muscleUncertain: false,
              sets: 4,
              reps: "10",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
    });

    const analytics = computeVolumeAnalytics(split, "beginner");
    const byId = new Map(analytics.antagonistRatios.map((r) => [r.id, r]));

    // Push (6 + 3 = 9) : Pull (6) = 1.5 -> balanced
    expect(byId.get("push-pull")?.ratio).toBe(1.5);
    expect(byId.get("push-pull")?.status).toBe("balanced");

    // Horizontal Push (Bench 6) : Horizontal Pull (0 because Lat Pulldown is vertical) -> one-sided
    expect(byId.get("horizontal-push-pull")?.leftSets).toBe(6);
    expect(byId.get("horizontal-push-pull")?.rightSets).toBe(0);
    expect(byId.get("horizontal-push-pull")?.status).toBe("one-sided");

    // Quads (6) : Hamstrings (4) = 1.5 -> balanced (0.80-1.80)
    expect(byId.get("quad-hamstring")?.ratio).toBe(1.5);
    expect(byId.get("quad-hamstring")?.status).toBe("balanced");

    // Biceps (4) : Triceps (4) = 1.0 -> balanced
    expect(byId.get("bicep-tricep")?.ratio).toBe(1);
    expect(byId.get("bicep-tricep")?.status).toBe("balanced");

    expect(analytics.missingMajorMuscles).toEqual(["Glutes"]);
    expect(analytics.missingAccessoryMuscles).toEqual([
      "Forearms",
      "Calves",
      "Core / Abs",
    ]);
  });
});

describe("generateDeterministicV2Split", () => {
  it("caps >8 session sets, redistributes to <4-set days when weekly <=16, caps >20 weekly, and adds missing major muscles", () => {
    const draft = makeDraft({
      weeklyFrequency: 4,
      days: [
        {
          id: "day-0",
          dayLabel: "Upper A",
          exercises: [
            {
              id: "d0-e0",
              exerciseName: "Bench Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 6,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d0-e1",
              exerciseName: "Incline Fly",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 4,
              reps: "12",
              rirRpe: "1 RIR",
            },
            {
              id: "d0-e2",
              exerciseName: "Lat Pulldown",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 8,
              reps: "10",
              rirRpe: "2 RIR",
            },
          ],
        },
        {
          id: "day-1",
          dayLabel: "Upper B",
          exercises: [
            {
              id: "d1-e0",
              exerciseName: "Dumbbell Chest Press",
              muscleGroup: "Chest",
              muscleUncertain: false,
              sets: 2,
              reps: "10",
              rirRpe: "2 RIR",
            },
            {
              id: "d1-e1",
              exerciseName: "Barbell Row",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 8,
              reps: "8",
              rirRpe: "2 RIR",
            },
            {
              id: "d1-e2",
              exerciseName: "Seated Cable Row",
              muscleGroup: "Back",
              muscleUncertain: false,
              sets: 7,
              reps: "12",
              rirRpe: "2 RIR",
            },
          ],
        },
        {
          id: "day-2",
          dayLabel: "Lower A",
          exercises: [
            {
              id: "d2-e0",
              exerciseName: "Back Squat",
              muscleGroup: "Quads",
              muscleUncertain: false,
              sets: 4,
              reps: "6",
              rirRpe: "2 RIR",
            },
          ],
        },
      ],
    });

    const beforeAnalytics = computeVolumeAnalytics(draft, "intermediate");
    const { v2Draft, adjustments } = generateDeterministicV2Split(
      draft,
      beforeAnalytics
    );
    const afterAnalytics = computeVolumeAnalytics(v2Draft, "intermediate");

    // Original draft must remain unmutated
    expect(draft.days[0].exercises[1].sets).toBe(4);

    // Chest: Upper A capped 10->8, 2 trimmed sets redistributed to Upper B (2->4, weekly=12<=16)
    const chestAfter = afterAnalytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Chest"
    )!;
    expect(chestAfter.maxSetsInSingleSession).toBeLessThanOrEqual(8);
    expect(chestAfter.weeklyDirectSets).toBe(12);
    expect(
      adjustments.some((a) => a.kind === "redistribute" && a.muscleGroup === "Chest")
    ).toBe(true);

    // Back: Upper B had 15 -> capped to 8; weekly was 23 -> capped <= 20
    const backAfter = afterAnalytics.muscleBreakdown.find(
      (m) => m.muscleGroup === "Back"
    )!;
    expect(backAfter.maxSetsInSingleSession).toBeLessThanOrEqual(8);
    expect(backAfter.weeklyDirectSets).toBeLessThanOrEqual(20);

    // Missing major muscles (Hamstrings, Glutes, Shoulders, Biceps, Triceps) added with 2-3 sets @ 1-2 RIR
    expect(afterAnalytics.missingMajorMuscles).toEqual([]);
    expect(
      adjustments.some(
        (a) =>
          a.kind === "add-missing-muscle" && a.muscleGroup === "Hamstrings"
      )
    ).toBe(true);
  });
});
