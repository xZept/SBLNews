import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  exportRoutineMarkdown,
  exportToGenericCsv,
  exportToHevyCsv,
  exportToStrongCsv,
} from "../src/lib/routine-checkup/exporters";
import {
  GUEST_ROUTINES_STORAGE_KEY,
  MAX_GUEST_ROUTINES,
  clearGuestRoutines,
  readGuestRoutines,
  removeGuestRoutinesByIds,
  saveGuestRoutine,
} from "../src/lib/routine-checkup/guest-routines";
import type { ParsedSplitDraft } from "../src/lib/routine-checkup/pre-parser";
import { computeVolumeAnalytics } from "../src/lib/routine-checkup/volume-analytics";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

const SAMPLE_DRAFT: ParsedSplitDraft = {
  detectedFormat: "freeform",
  weeklyFrequency: 2,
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
          sets: 3,
          reps: "8",
          rirRpe: "2 RIR",
        },
        {
          id: "d0-e1",
          exerciseName: "=MaliciousFormula",
          muscleGroup: "Back",
          muscleUncertain: false,
          sets: 2,
          reps: "10",
          rirRpe: "RPE 8",
        },
      ],
    },
  ],
  strippedBoilerplateCount: 0,
};

describe("Guest routines localStorage persistence", () => {
  beforeEach(() => {
    const ls = makeLocalStorageMock();
    vi.stubGlobal("window", {
      localStorage: ls,
      dispatchEvent: vi.fn(),
    });
    clearGuestRoutines();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("caps guest saved routines at 3 under sbl_saved_routines and supports overflow-preserving removal", () => {
    for (let i = 1; i <= MAX_GUEST_ROUTINES; i++) {
      const res = saveGuestRoutine({
        title: `Split ${i}`,
        sourceMode: "paste",
        rawText: `Upper ${i}: Bench 3x8`,
        parsedDraft: SAMPLE_DRAFT,
        v2Draft: null,
        weeklyFrequency: 2,
        experienceLevel: "intermediate",
        lastAudit: null,
      });
      expect(res.ok).toBe(true);
    }

    const fourth = saveGuestRoutine({
      title: "Split 4",
      sourceMode: "paste",
      rawText: "Upper 4: Bench 3x8",
      parsedDraft: SAMPLE_DRAFT,
      v2Draft: null,
      weeklyFrequency: 2,
      experienceLevel: "intermediate",
      lastAudit: null,
    });
    expect(fourth.ok).toBe(false);
    if (!fourth.ok) {
      expect(fourth.error).toBe("GUEST_LIMIT_REACHED");
    }

    const stored = readGuestRoutines();
    expect(stored).toHaveLength(3);
    expect(
      (globalThis.window as unknown as { localStorage: Storage }).localStorage.getItem(
        GUEST_ROUTINES_STORAGE_KEY
      )
    ).toBeTruthy();

    // Remove only 2 synced IDs, preserving the 3rd overflow item
    const remaining = removeGuestRoutinesByIds([stored[0].id, stored[1].id]);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(stored[2].id);
  });
});

describe("syncGuestRoutinesAction dedup and overflow preservation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123" } },
      error: null,
    });
  });

  it("deduplicates against existing cloud splits, imports up to 10-existingCount, and returns overflowIds", async () => {
    // User already has 9 cloud routines (including "Existing Split")
    const existingRows = [
      {
        id: "cloud-1",
        title: "Existing Split",
        source_mode: "paste",
        raw_text: "Bench Press 3x8",
      },
      ...Array.from({ length: 8 }, (_, idx) => ({
        id: `cloud-${idx + 2}`,
        title: `Cloud Split ${idx + 2}`,
        source_mode: "paste",
        raw_text: `Squat ${idx + 2}x6`,
      })),
    ];

    const insertedRoutineIds: string[] = [];

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_routines") {
        return {
          select: vi.fn((cols: string) => {
            if (cols.includes("raw_text") && !cols.includes("parsed_draft")) {
              // Existing signature lookup
              return {
                eq: vi.fn(() => ({
                  limit: vi.fn(async () => ({
                    data: existingRows,
                    error: null,
                  })),
                })),
              };
            }
            // getUserRoutinesWithLatestAudit
            return {
              eq: vi.fn(() => ({
                order: vi.fn(() => ({
                  order: vi.fn(() => ({
                    limit: vi.fn(async () => ({
                      data: [],
                      error: null,
                    })),
                  })),
                })),
              })),
            };
          }),
          insert: vi.fn((row: { title: string }) => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                const id = `new-cloud-${insertedRoutineIds.length + 1}`;
                insertedRoutineIds.push(row.title);
                return { data: { id }, error: null };
              }),
            })),
          })),
        };
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            in: vi.fn(() => ({
              order: vi.fn(() => ({
                limit: vi.fn(async () => ({ data: [], error: null })),
              })),
            })),
          })),
        })),
        insert: vi.fn(async () => ({ error: null })),
      };
    });

    const { syncGuestRoutinesAction } = await import(
      "../src/lib/actions/routines"
    );

    const res = await syncGuestRoutinesAction({
      routines: [
        {
          id: "g-dup",
          title: "existing split",
          sourceMode: "paste",
          rawText: "  Bench   Press 3x8  ",
          parsedDraft: SAMPLE_DRAFT,
        },
        {
          id: "g-import",
          title: "New Guest Split 1",
          sourceMode: "paste",
          rawText: "Overhead Press 3x8",
          parsedDraft: SAMPLE_DRAFT,
        },
        {
          id: "g-overflow",
          title: "Overflow Guest Split 2",
          sourceMode: "quick-form",
          rawText: "",
          parsedDraft: null,
        },
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.skippedDuplicateIds).toEqual(["g-dup"]);
    expect(res.importedIds).toEqual(["g-import"]);
    expect(res.overflowIds).toEqual(["g-overflow"]);
    expect(insertedRoutineIds).toEqual(["New Guest Split 1"]);
  });
});

describe("CSV and Markdown exporters", () => {
  it("exports Hevy, Strong, Generic CSVs with exact headers, set-row counts, formula safety, and quick-form Markdown fallback", () => {
    const hevy = exportToHevyCsv(SAMPLE_DRAFT, "My Split");
    const hevyLines = hevy.split("\n");
    expect(hevyLines[0]).toBe(
      "title,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe"
    );
    // 3 sets Bench + 2 sets Formula = 5 set rows + 1 header = 6 lines
    expect(hevyLines).toHaveLength(6);
    expect(hevy).toContain("'=MaliciousFormula");
    expect(hevy).toContain(",8,");

    const strong = exportToStrongCsv(SAMPLE_DRAFT, "My Split", "2026-12-31");
    const strongLines = strong.split("\n");
    expect(strongLines[0]).toBe(
      "Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE"
    );
    expect(strongLines).toHaveLength(6);

    const generic = exportToGenericCsv(SAMPLE_DRAFT, "My Split");
    const genericLines = generic.split("\n");
    expect(genericLines[0]).toBe(
      "Split Title,Day,Exercise,Muscle Group,Sets,Reps,RIR/RPE"
    );
    // 2 exercises + 1 header = 3 lines
    expect(genericLines).toHaveLength(3);

    // Quick-form null draft returns "" for CSVs, valid Markdown for copy
    expect(exportToHevyCsv(null, "Quick Split")).toBe("");
    const analytics = computeVolumeAnalytics(SAMPLE_DRAFT, "intermediate");
    const md = exportRoutineMarkdown(null, analytics, null, [], {
      title: "Quick Form Split",
      quickFormSummary: {
        goalLabel: "Balanced Hypertrophy",
        daysPerWeekLabel: "4 days / week",
        priorityMuscleLabel: "Chest",
        experienceLevelLabel: "Intermediate",
      },
    });
    expect(md).toContain("# Quick Form Split");
    expect(md).toContain("Balanced Hypertrophy");
    expect(md).toContain("Weekly Direct-Sets Volume Analytics");
  });
});

describe("SQL Migration 20261231010000_user_routines_and_audits.sql", () => {
  it("enforces advisory-locked 10-split trigger, quick-form null draft support, and strict auth.uid() RLS", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../../supabase/migrations/20261231010000_user_routines_and_audits.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.user_routines");
    expect(sql).toContain("parsed_draft jsonb NULL");
    expect(sql).toContain("raw_text text NOT NULL DEFAULT ''");
    expect(sql).toContain("pg_advisory_xact_lock");
    expect(sql).toContain("enforce_user_routines_limit");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.routine_audits");
    expect(sql).toContain("REVOKE ALL ON TABLE public.user_routines FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("REVOKE ALL ON TABLE public.routine_audits FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("r.id = routine_id");
    expect(sql).toContain("r.user_id = (select auth.uid())");
  });
});
