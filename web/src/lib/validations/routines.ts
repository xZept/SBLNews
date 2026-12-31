import { z } from "zod";
import { CANONICAL_MUSCLE_GROUPS } from "@/lib/routine-checkup/muscle-map";
import { ExperienceLevelEnum } from "@/lib/routine-checkup/schema";

export const ParsedExerciseEntrySchema = z.object({
  id: z.string().min(1).max(120),
  exerciseName: z.string().trim().min(1).max(120),
  muscleGroup: z.enum(CANONICAL_MUSCLE_GROUPS),
  muscleUncertain: z.boolean(),
  sets: z.number().int().min(1).max(30).nullable(),
  reps: z.string().max(40),
  rirRpe: z.string().max(40),
});

export const ParsedTrainingDaySchema = z.object({
  id: z.string().min(1).max(120),
  dayLabel: z.string().trim().min(1).max(80),
  exercises: z.array(ParsedExerciseEntrySchema).max(30),
});

export const ParsedSplitDraftSchema = z.object({
  detectedFormat: z.enum(["strong", "hevy", "csv", "tsv", "freeform"]),
  weeklyFrequency: z.number().int().min(1).max(7).nullable(),
  days: z.array(ParsedTrainingDaySchema).max(14),
  strippedBoilerplateCount: z.number().int().min(0).default(0),
});

export const RoutineAuditKindEnum = z.enum([
  "deterministic",
  "ai",
  "hybrid_v2",
]);

export const RoutineAuditSnapshotInputSchema = z.object({
  auditKind: RoutineAuditKindEnum,
  readinessScore: z.number().int().min(0).max(100).nullable().optional().default(null),
  volumeAnalytics: z.unknown().nullable().optional().default(null),
  auditOutput: z.unknown().nullable().optional().default(null),
  citations: z.array(z.unknown()).max(5).optional().default([]),
});

export const SaveRoutineSchema = z.object({
  id: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(1, "Split title is required.")
    .max(120, "Split title must be 120 characters or fewer."),
  sourceMode: z.enum(["paste", "quick-form"]),
  rawText: z.string().max(8000).default(""),
  parsedDraft: ParsedSplitDraftSchema.nullable().optional().default(null),
  v2Draft: ParsedSplitDraftSchema.nullable().optional().default(null),
  weeklyFrequency: z.number().int().min(1).max(7).nullable().optional().default(null),
  experienceLevel: ExperienceLevelEnum.default("intermediate"),
  auditSnapshot: RoutineAuditSnapshotInputSchema.nullable().optional().default(null),
});

export const RenameRoutineSchema = z.object({
  routineId: z.string().uuid("Invalid routine ID."),
  title: z
    .string()
    .trim()
    .min(1, "Split title is required.")
    .max(120, "Split title must be 120 characters or fewer."),
});

export const DeleteRoutineSchema = z.object({
  routineId: z.string().uuid("Invalid routine ID."),
});

export const SaveRoutineAuditSchema = z.object({
  routineId: z.string().uuid("Invalid routine ID."),
  auditKind: RoutineAuditKindEnum,
  readinessScore: z.number().int().min(0).max(100).nullable().optional().default(null),
  volumeAnalytics: z.unknown().nullable().optional().default(null),
  auditOutput: z.unknown().nullable().optional().default(null),
  citations: z.array(z.unknown()).max(5).optional().default([]),
});

export const GuestRoutineSyncItemSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  sourceMode: z.enum(["paste", "quick-form"]),
  rawText: z.string().max(8000).default(""),
  parsedDraft: ParsedSplitDraftSchema.nullable().optional().default(null),
  v2Draft: ParsedSplitDraftSchema.nullable().optional().default(null),
  weeklyFrequency: z.number().int().min(1).max(7).nullable().optional().default(null),
  experienceLevel: ExperienceLevelEnum.default("intermediate"),
  lastAudit: RoutineAuditSnapshotInputSchema.nullable().optional().default(null),
});

export const SyncGuestRoutinesSchema = z.object({
  routines: z.array(GuestRoutineSyncItemSchema).max(3),
});

export type SaveRoutineInput = z.input<typeof SaveRoutineSchema>;
export type RenameRoutineInput = z.infer<typeof RenameRoutineSchema>;
export type DeleteRoutineInput = z.infer<typeof DeleteRoutineSchema>;
export type SaveRoutineAuditInput = z.input<typeof SaveRoutineAuditSchema>;
export type SyncGuestRoutinesInput = z.input<typeof SyncGuestRoutinesSchema>;
