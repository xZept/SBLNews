import {
  inferMuscleGroup,
  type CanonicalMuscleGroup,
} from "@/lib/routine-checkup/muscle-map";
import { assessWorkoutTextSafety } from "@/lib/routine-checkup/schema";

export type DetectedPasteFormat =
  | "strong"
  | "hevy"
  | "csv"
  | "tsv"
  | "freeform";

export interface ParsedExerciseEntry {
  id: string;
  exerciseName: string;
  muscleGroup: CanonicalMuscleGroup;
  muscleUncertain: boolean;
  sets: number | null;
  reps: string;
  rirRpe: string;
}

export interface ParsedTrainingDay {
  id: string;
  dayLabel: string;
  exercises: ParsedExerciseEntry[];
}

export interface ParsedSplitDraft {
  detectedFormat: DetectedPasteFormat;
  weeklyFrequency: number | null;
  days: ParsedTrainingDay[];
  strippedBoilerplateCount: number;
}

export type ParseRoutinePasteResult =
  | {
      ok: true;
      draft: ParsedSplitDraft;
    }
  | {
      ok: false;
      reason: "EMPTY" | "PROMPT_INJECTION" | "NON_WORKOUT" | "NO_EXERCISES";
      message: string;
    };

const SEPARATOR_LINE_RE = /^[\s\-=_*~─━═]{3,}$/;
const LEADING_BULLET_RE = /^(?:[•●◦▪▸►‣⁃–—→⇒✓✔☑*]|\+|-)\s+/;
const LEADING_CHECKBOX_RE = /^\[[xX✓✔ ]\]\s*/;
const LEADING_NUMBER_RE = /^(?:[A-Za-z]\d+|\d+)[.)]\s+/;
const CHECKMARK_TOKEN_RE = /[✓✔☑]/g;

const DATE_LINE_RE =
  /^(?:(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[, ]+)?(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(?:at\s+)?\d{1,2}:\d{2}(?:\s*[ap]m)?)?$/i;
const TIME_ONLY_LINE_RE = /^\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?$/i;
const METADATA_LINE_RE =
  /^(?:date|time|duration|rest(?:\s+timer)?|volume|total\s+volume|body\s*weight|bw|location|notes?|comment|workout\s+notes?|hevy|strong)\s*:/i;
const DURATION_ONLY_RE =
  /^\d+\s*h(?:r|ours?)?(?:\s*\d+\s*m(?:in(?:utes?)?)?)?$|^\d+\s*m(?:in(?:utes?)?)?$/i;

const WARMUP_LINE_RE =
  /^(?:\[\s*(?:w|warm[\s-]?up)\s*\]|warm[\s-]?up(?:\s+set)?(?:\s*\d*)?\s*:?|w\s*:\s*\d)/i;
const WARMUP_SET_RE =
  /^set\s+\d+\s*:\s*(?:\[\s*(?:w|warm[\s-]?up)\s*\]|warm[\s-]?up)/i;
const SET_LINE_RE =
  /^(?:set\s+\d+\s*:?|[\[\(]?\s*(?:d|f|s)\s*[\]\)]\s*:?|\d+\s*[.)]\s+(?=\d+(?:\.\d+)?\s*(?:lbs?|kgs?|bw)\b))/i;

const TRAILING_DATE_RE =
  /\s*(?:[-–—|,(]\s*)?(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(?:at\s+)?\d{1,2}:\d{2}(?:\s*[ap]m)?)?\)?\s*$/i;

const WEIGHT_RE =
  /(?:\(\s*\d+(?:\.\d+)?\s*(?:lbs?|kgs?|pounds?|kilos?)\s*\)|\b(?:at|@)\s*\d+(?:\.\d+)?\s*(?:lbs?|kgs?)\b|\b\d+(?:\.\d+)?\s*(?:lbs?|kgs?|pounds?|kilos?)\b|\bBW\s*(?:[+x×-]\s*\d+(?:\.\d+)?\s*(?:lbs?|kgs?)?)?)/gi;

const REST_RE =
  /(?:\(\s*rest\s*[:=]?\s*\d+(?::\d{2})?\s*(?:s|sec|secs|m|min|mins)?\s*\)|\brest(?:\s+timer)?\s*[:=]?\s*\d+(?::\d{2})?\s*(?:s|sec|secs|m|min|mins)?\b|\bR\s*:\s*\d+(?::\d{2})?\s*(?:s|m)?\b)/gi;

const HEADER_KEYWORD_RE =
  /^(?:day|workout|session|split|exercise|movement|lift|name|sets?|reps?|rep\s*range|rir|rpe|rir\/rpe|intensity|weight|load|notes?|date|time|rest|duration|volume|muscle(?:\s+group)?)$/i;

const DAY_HEADING_RE =
  /^(?:#{1,4}\s*)?(?:day\s*\d+(?:\s*[-–—:/]\s*.+)?|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)(?:\s*[-–—:/]\s*.+)?|(?:upper|lower|push|pull|legs?|ppl|full[\s-]?body|chest|back|arms?|shoulders?|torso|limbs?)(?:\s+(?:[a-d1-4]|day|workout|session))?(?:\s*[-–—]\s*.*)?)$/i;

const SET_REP_SIGNAL_RE =
  /\b(?:\d+\s*[x×]\s*(?:\d+(?:\s*-\s*\d+)?|amrap|failure|max)|\d+\s*sets?\s*(?:of|x|×)\s*\d+|\d+(?:\s*-\s*\d+)?\s*reps?\s*[x×]\s*\d+|\d+\s*sets?|\d+\s*reps?)\b/i;

const EXPLICIT_FREQUENCY_PATTERNS: readonly RegExp[] = [
  /\b([1-7])\s*(?:days?|sessions?|x)\s*(?:per|\/|a)\s*(?:week|wk)\b/i,
  /\b([1-7])\s*x\s*\/\s*w(?:ee)?k\b/i,
  /\b([1-7])\s*-?\s*day\s*(?:split|program|routine|plan)\b/i,
];

function isStandaloneFrequencyLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  for (const pattern of EXPLICIT_FREQUENCY_PATTERNS) {
    if (pattern.test(trimmed)) {
      const stripped = trimmed
        .replace(pattern, "")
        .replace(/[\s\-–—:/|,()]+/g, "")
        .trim();
      if (stripped.length === 0) {
        return true;
      }
    }
  }
  return false;
}

interface WorkingDay {
  dayLabel: string;
  explicit: boolean;
  exercises: WorkingExercise[];
}

interface WorkingExercise {
  exerciseName: string;
  sets: number | null;
  reps: string;
  rirRpe: string;
  /** Used when aggregating multi-line Set 1 / Set 2 entries (Strong / Hevy). */
  aggregatedReps?: string[];
  aggregatedRirRpe?: string[];
  hasAggregatedSets?: boolean;
}

function clampSets(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < 1) return null;
  return Math.min(30, rounded);
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function detectFormat(lines: readonly string[]): DetectedPasteFormat {
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return "freeform";

  // Check TSV
  const tabRows = nonEmpty.filter((l) => l.includes("\t"));
  if (tabRows.length >= 2) {
    const headerCols = tabRows[0].split("\t").map((c) => c.trim());
    const headerHits = headerCols.filter((c) => HEADER_KEYWORD_RE.test(c)).length;
    if (headerHits >= 2 || tabRows.every((r) => r.split("\t").length >= 2)) {
      return "tsv";
    }
  }

  // Check CSV
  const commaRows = nonEmpty.filter((l) => l.includes(","));
  if (commaRows.length >= 2) {
    const firstCols = splitCsvLine(commaRows[0]);
    const headerHits = firstCols.filter((c) => HEADER_KEYWORD_RE.test(c)).length;
    if (headerHits >= 2) {
      return "csv";
    }
    const parsedCounts = commaRows.map((l) => splitCsvLine(l).length);
    const allMultiCol = parsedCounts.every((c) => c >= 3);
    const consistentCols = new Set(parsedCounts).size === 1;
    if (allMultiCol && consistentCols) {
      return "csv";
    }
  }

  const joined = nonEmpty.join("\n");
  const hasSetLines = nonEmpty.some((l) => /^set\s+\d+\s*:/i.test(l));
  if (hasSetLines) {
    if (
      /\[\s*(?:w|warm[\s-]?up)\s*\]/i.test(joined) ||
      /\bhevy\b/i.test(joined) ||
      /\(\s*rpe\s*\d/i.test(joined) ||
      /\b\d+(?:\.\d+)?\s*kg\s*x\s*\d+/i.test(joined)
    ) {
      return "hevy";
    }
    return "strong";
  }

  if (/\bhevy\b/i.test(joined) || /\[\s*warm[\s-]?up\s*\]/i.test(joined)) {
    return "hevy";
  }

  return "freeform";
}

function extractRirRpe(text: string): {
  value: string;
  rest: string;
  strippedCount: number;
} {
  let working = text;
  let value = "";
  let strippedCount = 0;

  // @ 2 RIR / @2RIR / 2 RIR / 1-2 RIR
  const rirBefore =
    /(?:\(\s*)?@?\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*rir(?:\s*\))?/i;
  // RIR 2 / RIR: 1-2
  const rirAfter =
    /(?:\(\s*)?\brir\s*[:=]?\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)(?:\s*\))?/i;
  // RPE 8 / @RPE 8.5 / (RPE 8-9)
  const rpeMatch =
    /(?:\(\s*)?@?\s*\brpe\s*[:=]?\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)(?:\s*\))?/i;
  // Bare @8 / @8.5 at end or before delimiter
  const bareAt = /@\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)(?=$|[,;|\)\s])/i;

  const m1 = rirBefore.exec(working);
  if (m1) {
    value = `${m1[1].replace(/\s+/g, "")} RIR`;
    working = working.replace(m1[0], " ");
    strippedCount++;
  } else {
    const m2 = rirAfter.exec(working);
    if (m2) {
      value = `${m2[1].replace(/\s+/g, "")} RIR`;
      working = working.replace(m2[0], " ");
      strippedCount++;
    } else {
      const m3 = rpeMatch.exec(working);
      if (m3) {
        value = `RPE ${m3[1].replace(/\s+/g, "")}`;
        working = working.replace(m3[0], " ");
        strippedCount++;
      } else {
        const m4 = bareAt.exec(working);
        if (m4) {
          value = `RPE ${m4[1].replace(/\s+/g, "")}`;
          working = working.replace(m4[0], " ");
          strippedCount++;
        }
      }
    }
  }

  return { value, rest: working, strippedCount };
}

function normalizeRepToken(raw: string): string {
  const cleaned = raw.replace(/\s+/g, "").trim();
  if (/^(?:amrap|failure|max)$/i.test(cleaned)) return "AMRAP";
  return cleaned;
}

function extractSetsAndReps(text: string): {
  sets: number | null;
  reps: string;
  rest: string;
} {
  let working = text;
  let sets: number | null = null;
  let reps = "";

  // 3x8-10, 4×6, 3xAMRAP
  const sxr =
    /\b(\d{1,2})\s*[x×]\s*(\d{1,3}(?:\s*-\s*\d{1,3})?|amrap|failure|max)\b/i;
  // 3 sets of 8-10, 3 sets x 10
  const setsOf =
    /\b(\d{1,2})\s*sets?\s*(?:of|x|×)\s*(\d{1,3}(?:\s*-\s*\d{1,3})?|amrap|failure|max)\b/i;
  // 12 reps x 3, 8-10 reps x 4 sets
  const repsXSets =
    /\b(\d{1,3}(?:\s*-\s*\d{1,3})?)\s*reps?\s*[x×]\s*(\d{1,2})(?:\s*sets?)?\b/i;
  // 3 sets (only)
  const setsOnly = /\b(\d{1,2})\s*sets?\b/i;
  // 8-10 reps (only)
  const repsOnly = /\b(\d{1,3}(?:\s*-\s*\d{1,3})?)\s*reps?\b/i;

  const m1 = sxr.exec(working);
  if (m1) {
    sets = clampSets(Number(m1[1]));
    reps = normalizeRepToken(m1[2]);
    working = working.replace(m1[0], " ");
    return { sets, reps, rest: working };
  }

  const m2 = setsOf.exec(working);
  if (m2) {
    sets = clampSets(Number(m2[1]));
    reps = normalizeRepToken(m2[2]);
    working = working.replace(m2[0], " ");
    return { sets, reps, rest: working };
  }

  const m3 = repsXSets.exec(working);
  if (m3) {
    reps = normalizeRepToken(m3[1]);
    sets = clampSets(Number(m3[2]));
    working = working.replace(m3[0], " ");
    return { sets, reps, rest: working };
  }

  const m4 = setsOnly.exec(working);
  if (m4) {
    sets = clampSets(Number(m4[1]));
    working = working.replace(m4[0], " ");
  }

  const m5 = repsOnly.exec(working);
  if (m5) {
    reps = normalizeRepToken(m5[1]);
    working = working.replace(m5[0], " ");
  }

  if (!reps && /\bamrap\b/i.test(working)) {
    reps = "AMRAP";
    working = working.replace(/\bamrap\b/i, " ");
  }

  return { sets, reps, rest: working };
}

function stripBoilerplateTokens(text: string): {
  cleaned: string;
  strippedCount: number;
} {
  let working = text;
  let strippedCount = 0;

  // Checkmarks
  const checks = working.match(CHECKMARK_TOKEN_RE);
  if (checks) {
    strippedCount += checks.length;
    working = working.replace(CHECKMARK_TOKEN_RE, " ");
  }

  // Rest timers
  const rests = working.match(REST_RE);
  if (rests) {
    strippedCount += rests.length;
    working = working.replace(REST_RE, " ");
  }

  // Logged weights
  const weights = working.match(WEIGHT_RE);
  if (weights) {
    strippedCount += weights.length;
    working = working.replace(WEIGHT_RE, " ");
  }

  return { cleaned: working, strippedCount };
}

function cleanExerciseName(raw: string): string {
  return raw
    .replace(/\(\s*\)/g, " ")
    .replace(/\[\s*\]/g, " ")
    .replace(/[|:,;–—-]+$/g, "")
    .replace(/^[|:,;–—-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function summarizeAggregatedReps(repsList: readonly string[]): string {
  const clean = repsList.filter(Boolean);
  if (clean.length === 0) return "";
  const unique = Array.from(new Set(clean));
  if (unique.length === 1) return unique[0];
  const nums = clean.map((r) => Number(r));
  if (nums.every((n) => Number.isFinite(n))) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    return min === max ? String(min) : `${min}-${max}`;
  }
  return unique[0];
}

function summarizeAggregatedRirRpe(values: readonly string[]): string {
  const clean = values.filter(Boolean);
  if (clean.length === 0) return "";
  const unique = Array.from(new Set(clean));
  if (unique.length === 1) return unique[0];

  // If all are RPE numbers, collapse to range
  const rpeNums = clean.map((v) => {
    const m = /^RPE\s+(\d+(?:\.\d+)?)$/i.exec(v);
    return m ? Number(m[1]) : NaN;
  });
  if (rpeNums.every((n) => Number.isFinite(n))) {
    const min = Math.min(...rpeNums);
    const max = Math.max(...rpeNums);
    return min === max ? `RPE ${min}` : `RPE ${min}-${max}`;
  }

  // If all are RIR numbers, collapse to range
  const rirNums = clean.map((v) => {
    const m = /^(\d+(?:\.\d+)?)\s*RIR$/i.exec(v);
    return m ? Number(m[1]) : NaN;
  });
  if (rirNums.every((n) => Number.isFinite(n))) {
    const min = Math.min(...rirNums);
    const max = Math.max(...rirNums);
    return min === max ? `${min} RIR` : `${min}-${max} RIR`;
  }

  return clean[clean.length - 1];
}

function parseTabular(
  lines: readonly string[],
  delimiter: "\t" | ","
): { days: WorkingDay[]; strippedBoilerplateCount: number } {
  const splitRow = (line: string) =>
    delimiter === "\t" ? line.split("\t").map((c) => c.trim()) : splitCsvLine(line);

  let strippedBoilerplateCount = 0;
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return { days: [], strippedBoilerplateCount: 0 };

  let startRow = 0;
  let dayIdx = -1;
  let exIdx = -1;
  let setsIdx = -1;
  let repsIdx = -1;
  let rirIdx = -1;
  const ignoredCols = new Set<number>();

  const headerCells = splitRow(nonEmpty[0]);
  const headerHits = headerCells.filter((c) => HEADER_KEYWORD_RE.test(c)).length;

  if (headerHits >= 2) {
    startRow = 1;
    strippedBoilerplateCount += 1; // stripped header row
    headerCells.forEach((cell, idx) => {
      const h = cell.toLowerCase();
      if (/^(?:day|workout|session|split)$/.test(h)) dayIdx = idx;
      else if (/^(?:exercise|movement|lift|name)$/.test(h)) exIdx = idx;
      else if (/^sets?$/.test(h)) setsIdx = idx;
      else if (/^(?:reps?|rep\s*range)$/.test(h)) repsIdx = idx;
      else if (/^(?:rir|rpe|rir\/rpe|intensity)$/.test(h)) rirIdx = idx;
      else ignoredCols.add(idx);
    });
  } else {
    // No explicit header: assume Exercise, Sets, Reps, [RIR/RPE]
    exIdx = 0;
    setsIdx = 1;
    repsIdx = 2;
    rirIdx = 3;
  }

  if (exIdx === -1) {
    exIdx = 0;
  }

  const dayMap = new Map<string, WorkingDay>();
  const dayOrder: WorkingDay[] = [];

  for (let i = startRow; i < nonEmpty.length; i++) {
    const line = nonEmpty[i];
    if (SEPARATOR_LINE_RE.test(line)) {
      strippedBoilerplateCount++;
      continue;
    }

    const cols = splitRow(line);
    const rawExercise = cols[exIdx] ?? "";
    if (!rawExercise || WARMUP_LINE_RE.test(rawExercise)) {
      strippedBoilerplateCount++;
      continue;
    }

    // Count stripped redundant column values (weight, notes, date, rest, etc.)
    for (const ig of ignoredCols) {
      if (cols[ig]) strippedBoilerplateCount++;
    }

    const rawDay = dayIdx >= 0 ? (cols[dayIdx] ?? "").trim() : "";
    const dayLabel = rawDay || "Workout Split";
    const explicit = rawDay.length > 0;

    let day = dayMap.get(dayLabel.toLowerCase());
    if (!day) {
      day = { dayLabel, explicit, exercises: [] };
      dayMap.set(dayLabel.toLowerCase(), day);
      dayOrder.push(day);
    }

    const bp = stripBoilerplateTokens(rawExercise);
    strippedBoilerplateCount += bp.strippedCount;
    const inlineRir = extractRirRpe(bp.cleaned);
    const inlineSR = extractSetsAndReps(inlineRir.rest);
    const exerciseName = cleanExerciseName(inlineSR.rest);
    if (!exerciseName) {
      strippedBoilerplateCount++;
      continue;
    }

    let sets: number | null = inlineSR.sets;
    if (setsIdx >= 0 && cols[setsIdx]) {
      const m = /(\d{1,2})/.exec(cols[setsIdx]);
      if (m) sets = clampSets(Number(m[1]));
    }

    let reps = inlineSR.reps;
    if (repsIdx >= 0 && cols[repsIdx]) {
      const rawReps = cols[repsIdx].trim();
      if (/^\d{1,3}(?:\s*-\s*\d{1,3})?$/.test(rawReps)) {
        reps = rawReps.replace(/\s+/g, "");
      } else if (/amrap|failure|max/i.test(rawReps)) {
        reps = "AMRAP";
      }
    }

    let rirRpe = inlineRir.value;
    if (rirIdx >= 0 && cols[rirIdx]) {
      const rawRir = cols[rirIdx].trim();
      const extracted = extractRirRpe(rawRir);
      if (extracted.value) {
        rirRpe = extracted.value;
      } else if (/^\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?$/.test(rawRir)) {
        rirRpe = rawRir;
      }
    }

    day.exercises.push({
      exerciseName,
      sets,
      reps,
      rirRpe,
    });
  }

  return { days: dayOrder, strippedBoilerplateCount };
}

function parseFreeformOrAppExport(
  lines: readonly string[],
  format: DetectedPasteFormat
): { days: WorkingDay[]; strippedBoilerplateCount: number } {
  const days: WorkingDay[] = [];
  let currentDay: WorkingDay | null = null;
  let strippedBoilerplateCount = 0;

  const ensureDay = (label = "Workout Split", explicit = false): WorkingDay => {
    if (!currentDay) {
      currentDay = { dayLabel: label, explicit, exercises: [] };
      days.push(currentDay);
    }
    return currentDay;
  };

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    if (SEPARATOR_LINE_RE.test(line)) {
      strippedBoilerplateCount++;
      continue;
    }

    if (
      DATE_LINE_RE.test(line) ||
      TIME_ONLY_LINE_RE.test(line) ||
      DURATION_ONLY_RE.test(line) ||
      METADATA_LINE_RE.test(line)
    ) {
      strippedBoilerplateCount++;
      continue;
    }

    // Strip leading bullets / checkboxes
    if (LEADING_CHECKBOX_RE.test(line)) {
      line = line.replace(LEADING_CHECKBOX_RE, "");
      strippedBoilerplateCount++;
    }
    if (LEADING_BULLET_RE.test(line)) {
      line = line.replace(LEADING_BULLET_RE, "");
    }
    line = line.trim();
    if (!line) continue;

    // Warmup rows (standalone or Strong/Hevy tagged)
    if (WARMUP_LINE_RE.test(line) || WARMUP_SET_RE.test(line)) {
      strippedBoilerplateCount++;
      continue;
    }

    // Multi-line set lines for Strong / Hevy exports
    if (
      (format === "strong" || format === "hevy" || /^set\s+\d+\s*:/i.test(line)) &&
      SET_LINE_RE.test(line)
    ) {
      const targetDay = ensureDay();
      const lastExercise = targetDay.exercises[targetDay.exercises.length - 1];
      if (!lastExercise) {
        strippedBoilerplateCount++;
        continue;
      }

      if (/\[\s*(?:w|warm[\s-]?up)\s*\]/i.test(line)) {
        strippedBoilerplateCount++;
        continue;
      }

      const rirRes = extractRirRpe(line);
      const bp = stripBoilerplateTokens(rirRes.rest);
      strippedBoilerplateCount += bp.strippedCount;

      // Extract reps from Strong/Hevy set line: "Set 1: × 8", "Set 1: x 10", "Set 1: 8 reps"
      const setRepsMatch =
        /[x×]\s*(\d{1,3}(?:\s*-\s*\d{1,3})?|amrap|failure|max)\b/i.exec(bp.cleaned) ??
        /\b(\d{1,3}(?:\s*-\s*\d{1,3})?)\s*reps?\b/i.exec(bp.cleaned);

      if (!lastExercise.hasAggregatedSets) {
        lastExercise.hasAggregatedSets = true;
        lastExercise.sets = 0;
        lastExercise.aggregatedReps = [];
        lastExercise.aggregatedRirRpe = [];
      }

      lastExercise.sets = (lastExercise.sets ?? 0) + 1;
      if (setRepsMatch?.[1]) {
        lastExercise.aggregatedReps!.push(normalizeRepToken(setRepsMatch[1]));
      }
      if (rirRes.value) {
        lastExercise.aggregatedRirRpe!.push(rirRes.value);
      }
      continue;
    }

    // Strip leading numbering for exercise lines (e.g. "1. Bench Press 3x8")
    const withoutNumber = line.replace(LEADING_NUMBER_RE, "").trim();

    // Check inline "Day: Exercise 3x8, Exercise 3x10"
    const colonIdx = withoutNumber.indexOf(":");
    if (colonIdx > 0 && colonIdx < 40) {
      const left = withoutNumber.slice(0, colonIdx).replace(/^#{1,4}\s*/, "").trim();
      const right = withoutNumber.slice(colonIdx + 1).trim();
      if (right && SET_REP_SIGNAL_RE.test(right)) {
        const cleanedLeft = left.replace(TRAILING_DATE_RE, "").trim();
        if (left !== cleanedLeft) strippedBoilerplateCount++;
        const dayTitle = cleanedLeft || "Workout Split";
        currentDay = {
          dayLabel: dayTitle,
          explicit: !EXPLICIT_FREQUENCY_PATTERNS.some((re) => re.test(dayTitle)),
          exercises: [],
        };
        days.push(currentDay);

        const parts = right
          .split(/\s*,\s*|\s*;\s*/)
          .map((p) => p.trim())
          .filter(Boolean);
        for (const part of parts) {
          const parsed = parseSingleExerciseLine(part);
          strippedBoilerplateCount += parsed.strippedCount;
          if (parsed.entry) {
            currentDay.exercises.push(parsed.entry);
          }
        }
        continue;
      }
    }

    // Check day headings (must NOT have sets/reps prescription)
    const headingCandidate = withoutNumber
      .replace(/^#{1,4}\s*/, "")
      .replace(/:$/, "")
      .trim();
    const headingNoDate = headingCandidate.replace(TRAILING_DATE_RE, "").trim();
    if (
      !SET_REP_SIGNAL_RE.test(headingCandidate) &&
      (DAY_HEADING_RE.test(headingNoDate) ||
        (format !== "freeform" &&
          withoutNumber !== headingCandidate &&
          headingNoDate.length > 0 &&
          headingNoDate.length <= 40))
    ) {
      if (headingNoDate !== headingCandidate) strippedBoilerplateCount++;
      currentDay = {
        dayLabel: headingNoDate,
        explicit: true,
        exercises: [],
      };
      days.push(currentDay);
      continue;
    }

    // Otherwise parse as an exercise line
    const parsed = parseSingleExerciseLine(withoutNumber);
    strippedBoilerplateCount += parsed.strippedCount;
    if (parsed.entry) {
      ensureDay().exercises.push(parsed.entry);
    }
  }

  // Finalize aggregated Strong/Hevy sets
  for (const day of days) {
    for (const ex of day.exercises) {
      if (ex.hasAggregatedSets) {
        ex.reps = summarizeAggregatedReps(ex.aggregatedReps ?? []);
        ex.rirRpe = summarizeAggregatedRirRpe(ex.aggregatedRirRpe ?? []);
        ex.sets = clampSets(ex.sets);
      }
    }
  }

  return { days, strippedBoilerplateCount };
}

function parseSingleExerciseLine(rawLine: string): {
  entry: WorkingExercise | null;
  strippedCount: number;
} {
  let working = rawLine.trim();
  let strippedCount = 0;

  if (
    DATE_LINE_RE.test(working) ||
    TIME_ONLY_LINE_RE.test(working) ||
    isStandaloneFrequencyLine(working)
  ) {
    return { entry: null, strippedCount: 1 };
  }

  const bp = stripBoilerplateTokens(working);
  working = bp.cleaned;
  strippedCount += bp.strippedCount;

  const rirRes = extractRirRpe(working);
  working = rirRes.rest;

  const srRes = extractSetsAndReps(working);
  working = srRes.rest;

  const exerciseName = cleanExerciseName(working);
  if (!exerciseName) {
    return { entry: null, strippedCount: strippedCount + 1 };
  }

  // Skip bare header-like labels that have no sets/reps (e.g. "Workout A")
  if (
    srRes.sets === null &&
    !srRes.reps &&
    !rirRes.value &&
    /^(?:notes?|warm[\s-]?up|cool[\s-]?down|summary|total)$/i.test(exerciseName)
  ) {
    return { entry: null, strippedCount: strippedCount + 1 };
  }

  return {
    entry: {
      exerciseName,
      sets: srRes.sets,
      reps: srRes.reps,
      rirRpe: rirRes.value,
    },
    strippedCount,
  };
}

function detectWeeklyFrequency(
  rawText: string,
  days: readonly WorkingDay[]
): number | null {
  for (const pattern of EXPLICIT_FREQUENCY_PATTERNS) {
    const match = pattern.exec(rawText);
    if (match?.[1]) {
      const value = Number(match[1]);
      if (value >= 1 && value <= 7) {
        return value;
      }
    }
  }

  const explicitDayCount = days.filter((d) => d.explicit).length;
  if (explicitDayCount >= 2) {
    return Math.min(7, Math.max(1, explicitDayCount));
  }

  return null;
}

/**
 * Pure, synchronous, deterministic pre-parser for pasted workout splits.
 * Strips boilerplate (dates, timestamps, logged weights, rest timers,
 * checkmarks, warmups, separators, redundant spreadsheet columns) and maps
 * exercises to canonical muscle groups without any network or LLM calls.
 */
export function parseRoutinePaste(rawText: string): ParseRoutinePasteResult {
  if (!rawText || rawText.trim().length === 0) {
    return {
      ok: false,
      reason: "EMPTY",
      message: "Paste your workout split to get started.",
    };
  }

  const safety = assessWorkoutTextSafety(rawText);
  if (!safety.ok) {
    return {
      ok: false,
      reason: safety.reason,
      message: safety.message,
    };
  }

  const cleaned = rawText
    .replace(/\r\n?/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B\uFEFF]/g, "");

  const lines = cleaned.split("\n");
  const detectedFormat = detectFormat(lines);

  const parsed =
    detectedFormat === "csv"
      ? parseTabular(lines, ",")
      : detectedFormat === "tsv"
        ? parseTabular(lines, "\t")
        : parseFreeformOrAppExport(lines, detectedFormat);

  const nonEmptyDays = parsed.days.filter((d) => d.exercises.length > 0);
  const totalExercises = nonEmptyDays.reduce(
    (sum, d) => sum + d.exercises.length,
    0
  );

  if (totalExercises === 0) {
    return {
      ok: false,
      reason: "NO_EXERCISES",
      message:
        "No exercises could be detected in that paste. Try listing one exercise per line (e.g., 'Bench Press 3x8-10 @2 RIR').",
    };
  }

  const days: ParsedTrainingDay[] = nonEmptyDays.map((day, dIdx) => ({
    id: `day-${dIdx}`,
    dayLabel: day.dayLabel,
    exercises: day.exercises.map((ex, eIdx) => {
      const inferred = inferMuscleGroup(ex.exerciseName);
      return {
        id: `day-${dIdx}-ex-${eIdx}`,
        exerciseName: ex.exerciseName,
        muscleGroup: inferred.muscleGroup,
        muscleUncertain: inferred.uncertain,
        sets: ex.sets,
        reps: ex.reps,
        rirRpe: ex.rirRpe,
      };
    }),
  }));

  return {
    ok: true,
    draft: {
      detectedFormat,
      weeklyFrequency: detectWeeklyFrequency(cleaned, nonEmptyDays),
      days,
      strippedBoilerplateCount: parsed.strippedBoilerplateCount,
    },
  };
}
