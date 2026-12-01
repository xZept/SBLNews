"use server";

import { revalidatePath } from "next/cache";
import { AdminAuthError, assertAdmin } from "@/lib/supabase/admin-guard";
import type { GuidelineChangelogEntry } from "@/lib/queries/projections";
import {
  AddSecondaryCommentarySchema,
  CreateGuidelineVariableSchema,
  DeleteGuidelineVariableSchema,
  ModerateStudySchema,
  ResolveConsensusDriftSchema,
  UpdateGuidelineVariableSchema,
  mergePrimaryAnchorStudy,
  slugifyGuidelineVariableName,
  type AddSecondaryCommentaryInput,
  type CreateGuidelineVariableInput,
  type DeleteGuidelineVariableInput,
  type ModerateStudyInput,
  type ResolveConsensusDriftInput,
  type UpdateGuidelineVariableInput,
} from "@/lib/validations/moderation";

export type ModerationActionResult =
  | { ok: true; message: string; slug?: string }
  | {
      ok: false;
      error: "UNAUTHORIZED" | "FORBIDDEN" | "VALIDATION_ERROR" | "DB_ERROR";
      message: string;
    };

function mapAuthError(err: unknown): ModerationActionResult {
  if (err instanceof AdminAuthError) {
    return {
      ok: false,
      error: err.statusCode === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      message: err.message,
    };
  }
  return {
    ok: false,
    error: "FORBIDDEN",
    message: "Administrator privileges required.",
  };
}

export async function moderateStudyAction(
  input: ModerateStudyInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = ModerateStudySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid moderation request",
    };
  }

  const { studyId, decision } = parsed.data;
  const { error } = await adminCtx.supabase
    .from("studies")
    .update({ publication_status: decision })
    .eq("id", studyId);

  if (error) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to update study publication status.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/study/${studyId}`);
  revalidatePath("/admin/review");

  return {
    ok: true,
    message:
      decision === "published"
        ? "Study approved and published to feed."
        : "Study rejected.",
  };
}

export async function resolveConsensusDriftAction(
  input: ResolveConsensusDriftInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = ResolveConsensusDriftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid drift resolution",
    };
  }

  const {
    alertId,
    decision,
    reviewerNotes,
    updatedEvidenceGrade,
    updatedConsensusSummary,
    updatedPracticalPrescription,
  } = parsed.data;

  const { data: alert, error: alertFetchError } = await adminCtx.supabase
    .from("consensus_drift_alerts")
    .select("id, guideline_id, trigger_study_id, status")
    .eq("id", alertId)
    .maybeSingle();

  if (alertFetchError || !alert) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Consensus Drift alert not found.",
    };
  }

  if (alert.status !== "pending") {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: "This Consensus Drift alert has already been resolved.",
    };
  }

  const nowIso = new Date().toISOString();

  if (decision === "approved") {
    const { data: guideline, error: guidelineFetchError } =
      await adminCtx.supabase
        .from("guidelines")
        .select("id, anchor_study_ids, changelog, practical_prescription")
        .eq("id", alert.guideline_id)
        .maybeSingle();

    if (guidelineFetchError || !guideline) {
      return {
        ok: false,
        error: "DB_ERROR",
        message: "Target guideline not found.",
      };
    }

    const existingAnchors = Array.isArray(guideline.anchor_study_ids)
      ? (guideline.anchor_study_ids as string[])
      : [];
    const nextAnchorIds = Array.from(
      new Set([...existingAnchors, alert.trigger_study_id as string])
    );

    const existingChangelog = Array.isArray(guideline.changelog)
      ? (guideline.changelog as GuidelineChangelogEntry[])
      : [];
    const nextChangelog: GuidelineChangelogEntry[] = [
      {
        updated_at: nowIso,
        summary: reviewerNotes,
        study_id: alert.trigger_study_id as string,
      },
      ...existingChangelog,
    ];

    const { error: guidelineUpdateError } = await adminCtx.supabase
      .from("guidelines")
      .update({
        evidence_grade: updatedEvidenceGrade,
        consensus_summary: updatedConsensusSummary,
        practical_prescription:
          updatedPracticalPrescription ?? guideline.practical_prescription,
        anchor_study_ids: nextAnchorIds,
        changelog: nextChangelog,
        updated_at: nowIso,
      })
      .eq("id", alert.guideline_id);

    if (guidelineUpdateError) {
      return {
        ok: false,
        error: "DB_ERROR",
        message: "Failed to update Living Evidence Matrix guideline.",
      };
    }
  }

  const { error: alertUpdateError } = await adminCtx.supabase
    .from("consensus_drift_alerts")
    .update({
      status: decision,
      reviewer_id: adminCtx.user.id,
      reviewer_notes: reviewerNotes,
      resolved_at: nowIso,
    })
    .eq("id", alertId);

  if (alertUpdateError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to update Consensus Drift alert status.",
    };
  }

  revalidatePath("/");
  revalidatePath("/guidelines");
  revalidatePath(`/study/${alert.trigger_study_id}`);
  revalidatePath("/admin/review");

  return {
    ok: true,
    message:
      decision === "approved"
        ? "Consensus Drift approved and Living Evidence Matrix updated."
        : "Consensus Drift alert dismissed.",
  };
}

export async function addSecondaryCommentaryAction(
  input: AddSecondaryCommentaryInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = AddSecondaryCommentarySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Invalid secondary commentary input",
    };
  }

  const { studyId, platform, creatorName, title, url } = parsed.data;

  const { error } = await adminCtx.supabase
    .from("secondary_commentaries")
    .insert({
      study_id: studyId,
      platform,
      creator_name: creatorName,
      title,
      url,
    });

  if (error) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to attach secondary commentary.",
    };
  }

  revalidatePath("/");
  revalidatePath("/guidelines");
  revalidatePath(`/study/${studyId}`);
  revalidatePath("/admin/review");

  return {
    ok: true,
    message: "Secondary commentary attached to study thread.",
  };
}

export async function createGuidelineVariableAction(
  input: CreateGuidelineVariableInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = CreateGuidelineVariableSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Invalid guideline variable input",
    };
  }

  const {
    variableName,
    hub,
    evidenceGrade,
    practicalPrescription,
    consensusSummary,
    anchorStudyId: rawAnchorStudyId,
    initialChangelogNote: rawInitialChangelogNote,
  } = parsed.data;

  const slug = slugifyGuidelineVariableName(variableName);
  if (!slug) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        "Variable name must contain at least 2 alphanumeric characters to form a valid slug.",
    };
  }

  const { data: existingGuideline, error: existingError } =
    await adminCtx.supabase
      .from("guidelines")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

  if (existingError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to check existing guideline variables.",
    };
  }

  if (existingGuideline) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: `A guideline variable with identifier '${slug}' already exists.`,
    };
  }

  const anchorStudyId = rawAnchorStudyId || "";
  if (anchorStudyId) {
    const { data: anchorStudy, error: anchorError } = await adminCtx.supabase
      .from("studies")
      .select("id")
      .eq("id", anchorStudyId)
      .eq("publication_status", "published")
      .maybeSingle();

    if (anchorError || !anchorStudy) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        message: "Selected anchor study is not published or does not exist.",
      };
    }
  }

  const { data: maxRow, error: maxOrderError } = await adminCtx.supabase
    .from("guidelines")
    .select("display_order")
    .order("display_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (maxOrderError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to determine guideline display order.",
    };
  }

  const nextDisplayOrder = (maxRow?.display_order ?? 0) + 1;
  const nowIso = new Date().toISOString();
  const initialChangelogNote = rawInitialChangelogNote?.trim() || "";
  const changelog: GuidelineChangelogEntry[] = [
    {
      updated_at: nowIso,
      summary:
        initialChangelogNote ||
        "Initial guideline variable published to the Living Evidence Matrix.",
      study_id: anchorStudyId || null,
    },
  ];

  const { error: insertError } = await adminCtx.supabase
    .from("guidelines")
    .insert({
      slug,
      hub,
      variable_name: variableName,
      display_order: nextDisplayOrder,
      evidence_grade: evidenceGrade,
      practical_prescription: practicalPrescription,
      consensus_summary: consensusSummary,
      anchor_study_ids: anchorStudyId ? [anchorStudyId] : [],
      changelog,
      updated_at: nowIso,
    });

  if (insertError) {
    if (insertError.code === "23505") {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        message: `A guideline variable with identifier '${slug}' already exists.`,
      };
    }
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to publish indexed variable to Living Evidence Matrix.",
    };
  }

  revalidatePath("/guidelines");
  revalidatePath("/admin/review");

  return {
    ok: true,
    message: "Indexed variable published to Living Evidence Matrix.",
    slug,
  };
}

export async function updateGuidelineVariableAction(
  input: UpdateGuidelineVariableInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = UpdateGuidelineVariableSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Invalid guideline variable update",
    };
  }

  const {
    guidelineId,
    variableName,
    hub,
    evidenceGrade,
    practicalPrescription,
    consensusSummary,
    anchorStudyId: rawAnchorStudyId,
    changelogNote: rawChangelogNote,
  } = parsed.data;

  const { data: existing, error: fetchError } = await adminCtx.supabase
    .from("guidelines")
    .select("id, slug, anchor_study_ids, changelog")
    .eq("id", guidelineId)
    .maybeSingle();

  if (fetchError || !existing) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Guideline variable not found.",
    };
  }

  const anchorStudyId = rawAnchorStudyId || "";
  if (anchorStudyId) {
    const { data: anchorStudy, error: anchorError } = await adminCtx.supabase
      .from("studies")
      .select("id")
      .eq("id", anchorStudyId)
      .eq("publication_status", "published")
      .maybeSingle();

    if (anchorError || !anchorStudy) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        message: "Selected anchor study is not published or does not exist.",
      };
    }
  }

  const existingAnchors = Array.isArray(existing.anchor_study_ids)
    ? (existing.anchor_study_ids as string[])
    : [];
  const nextAnchorIds = mergePrimaryAnchorStudy(existingAnchors, anchorStudyId);

  const nowIso = new Date().toISOString();
  const changelogNote = rawChangelogNote?.trim() || "";
  const existingChangelog = Array.isArray(existing.changelog)
    ? (existing.changelog as GuidelineChangelogEntry[])
    : [];
  const nextChangelog: GuidelineChangelogEntry[] = [
    {
      updated_at: nowIso,
      summary: changelogNote || "Guideline variable updated by administrator.",
      study_id: anchorStudyId || null,
    },
    ...existingChangelog,
  ];

  const { error: updateError } = await adminCtx.supabase
    .from("guidelines")
    .update({
      variable_name: variableName,
      hub,
      evidence_grade: evidenceGrade,
      practical_prescription: practicalPrescription,
      consensus_summary: consensusSummary,
      anchor_study_ids: nextAnchorIds,
      changelog: nextChangelog,
      updated_at: nowIso,
    })
    .eq("id", guidelineId);

  if (updateError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to update indexed variable in Living Evidence Matrix.",
    };
  }

  revalidatePath("/guidelines");
  revalidatePath("/admin/review");

  return {
    ok: true,
    message: "Indexed variable updated in Living Evidence Matrix.",
    slug: existing.slug as string,
  };
}

export async function deleteGuidelineVariableAction(
  input: DeleteGuidelineVariableInput
): Promise<ModerationActionResult> {
  let adminCtx;
  try {
    adminCtx = await assertAdmin();
  } catch (err) {
    return mapAuthError(err);
  }

  const parsed = DeleteGuidelineVariableSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Invalid guideline variable ID",
    };
  }

  const { data: deleted, error: deleteError } = await adminCtx.supabase
    .from("guidelines")
    .delete()
    .eq("id", parsed.data.guidelineId)
    .select("id, slug")
    .maybeSingle();

  if (deleteError || !deleted) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Guideline variable not found or already deleted.",
    };
  }

  revalidatePath("/guidelines");
  revalidatePath("/admin/review");

  return {
    ok: true,
    message: "Indexed variable deleted from Living Evidence Matrix.",
    slug: deleted.slug as string,
  };
}
