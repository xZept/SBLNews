import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiCitationStudy } from "@/lib/queries/projections";
import type { ParsedSplitDraft } from "@/lib/routine-checkup/pre-parser";
import type {
  ExperienceLevel,
  RoutineCheckupOutput,
} from "@/lib/routine-checkup/schema";
import type { VolumeAnalyticsResult } from "@/lib/routine-checkup/volume-analytics";

export const MAX_CLOUD_ROUTINES = 10;

export const USER_ROUTINE_COLUMNS = `
  id,
  user_id,
  title,
  source_mode,
  raw_text,
  parsed_draft,
  v2_draft,
  weekly_frequency,
  experience_level,
  created_at,
  updated_at
` as const;

export const ROUTINE_AUDIT_COLUMNS = `
  id,
  routine_id,
  user_id,
  audit_kind,
  readiness_score,
  volume_analytics,
  audit_output,
  citations,
  created_at
` as const;

export interface SavedRoutineAuditRecord {
  id: string;
  routine_id: string;
  user_id: string;
  audit_kind: "deterministic" | "ai" | "hybrid_v2";
  readiness_score: number | null;
  volume_analytics: VolumeAnalyticsResult | null;
  audit_output: RoutineCheckupOutput | null;
  citations: AiCitationStudy[];
  created_at: string;
}

export interface SavedUserRoutine {
  id: string;
  user_id: string;
  title: string;
  source_mode: "paste" | "quick-form";
  raw_text: string;
  parsed_draft: ParsedSplitDraft | null;
  v2_draft: ParsedSplitDraft | null;
  weekly_frequency: number | null;
  experience_level: ExperienceLevel;
  created_at: string;
  updated_at: string;
  latest_audit: SavedRoutineAuditRecord | null;
}

export async function getUserRoutinesWithLatestAudit(
  supabase: SupabaseClient,
  userId: string
): Promise<SavedUserRoutine[]> {
  const { data: routineRows, error: routinesError } = await supabase
    .from("user_routines")
    .select(USER_ROUTINE_COLUMNS)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(MAX_CLOUD_ROUTINES);

  if (routinesError || !routineRows) {
    if (routinesError) {
      console.error("Failed to fetch user routines:", routinesError.message);
    }
    return [];
  }

  const routines = routineRows as unknown as Array<
    Omit<SavedUserRoutine, "latest_audit">
  >;
  if (routines.length === 0) {
    return [];
  }

  const routineIds = routines.map((r) => r.id);
  const { data: auditRows, error: auditsError } = await supabase
    .from("routine_audits")
    .select(ROUTINE_AUDIT_COLUMNS)
    .eq("user_id", userId)
    .in("routine_id", routineIds)
    .order("created_at", { ascending: false })
    .limit(30);

  const latestByRoutineId = new Map<string, SavedRoutineAuditRecord>();
  if (!auditsError && Array.isArray(auditRows)) {
    for (const row of auditRows as unknown as SavedRoutineAuditRecord[]) {
      if (!latestByRoutineId.has(row.routine_id)) {
        latestByRoutineId.set(row.routine_id, {
          ...row,
          citations: Array.isArray(row.citations) ? row.citations : [],
        });
      }
    }
  }

  return routines.map((r) => ({
    ...r,
    latest_audit: latestByRoutineId.get(r.id) ?? null,
  }));
}
