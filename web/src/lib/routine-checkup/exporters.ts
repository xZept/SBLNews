import type { AiCitationStudy } from "@/lib/queries/projections";
import type { ParsedSplitDraft } from "@/lib/routine-checkup/pre-parser";
import {
  formatRoutineCheckupExport,
  type RoutineCheckupOutput,
} from "@/lib/routine-checkup/schema";
import type { VolumeAnalyticsResult } from "@/lib/routine-checkup/volume-analytics";

export const TRACKED_GG_EXPORT_NOTE =
  "Tracked.gg CSV export is omitted because Tracked.gg does not publish a documented open routine CSV import schema. Use Hevy CSV, Strong CSV, Generic CSV, or Markdown instead.";

function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  // Neutralize leading spreadsheet formula characters (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function csvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(escapeCsvCell).join(",");
}

function extractNumericRpe(rirRpe: string): string {
  const trimmed = rirRpe.trim();
  if (!trimmed) return "";

  const rpeMatch = /rpe\s*[:=]?\s*(\d+(?:\.\d+)?)/i.exec(trimmed);
  if (rpeMatch?.[1]) {
    const val = Number(rpeMatch[1]);
    if (Number.isFinite(val) && val >= 1 && val <= 10) {
      return String(val);
    }
  }

  const rirMatch = /(\d+(?:\.\d+)?)\s*rir/i.exec(trimmed);
  if (rirMatch?.[1]) {
    const rir = Number(rirMatch[1]);
    if (Number.isFinite(rir) && rir >= 0 && rir <= 6) {
      return String(10 - rir);
    }
  }

  return "";
}

function extractRepDisplay(reps: string): string {
  const trimmed = reps.trim();
  if (!trimmed) return "";
  const singleMatch = /^(\d+)$/.exec(trimmed);
  if (singleMatch?.[1]) return singleMatch[1];
  const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed);
  if (rangeMatch) return `${rangeMatch[1]}-${rangeMatch[2]}`;
  return trimmed;
}

/**
 * Exports a parsed split to Hevy-compatible CSV format (1 row per working set).
 * Returns "" when `draft` is null or contains no exercises (e.g. quick-form mode).
 */
export function exportToHevyCsv(
  draft: ParsedSplitDraft | null,
  title = "SBL Split"
): string {
  if (!draft || draft.days.length === 0) return "";
  const totalExercises = draft.days.reduce(
    (sum, d) => sum + d.exercises.length,
    0
  );
  if (totalExercises === 0) return "";

  const cleanTitle = title.trim() || "SBL Split";
  const rows: string[] = [
    csvRow([
      "title",
      "exercise_title",
      "superset_id",
      "exercise_notes",
      "set_index",
      "set_type",
      "weight_kg",
      "reps",
      "distance_km",
      "duration_seconds",
      "rpe",
    ]),
  ];

  for (const day of draft.days) {
    const workoutTitle = `${cleanTitle} - ${day.dayLabel}`;
    for (const ex of day.exercises) {
      const setCount =
        ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1
          ? ex.sets
          : 1;
      const rpe = extractNumericRpe(ex.rirRpe);
      const reps = extractRepDisplay(ex.reps);
      const notes = [ex.muscleGroup, ex.rirRpe].filter(Boolean).join(" | ");

      for (let setIdx = 0; setIdx < setCount; setIdx++) {
        rows.push(
          csvRow([
            workoutTitle,
            ex.exerciseName,
            "",
            notes,
            setIdx,
            "normal",
            "",
            reps,
            "",
            "",
            rpe,
          ])
        );
      }
    }
  }

  return rows.join("\n");
}

/**
 * Exports a parsed split to Strong-compatible CSV format (1 row per working set).
 * Returns "" when `draft` is null or contains no exercises.
 */
export function exportToStrongCsv(
  draft: ParsedSplitDraft | null,
  title = "SBL Split",
  exportDate: string = new Date().toISOString().slice(0, 10)
): string {
  if (!draft || draft.days.length === 0) return "";
  const totalExercises = draft.days.reduce(
    (sum, d) => sum + d.exercises.length,
    0
  );
  if (totalExercises === 0) return "";

  const cleanTitle = title.trim() || "SBL Split";
  const rows: string[] = [
    csvRow([
      "Date",
      "Workout Name",
      "Duration",
      "Exercise Name",
      "Set Order",
      "Weight",
      "Reps",
      "Distance",
      "Seconds",
      "Notes",
      "Workout Notes",
      "RPE",
    ]),
  ];

  for (const day of draft.days) {
    const workoutName = `${cleanTitle} - ${day.dayLabel}`;
    for (const ex of day.exercises) {
      const setCount =
        ex.sets !== null && Number.isInteger(ex.sets) && ex.sets >= 1
          ? ex.sets
          : 1;
      const rpe = extractNumericRpe(ex.rirRpe);
      const reps = extractRepDisplay(ex.reps);

      for (let setOrder = 1; setOrder <= setCount; setOrder++) {
        rows.push(
          csvRow([
            exportDate,
            workoutName,
            "",
            ex.exerciseName,
            setOrder,
            "",
            reps,
            "",
            "",
            ex.rirRpe || ex.muscleGroup,
            "",
            rpe,
          ])
        );
      }
    }
  }

  return rows.join("\n");
}

/**
 * Exports a parsed split to a clean Generic CSV format (1 row per exercise).
 * Returns "" when `draft` is null or contains no exercises.
 */
export function exportToGenericCsv(
  draft: ParsedSplitDraft | null,
  title = "SBL Split"
): string {
  if (!draft || draft.days.length === 0) return "";
  const totalExercises = draft.days.reduce(
    (sum, d) => sum + d.exercises.length,
    0
  );
  if (totalExercises === 0) return "";

  const cleanTitle = title.trim() || "SBL Split";
  const rows: string[] = [
    csvRow([
      "Split Title",
      "Day",
      "Exercise",
      "Muscle Group",
      "Sets",
      "Reps",
      "RIR/RPE",
    ]),
  ];

  for (const day of draft.days) {
    for (const ex of day.exercises) {
      rows.push(
        csvRow([
          cleanTitle,
          day.dayLabel,
          ex.exerciseName,
          ex.muscleGroup,
          ex.sets ?? "",
          ex.reps || "",
          ex.rirRpe || "unspecified",
        ])
      );
    }
  }

  return rows.join("\n");
}

export interface QuickFormExportSummary {
  goalLabel: string;
  daysPerWeekLabel: string;
  priorityMuscleLabel: string;
  experienceLevelLabel: string;
  notes?: string;
}

export interface MarkdownExportOptions {
  title?: string;
  v2Draft?: ParsedSplitDraft | null;
  quickFormSummary?: QuickFormExportSummary | null;
}

function formatSplitDaysMarkdown(draft: ParsedSplitDraft): string[] {
  const lines: string[] = [];
  if (draft.weeklyFrequency) {
    lines.push(`Weekly Frequency: ${draft.weeklyFrequency} days/week`);
    lines.push("");
  }
  for (const day of draft.days) {
    lines.push(`### ${day.dayLabel}`);
    for (const ex of day.exercises) {
      const setsStr = ex.sets !== null ? String(ex.sets) : "?";
      const repsStr = ex.reps || "?";
      const rirStr = ex.rirRpe || "RIR/RPE unspecified";
      lines.push(
        `- ${ex.exerciseName} [${ex.muscleGroup}]: ${setsStr}x${repsStr} (${rirStr})`
      );
    }
    lines.push("");
  }
  return lines;
}

/**
 * Formats a complete Markdown summary covering the parsed split (or quick-form
 * fallback when `draft` is null), deterministic volume analytics, optional v2
 * split, AI audit Keep/Tweak/Cut recommendations, and supporting citations.
 */
export function exportRoutineMarkdown(
  draft: ParsedSplitDraft | null,
  analytics: VolumeAnalyticsResult | null,
  audit: RoutineCheckupOutput | null,
  citations: readonly AiCitationStudy[] = [],
  options: MarkdownExportOptions = {}
): string {
  const lines: string[] = [];
  const heading = options.title?.trim() || "SBL News Routine Checkup";
  lines.push(`# ${heading}`, "");

  if (draft && draft.days.length > 0) {
    lines.push("## Workout Split", "");
    lines.push(...formatSplitDaysMarkdown(draft));
  } else if (options.quickFormSummary) {
    lines.push("## Quick-Form Split Profile", "");
    lines.push(`- Goal: ${options.quickFormSummary.goalLabel}`);
    lines.push(`- Frequency: ${options.quickFormSummary.daysPerWeekLabel}`);
    lines.push(
      `- Priority Muscle: ${options.quickFormSummary.priorityMuscleLabel}`
    );
    lines.push(
      `- Experience Level: ${options.quickFormSummary.experienceLevelLabel}`
    );
    if (options.quickFormSummary.notes) {
      lines.push(`- Notes: ${options.quickFormSummary.notes}`);
    }
    lines.push("");
  } else {
    lines.push(
      "_No parsed exercise list available (quick-form profile)._",
      ""
    );
  }

  if (analytics) {
    lines.push("## Weekly Direct-Sets Volume Analytics", "");
    lines.push(
      `- Total Weekly Direct Sets: ${analytics.totalWeeklyDirectSets}`
    );
    if (analytics.unmappedOrFullBodySets > 0) {
      lines.push(
        `- Full Body / Unclassified Sets (tracked separately): ${analytics.unmappedOrFullBodySets}`
      );
    }
    lines.push("");
    for (const m of analytics.muscleBreakdown) {
      if (m.weeklyDirectSets === 0 && m.status === "missing") continue;
      lines.push(
        `- ${m.muscleGroup}: ${m.weeklyDirectSets} sets/wk (${m.sessionsPerWeek}x/wk, max ${m.maxSetsInSingleSession}/session) — ${m.status.toUpperCase()}`
      );
    }
    if (analytics.missingMajorMuscles.length > 0) {
      lines.push(
        `- Missing Major Muscles: ${analytics.missingMajorMuscles.join(", ")}`
      );
    }
    lines.push("");
  }

  if (options.v2Draft && options.v2Draft.days.length > 0) {
    lines.push("## Suggested v2 Split", "");
    lines.push(...formatSplitDaysMarkdown(options.v2Draft));
  }

  if (audit) {
    lines.push(formatRoutineCheckupExport(audit, citations));
    if (audit.rewrittenSplit && audit.rewrittenSplit.days.length > 0) {
      lines.push("", "## AI Rewritten Split", "");
      lines.push(audit.rewrittenSplit.rationale, "");
      for (const day of audit.rewrittenSplit.days) {
        lines.push(`### ${day.dayLabel}`);
        for (const ex of day.exercises) {
          lines.push(
            `- ${ex.exerciseName} [${ex.muscleGroup}]: ${ex.sets}x${ex.reps} (${ex.rirRpe})`
          );
        }
        lines.push("");
      }
    }
  } else if (citations.length > 0) {
    lines.push("## Supporting Creator Breakdowns", "");
    for (const study of citations) {
      lines.push(
        `- [${study.citation_label}] ${study.title} (${study.creator_name}) — ${study.primary_url}`
      );
    }
  }

  return lines.join("\n").trim();
}
