"use server";

import { revalidatePath } from "next/cache";
import { normalizePastedRoutine } from "@/lib/routine-checkup/normalizer";
import {
  MAX_CLOUD_ROUTINES,
  ROUTINE_AUDIT_COLUMNS,
  USER_ROUTINE_COLUMNS,
  getUserRoutinesWithLatestAudit,
  type SavedRoutineAuditRecord,
  type SavedUserRoutine,
} from "@/lib/queries/routines";
import { createClient } from "@/lib/supabase/server";
import {
  DeleteRoutineSchema,
  RenameRoutineSchema,
  SaveRoutineAuditSchema,
  SaveRoutineSchema,
  SyncGuestRoutinesSchema,
  type DeleteRoutineInput,
  type RenameRoutineInput,
  type SaveRoutineAuditInput,
  type SaveRoutineInput,
  type SyncGuestRoutinesInput,
} from "@/lib/validations/routines";

export type RoutineActionErrorCode =
  | "AUTH_REQUIRED"
  | "VALIDATION_ERROR"
  | "LIMIT_REACHED"
  | "NOT_FOUND"
  | "DB_ERROR";

export type LoadSavedRoutinesResult =
  | { ok: true; routines: SavedUserRoutine[] }
  | { ok: false; error: RoutineActionErrorCode; message: string };

export type SaveRoutineResult =
  | { ok: true; routine: SavedUserRoutine }
  | { ok: false; error: RoutineActionErrorCode; message: string };

export type RenameRoutineResult =
  | { ok: true; routineId: string; title: string }
  | { ok: false; error: RoutineActionErrorCode; message: string };

export type DeleteRoutineResult =
  | { ok: true; routineId: string }
  | { ok: false; error: RoutineActionErrorCode; message: string };

export type SaveRoutineAuditResult =
  | { ok: true; audit: SavedRoutineAuditRecord }
  | { ok: false; error: RoutineActionErrorCode; message: string };

export type SyncGuestRoutinesResult =
  | {
      ok: true;
      importedIds: string[];
      skippedDuplicateIds: string[];
      overflowIds: string[];
      routines: SavedUserRoutine[];
    }
  | { ok: false; error: RoutineActionErrorCode; message: string };

function buildRoutineDedupSignature(
  title: string,
  sourceMode: string,
  rawText: string
): string {
  const normTitle = title.trim().replace(/\s+/g, " ").toLowerCase();
  const normText = normalizePastedRoutine(rawText)
    .replace(/\s+/g, " ")
    .toLowerCase();
  return `${normTitle}::${sourceMode}::${normText}`;
}

function isLimitReachedError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "P0001" ||
    Boolean(error.message?.toLowerCase().includes("maximum 10 splits"))
  );
}

export async function loadSavedRoutinesAction(): Promise<LoadSavedRoutinesResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to view your saved cloud splits.",
    };
  }

  const routines = await getUserRoutinesWithLatestAudit(supabase, user.id);
  return { ok: true, routines };
}

export async function saveRoutineAction(
  input: SaveRoutineInput
): Promise<SaveRoutineResult> {
  const parsed = SaveRoutineSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid routine payload.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to save up to 10 splits to your account.",
    };
  }

  const data = parsed.data;
  const payload = {
    user_id: user.id,
    title: data.title,
    source_mode: data.sourceMode,
    raw_text: data.sourceMode === "quick-form" ? data.rawText : data.rawText,
    parsed_draft: data.sourceMode === "quick-form" ? data.parsedDraft ?? null : data.parsedDraft,
    v2_draft: data.v2Draft ?? null,
    weekly_frequency: data.weeklyFrequency ?? null,
    experience_level: data.experienceLevel,
  };

  let savedRow: Omit<SavedUserRoutine, "latest_audit"> | null = null;

  if (data.id) {
    const { data: updated, error: updateError } = await supabase
      .from("user_routines")
      .update({
        title: payload.title,
        source_mode: payload.source_mode,
        raw_text: payload.raw_text,
        parsed_draft: payload.parsed_draft,
        v2_draft: payload.v2_draft,
        weekly_frequency: payload.weekly_frequency,
        experience_level: payload.experience_level,
      })
      .eq("id", data.id)
      .eq("user_id", user.id)
      .select(USER_ROUTINE_COLUMNS)
      .maybeSingle();

    if (updateError) {
      return {
        ok: false,
        error: "DB_ERROR",
        message: "Failed to update saved split.",
      };
    }
    if (!updated) {
      return {
        ok: false,
        error: "NOT_FOUND",
        message: "Saved split not found.",
      };
    }
    savedRow = updated as unknown as Omit<SavedUserRoutine, "latest_audit">;
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("user_routines")
      .insert(payload)
      .select(USER_ROUTINE_COLUMNS)
      .single();

    if (insertError || !inserted) {
      if (isLimitReachedError(insertError)) {
        return {
          ok: false,
          error: "LIMIT_REACHED",
          message:
            "You have reached the 10-split account limit. Delete an older split to save a new one.",
        };
      }
      return {
        ok: false,
        error: "DB_ERROR",
        message: "Failed to save workout split.",
      };
    }
    savedRow = inserted as unknown as Omit<SavedUserRoutine, "latest_audit">;
  }

  let latestAudit: SavedRoutineAuditRecord | null = null;
  if (data.auditSnapshot) {
    const { data: auditRow, error: auditError } = await supabase
      .from("routine_audits")
      .insert({
        routine_id: savedRow.id,
        user_id: user.id,
        audit_kind: data.auditSnapshot.auditKind,
        readiness_score: data.auditSnapshot.readinessScore ?? null,
        volume_analytics: data.auditSnapshot.volumeAnalytics ?? null,
        audit_output: data.auditSnapshot.auditOutput ?? null,
        citations: data.auditSnapshot.citations ?? [],
      })
      .select(ROUTINE_AUDIT_COLUMNS)
      .single();

    if (!auditError && auditRow) {
      latestAudit = auditRow as unknown as SavedRoutineAuditRecord;
    }
  }

  revalidatePath("/routine-checkup");
  revalidatePath("/");

  return {
    ok: true,
    routine: {
      ...savedRow,
      latest_audit: latestAudit,
    },
  };
}

export async function renameRoutineAction(
  input: RenameRoutineInput
): Promise<RenameRoutineResult> {
  const parsed = RenameRoutineSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid split title.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to rename saved splits.",
    };
  }

  const { data: updated, error } = await supabase
    .from("user_routines")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.routineId)
    .eq("user_id", user.id)
    .select("id, title")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to rename saved split.",
    };
  }
  if (!updated) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Saved split not found.",
    };
  }

  revalidatePath("/routine-checkup");
  return {
    ok: true,
    routineId: updated.id as string,
    title: updated.title as string,
  };
}

export async function deleteRoutineAction(
  input: DeleteRoutineInput
): Promise<DeleteRoutineResult> {
  const parsed = DeleteRoutineSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid routine ID.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to manage saved splits.",
    };
  }

  const { error } = await supabase
    .from("user_routines")
    .delete()
    .eq("id", parsed.data.routineId)
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to delete saved split.",
    };
  }

  revalidatePath("/routine-checkup");
  return { ok: true, routineId: parsed.data.routineId };
}

export async function saveRoutineAuditAction(
  input: SaveRoutineAuditInput
): Promise<SaveRoutineAuditResult> {
  const parsed = SaveRoutineAuditSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid audit snapshot.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to save audit snapshots.",
    };
  }

  const { data: inserted, error } = await supabase
    .from("routine_audits")
    .insert({
      routine_id: parsed.data.routineId,
      user_id: user.id,
      audit_kind: parsed.data.auditKind,
      readiness_score: parsed.data.readinessScore ?? null,
      volume_analytics: parsed.data.volumeAnalytics ?? null,
      audit_output: parsed.data.auditOutput ?? null,
      citations: parsed.data.citations ?? [],
    })
    .select(ROUTINE_AUDIT_COLUMNS)
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to save audit snapshot.",
    };
  }

  revalidatePath("/routine-checkup");
  return {
    ok: true,
    audit: inserted as unknown as SavedRoutineAuditRecord,
  };
}

/**
 * Deduplicates guest localStorage splits against existing cloud splits and
 * imports up to `MAX_CLOUD_ROUTINES - existingCount`. Any unsynced overflow
 * IDs are returned in `overflowIds` so the caller preserves them in localStorage.
 */
export async function syncGuestRoutinesAction(
  input: SyncGuestRoutinesInput
): Promise<SyncGuestRoutinesResult> {
  const parsed = SyncGuestRoutinesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid guest routines.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to sync guest splits.",
    };
  }

  const { data: existingRows, error: existingErr } = await supabase
    .from("user_routines")
    .select("id, title, source_mode, raw_text")
    .eq("user_id", user.id)
    .limit(MAX_CLOUD_ROUTINES);

  if (existingErr || !existingRows) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to inspect existing cloud routines.",
    };
  }

  const seenSignatures = new Set<string>(
    existingRows.map((row) =>
      buildRoutineDedupSignature(
        String(row.title ?? ""),
        String(row.source_mode ?? "paste"),
        String(row.raw_text ?? "")
      )
    )
  );

  let remainingSlots = Math.max(0, MAX_CLOUD_ROUTINES - existingRows.length);
  const importedIds: string[] = [];
  const skippedDuplicateIds: string[] = [];
  const overflowIds: string[] = [];

  for (const guestItem of parsed.data.routines) {
    const signature = buildRoutineDedupSignature(
      guestItem.title,
      guestItem.sourceMode,
      guestItem.rawText
    );

    if (seenSignatures.has(signature)) {
      skippedDuplicateIds.push(guestItem.id);
      continue;
    }

    if (remainingSlots <= 0) {
      overflowIds.push(guestItem.id);
      continue;
    }

    const { data: inserted, error: insertErr } = await supabase
      .from("user_routines")
      .insert({
        user_id: user.id,
        title: guestItem.title,
        source_mode: guestItem.sourceMode,
        raw_text: guestItem.rawText,
        parsed_draft: guestItem.parsedDraft ?? null,
        v2_draft: guestItem.v2Draft ?? null,
        weekly_frequency: guestItem.weeklyFrequency ?? null,
        experience_level: guestItem.experienceLevel,
      })
      .select("id")
      .single();

    if (insertErr || !inserted) {
      if (isLimitReachedError(insertErr)) {
        remainingSlots = 0;
        overflowIds.push(guestItem.id);
        continue;
      }
      overflowIds.push(guestItem.id);
      continue;
    }

    seenSignatures.add(signature);
    remainingSlots -= 1;
    importedIds.push(guestItem.id);

    if (guestItem.lastAudit) {
      await supabase.from("routine_audits").insert({
        routine_id: inserted.id as string,
        user_id: user.id,
        audit_kind: guestItem.lastAudit.auditKind,
        readiness_score: guestItem.lastAudit.readinessScore ?? null,
        volume_analytics: guestItem.lastAudit.volumeAnalytics ?? null,
        audit_output: guestItem.lastAudit.auditOutput ?? null,
        citations: guestItem.lastAudit.citations ?? [],
      });
    }
  }

  const routines = await getUserRoutinesWithLatestAudit(supabase, user.id);

  if (importedIds.length > 0) {
    revalidatePath("/routine-checkup");
    revalidatePath("/");
  }

  return {
    ok: true,
    importedIds,
    skippedDuplicateIds,
    overflowIds,
    routines,
  };
}
