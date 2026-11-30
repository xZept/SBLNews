"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Check, Loader2, X } from "@/components/ui/pixel-icons";
import { createGuidelineVariableAction } from "@/lib/actions/moderation";
import { slugifyGuidelineVariableName } from "@/lib/validations/moderation";
import type { AnchorStudyOption } from "@/lib/queries/guidelines";
import type {
  EvidenceGradeType,
  GuidelineHubType,
} from "@/lib/queries/projections";

export interface AdminAddVariablePanelProps {
  anchorStudyOptions: AnchorStudyOption[];
}

const HUB_OPTIONS: readonly GuidelineHubType[] = [
  "Hypertrophy",
  "Maximal Strength",
  "Recovery & Nutrition",
];

const GRADE_OPTIONS: readonly { value: EvidenceGradeType; label: string }[] = [
  { value: "A", label: "Grade A (Strong Meta-Analytic)" },
  { value: "B", label: "Grade B (Moderate RCT)" },
  { value: "C", label: "Grade C (Emerging / Mixed)" },
  { value: "D", label: "Grade D (Preliminary)" },
];

export function AdminAddVariablePanel({
  anchorStudyOptions,
}: AdminAddVariablePanelProps) {
  const router = useRouter();
  const { profile, loading } = useAccountProfile();

  const [isOpen, setIsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [variableName, setVariableName] = useState("");
  const [hub, setHub] = useState<GuidelineHubType>("Hypertrophy");
  const [evidenceGrade, setEvidenceGrade] = useState<EvidenceGradeType>("A");
  const [practicalPrescription, setPracticalPrescription] = useState("");
  const [consensusSummary, setConsensusSummary] = useState("");
  const [anchorStudyId, setAnchorStudyId] = useState("");
  const [initialChangelogNote, setInitialChangelogNote] = useState("");

  const baseId = useId();
  const variableNameId = `${baseId}-variable-name`;
  const slugPreviewId = `${baseId}-slug-preview`;
  const hubId = `${baseId}-hub`;
  const gradeId = `${baseId}-grade`;
  const prescriptionId = `${baseId}-prescription`;
  const summaryId = `${baseId}-summary`;
  const anchorStudyFieldId = `${baseId}-anchor-study`;
  const changelogNoteId = `${baseId}-changelog-note`;

  if (loading || !profile || profile.role !== "admin") {
    return null;
  }

  const previewSlug = slugifyGuidelineVariableName(variableName);
  const hasError = Boolean(errorMsg);

  function resetForm() {
    setVariableName("");
    setHub("Hypertrophy");
    setEvidenceGrade("A");
    setPracticalPrescription("");
    setConsensusSummary("");
    setAnchorStudyId("");
    setInitialChangelogNote("");
  }

  function handleToggleOpen() {
    if (submitting) {
      return;
    }
    setErrorMsg(null);
    if (!isOpen) {
      setStatusMsg(null);
    }
    setIsOpen((prev) => !prev);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);

    try {
      const result = await createGuidelineVariableAction({
        variableName,
        hub,
        evidenceGrade,
        practicalPrescription,
        consensusSummary,
        anchorStudyId: anchorStudyId || "",
        initialChangelogNote: initialChangelogNote.trim()
          ? initialChangelogNote
          : undefined,
      });

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      resetForm();
      setIsOpen(false);
      setStatusMsg(
        result.slug
          ? `${result.message} (${result.slug})`
          : result.message
      );
      router.refresh();
    } catch {
      setErrorMsg(
        "Unexpected error while publishing indexed variable. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleToggleOpen}
          aria-expanded={isOpen}
          disabled={submitting}
          className="font-pixel uppercase tracking-wider"
        >
          {isOpen ? "CLOSE FORM" : "+ ADD VARIABLE"}
        </Button>

        {statusMsg && !isOpen && (
          <p
            role="status"
            className="inline-flex items-center gap-1.5 rounded-sm border-2 border-accent-ink bg-badge-fulltext px-3 py-1 font-mono text-xs font-semibold text-accent-ink"
          >
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </p>
        )}
      </div>

      {isOpen && (
        <Card
          variant="dialog"
          role="dialog"
          aria-labelledby={`${baseId}-dialog-title`}
          className="p-4 sm:p-5"
        >
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-divider pb-3">
              <div className="space-y-1">
                <h3
                  id={`${baseId}-dialog-title`}
                  className="font-pixel text-sm sm:text-base font-bold uppercase tracking-wider text-ink"
                >
                  NEW INDEXED VARIABLE
                </h3>
                <p className="font-mono text-xs text-muted">
                  Publish a new training guideline to the Living Evidence Matrix
                  and enable Gemini pipeline slug matching.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleToggleOpen}
                disabled={submitting}
                aria-label="Close variable creation dialog"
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
                  aria-invalid={hasError && !previewSlug ? true : undefined}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={slugPreviewId}
                  className="block font-mono text-xs font-semibold uppercase text-muted"
                >
                  Slug Preview (Auto-Generated)
                </label>
                <input
                  id={slugPreviewId}
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={previewSlug || "—"}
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
                  hasError && consensusSummary.trim().length < 10
                    ? true
                    : undefined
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
                <select
                  id={anchorStudyFieldId}
                  name="anchorStudyId"
                  value={anchorStudyId}
                  onChange={(e) => setAnchorStudyId(e.target.value)}
                  disabled={submitting}
                  className="flex h-10 w-full rounded-sm border-2 border-border bg-surface px-3 py-2 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">None (optional)</option>
                  {anchorStudyOptions.map((study) => (
                    <option key={study.id} value={study.id}>
                      {study.title} ({study.journal}, {study.publication_year})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={changelogNoteId}
                  className="block font-mono text-xs font-semibold uppercase text-muted"
                >
                  Initial Changelog Note (Optional)
                </label>
                <Input
                  id={changelogNoteId}
                  name="initialChangelogNote"
                  maxLength={500}
                  value={initialChangelogNote}
                  onChange={(e) => setInitialChangelogNote(e.target.value)}
                  placeholder="Defaults to initial publication note if left blank"
                  disabled={submitting}
                  aria-invalid={
                    hasError &&
                    initialChangelogNote.trim().length > 0 &&
                    initialChangelogNote.trim().length < 3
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
                onClick={handleToggleOpen}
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
                    <span>PUBLISHING...</span>
                  </>
                ) : (
                  <span>PUBLISH VARIABLE</span>
                )}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
