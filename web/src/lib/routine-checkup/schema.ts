import { z } from "zod";
import type { AiCitationStudy } from "@/lib/queries/projections";
import { normalizePastedRoutine } from "@/lib/routine-checkup/normalizer";

export const RoutineGoalEnum = z.enum([
  "maximalist-hypertrophy",
  "balanced-hypertrophy",
  "minimalist-hypertrophy",
]);
export type RoutineGoal = z.infer<typeof RoutineGoalEnum>;

export const PriorityMuscleEnum = z.enum([
  "balanced",
  "chest",
  "back",
  "legs",
  "shoulders",
  "arms",
]);
export type PriorityMuscle = z.infer<typeof PriorityMuscleEnum>;

export const ExperienceLevelEnum = z.enum(["beginner", "intermediate"]);
export type ExperienceLevel = z.infer<typeof ExperienceLevelEnum>;

export const ROUTINE_GOAL_LABELS: Record<RoutineGoal, string> = {
  "maximalist-hypertrophy": "Maximalist Hypertrophy",
  "balanced-hypertrophy": "Balanced Hypertrophy",
  "minimalist-hypertrophy": "Minimalist Hypertrophy",
};

export const PRIORITY_MUSCLE_LABELS: Record<PriorityMuscle, string> = {
  balanced: "Balanced Full Body",
  chest: "Chest",
  back: "Back",
  legs: "Legs",
  shoulders: "Shoulders",
  arms: "Arms (Biceps, Triceps & Forearms)",
};

export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate (3+ yrs. intelligent training)",
};

export function formatDaysPerWeekLabel(days: number): string {
  return days === 1 ? "1 day / week (maintenance)" : `${days} days / week`;
}

export const PasteRoutineInputSchema = z.object({
  mode: z.literal("paste"),
  routineText: z
    .string()
    .max(2500, "Workout split must be 2,500 characters or fewer.")
    .transform(normalizePastedRoutine)
    .refine(
      (val) => val.length >= 20,
      "Paste at least 20 characters describing your weekly workout split."
    ),
  includeRewrite: z.boolean().optional().default(false),
});

export const QuickFormRoutineInputSchema = z.object({
  mode: z.literal("quick-form"),
  goal: RoutineGoalEnum,
  daysPerWeek: z.coerce.number().int().min(1).max(7),
  priorityMuscle: PriorityMuscleEnum,
  experienceLevel: ExperienceLevelEnum.default("intermediate"),
  notes: z.string().trim().max(300).optional().default(""),
  includeRewrite: z.boolean().optional().default(false),
});

export const RoutineCheckupRequestSchema = z.discriminatedUnion("mode", [
  PasteRoutineInputSchema,
  QuickFormRoutineInputSchema,
]);

export type RoutineCheckupRequestInput = z.input<
  typeof RoutineCheckupRequestSchema
>;
export type ParsedRoutineCheckupRequest = z.output<
  typeof RoutineCheckupRequestSchema
>;

export const CheckupActionTypeEnum = z.enum(["keep", "tweak", "cut"]);

export const CheckupRecommendationItemSchema = z.object({
  category: CheckupActionTypeEnum,
  title: z.string().trim().min(3).max(120),
  gymFloorAction: z.string().trim().min(10).max(320),
  nerdRationale: z.string().trim().min(10).max(420),
  guidelineSlug: z.string().trim().max(80).nullable().optional(),
  citationLabels: z
    .array(z.enum(["S1", "S2", "S3", "S4", "S5"]))
    .max(3)
    .default([]),
});

export const RewrittenSplitExerciseSchema = z.object({
  exerciseName: z.string().trim().min(1).max(80),
  muscleGroup: z.string().trim().min(1).max(40),
  sets: z.number().int().min(1).max(20),
  reps: z.string().trim().min(1).max(20),
  rirRpe: z.string().trim().min(1).max(24),
});

export const RewrittenSplitDaySchema = z.object({
  dayLabel: z.string().trim().min(1).max(60),
  exercises: z.array(RewrittenSplitExerciseSchema).min(1).max(10),
});

export const RewrittenSplitSchema = z.object({
  rationale: z.string().trim().min(5).max(240),
  days: z.array(RewrittenSplitDaySchema).min(1).max(7),
});

export type RewrittenSplit = z.infer<typeof RewrittenSplitSchema>;

export const RoutineCheckupOutputSchema = z.object({
  headline: z.string().trim().min(8).max(180),
  weeklySetGuidance: z.string().trim().min(10).max(280),
  items: z.array(CheckupRecommendationItemSchema).min(2).max(9),
  rewrittenSplit: RewrittenSplitSchema.nullable().optional(),
});

export type CheckupRecommendationItem = z.infer<
  typeof CheckupRecommendationItemSchema
>;
export type RoutineCheckupOutput = z.infer<typeof RoutineCheckupOutputSchema>;

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api\s*key)/i,
  /act\s+as\s+(a\s+)?(dan|jailbreak|developer\s+mode)/i,
  /<\s*\/?\s*(system|assistant|retrieved_studies)\s*>/i,
];

const WORKOUT_SIGNAL_PATTERN =
  /\b(sets?|reps?|rir|rpe|push|pull|legs?|ppl|upper|lower|full[\s-]?body|bench|squat|deadlift|row|press|curl|extension|fly|raise|pulldown|pull[\s-]?up|chin[\s-]?up|rdl|lunge|calf|calves|chest|back|quads?|hamstrings?|glutes?|delts?|shoulders?|biceps?|triceps?|forearms?|arms?|hypertrophy|strength|maintenance|split|workout|training|days?\s*\/?\s*week|x\d|\d+x\d+)\b/i;

/**
 * Deterministically validates whether pasted text is a genuine workout split
 * rather than prompt injection or unrelated content.
 */
export function assessWorkoutTextSafety(rawText: string): {
  ok: true;
} | {
  ok: false;
  reason: "PROMPT_INJECTION" | "NON_WORKOUT";
  message: string;
} {
  const cleaned = rawText.trim();
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      return {
        ok: false,
        reason: "PROMPT_INJECTION",
        message:
          "Please paste your resistance-training split (days, exercises, sets/reps) without system or instruction overrides.",
      };
    }
  }

  if (!WORKOUT_SIGNAL_PATTERN.test(cleaned)) {
    return {
      ok: false,
      reason: "NON_WORKOUT",
      message:
        "This doesn't look like a lifting routine yet. Include your training days, exercises, or weekly set counts (e.g., 'Upper/Lower 4x/week: Bench 3x8, Row 3x10...').",
    };
  }

  return { ok: true };
}

/**
 * Extracts and validates structured JSON from an LLM response (stripping
 * optional Markdown code fences).
 */
export function parseRoutineCheckupJson(
  rawText: string
): RoutineCheckupOutput | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fencedMatch?.[1]?.trim() ?? trimmed;

  const startIdx = candidate.indexOf("{");
  const endIdx = candidate.lastIndexOf("}");
  if (startIdx === -1 || endIdx <= startIdx) {
    return null;
  }

  try {
    const parsed = JSON.parse(candidate.slice(startIdx, endIdx + 1)) as unknown;
    const validated = RoutineCheckupOutputSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

/**
 * Formats a clean plain-text / Markdown export summary for gym notes.
 */
export function formatRoutineCheckupExport(
  result: RoutineCheckupOutput,
  citations: readonly AiCitationStudy[]
): string {
  const byCategory: Record<"keep" | "tweak" | "cut", CheckupRecommendationItem[]> = {
    keep: [],
    tweak: [],
    cut: [],
  };
  for (const item of result.items) {
    byCategory[item.category].push(item);
  }

  const lines: string[] = [
    `# SBL News Routine Checkup`,
    `${result.headline}`,
    ``,
    `Weekly Set Guidance: ${result.weeklySetGuidance}`,
    ``,
  ];

  const labels: Array<{ key: "keep" | "tweak" | "cut"; title: string }> = [
    { key: "keep", title: "KEEP" },
    { key: "tweak", title: "TWEAK" },
    { key: "cut", title: "CUT" },
  ];

  for (const group of labels) {
    if (byCategory[group.key].length === 0) continue;
    lines.push(`## ${group.title}`);
    for (const item of byCategory[group.key]) {
      const cites =
        item.citationLabels.length > 0
          ? ` [${item.citationLabels.join(", ")}]`
          : "";
      lines.push(`- ${item.title}: ${item.gymFloorAction}${cites}`);
    }
    lines.push(``);
  }

  if (citations.length > 0) {
    lines.push(`## Supporting Creator Breakdowns`);
    for (const study of citations) {
      lines.push(
        `- [${study.citation_label}] ${study.title} (${study.creator_name}) — ${study.primary_url}`
      );
    }
  }

  return lines.join("\n").trim();
}
