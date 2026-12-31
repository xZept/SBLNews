import type { CanonicalMuscleGroup } from "./muscle-map";
import type {
  ParsedExerciseEntry,
  ParsedSplitDraft,
  ParsedTrainingDay,
} from "./pre-parser";

export const MAX_CANONICAL_SUMMARY_CHARS = 1400;

export interface CanonicalSplitSummary {
  summaryText: string;
  characterCount: number;
  wasCompacted: boolean;
  compactionNotice: string | null;
}

function normalizeInline(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatFrequencyHeader(weeklyFrequency: number | null): string {
  if (
    weeklyFrequency !== null &&
    Number.isInteger(weeklyFrequency) &&
    weeklyFrequency >= 1 &&
    weeklyFrequency <= 7
  ) {
    return `Weekly Frequency: ${weeklyFrequency} days/week`;
  }
  return "Weekly Frequency: unspecified";
}

function formatExerciseFields(ex: ParsedExerciseEntry): {
  name: string;
  setsPart: string;
  repsPart: string;
  rirPart: string;
} {
  const name = normalizeInline(ex.exerciseName) || "Unnamed Exercise";
  const setsPart =
    ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1
      ? String(ex.sets)
      : "?";
  const repsPart = normalizeInline(ex.reps) || "?";
  const rirPart = normalizeInline(ex.rirRpe) || "unspecified";
  return { name, setsPart, repsPart, rirPart };
}

function serializeFull(draft: ParsedSplitDraft): string {
  const lines: string[] = [formatFrequencyHeader(draft.weeklyFrequency)];

  for (const day of draft.days) {
    const label = normalizeInline(day.dayLabel) || "Workout Day";
    lines.push(`Day: ${label}`);
    for (const ex of day.exercises) {
      const { name, setsPart, repsPart, rirPart } = formatExerciseFields(ex);
      lines.push(
        `- ${name} [${ex.muscleGroup}]: ${setsPart}x${repsPart} | RIR/RPE: ${rirPart}`
      );
    }
  }

  return lines.join("\n");
}

function serializeCompactLines(draft: ParsedSplitDraft): string {
  const lines: string[] = [formatFrequencyHeader(draft.weeklyFrequency)];

  for (const day of draft.days) {
    const label = normalizeInline(day.dayLabel) || "Day";
    lines.push(`D: ${label}`);
    for (const ex of day.exercises) {
      const { name, setsPart, repsPart, rirPart } = formatExerciseFields(ex);
      lines.push(
        `${name} [${ex.muscleGroup}] ${setsPart}x${repsPart}|RIR/RPE: ${rirPart}`
      );
    }
  }

  return lines.join("\n");
}

function summarizeGroupReps(entries: ParsedExerciseEntry[]): string {
  const repsValues: string[] = [];
  for (const entry of entries) {
    const normalized = normalizeInline(entry.reps) || "?";
    if (!repsValues.includes(normalized)) {
      repsValues.push(normalized);
    }
  }
  return repsValues.join(",");
}

function summarizeGroupRir(entries: ParsedExerciseEntry[]): string {
  const rirValues: string[] = [];
  let hasUnspecified = false;

  for (const entry of entries) {
    const normalized = normalizeInline(entry.rirRpe);
    if (!normalized) {
      hasUnspecified = true;
    } else if (!rirValues.includes(normalized)) {
      rirValues.push(normalized);
    }
  }

  if (rirValues.length === 0) {
    return "unspecified";
  }
  if (hasUnspecified) {
    return `${rirValues.join("/")}, unspecified`;
  }
  return rirValues.join("/");
}

function aggregateDayByMuscle(day: ParsedTrainingDay): string {
  const groups = new Map<CanonicalMuscleGroup, ParsedExerciseEntry[]>();
  for (const ex of day.exercises) {
    const existing = groups.get(ex.muscleGroup);
    if (existing) {
      existing.push(ex);
    } else {
      groups.set(ex.muscleGroup, [ex]);
    }
  }

  const parts: string[] = [];
  for (const [muscle, entries] of groups.entries()) {
    const hasMissingSets = entries.some(
      (ex) => ex.sets === null || !Number.isInteger(ex.sets) || ex.sets < 1
    );
    const totalSets = entries.reduce(
      (sum, ex) =>
        ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1
          ? sum + ex.sets
          : sum,
      0
    );
    const setsLabel =
      totalSets === 0
        ? "?"
        : hasMissingSets
          ? `${totalSets}+`
          : String(totalSets);
    const repsLabel = summarizeGroupReps(entries);
    const rirLabel = summarizeGroupRir(entries);
    parts.push(
      `${muscle}: ${setsLabel} sets x${repsLabel} (${entries.length} ex) | RIR/RPE: ${rirLabel}`
    );
  }

  const label = normalizeInline(day.dayLabel) || "Day";
  return `D: ${label}\n${parts.join("; ")}`;
}

function serializeAggregated(draft: ParsedSplitDraft): string {
  const lines: string[] = [formatFrequencyHeader(draft.weeklyFrequency)];
  for (const day of draft.days) {
    lines.push(aggregateDayByMuscle(day));
  }
  return lines.join("\n");
}

function buildHardSliced(text: string): string {
  if (text.length <= MAX_CANONICAL_SUMMARY_CHARS) {
    return text;
  }
  const suffix = "...";
  const maxContentLen = MAX_CANONICAL_SUMMARY_CHARS - suffix.length;
  return `${text.slice(0, maxContentLen).trimEnd()}${suffix}`;
}

export function serializeCanonicalSplit(
  draft: ParsedSplitDraft
): CanonicalSplitSummary {
  const full = serializeFull(draft);
  if (full.length <= MAX_CANONICAL_SUMMARY_CHARS) {
    return {
      summaryText: full,
      characterCount: full.length,
      wasCompacted: false,
      compactionNotice: null,
    };
  }

  const compact = serializeCompactLines(draft);
  if (compact.length <= MAX_CANONICAL_SUMMARY_CHARS) {
    return {
      summaryText: compact,
      characterCount: compact.length,
      wasCompacted: true,
      compactionNotice: `Long split compacted into a tighter format to stay within ${MAX_CANONICAL_SUMMARY_CHARS.toLocaleString()} characters while keeping all exercises, sets, reps, and RIR/RPE.`,
    };
  }

  const aggregated = serializeAggregated(draft);
  if (aggregated.length <= MAX_CANONICAL_SUMMARY_CHARS) {
    return {
      summaryText: aggregated,
      characterCount: aggregated.length,
      wasCompacted: true,
      compactionNotice: `Long split summarized by muscle group per day to stay within ${MAX_CANONICAL_SUMMARY_CHARS.toLocaleString()} characters while preserving weekly frequency, sets, rep ranges, and RIR/RPE status.`,
    };
  }

  const sliced = buildHardSliced(aggregated);
  return {
    summaryText: sliced,
    characterCount: sliced.length,
    wasCompacted: true,
    compactionNotice: `Very long split summarized by muscle group per day and trimmed to ${MAX_CANONICAL_SUMMARY_CHARS.toLocaleString()} characters to fit the checkup limit.`,
  };
}
