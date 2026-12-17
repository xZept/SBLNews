"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, X } from "@/components/ui/pixel-icons";
import { StudySearchSelector } from "@/components/ui/study-search-selector";
import {
  createGuidelineVariableAction,
  updateGuidelineVariableAction,
} from "@/lib/actions/moderation";
import { slugifyGuidelineVariableName } from "@/lib/validations/moderation";
import type { AnchorStudyOption } from "@/lib/queries/guidelines";
import type {
  EvidenceGradeType,
  GuidelineHubType,
} from "@/lib/queries/projections";

export interface GuidelineVariableFormInitialValues {
  guidelineId?: string;
  slug?: string;
  variableName?: string;
  hub?: GuidelineHubType;
  evidenceGrade?: EvidenceGradeType;
  practicalPrescription?: string;
  consensusSummary?: string;
  anchorStudyId?: string;
}

export interface GuidelineVariableFormProps {
  mode: "create" | "edit";
  initialValues?: GuidelineVariableFormInitialValues;
  anchorStudyOptions: AnchorStudyOption[];
  onCancel: () => void;
  onSuccess: (result: { message: string; slug?: string }) => void;
  dialogTitleId?: string;
  closeAriaLabel?: string;
}

const HUB_OPTIONS: readonly GuidelineHubType[] = [
  "Program Design & Volume",
  "Execution, Selection & Intensity",
  "Recovery, Nutrition & Progress",
];

const GRADE_OPTIONS: readonly { value: EvidenceGradeType; label: string }[] = [
  { value: "A", label: "Grade A (Strong Meta-Analytic)" },
  { value: "B", label: "Grade B (Moderate RCT)" },
  { value: "C", label: "Grade C (Emerging / Mixed)" },
  { value: "D", label: "Grade D (Preliminary)" },
];

export function GuidelineVariableForm({
  mode,
  initialValues,
  anchorStudyOptions,
  onCancel,
  onSuccess,
  dialogTitleId,
  closeAriaLabel,
}: GuidelineVariableFormProps) {
  const router = useRouter();
  const isEdit = mode === "edit";

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [variableName, setVariableName] = useState(
    initialValues?.variableName ?? ""
  );
  const [hub, setHub] = useState<GuidelineHubType>(
    initialValues?.hub ?? "Program Design & Volume"
  );
  const [evidenceGrade, setEvidenceGrade] = useState<EvidenceGradeType>(
    initialValues?.evidenceGrade ?? "A"
  );
  const [practicalPrescription, setPracticalPrescription] = useState(
    initialValues?.practicalPrescription ?? ""
  );
  const [consensusSummary, setConsensusSummary] = useState(
    initialValues?.consensusSummary ?? ""
  );
  const [anchorStudyId, setAnchorStudyId] = useState(
    initialValues?.anchorStudyId ?? ""
  );
  const [changelogNote, setChangelogNote] = useState("");

  const baseId = useId();
  const resolvedTitleId = dialogTitleId ?? `${baseId}-dialog-title`;
  const variableNameId = `${baseId}-variable-name`;
  const slugPreviewId = `${baseId}-slug-preview`;
  const hubId = `${baseId}-hub`;
  const gradeId = `${baseId}-grade`;
  const prescriptionId = `${baseId}-prescription`;
  const summaryId = `${baseId}-summary`;
  const anchorStudyFieldId = `${baseId}-anchor-study`;
  const changelogNoteId = `${baseId}-changelog-note`;

  const slugDisplayValue = isEdit
    ? initialValues?.slug || "—"
    : slugifyGuidelineVariableName(variableName) || "—";
  const hasError = Boolean(errorMsg);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const trimmedNote = changelogNote.trim();
      const result = isEdit
        ? await updateGuidelineVariableAction({
            guidelineId: initialValues?.guidelineId ?? "",
            variableName,
            hub,
            evidenceGrade,
            practicalPrescription,
            consensusSummary,
            anchorStudyId: anchorStudyId || "",
            changelogNote: trimmedNote ? changelogNote : undefined,
          })
        : await createGuidelineVariableAction({
            variableName,
            hub,
            evidenceGrade,
            practicalPrescription,
            consensusSummary,
            anchorStudyId: anchorStudyId || "",
            initialChangelogNote: trimmedNote ? changelogNote : undefined,
          });

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      onSuccess({ message: result.message, slug: result.slug });
      router.refresh();
    } catch {
      setErrorMsg(
        isEdit
          ? "Unexpected error while updating indexed variable. Please try again."
          : "Unexpected error while publishing indexed variable. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-divider pb-3">
        <div className="space-y-1">
          <h3
            id={resolvedTitleId}
            className="font-pixel text-sm sm:text-base font-bold uppercase tracking-wider text-ink"
          >
            {isEdit ? "EDIT INDEXED VARIABLE" : "NEW INDEXED VARIABLE"}
          </h3>
          <p className="font-mono text-xs text-muted">
            {isEdit
              ? "Update guideline details and prepend a changelog entry. Slug and display order remain immutable."
              : "Publish a new training guideline to the Living Evidence Matrix and enable Gemini pipeline slug matching."}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCancel}
          disabled={submitting}
          aria-label={
            closeAriaLabel ??
            (isEdit
              ? "Close variable edit dialog"
              : "Close variable creation dialog")
          }
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={variableNameId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Variable Name *
          </label>
          <Input
            id={variableNameId}
            name="variableName"
            required
            minLength={3}
            maxLength={80}
            value={variableName}
            onChange={(e) => setVariableName(e.target.value)}
            placeholder="e.g., Tempo & Eccentric Control"
            disabled={submitting}
            aria-invalid={
              hasError && variableName.trim().length < 3 ? true : undefined
            }
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={slugPreviewId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            {isEdit
              ? "Immutable Slug (Locked)"
              : "Slug Preview (Auto-Generated)"}
          </label>
          <input
            id={slugPreviewId}
            type="text"
            readOnly
            tabIndex={-1}
            value={slugDisplayValue}
            aria-readonly="true"
            className="flex h-10 w-full rounded-sm border-2 border-divider bg-canvas px-3 py-2 font-mono text-xs font-semibold text-muted"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={hubId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Core Evidence Hub *
          </label>
          <select
            id={hubId}
            name="hub"
            value={hub}
            onChange={(e) => setHub(e.target.value as GuidelineHubType)}
            disabled={submitting}
            className="flex h-10 w-full rounded-sm border-2 border-border bg-surface px-3 py-2 font-mono text-sm font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50"
          >
            {HUB_OPTIONS.map((hubOption) => (
              <option key={hubOption} value={hubOption}>
                {hubOption}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={gradeId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Evidence Grade *
          </label>
          <select
            id={gradeId}
            name="evidenceGrade"
            value={evidenceGrade}
            onChange={(e) =>
              setEvidenceGrade(e.target.value as EvidenceGradeType)
            }
            disabled={submitting}
            className="flex h-10 w-full rounded-sm border-2 border-border bg-surface px-3 py-2 font-mono text-sm font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50"
          >
            {GRADE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={prescriptionId}
          className="block font-mono text-xs font-semibold uppercase text-muted"
        >
          Practical Prescription *
        </label>
        <textarea
          id={prescriptionId}
          name="practicalPrescription"
          required
          minLength={3}
          maxLength={500}
          rows={2}
          value={practicalPrescription}
          onChange={(e) => setPracticalPrescription(e.target.value)}
          placeholder="e.g., 2–4 sec controlled eccentric with explosive concentric intent"
          disabled={submitting}
          aria-invalid={
            hasError && practicalPrescription.trim().length < 3
              ? true
              : undefined
          }
          className="w-full rounded-sm border-2 border-border bg-surface p-3 font-sans text-sm text-ink shadow-control placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={summaryId}
          className="block font-mono text-xs font-semibold uppercase text-muted"
        >
          Consensus Summary *
        </label>
        <textarea
          id={summaryId}
          name="consensusSummary"
          required
          minLength={10}
          maxLength={2000}
          rows={3}
          value={consensusSummary}
          onChange={(e) => setConsensusSummary(e.target.value)}
          placeholder="Summarize the current meta-analytic and RCT consensus for this training variable..."
          disabled={submitting}
          aria-invalid={
            hasError && consensusSummary.trim().length < 10 ? true : undefined
          }
          className="w-full rounded-sm border-2 border-border bg-surface p-3 font-sans text-sm text-ink shadow-control placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={anchorStudyFieldId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Anchor Study (Optional)
          </label>
          <StudySearchSelector
            id={anchorStudyFieldId}
            name="anchorStudyId"
            options={anchorStudyOptions}
            value={anchorStudyId}
            onChange={setAnchorStudyId}
            allowClear={true}
            disabled={submitting}
            placeholder="None (optional) — search by title, creator, or year..."
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={changelogNoteId}
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            {isEdit
              ? "Changelog Note (Optional)"
              : "Initial Changelog Note (Optional)"}
          </label>
          <Input
            id={changelogNoteId}
            name={isEdit ? "changelogNote" : "initialChangelogNote"}
            maxLength={500}
            value={changelogNote}
            onChange={(e) => setChangelogNote(e.target.value)}
            placeholder={
              isEdit
                ? "Defaults to administrator update note if left blank"
                : "Defaults to initial publication note if left blank"
            }
            disabled={submitting}
            aria-invalid={
              hasError &&
              changelogNote.trim().length > 0 &&
              changelogNote.trim().length < 3
                ? true
                : undefined
            }
          />
        </div>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-sm border-2 border-accent-ink bg-badge-abstract px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
        >
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onCancel}
          disabled={submitting}
          className="font-mono uppercase"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={submitting}
          className="font-pixel uppercase tracking-wider"
        >
          {submitting ? (
            <>
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              <span>{isEdit ? "SAVING..." : "PUBLISHING..."}</span>
            </>
          ) : (
            <span>{isEdit ? "SAVE CHANGES" : "PUBLISH VARIABLE"}</span>
          )}
        </Button>
      </div>
    </form>
  );
}
