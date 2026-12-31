export const CANONICAL_MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Calves",
  "Core / Abs",
  "Full Body",
  "Other / Unclassified",
] as const;

export type CanonicalMuscleGroup = (typeof CANONICAL_MUSCLE_GROUPS)[number];

interface MuscleRule {
  muscleGroup: CanonicalMuscleGroup;
  pattern: RegExp;
}

/**
 * Ordered case-insensitive movement heuristics.
 * Specific multi-word and muscle-identifying patterns appear before broad
 * terms like "press", "curl", "row", "fly", or "raise".
 */
const MUSCLE_RULES: readonly MuscleRule[] = [
  // Forearms (before Biceps "curl")
  {
    muscleGroup: "Forearms",
    pattern:
      /\b(wrist\s+(?:curl|extension|roller)|reverse\s+(?:barbell\s+|dumbbell\s+|db\s+|ez[\s-]?bar\s+|cable\s+)?curl|forearm|farmer(?:'s)?\s+(?:walk|carry)|grip\s+trainer|plate\s+pinch)\b/i,
  },
  // Core / Abs (before "leg raise" or broad movement words)
  {
    muscleGroup: "Core / Abs",
    pattern:
      /\b(hanging\s+(?:leg|knee)\s+raise|captain'?s?\s+chair|leg\s+raise|knee\s+raise|ab\s+(?:wheel|rollout|crunch|machine)|crunch(?:es)?|plank|sit[\s-]?up|russian\s+twist|wood\s*chop(?:per)?|pallof\s+press|dead\s+bug|bird\s+dog|v[\s-]?up|hollow\s+(?:body\s+)?hold|oblique|core|abs?)\b/i,
  },
  // Calves
  {
    muscleGroup: "Calves",
    pattern: /\b(calf|calves|soleus|gastrocnemius)\b/i,
  },
  // Hamstrings (before Biceps "curl" and Full Body "deadlift")
  {
    muscleGroup: "Hamstrings",
    pattern:
      /\b(rdl|romanian\s+deadlift|stiff[\s-]?leg(?:ged)?\s+deadlift|sldl|good\s+morning|nordic(?:\s+curl)?|glute[\s-]?ham\s+raise|ghr|leg\s+curl|seated\s+hamstring|lying\s+hamstring|hamstrings?)\b/i,
  },
  // Triceps (before Glutes "kickback" and Chest "bench press" / "dip")
  {
    muscleGroup: "Triceps",
    pattern:
      /\b(triceps?|skull[\s-]?crushers?|push\s*downs?|press\s*downs?|jm\s+press|close[\s-]?grip\s+(?:bench|press)|french\s+press|overhead\s+(?:cable\s+|db\s+|dumbbell\s+)?extension|tricep\s+kickback|rope\s+extension|tricep\s+dip)\b/i,
  },
  // Glutes
  {
    muscleGroup: "Glutes",
    pattern:
      /\b(hip\s+thrust|glute\s+(?:bridge|kickback|drive|ham)|glutes?|kickback|abduct(?:ion|or)|donkey\s+kick|frog\s+pump|clamshell)\b/i,
  },
  // Quads (before broad "press" / "extension")
  {
    muscleGroup: "Quads",
    pattern:
      /\b(leg\s+press|leg\s+extension|hack\s+squat|bulgarian\s+split\s+squat|split\s+squat|front\s+squat|back\s+squat|goblet\s+squat|sissy\s+squat|pendulum\s+squat|belt\s+squat|squat|lunge|step[\s-]?up|quads?|quadriceps|adduct(?:ion|or))\b/i,
  },
  // Shoulders (before Chest "fly"/"pec"/"press" and Back "row")
  {
    muscleGroup: "Shoulders",
    pattern:
      /\b(overhead\s+press|ohp|shoulder\s+press|arnold\s+press|military\s+press|landmine\s+press|pike\s+push[\s-]?up|handstand\s+push[\s-]?up|lateral\s+raise|side\s+raise|front\s+raise|rear\s+delt|reverse\s+(?:fly|flye|pec\s+deck)|upright\s+row|shoulders?|delts?)\b/i,
  },
  // Chest (avoid matching "Incline Dumbbell Curl" etc.)
  {
    muscleGroup: "Chest",
    pattern:
      /\b((?:incline|decline|flat)\s+(?:barbell\s+|dumbbell\s+|db\s+|bb\s+|smith\s+|machine\s+|cable\s+)?(?:bench(?:\s+press)?|press|fly|flye|chest)|bench\s+press|bench|chest\s+(?:press|fly|flye|dip)|pec\s+(?:deck|fly|flye)|cable\s+crossover|crossover|push[\s-]?ups?|chest|pecs?|dips?|flye?s?)\b/i,
  },
  // Back (includes face pull & shrug per domain spec)
  {
    muscleGroup: "Back",
    pattern:
      /\b(pull[\s-]?downs?|lat\s+pull|pull[\s-]?ups?|chin[\s-]?ups?|muscle[\s-]?ups?|face\s+pulls?|shrugs?|t[\s-]?bar\s+row|cable\s+row|barbell\s+row|dumbbell\s+row|db\s+row|pendlay\s+row|chest[\s-]?supported\s+row|meadows\s+row|seal\s+row|seated\s+row|bent[\s-]?over\s+row|inverted\s+row|rows?|lats?|pullover|back\s+extension|hyperextension|rack\s+pull|upper\s+back|back|traps?)\b/i,
  },
  // Biceps
  {
    muscleGroup: "Biceps",
    pattern:
      /\b(biceps?|hammer\s+curl|preacher\s+curl|incline\s+(?:db\s+|dumbbell\s+)?curl|concentration\s+curl|spider\s+curl|ez[\s-]?bar\s+curl|bayesian\s+curl|cable\s+curl|barbell\s+curl|dumbbell\s+curl|drag\s+curl|curls?|arms?)\b/i,
  },
  // Full Body (Olympic lifts & conventional/sumo/trap-bar deadlift)
  {
    muscleGroup: "Full Body",
    pattern:
      /\b(clean\s+and\s+jerk|power\s+clean|hang\s+clean|clean|snatch|thruster|burpee|kettlebell\s+swing|kb\s+swing|turkish\s+get[\s-]?up|deadlifts?|full\s+body)\b/i,
  },
];

/**
 * Pure, deterministic heuristic mapper from an exercise name to a canonical
 * muscle group. Never guesses when unrecognized.
 */
export function inferMuscleGroup(exerciseName: string): {
  muscleGroup: CanonicalMuscleGroup;
  uncertain: boolean;
} {
  const cleaned = exerciseName.trim();
  if (!cleaned) {
    return { muscleGroup: "Other / Unclassified", uncertain: true };
  }

  for (const rule of MUSCLE_RULES) {
    if (rule.pattern.test(cleaned)) {
      return { muscleGroup: rule.muscleGroup, uncertain: false };
    }
  }

  return { muscleGroup: "Other / Unclassified", uncertain: true };
}
