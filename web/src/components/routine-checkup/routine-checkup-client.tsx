"use client";

import * as React from "react";
import Link from "next/link";
import { useOptionalAccountProfile } from "@/components/layout/account-profile-provider";
import { useDisplayMode } from "@/components/layout/display-mode-provider";
import { ConfirmSplitPanel } from "@/components/routine-checkup/confirm-split-panel";
import { ReadinessScoreBadge } from "@/components/routine-checkup/readiness-score-badge";
import {
  SavedRoutinesDrawer,
  type UnifiedSavedRoutineItem,
} from "@/components/routine-checkup/saved-routines-drawer";
import { VolumeAnalyticsPanel } from "@/components/routine-checkup/volume-analytics-panel";
import { AskAiOAuthPrompt } from "@/components/search/ask-ai-oauth-prompt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertTriangle,
  Barbell,
  Bookmark,
  Check,
  Copy,
  Document,
  ExternalLink,
  Loader2,
  Sparkles,
} from "@/components/ui/pixel-icons";
import { saveRoutineAction } from "@/lib/actions/routines";
import {
  buildYouTubeTimestampUrl,
  formatTimestampLabel,
  sanitizeTimestampSeconds,
} from "@/lib/ai-search/timestamps";
import type {
  AiCitationStudy,
  AiQuotaStatus,
  AiTierName,
} from "@/lib/queries/projections";
import { serializeCanonicalSplit } from "@/lib/routine-checkup/canonicalizer";
import {
  TRACKED_GG_EXPORT_NOTE,
  exportRoutineMarkdown,
  exportToGenericCsv,
  exportToHevyCsv,
  exportToStrongCsv,
} from "@/lib/routine-checkup/exporters";
import { saveGuestRoutine } from "@/lib/routine-checkup/guest-routines";
import { normalizePastedRoutine } from "@/lib/routine-checkup/normalizer";
import {
  type ParsedSplitDraft,
  parseRoutinePaste,
} from "@/lib/routine-checkup/pre-parser";
import {
  type ReadinessScoreResult,
  computeReadinessScore,
} from "@/lib/routine-checkup/readiness-score";
import {
  type CheckupRecommendationItem,
  EXPERIENCE_LEVEL_LABELS,
  type ExperienceLevel,
  PRIORITY_MUSCLE_LABELS,
  type PriorityMuscle,
  ROUTINE_GOAL_LABELS,
  type RoutineCheckupOutput,
  type RoutineGoal,
  formatDaysPerWeekLabel,
} from "@/lib/routine-checkup/schema";
import {
  type V2GenerationResult,
  generateDeterministicV2Split,
} from "@/lib/routine-checkup/v2-generator";
import { computeVolumeAnalytics } from "@/lib/routine-checkup/volume-analytics";
import { cn } from "@/lib/utils";

const CATEGORY_META: Record<
  CheckupRecommendationItem["category"],
  {
    label: string;
    badgeVariant: "meta" | "trained" | "abstract";
    borderClass: string;
  }
> = {
  keep: {
    label: "KEEP",
    badgeVariant: "meta",
    borderClass: "border-l-4 border-l-badge-meta",
  },
  tweak: {
    label: "TWEAK",
    badgeVariant: "trained",
    borderClass: "border-l-4 border-l-badge-trained",
  },
  cut: {
    label: "CUT",
    badgeVariant: "abstract",
    borderClass: "border-l-4 border-l-badge-abstract",
  },
};

function triggerCsvDownload(filename: string, content: string): void {
  if (!content || typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function RoutineCheckupClient() {
  const { isNerdMode } = useDisplayMode();
  const accountCtx = useOptionalAccountProfile();
  const profileId = accountCtx?.profile?.id ?? null;

  const [inputMode, setInputMode] = React.useState<"paste" | "quick-form">(
    "paste"
  );
  const [pasteStage, setPasteStage] = React.useState<"paste" | "confirm">(
    "paste"
  );
  const [routineText, setRoutineText] = React.useState("");
  const [formatted, setFormatted] = React.useState(false);
  const [parsedDraft, setParsedDraft] = React.useState<ParsedSplitDraft | null>(
    null
  );
  const [v2Result, setV2Result] = React.useState<V2GenerationResult | null>(
    null
  );
  const [lastSubmittedScore, setLastSubmittedScore] =
    React.useState<ReadinessScoreResult | null>(null);

  // Saved split metadata
  const [activeRoutineId, setActiveRoutineId] = React.useState<string | null>(
    null
  );
  const [splitTitle, setSplitTitle] = React.useState("My Weekly Split");
  const [savingSplit, setSavingSplit] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [savedRefreshSignal, setSavedRefreshSignal] = React.useState(0);
  const [loadedQuickFormWithoutDraft, setLoadedQuickFormWithoutDraft] =
    React.useState(false);

  // 3-step quick form state
  const [goal, setGoal] = React.useState<RoutineGoal>("balanced-hypertrophy");
  const [daysPerWeek, setDaysPerWeek] = React.useState<number>(4);
  const [priorityMuscle, setPriorityMuscle] =
    React.useState<PriorityMuscle>("balanced");
  const [experienceLevel, setExperienceLevel] =
    React.useState<ExperienceLevel>("intermediate");
  const [notes, setNotes] = React.useState("");
  const [includeRewrite, setIncludeRewrite] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [showSignInCta, setShowSignInCta] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const [audit, setAudit] = React.useState<RoutineCheckupOutput | null>(null);
  const [citations, setCitations] = React.useState<AiCitationStudy[]>([]);
  const [cached, setCached] = React.useState(false);
  const [tierUsed, setTierUsed] = React.useState<AiTierName | null>(null);
  const [quota, setQuota] = React.useState<AiQuotaStatus | null>(null);

  const normalizedPreview = React.useMemo(
    () => normalizePastedRoutine(routineText),
    [routineText]
  );
  const canNormalize =
    routineText.length > 0 && routineText !== normalizedPreview;

  const liveScore = React.useMemo(
    () => (parsedDraft ? computeReadinessScore(parsedDraft) : null),
    [parsedDraft]
  );
  const liveCanonical = React.useMemo(
    () => (parsedDraft ? serializeCanonicalSplit(parsedDraft) : null),
    [parsedDraft]
  );
  const liveAnalytics = React.useMemo(
    () =>
      parsedDraft ? computeVolumeAnalytics(parsedDraft, experienceLevel) : null,
    [parsedDraft, experienceLevel]
  );

  const studyByLabel = React.useMemo(() => {
    const map = new Map<string, AiCitationStudy>();
    for (const s of citations) {
      map.set(s.citation_label, s);
    }
    return map;
  }, [citations]);

  async function submitCheckupPayload(
    payload:
      | { mode: "paste"; routineText: string; includeRewrite: boolean }
      | {
          mode: "quick-form";
          goal: RoutineGoal;
          daysPerWeek: number;
          priorityMuscle: PriorityMuscle;
          experienceLevel: ExperienceLevel;
          notes: string;
          includeRewrite: boolean;
        },
    scoreForResults: ReadinessScoreResult | null
  ) {
    setErrorMsg(null);
    setShowSignInCta(false);
    setSubmitting(true);
    try {
      const response = await fetch("/api/routine-checkup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        cached?: boolean;
        tierUsed?: AiTierName | null;
        audit?: RoutineCheckupOutput;
        citations?: AiCitationStudy[];
        quota?: AiQuotaStatus;
        error?: string;
        requiresSignIn?: boolean;
        message?: string;
      };

      if (data.quota) {
        setQuota(data.quota);
      }

      if (!response.ok || !data.audit) {
        if (data.error === "ANON_QUOTA_EXCEEDED" || data.requiresSignIn) {
          setShowSignInCta(true);
        }
        setErrorMsg(
          data.message ??
            "Could not run Routine Checkup right now. Please try again."
        );
        return;
      }

      setAudit(data.audit);
      setCitations(data.citations ?? []);
      setCached(Boolean(data.cached));
      setTierUsed(data.tierUsed ?? null);
      setLastSubmittedScore(scoreForResults);
      setLoadedQuickFormWithoutDraft(payload.mode === "quick-form");
    } catch {
      setErrorMsg("Network error while running Routine Checkup. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setShowSignInCta(false);
    setSaveMessage(null);

    if (inputMode === "paste") {
      const result = parseRoutinePaste(routineText);
      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }
      setParsedDraft(result.draft);
      setV2Result(null);
      setLoadedQuickFormWithoutDraft(false);
      setPasteStage("confirm");
      return;
    }

    setParsedDraft(null);
    setV2Result(null);
    await submitCheckupPayload(
      {
        mode: "quick-form",
        goal,
        daysPerWeek,
        priorityMuscle,
        experienceLevel,
        notes,
        includeRewrite,
      },
      null
    );
  }

  async function handleConfirmRun() {
    if (!parsedDraft || !liveCanonical || !liveScore) return;
    await submitCheckupPayload(
      {
        mode: "paste",
        routineText: liveCanonical.summaryText,
        includeRewrite,
      },
      liveScore
    );
  }

  function handleGenerateV2() {
    if (!parsedDraft || !liveAnalytics) return;
    setV2Result(generateDeterministicV2Split(parsedDraft, liveAnalytics));
  }

  function handleApplyV2ToDraft() {
    if (!v2Result) return;
    setParsedDraft(v2Result.v2Draft);
    setV2Result(null);
    setSaveMessage("Applied deterministic v2 adjustments to split editor.");
  }

  async function handleSaveSplit() {
    setSaveMessage(null);
    const title = splitTitle.trim() || "My Weekly Split";
    const isQuickForm = inputMode === "quick-form" && !parsedDraft;
    const weeklyFreq = isQuickForm
      ? daysPerWeek
      : parsedDraft?.weeklyFrequency ?? null;
    const auditKind = v2Result || audit?.rewrittenSplit
      ? "hybrid_v2"
      : audit
        ? "ai"
        : "deterministic";

    const snapshot =
      liveAnalytics || audit || liveScore
        ? {
            auditKind: auditKind as "deterministic" | "ai" | "hybrid_v2",
            readinessScore: liveScore?.score ?? lastSubmittedScore?.score ?? null,
            volumeAnalytics: liveAnalytics,
            auditOutput: audit,
            citations,
          }
        : null;

    if (!profileId) {
      const res = saveGuestRoutine({
        id: activeRoutineId ?? undefined,
        title,
        sourceMode: isQuickForm ? "quick-form" : "paste",
        rawText: isQuickForm ? "" : routineText,
        parsedDraft,
        v2Draft: v2Result?.v2Draft ?? null,
        weeklyFrequency: weeklyFreq,
        experienceLevel,
        lastAudit: snapshot
          ? {
              ...snapshot,
              createdAt: new Date().toISOString(),
            }
          : null,
      });

      if (!res.ok) {
        setSaveMessage(res.message);
        return;
      }
      setActiveRoutineId(res.routine.id);
      setSavedRefreshSignal((n) => n + 1);
      setSaveMessage(`Saved "${res.routine.title}" to browser storage (max 3).`);
      return;
    }

    setSavingSplit(true);
    try {
      const res = await saveRoutineAction({
        id:
          activeRoutineId && /^[0-9a-f-]{36}$/i.test(activeRoutineId)
            ? activeRoutineId
            : undefined,
        title,
        sourceMode: isQuickForm ? "quick-form" : "paste",
        rawText: isQuickForm ? "" : routineText,
        parsedDraft,
        v2Draft: v2Result?.v2Draft ?? null,
        weeklyFrequency: weeklyFreq,
        experienceLevel,
        auditSnapshot: snapshot,
      });

      if (!res.ok) {
        setSaveMessage(res.message);
        return;
      }
      setActiveRoutineId(res.routine.id);
      setSavedRefreshSignal((n) => n + 1);
      setSaveMessage(`Saved "${res.routine.title}" to your cloud account.`);
    } finally {
      setSavingSplit(false);
    }
  }

  function handleLoadSavedRoutine(item: UnifiedSavedRoutineItem) {
    setErrorMsg(null);
    setSaveMessage(null);
    setActiveRoutineId(item.id);
    setSplitTitle(item.title);
    setExperienceLevel(item.experienceLevel);
    setAudit(item.auditOutput);
    setCitations(item.citations ?? []);
    setCached(false);
    setTierUsed(null);

    if (item.sourceMode === "quick-form" && !item.parsedDraft) {
      setInputMode("quick-form");
      setParsedDraft(null);
      setV2Result(null);
      setLoadedQuickFormWithoutDraft(true);
      if (item.weeklyFrequency) {
        setDaysPerWeek(item.weeklyFrequency);
      }
      return;
    }

    setInputMode("paste");
    setRoutineText(item.rawText);
    setParsedDraft(item.parsedDraft);
    setV2Result(
      item.v2Draft && item.parsedDraft
        ? {
            v2Draft: item.v2Draft,
            adjustments: [
              {
                kind: "redistribute",
                muscleGroup: "Chest",
                dayLabel: null,
                message: "Loaded saved v2 split alongside original parsed draft.",
              },
            ],
          }
        : null
    );
    setLoadedQuickFormWithoutDraft(false);
    setPasteStage(item.parsedDraft ? "confirm" : "paste");
    setLastSubmittedScore(
      item.parsedDraft ? computeReadinessScore(item.parsedDraft) : null
    );
  }

  async function handleCopySummary() {
    const quickFormSummary =
      inputMode === "quick-form" && !parsedDraft
        ? {
            goalLabel: ROUTINE_GOAL_LABELS[goal],
            daysPerWeekLabel: formatDaysPerWeekLabel(daysPerWeek),
            priorityMuscleLabel: PRIORITY_MUSCLE_LABELS[priorityMuscle],
            experienceLevelLabel: EXPERIENCE_LEVEL_LABELS[experienceLevel],
            notes: notes.trim() || undefined,
          }
        : null;

    const md = exportRoutineMarkdown(
      parsedDraft,
      liveAnalytics,
      audit,
      citations,
      {
        title: splitTitle,
        v2Draft: v2Result?.v2Draft ?? null,
        quickFormSummary,
      }
    );

    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setErrorMsg("Clipboard access unavailable.");
    }
  }

  const exportableDraft = v2Result?.v2Draft ?? parsedDraft;
  const slugFilename =
    splitTitle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sbl-split";

  const showAnalyticsSection =
    (inputMode === "paste" && pasteStage === "confirm" && Boolean(parsedDraft)) ||
    loadedQuickFormWithoutDraft;

  return (
    <div className="space-y-6">
      <SavedRoutinesDrawer
        refreshSignal={savedRefreshSignal}
        activeRoutineId={activeRoutineId}
        onLoadRoutine={handleLoadSavedRoutine}
      />

      <Card variant="dialog" className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
          <div className="flex items-center gap-2">
            <Barbell className="h-4 w-4 text-accent" />
            <span className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
              ROUTINE CHECKUP • INPUT DECK
            </span>
          </div>
          {quota && (
            <span className="rounded-sm border border-border bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
              {quota.isAdmin
                ? "ADMIN • UNLIMITED"
                : `${quota.remainingToday}/${quota.dailyLimit} ${quota.isAnonymous ? "FREE" : "LEFT"}`}
            </span>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Routine input method"
          className="mb-4 grid grid-cols-2 gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "paste"}
            onClick={() => {
              setInputMode("paste");
              setErrorMsg(null);
            }}
            className={cn(
              "rounded-sm border-2 px-3 py-2 font-pixel text-[11px] font-bold uppercase tracking-wider transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] cursor-pointer",
              inputMode === "paste"
                ? "border-accent-ink bg-accent text-accent-ink shadow-control"
                : "border-divider bg-canvas text-muted hover:text-ink"
            )}
          >
            Paste My Split
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "quick-form"}
            onClick={() => {
              setInputMode("quick-form");
              setErrorMsg(null);
            }}
            className={cn(
              "rounded-sm border-2 px-3 py-2 font-pixel text-[11px] font-bold uppercase tracking-wider transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] cursor-pointer",
              inputMode === "quick-form"
                ? "border-accent-ink bg-accent text-accent-ink shadow-control"
                : "border-divider bg-canvas text-muted hover:text-ink"
            )}
          >
            3-Step Quick Form
          </button>
        </div>

        {inputMode === "paste" &&
        pasteStage === "confirm" &&
        parsedDraft &&
        liveScore &&
        liveCanonical ? (
          <div className="space-y-4">
            <ConfirmSplitPanel
              draft={parsedDraft}
              score={liveScore}
              canonical={liveCanonical}
              submitting={submitting}
              onChangeDraft={(next) => {
                setParsedDraft(next);
                setV2Result(null);
              }}
              onBackToPaste={() => {
                setPasteStage("paste");
                setErrorMsg(null);
                setShowSignInCta(false);
              }}
              onConfirmRun={() => void handleConfirmRun()}
            />

            <label className="flex cursor-pointer items-center gap-2 rounded-sm border border-divider bg-canvas px-3 py-2 font-mono text-xs text-ink">
              <input
                type="checkbox"
                checked={includeRewrite}
                onChange={(e) => setIncludeRewrite(e.target.checked)}
                className="h-4 w-4 accent-[#38BDF8]"
              />
              <span>
                Include optional AI-rewritten v2 split (uses same 1 checkup
                quota)
              </span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-sm border-2 border-accent-ink bg-badge-abstract p-3 font-mono text-xs font-semibold text-accent-ink"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {inputMode === "paste" ? (
              <div className="space-y-3">
                <div className="rounded-sm border-2 border-border bg-surface p-3 shadow-control">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
                    Cleaner data produces a more accurate assessment
                  </p>
                  <p className="mt-1 font-sans text-xs text-body">
                    Clean data means your split includes all 5 core variables:
                  </p>
                  <ul className="mt-2 grid gap-1.5 font-mono text-[11px] text-body sm:grid-cols-2">
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-accent">•</span>
                      <span>
                        <strong className="text-ink">Muscle(s) trained</strong>{" "}
                        (or exercise)
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-accent">•</span>
                      <span>
                        <strong className="text-ink">Sets</strong>
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-accent">•</span>
                      <span>
                        <strong className="text-ink">Reps</strong>
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-accent">•</span>
                      <span>
                        <strong className="text-ink">RIR / RPE</strong>{" "}
                        (proximity to failure)
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5 sm:col-span-2">
                      <span className="font-bold text-accent">•</span>
                      <span>
                        <strong className="text-ink">Weekly frequency</strong>
                      </span>
                    </li>
                  </ul>
                  <p className="mt-2 font-sans text-xs text-muted">
                    Messy Strong, Hevy, or CSV/TSV exports are pre-parsed free
                    on your device so you can review and fix anything before
                    spending a checkup.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="routine-paste-input"
                    className="font-mono text-xs font-bold uppercase text-muted"
                  >
                    Paste your weekly exercises, sets, reps &amp; days
                  </label>
                  <div className="flex items-center gap-2">
                    {formatted && (
                      <span
                        role="status"
                        className="font-mono text-xs font-semibold text-accent"
                      >
                        Formatted
                      </span>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!canNormalize}
                      onClick={() => {
                        if (normalizedPreview !== routineText) {
                          setRoutineText(normalizedPreview);
                          setFormatted(true);
                        }
                      }}
                    >
                      Normalize formatting
                    </Button>
                  </div>
                </div>
                <textarea
                  id="routine-paste-input"
                  rows={6}
                  maxLength={8000}
                  value={routineText}
                  onChange={(e) => {
                    setRoutineText(e.target.value);
                    setFormatted(false);
                  }}
                  placeholder="Example: 4-day Upper/Lower — Bench 4x8 @2 RIR, Incline DB 3x10 RPE 8, Rows 4x8, Squat 4x6, RDL 3x8..."
                  className="w-full rounded-sm border-2 border-border bg-canvas p-3 font-sans text-sm text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
                />
                <p className="font-mono text-[11px] text-muted">
                  {routineText.length}/8,000 characters
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkup-goal"
                      className="block font-mono text-xs font-bold uppercase text-muted"
                    >
                      1. Primary Goal
                    </label>
                    <select
                      id="checkup-goal"
                      value={goal}
                      onChange={(e) => setGoal(e.target.value as RoutineGoal)}
                      className="flex h-10 w-full rounded-sm border-2 border-border bg-canvas px-3 font-mono text-xs font-semibold text-ink shadow-control"
                    >
                      {Object.entries(ROUTINE_GOAL_LABELS).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkup-days"
                      className="block font-mono text-xs font-bold uppercase text-muted"
                    >
                      2. Days / Week
                    </label>
                    <select
                      id="checkup-days"
                      value={daysPerWeek}
                      onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                      className="flex h-10 w-full rounded-sm border-2 border-border bg-canvas px-3 font-mono text-xs font-semibold text-ink shadow-control"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <option key={d} value={d}>
                          {formatDaysPerWeekLabel(d)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkup-muscle"
                      className="block font-mono text-xs font-bold uppercase text-muted"
                    >
                      3. Priority Muscle
                    </label>
                    <select
                      id="checkup-muscle"
                      value={priorityMuscle}
                      onChange={(e) =>
                        setPriorityMuscle(e.target.value as PriorityMuscle)
                      }
                      className="flex h-10 w-full rounded-sm border-2 border-border bg-canvas px-3 font-mono text-xs font-semibold text-ink shadow-control"
                    >
                      {Object.entries(PRIORITY_MUSCLE_LABELS).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkup-experience"
                      className="block font-mono text-xs font-bold uppercase text-muted"
                    >
                      Experience Level
                    </label>
                    <select
                      id="checkup-experience"
                      value={experienceLevel}
                      onChange={(e) =>
                        setExperienceLevel(e.target.value as ExperienceLevel)
                      }
                      className="flex h-10 w-full rounded-sm border-2 border-border bg-canvas px-3 font-mono text-xs font-semibold text-ink shadow-control"
                    >
                      {Object.entries(EXPERIENCE_LEVEL_LABELS).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="checkup-notes"
                      className="block font-mono text-xs font-bold uppercase text-muted"
                    >
                      Optional Context (equipment, session length)
                    </label>
                    <input
                      id="checkup-notes"
                      type="text"
                      maxLength={300}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g., 50 min max per workout, dumbbells + cables only"
                      className="flex h-10 w-full rounded-sm border-2 border-border bg-canvas px-3 font-sans text-sm text-ink shadow-control"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded-sm border border-divider bg-canvas px-3 py-2 font-mono text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={includeRewrite}
                    onChange={(e) => setIncludeRewrite(e.target.checked)}
                    className="h-4 w-4 accent-[#38BDF8]"
                  />
                  <span>
                    Include optional AI-rewritten starter split (uses same 1
                    checkup quota)
                  </span>
                </label>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-sm border-2 border-accent-ink bg-badge-abstract p-3 font-mono text-xs font-semibold text-accent-ink"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="font-mono text-[11px] text-muted">
                Grounded in Training Playbook baselines + curated creator
                videos. Not medical advice.
              </p>
              <Button
                type="submit"
                variant="arcade"
                disabled={submitting}
                className="gap-2 font-pixel text-xs uppercase tracking-wider"
              >
                {inputMode === "paste" ? (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Parse &amp; Review Split</span>
                  </>
                ) : submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>AUDITING...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>RUN CHECKUP</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {showSignInCta && (
        <AskAiOAuthPrompt onDismiss={() => setShowSignInCta(false)} />
      )}

      {showAnalyticsSection && (
        <VolumeAnalyticsPanel
          analytics={liveAnalytics}
          experienceLevel={experienceLevel}
          onChangeExperienceLevel={setExperienceLevel}
          isQuickFormWithoutDraft={loadedQuickFormWithoutDraft && !parsedDraft}
          v2Result={v2Result}
          onGenerateV2={parsedDraft ? handleGenerateV2 : undefined}
          onApplyV2ToDraft={v2Result ? handleApplyV2ToDraft : undefined}
        />
      )}

      {(parsedDraft || audit) && (
        <Card variant="default" className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <h2 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
              SAVE &amp; EXPORT SPLIT
            </h2>
            <span className="font-mono text-[11px] text-muted">
              {profileId ? "Cloud account (max 10)" : "Guest browser (max 3)"}
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              maxLength={120}
              value={splitTitle}
              onChange={(e) => setSplitTitle(e.target.value)}
              aria-label="Split name"
              placeholder="Name this split (e.g., 4-Day Upper/Lower)"
              className="h-9 flex-1 rounded-sm border-2 border-border bg-canvas px-3 font-sans text-sm text-ink"
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={savingSplit}
              onClick={() => void handleSaveSplit()}
              className="gap-1.5"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>
                {savingSplit
                  ? "Saving..."
                  : activeRoutineId
                    ? "Update Saved Split"
                    : "Save Split"}
              </span>
            </Button>
          </div>

          {saveMessage && (
            <p
              role="status"
              className="font-mono text-xs font-semibold text-accent"
            >
              {saveMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {exportableDraft && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    triggerCsvDownload(
                      `${slugFilename}-hevy.csv`,
                      exportToHevyCsv(exportableDraft, splitTitle)
                    )
                  }
                  className="gap-1.5"
                >
                  <Document className="h-3.5 w-3.5" />
                  <span>Export Hevy CSV</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    triggerCsvDownload(
                      `${slugFilename}-strong.csv`,
                      exportToStrongCsv(exportableDraft, splitTitle)
                    )
                  }
                  className="gap-1.5"
                >
                  <Document className="h-3.5 w-3.5" />
                  <span>Export Strong CSV</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    triggerCsvDownload(
                      `${slugFilename}-generic.csv`,
                      exportToGenericCsv(exportableDraft, splitTitle)
                    )
                  }
                  className="gap-1.5"
                >
                  <Document className="h-3.5 w-3.5" />
                  <span>Generic CSV</span>
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleCopySummary()}
              className="gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied Markdown!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Markdown</span>
                </>
              )}
            </Button>
          </div>

          <p className="font-mono text-[10px] text-muted">
            {TRACKED_GG_EXPORT_NOTE}
          </p>
        </Card>
      )}

      {audit && (
        <section aria-label="Routine Checkup Results" className="space-y-5">
          <Card variant="dialog" className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-divider pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent">CHECKUP VERDICT</Badge>
                  {lastSubmittedScore && (
                    <ReadinessScoreBadge result={lastSubmittedScore} compact />
                  )}
                  {cached && <Badge variant="meta">CACHED • 0 QUOTA</Badge>}
                  {tierUsed && !cached && (
                    <Badge variant="default">{tierUsed.toUpperCase()}</Badge>
                  )}
                </div>
                <h2 className="font-display text-xl font-bold text-ink">
                  {audit.headline}
                </h2>
                <p className="max-w-[70ch] font-mono text-xs font-semibold text-accent">
                  Weekly Volume Target: {audit.weeklySetGuidance}
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopySummary()}
                className="shrink-0 gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Summary</span>
                  </>
                )}
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              {audit.items.map((item, idx) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <article
                    key={`${item.category}-${idx}`}
                    className={cn(
                      "flex flex-col justify-between rounded-sm border border-divider bg-canvas p-4",
                      meta.borderClass
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                        {item.guidelineSlug && (
                          <Link
                            href={`/guidelines#var-${item.guidelineSlug}`}
                            className="font-mono text-[10px] font-semibold text-muted underline hover:text-accent"
                          >
                            Playbook
                          </Link>
                        )}
                      </div>

                      <h3 className="font-display text-base font-bold text-ink">
                        {item.title}
                      </h3>

                      <p className="text-sm leading-relaxed text-body">
                        {item.gymFloorAction}
                      </p>

                      {isNerdMode && (
                        <p className="border-t border-divider pt-2 font-mono text-xs leading-relaxed text-muted">
                          {item.nerdRationale}
                        </p>
                      )}
                    </div>

                    {item.citationLabels.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-divider pt-2.5">
                        {item.citationLabels.map((label) => {
                          const cited = studyByLabel.get(label);
                          if (!cited) return null;
                          const ts = cited.extracted_claims.find(
                            (c) =>
                              sanitizeTimestampSeconds(
                                c.start_seconds,
                                cited.duration_seconds
                              ) !== null
                          )?.start_seconds;
                          const safeSec = sanitizeTimestampSeconds(
                            ts,
                            cited.duration_seconds
                          );
                          const href =
                            safeSec !== null
                              ? `/study/${cited.id}?t=${safeSec}`
                              : `/study/${cited.id}`;
                          return (
                            <Link
                              key={label}
                              href={href}
                              title={`${cited.title} (${cited.creator_name})`}
                              className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink hover:bg-accent hover:text-accent-ink"
                            >
                              <span>[{label}]</span>
                              {safeSec !== null && (
                                <span className="text-accent">
                                  {formatTimestampLabel(safeSec)}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {audit.rewrittenSplit && audit.rewrittenSplit.days.length > 0 && (
              <div className="mt-6 space-y-3 border-t border-divider pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent">AI REWRITTEN V2 SPLIT</Badge>
                  <p className="font-sans text-xs text-body">
                    {audit.rewrittenSplit.rationale}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {audit.rewrittenSplit.days.map((day, dIdx) => (
                    <div
                      key={`${day.dayLabel}-${dIdx}`}
                      className="rounded-sm border border-divider bg-canvas p-3"
                    >
                      <h3 className="font-mono text-xs font-bold uppercase text-ink">
                        {day.dayLabel}
                      </h3>
                      <ul className="mt-2 space-y-1 font-mono text-[11px] text-body">
                        {day.exercises.map((ex, eIdx) => (
                          <li key={`${ex.exerciseName}-${eIdx}`}>
                            {ex.exerciseName} [{ex.muscleGroup}] — {ex.sets}x
                            {ex.reps} @ {ex.rirRpe}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {citations.length > 0 && (
              <div className="mt-6 border-t border-divider pt-4">
                <h3 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-muted">
                  SUPPORTING VIDEO BREAKDOWNS ({citations.length})
                </h3>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {citations.map((study) => {
                    const firstSec = sanitizeTimestampSeconds(
                      study.extracted_claims.find(
                        (c) =>
                          sanitizeTimestampSeconds(
                            c.start_seconds,
                            study.duration_seconds
                          ) !== null
                      )?.start_seconds,
                      study.duration_seconds
                    );
                    return (
                      <li
                        key={study.id}
                        className="flex items-start justify-between gap-2 rounded-sm border border-divider bg-canvas p-3"
                      >
                        <div className="min-w-0">
                          <Link
                            href={
                              firstSec !== null
                                ? `/study/${study.id}?t=${firstSec}`
                                : `/study/${study.id}`
                            }
                            className="font-display text-xs font-bold text-ink hover:text-accent hover:underline"
                          >
                            [{study.citation_label}] {study.title}
                          </Link>
                          <p className="mt-0.5 font-mono text-[11px] text-muted">
                            {study.creator_name} ({study.publication_year})
                          </p>
                        </div>
                        <a
                          href={buildYouTubeTimestampUrl(
                            study.primary_url,
                            firstSec,
                            study.duration_seconds
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch ${study.title} on YouTube`}
                          className="shrink-0 rounded-sm border border-divider bg-surface p-1 text-ink hover:border-border hover:text-accent"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
