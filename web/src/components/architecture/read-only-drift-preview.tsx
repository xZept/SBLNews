"use client";

import * as React from "react";
import { AlertTriangle, Check, ShieldCheck } from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface IllustrativeDriftSample {
  id: string;
  variableName: string;
  hub: string;
  driftType: "update_proposal" | "conflict_detected";
  creatorName: string;
  videoTitle: string;
  currentPrescription: string;
  proposedPrescription: string;
  currentGrade: string;
  proposedGrade: string;
  rationale: string;
  supportingClaims: string[];
}

const SANITIZED_SAMPLE_DIFFS: readonly IllustrativeDriftSample[] = [
  {
    id: "sample-failure",
    variableName: "Training to Failure",
    hub: "Execution, Selection & Intensity",
    driftType: "update_proposal",
    creatorName: "Illustrative Creator Synthesis",
    videoTitle: "How Close to Failure Should You Really Train? (Meta-Regression Review)",
    currentPrescription:
      "Avoid routine failure on heavy axial compounds; use 0–1 RIR selectively on final isolation sets.",
    proposedPrescription:
      "Keep multi-joint compounds at 1–2 RIR for sustainable volume; take final isolation sets to 0–1 RIR when joint recovery permits.",
    currentGrade: "GRADE B",
    proposedGrade: "GRADE A",
    rationale:
      "Updated dose-response meta-regression across trained cohorts reinforces strong proximity-to-failure stimulus down to 0–2 RIR with disproportionately higher fatigue at 0 RIR on axial compounds.",
    supportingClaims: [
      "Hypertrophy increases progressively as sets approach 0–2 RIR, with diminishing fatigue-adjusted returns at absolute failure on heavy barbell lifts.",
      "Single-joint isolations tolerate 0 RIR with minimal next-session strength drop.",
    ],
  },
  {
    id: "sample-rest",
    variableName: "Intra-Session Fatigue Management",
    hub: "Execution, Selection & Intensity",
    driftType: "conflict_detected",
    creatorName: "Illustrative Creator Synthesis",
    videoTitle: "Are 60-Second Rests Actually Better for Hypertrophy?",
    currentPrescription:
      "Rest 2–3+ minutes between heavy compound sets and 90–120s on isolations.",
    proposedPrescription:
      "Keep 2–3 min rests on heavy compounds; 60–90s rests can match hypertrophy on isolations if extra sets offset rep drop-off.",
    currentGrade: "GRADE A",
    proposedGrade: "GRADE A",
    rationale:
      "Creator highlights a newer trial showing equated-volume isolation work with 60–90s rest achieved similar growth, conflicting with a blanket >=2-minute rule for single-joint lifts.",
    supportingClaims: [
      "Longer rests (>2 min) consistently preserve rep volume on squats, presses, and rows.",
      "Time-pressed lifters can use 60–90s rests on single-joint isolation exercises without major hypertrophy loss.",
    ],
  },
];

/**
 * Strictly read-only interactive simulation of the SBL News Admin HITL
 * Consensus Drift review queue. Contains ZERO write endpoints, ZERO mutations,
 * and uses strictly sanitized illustrative data.
 */
export function ReadOnlyDriftPreview() {
  const [selectedId, setSelectedId] = React.useState<string>(
    SANITIZED_SAMPLE_DIFFS[0].id
  );
  const [simulatedDecision, setSimulatedDecision] = React.useState<
    "idle" | "approved" | "dismissed"
  >("idle");

  const active =
    SANITIZED_SAMPLE_DIFFS.find((s) => s.id === selectedId) ??
    SANITIZED_SAMPLE_DIFFS[0];

  return (
    <Card variant="dialog" className="p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <span className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
            READ-ONLY HITL GOVERNANCE PREVIEW
          </span>
        </div>
        <Badge variant="meta">SANDBOX · ZERO WRITE MUTATIONS</Badge>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {SANITIZED_SAMPLE_DIFFS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => {
              setSelectedId(sample.id);
              setSimulatedDecision("idle");
            }}
            className={cn(
              "rounded-sm border-[1.5px] px-3 py-1.5 font-mono text-xs font-bold transition-transform duration-75 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer",
              sample.id === active.id
                ? "border-accent-ink bg-accent text-accent-ink shadow-control"
                : "border-divider bg-canvas text-muted hover:text-ink"
            )}
          >
            {sample.variableName}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              active.driftType === "conflict_detected" ? "abstract" : "trained"
            }
            className="gap-1"
          >
            <AlertTriangle className="h-3 w-3" />
            <span>
              {active.driftType === "conflict_detected"
                ? "Conflict Detected"
                : "Update Proposal"}
            </span>
          </Badge>
          <Badge variant="accent">{active.hub}</Badge>
          <Badge variant="default">
            {active.currentGrade} &rarr; {active.proposedGrade}
          </Badge>
        </div>

        <p className="text-sm leading-relaxed text-ink">{active.rationale}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-sm border border-divider bg-canvas p-3">
            <p className="font-mono text-[10px] font-bold uppercase text-muted">
              Current Published Baseline
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-body">
              {active.currentPrescription}
            </p>
          </div>
          <div className="rounded-sm border-2 border-border bg-canvas p-3">
            <p className="font-mono text-[10px] font-bold uppercase text-accent">
              Proposed Playbook Diff (Pending Human Approval)
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-ink">
              {active.proposedPrescription}
            </p>
          </div>
        </div>

        <div className="rounded-sm border border-divider bg-canvas p-3">
          <p className="font-mono text-[10px] font-bold uppercase text-muted">
            Supporting Claims ({active.creatorName})
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-body">
            {active.supportingClaims.map((claim, i) => (
              <li key={i}>{claim}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSimulatedDecision("approved")}
              className="inline-flex items-center gap-1.5 rounded-sm border-2 border-border bg-accent px-3 py-1.5 font-mono text-xs font-bold text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Preview Approve Flow</span>
            </button>
            <button
              type="button"
              onClick={() => setSimulatedDecision("dismissed")}
              className="inline-flex items-center gap-1.5 rounded-sm border-2 border-border bg-canvas px-3 py-1.5 font-mono text-xs font-bold text-ink shadow-control transition-transform duration-75 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
            >
              <span>Preview Dismiss Flow</span>
            </button>
          </div>

          <span className="font-mono text-[11px] text-muted">
            Production writes require Supabase Admin RBAC + RLS
          </span>
        </div>

        {simulatedDecision !== "idle" && (
          <div
            role="status"
            className="rounded-sm border-2 border-accent-ink bg-badge-fulltext px-3 py-2 font-mono text-xs font-semibold text-accent-ink"
          >
            {simulatedDecision === "approved"
              ? "Read-only preview: In /admin/review, approving atomically updates the Playbook entry, prepends an audited changelog note, and invalidates affected AI search cache entries."
              : "Read-only preview: In /admin/review, dismissing archives the drift alert with reviewer notes while leaving the published Training Playbook untouched."}
          </div>
        )}
      </div>
    </Card>
  );
}
