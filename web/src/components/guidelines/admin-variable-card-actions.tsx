"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { GuidelineVariableForm } from "@/components/guidelines/guideline-variable-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertTriangle,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "@/components/ui/pixel-icons";
import { deleteGuidelineVariableAction } from "@/lib/actions/moderation";
import { mergeStudySelectorOptions } from "@/lib/study-selector";
import type {
  AnchorStudyOption,
  GuidelineWithAnchors,
} from "@/lib/queries/guidelines";

export interface AdminVariableCardActionsProps {
  guideline: GuidelineWithAnchors;
  anchorStudyOptions: AnchorStudyOption[];
}

export function AdminVariableCardActions({
  guideline,
  anchorStudyOptions,
}: AdminVariableCardActionsProps) {
  const router = useRouter();
  const { profile, loading } = useAccountProfile();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const editTitleId = useId();
  const deleteTitleId = useId();

  useEffect(() => {
    if (!isEditOpen && !isDeleteOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      if (isDeleteOpen && !deleting) {
        setIsDeleteOpen(false);
        setDeleteError(null);
      } else if (isEditOpen) {
        setIsEditOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isEditOpen, isDeleteOpen, deleting]);

  if (loading || !profile || profile.role !== "admin") {
    return null;
  }

  const primaryAnchorStudyId =
    Array.isArray(guideline.anchor_study_ids) &&
    guideline.anchor_study_ids.length > 0
      ? guideline.anchor_study_ids[0]
      : "";

  const mergedAnchorStudyOptions = mergeStudySelectorOptions(
    anchorStudyOptions,
    guideline.anchorStudies
  );

  async function handleConfirmDelete() {
    if (deleting) {
      return;
    }

    setDeleteError(null);
    setDeleting(true);

    try {
      const result = await deleteGuidelineVariableAction({
        guidelineId: guideline.id,
      });

      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }

      setIsDeleteOpen(false);
      router.refresh();
    } catch {
      setDeleteError(
        "Unexpected error while deleting indexed variable. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-divider pt-2.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            setIsDeleteOpen(false);
            setDeleteError(null);
            setIsEditOpen(true);
          }}
          aria-label={`Edit ${guideline.variable_name}`}
          className="font-mono text-[11px] uppercase tracking-wider"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>EDIT</span>
        </Button>

        <Button
          type="button"
          variant="warning"
          size="sm"
          onClick={() => {
            setIsEditOpen(false);
            setDeleteError(null);
            setIsDeleteOpen(true);
          }}
          aria-label={`Delete ${guideline.variable_name}`}
          className="font-mono text-[11px] uppercase tracking-wider"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>DELETE</span>
        </Button>
      </div>

      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-canvas/85 p-4">
          <Card
            variant="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={editTitleId}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-4 sm:p-5"
          >
            <GuidelineVariableForm
              mode="edit"
              initialValues={{
                guidelineId: guideline.id,
                slug: guideline.slug,
                variableName: guideline.variable_name,
                hub: guideline.hub,
                evidenceGrade: guideline.evidence_grade,
                practicalPrescription: guideline.practical_prescription,
                consensusSummary: guideline.consensus_summary,
                anchorStudyId: primaryAnchorStudyId,
              }}
              anchorStudyOptions={mergedAnchorStudyOptions}
              onCancel={() => setIsEditOpen(false)}
              onSuccess={() => setIsEditOpen(false)}
              dialogTitleId={editTitleId}
              closeAriaLabel={`Close edit dialog for ${guideline.variable_name}`}
            />
          </Card>
        </div>
      )}

      {isDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-canvas/85 p-4">
          <Card
            variant="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={deleteTitleId}
            className="w-full max-w-md space-y-4 p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2 border-b border-divider pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <h3
                  id={deleteTitleId}
                  className="font-pixel text-sm font-bold uppercase tracking-wider text-ink"
                >
                  DELETE INDEXED VARIABLE
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (!deleting) {
                    setIsDeleteOpen(false);
                    setDeleteError(null);
                  }
                }}
                disabled={deleting}
                aria-label={`Close delete confirmation for ${guideline.variable_name}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-body">
                Are you sure you want to permanently delete{" "}
                <span className="font-semibold text-ink">
                  {guideline.variable_name}
                </span>{" "}
                (<span className="font-mono text-xs">{guideline.slug}</span>)?
              </p>

              <p className="rounded-sm border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink">
                Warning: This action cannot be undone. Any linked Consensus
                Drift alerts for this variable will also be permanently removed.
              </p>

              {deleteError && (
                <p
                  role="alert"
                  className="rounded-sm border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
                >
                  {deleteError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setIsDeleteOpen(false);
                  setDeleteError(null);
                }}
                disabled={deleting}
                className="font-mono uppercase"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="warning"
                size="sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="font-pixel uppercase tracking-wider"
              >
                {deleting ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>DELETING...</span>
                  </>
                ) : (
                  <span>CONFIRM DELETE</span>
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
