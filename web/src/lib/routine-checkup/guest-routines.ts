import type { AiCitationStudy } from "@/lib/queries/projections";
import type { ParsedSplitDraft } from "@/lib/routine-checkup/pre-parser";
import type {
  ExperienceLevel,
  RoutineCheckupOutput,
} from "@/lib/routine-checkup/schema";
import type { VolumeAnalyticsResult } from "@/lib/routine-checkup/volume-analytics";

export const GUEST_ROUTINES_STORAGE_KEY = "sbl_saved_routines";
export const GUEST_ROUTINES_EVENT = "sbl:guest-routines-changed";
export const MAX_GUEST_ROUTINES = 3;

export interface GuestRoutineAuditSnapshot {
  auditKind: "deterministic" | "ai" | "hybrid_v2";
  readinessScore: number | null;
  volumeAnalytics: VolumeAnalyticsResult | null;
  auditOutput: RoutineCheckupOutput | null;
  citations: AiCitationStudy[];
  createdAt: string;
}

export interface GuestSavedRoutine {
  id: string;
  title: string;
  sourceMode: "paste" | "quick-form";
  rawText: string;
  parsedDraft: ParsedSplitDraft | null;
  v2Draft: ParsedSplitDraft | null;
  weeklyFrequency: number | null;
  experienceLevel: ExperienceLevel;
  lastAudit: GuestRoutineAuditSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

function isValidGuestRoutine(raw: unknown): raw is GuestSavedRoutine {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === "string" &&
    obj.id.length > 0 &&
    typeof obj.title === "string" &&
    obj.title.trim().length > 0 &&
    (obj.sourceMode === "paste" || obj.sourceMode === "quick-form") &&
    typeof obj.rawText === "string" &&
    (obj.experienceLevel === "beginner" ||
      obj.experienceLevel === "intermediate") &&
    typeof obj.createdAt === "string" &&
    typeof obj.updatedAt === "string"
  );
}

function generateLocalRoutineId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function readGuestRoutines(): GuestSavedRoutine[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(GUEST_ROUTINES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidGuestRoutine).slice(0, MAX_GUEST_ROUTINES);
  } catch {
    return [];
  }
}

export function writeGuestRoutines(entries: GuestSavedRoutine[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      GUEST_ROUTINES_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_GUEST_ROUTINES))
    );
    window.dispatchEvent(new CustomEvent(GUEST_ROUTINES_EVENT));
  } catch {
    // Ignore private-mode or quota errors.
  }
}

export function saveGuestRoutine(
  input: Omit<GuestSavedRoutine, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
  }
):
  | { ok: true; routine: GuestSavedRoutine; entries: GuestSavedRoutine[] }
  | {
      ok: false;
      error: "GUEST_LIMIT_REACHED" | "INVALID_TITLE";
      message: string;
      entries: GuestSavedRoutine[];
    } {
  const cleanTitle = input.title.trim().slice(0, 120);
  if (!cleanTitle) {
    return {
      ok: false,
      error: "INVALID_TITLE",
      message: "Please enter a name for your split.",
      entries: readGuestRoutines(),
    };
  }

  const current = readGuestRoutines();
  const now = new Date().toISOString();

  if (input.id) {
    const existingIndex = current.findIndex((item) => item.id === input.id);
    if (existingIndex >= 0) {
      const updated: GuestSavedRoutine = {
        ...current[existingIndex],
        ...input,
        id: current[existingIndex].id,
        title: cleanTitle,
        updatedAt: now,
      };
      const next = [
        updated,
        ...current.filter((item) => item.id !== updated.id),
      ];
      writeGuestRoutines(next);
      return { ok: true, routine: updated, entries: next };
    }
  }

  if (current.length >= MAX_GUEST_ROUTINES) {
    return {
      ok: false,
      error: "GUEST_LIMIT_REACHED",
      message:
        "Guest storage is limited to 3 saved splits. Sign in free to save up to 10 splits in your account.",
      entries: current,
    };
  }

  const created: GuestSavedRoutine = {
    id: input.id ?? generateLocalRoutineId(),
    title: cleanTitle,
    sourceMode: input.sourceMode,
    rawText: input.rawText,
    parsedDraft: input.parsedDraft,
    v2Draft: input.v2Draft,
    weeklyFrequency: input.weeklyFrequency,
    experienceLevel: input.experienceLevel,
    lastAudit: input.lastAudit,
    createdAt: now,
    updatedAt: now,
  };

  const next = [created, ...current];
  writeGuestRoutines(next);
  return { ok: true, routine: created, entries: next };
}

export function removeGuestRoutine(id: string): GuestSavedRoutine[] {
  const next = readGuestRoutines().filter((entry) => entry.id !== id);
  writeGuestRoutines(next);
  return next;
}

export function removeGuestRoutinesByIds(
  idsToRemove: readonly string[]
): GuestSavedRoutine[] {
  if (idsToRemove.length === 0) return readGuestRoutines();
  const idSet = new Set(idsToRemove);
  const current = readGuestRoutines();
  const next = current.filter((entry) => !idSet.has(entry.id));
  if (next.length === 0) {
    clearGuestRoutines();
    return [];
  }
  writeGuestRoutines(next);
  return next;
}

export function clearGuestRoutines(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_ROUTINES_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(GUEST_ROUTINES_EVENT));
  } catch {
    // Ignore storage errors.
  }
}
