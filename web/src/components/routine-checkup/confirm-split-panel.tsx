"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Sparkles,
  Trash2,
} from "@/components/ui/pixel-icons";
import { ReadinessScoreBadge } from "@/components/routine-checkup/readiness-score-badge";
import type { CanonicalSplitSummary } from "@/lib/routine-checkup/canonicalizer";
import {
  CANONICAL_MUSCLE_GROUPS,
  type CanonicalMuscleGroup,
} from "@/lib/routine-checkup/muscle-map";
import type {
  ParsedExerciseEntry,
  ParsedSplitDraft,
} from "@/lib/routine-checkup/pre-parser";
import type { ReadinessScoreResult } from "@/lib/routine-checkup/readiness-score";
import { cn } from "@/lib/utils";

export interface ConfirmSplitPanelProps {
  draft: ParsedSplitDraft;
  score: ReadinessScoreResult;
  canonical: CanonicalSplitSummary;
  submitting: boolean;
  onChangeDraft: (next: ParsedSplitDraft) => void;
  onBackToPaste: () => void;
  onConfirmRun: () => void;
}

const FREQUENCY_OPTIONS = [1, 2, 3, 4, 5, 6, 7] as const;

export function ConfirmSplitPanel({
  draft,
  score,
  canonical,
  submitting,
  onChangeDraft,
  onBackToPaste,
  onConfirmRun,
}: ConfirmSplitPanelProps) {
  const totalExercises = React.useMemo(
    () => draft.days.reduce((sum, day) => sum + day.exercises.length, 0),
    [draft.days]
  );

  const frequencyMissing =
    draft.weeklyFrequency === null ||
    draft.weeklyFrequency < 1 ||
    draft.weeklyFrequency > 7;

  function updateWeeklyFrequency(rawValue: string) {
    if (rawValue === "") {
      onChangeDraft({ ...draft, weeklyFrequency: null });
      return;
    }
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > 7) {
      onChangeDraft({ ...draft, weeklyFrequency: null });
      return;
    }
    onChangeDraft({ ...draft, weeklyFrequency: parsed });
  }

  function updateExercise(
    dayId: string,
    exerciseId: string,
    patch: Partial<ParsedExerciseEntry>
  ) {
    onChangeDraft({
      ...draft,
      days: draft.days.map((day) => {
        if (day.id !== dayId) return day;
        return {
          ...day,
          exercises: day.exercises.map((exercise) => {
            if (exercise.id !== exerciseId) return exercise;
            return { ...exercise, ...patch };
          }),
        };
      }),
    });
  }

  function removeExercise(dayId: string, exerciseId: string) {
    const nextDays = draft.days
      .map((day) => {
        if (day.id !== dayId) return day;
        return {
          ...day,
          exercises: day.exercises.filter((ex) => ex.id !== exerciseId),
        };
      })
      .filter((day) => day.exercises.length > 0);

    onChangeDraft({
      ...draft,
      days: nextDays,
    });
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b-2 border-border pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold leading-snug tracking-tight text-ink">
              Confirm your parsed split
            </h2>
            <Badge variant="default" className="uppercase">
              {draft.detectedFormat.toUpperCase()}
            </Badge>
            {draft.strippedBoilerplateCount > 0 && (
              <Badge variant="muted">
                Stripped {draft.strippedBoilerplateCount} boilerplate{" "}
                {draft.strippedBoilerplateCount === 1 ? "line" : "lines"}
              </Badge>
            )}
          </div>
          <p className="font-sans text-xs text-muted">
            Review the detected exercises below and fill in any highlighted gaps
            before running your checkup.
          </p>
        </div>

        <div className="shrink-0">
          <ReadinessScoreBadge result={score} />
        </div>
      </div>

      {/* Prominent top single-click arcade CTA when 100/100 */}
      {score.allVariablesClean && (
        <div className="flex flex-col gap-2 rounded-sm border-2 border-accent bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs font-semibold text-ink">
            All 5 core variables look clean — ready to audit.
          </p>
          <Button
            type="button"
            variant="arcade"
            size="lg"
            disabled={submitting || totalExercises === 0}
            onClick={onConfirmRun}
            className="w-full sm:w-auto"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Looks good — Run Checkup
          </Button>
        </div>
      )}

      {/* Optional compaction notice banner */}
      {canonical.wasCompacted && canonical.compactionNotice && (
        <div
          role="note"
          className="flex items-start gap-2 rounded-sm border-2 border-badge-trained bg-canvas p-3 text-xs text-ink"
        >
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-accent-ink bg-badge-trained text-accent-ink">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 font-sans leading-relaxed">
            {canonical.compactionNotice}
          </p>
        </div>
      )}

      {/* Weekly frequency selector */}
      <div
        className={cn(
          "flex flex-col gap-2 rounded-sm border-2 bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between",
          frequencyMissing ? "border-badge-abstract" : "border-border"
        )}
      >
        <div className="min-w-0 space-y-0.5">
          <label
            htmlFor="confirm-weekly-frequency"
            className="block font-mono text-xs font-bold uppercase text-ink"
          >
            Weekly frequency
          </label>
          {frequencyMissing ? (
            <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-ink">
              <span className="inline-flex items-center gap-1 rounded-sm border border-accent-ink bg-badge-abstract px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-ink">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Missing
              </span>
              <span>Not detected — select how many days per week you train.</span>
            </p>
          ) : (
            <p className="font-mono text-[11px] text-muted">
              Used to evaluate muscle frequency and recovery spacing.
            </p>
          )}
        </div>

        <select
          id="confirm-weekly-frequency"
          value={draft.weeklyFrequency === null ? "" : String(draft.weeklyFrequency)}
          onChange={(e) => updateWeeklyFrequency(e.target.value)}
          className={cn(
            "h-9 w-full rounded-sm border-2 bg-surface px-3 font-mono text-xs font-semibold text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border sm:w-44",
            frequencyMissing ? "border-badge-abstract" : "border-border"
          )}
        >
          <option value="">Not set</option>
          {FREQUENCY_OPTIONS.map((days) => (
            <option key={days} value={String(days)}>
              {days} {days === 1 ? "day" : "days"}/week
            </option>
          ))}
        </select>
      </div>

      {/* Day-grouped inline-editable exercise rows */}
      {draft.days.length === 0 ? (
        <div className="rounded-sm border-2 border-badge-abstract bg-canvas p-4 text-center">
          <p className="font-mono text-xs font-semibold text-ink">
            No exercises remaining. Go back to edit your paste to add exercises.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {draft.days.map((day) => (
            <section
              key={day.id}
              aria-label={day.dayLabel}
              className="rounded-sm border-2 border-border bg-canvas"
            >
              <header className="flex items-center justify-between gap-2 border-b-2 border-border bg-surface px-3 py-2">
                <h3 className="min-w-0 truncate font-mono text-xs font-bold uppercase tracking-wide text-ink">
                  {day.dayLabel}
                </h3>
                <Badge variant="muted" className="shrink-0">
                  {day.exercises.length}{" "}
                  {day.exercises.length === 1 ? "exercise" : "exercises"}
                </Badge>
              </header>

              <div className="divide-y divide-divider">
                {day.exercises.map((exercise) => {
                  const muscleMissing =
                    exercise.muscleUncertain ||
                    exercise.muscleGroup === "Other / Unclassified";
                  const setsMissing =
                    exercise.sets === null ||
                    !Number.isInteger(exercise.sets) ||
                    exercise.sets < 1;
                  const repsMissing = exercise.reps.trim() === "";
                  const rirMissing = exercise.rirRpe.trim() === "";

                  return (
                    <div
                      key={exercise.id}
                      className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_4.75rem_5.5rem_7rem_2.25rem] md:items-start md:gap-2"
                    >
                      {/* Exercise Name */}
                      <div className="min-w-0 space-y-0.5 md:pt-1">
                        <div className="flex items-center justify-between gap-2 md:block">
                          <p
                            title={exercise.exerciseName}
                            className="min-w-0 truncate font-sans text-sm font-semibold text-ink"
                          >
                            {exercise.exerciseName}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${exercise.exerciseName}`}
                            onClick={() => removeExercise(day.id, exercise.id)}
                            className="h-7 w-7 shrink-0 text-muted hover:text-ink md:hidden"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        {(muscleMissing || setsMissing || repsMissing || rirMissing) && (
                          <p className="inline-flex items-center rounded-sm border border-accent-ink bg-badge-abstract px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-ink">
                            Needs:{" "}
                            {[
                              muscleMissing ? "muscle" : null,
                              setsMissing ? "sets" : null,
                              repsMissing ? "reps" : null,
                              rirMissing ? "RIR/RPE" : null,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                      </div>

                      {/* Muscle Group */}
                      <div className="min-w-0 space-y-1">
                        <label
                          htmlFor={`${exercise.id}-muscle`}
                          className="block font-mono text-[10px] font-bold uppercase text-muted md:sr-only"
                        >
                          Muscle group
                        </label>
                        <select
                          id={`${exercise.id}-muscle`}
                          value={exercise.muscleGroup}
                          onChange={(e) => {
                            const nextMuscle = e.target
                              .value as CanonicalMuscleGroup;
                            updateExercise(day.id, exercise.id, {
                              muscleGroup: nextMuscle,
                              muscleUncertain:
                                nextMuscle === "Other / Unclassified",
                            });
                          }}
                          className={cn(
                            "h-9 w-full min-w-0 rounded-sm border-2 bg-surface px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border",
                            muscleMissing
                              ? "border-badge-abstract"
                              : "border-border"
                          )}
                        >
                          {CANONICAL_MUSCLE_GROUPS.map((group) => (
                            <option key={group} value={group}>
                              {group}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Mobile 3-col group for sets / reps / RIR */}
                      <div className="grid grid-cols-3 gap-2 md:contents">
                        {/* Sets */}
                        <div className="min-w-0 space-y-1">
                          <label
                            htmlFor={`${exercise.id}-sets`}
                            className="block font-mono text-[10px] font-bold uppercase text-muted md:sr-only"
                          >
                            Sets
                          </label>
                          <input
                            id={`${exercise.id}-sets`}
                            type="number"
                            min={1}
                            max={30}
                            inputMode="numeric"
                            placeholder="Sets"
                            value={
                              exercise.sets === null ? "" : String(exercise.sets)
                            }
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (raw === "") {
                                updateExercise(day.id, exercise.id, {
                                  sets: null,
                                });
                                return;
                              }
                              const num = Number.parseInt(raw, 10);
                              if (Number.isNaN(num)) {
                                updateExercise(day.id, exercise.id, {
                                  sets: null,
                                });
                                return;
                              }
                              updateExercise(day.id, exercise.id, {
                                sets: Math.max(1, Math.min(30, num)),
                              });
                            }}
                            className={cn(
                              "h-9 w-full min-w-0 rounded-sm border-2 bg-surface px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border",
                              setsMissing
                                ? "border-badge-abstract"
                                : "border-border"
                            )}
                          />
                        </div>

                        {/* Reps */}
                        <div className="min-w-0 space-y-1">
                          <label
                            htmlFor={`${exercise.id}-reps`}
                            className="block font-mono text-[10px] font-bold uppercase text-muted md:sr-only"
                          >
                            Reps
                          </label>
                          <input
                            id={`${exercise.id}-reps`}
                            type="text"
                            maxLength={20}
                            placeholder="8-10"
                            value={exercise.reps}
                            onChange={(e) =>
                              updateExercise(day.id, exercise.id, {
                                reps: e.target.value,
                              })
                            }
                            className={cn(
                              "h-9 w-full min-w-0 rounded-sm border-2 bg-surface px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border",
                              repsMissing
                                ? "border-badge-abstract"
                                : "border-border"
                            )}
                          />
                        </div>

                        {/* RIR / RPE */}
                        <div className="min-w-0 space-y-1">
                          <label
                            htmlFor={`${exercise.id}-rir`}
                            className="block font-mono text-[10px] font-bold uppercase text-muted md:sr-only"
                          >
                            RIR / RPE
                          </label>
                          <input
                            id={`${exercise.id}-rir`}
                            type="text"
                            maxLength={24}
                            placeholder="2 RIR"
                            value={exercise.rirRpe}
                            onChange={(e) =>
                              updateExercise(day.id, exercise.id, {
                                rirRpe: e.target.value,
                              })
                            }
                            className={cn(
                              "h-9 w-full min-w-0 rounded-sm border-2 bg-surface px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border",
                              rirMissing
                                ? "border-badge-abstract"
                                : "border-border"
                            )}
                          />
                        </div>
                      </div>

                      {/* Desktop remove row button */}
                      <div className="hidden md:flex md:justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${exercise.exerciseName}`}
                          onClick={() => removeExercise(day.id, exercise.id)}
                          className="h-9 w-9 text-muted hover:text-ink"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Bottom action row */}
      <div className="flex flex-col-reverse gap-2 border-t-2 border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onBackToPaste}
          className="w-full sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to edit paste
        </Button>

        <Button
          type="button"
          variant="primary"
          disabled={submitting || totalExercises === 0}
          onClick={onConfirmRun}
          className="w-full sm:w-auto"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          RUN CHECKUP
        </Button>
      </div>
    </div>
  );
}
