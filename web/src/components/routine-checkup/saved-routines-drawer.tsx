"use client";

import * as React from "react";
import {
  CLOUD_ROUTINES_SYNCED_EVENT,
  useOptionalAccountProfile,
} from "@/components/layout/account-profile-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Bookmark,
  Check,
  Copy,
  Document,
  History,
  Pencil,
  Trash2,
} from "@/components/ui/pixel-icons";
import {
  deleteRoutineAction,
  loadSavedRoutinesAction,
  renameRoutineAction,
} from "@/lib/actions/routines";
import type { AiCitationStudy } from "@/lib/queries/projections";
import type { SavedUserRoutine } from "@/lib/queries/routines";
import {
  TRACKED_GG_EXPORT_NOTE,
  exportRoutineMarkdown,
  exportToGenericCsv,
  exportToHevyCsv,
  exportToStrongCsv,
} from "@/lib/routine-checkup/exporters";
import {
  GUEST_ROUTINES_EVENT,
  MAX_GUEST_ROUTINES,
  type GuestSavedRoutine,
  readGuestRoutines,
  removeGuestRoutine,
  saveGuestRoutine,
} from "@/lib/routine-checkup/guest-routines";
import type { ParsedSplitDraft } from "@/lib/routine-checkup/pre-parser";
import type {
  ExperienceLevel,
  RoutineCheckupOutput,
} from "@/lib/routine-checkup/schema";
import type { VolumeAnalyticsResult } from "@/lib/routine-checkup/volume-analytics";

export interface UnifiedSavedRoutineItem {
  storage: "cloud" | "guest";
  id: string;
  title: string;
  sourceMode: "paste" | "quick-form";
  rawText: string;
  parsedDraft: ParsedSplitDraft | null;
  v2Draft: ParsedSplitDraft | null;
  weeklyFrequency: number | null;
  experienceLevel: ExperienceLevel;
  updatedAt: string;
  readinessScore: number | null;
  volumeAnalytics: VolumeAnalyticsResult | null;
  auditOutput: RoutineCheckupOutput | null;
  citations: AiCitationStudy[];
}

export interface SavedRoutinesDrawerProps {
  refreshSignal?: number;
  activeRoutineId?: string | null;
  onLoadRoutine: (item: UnifiedSavedRoutineItem) => void;
}

function mapGuestToUnified(item: GuestSavedRoutine): UnifiedSavedRoutineItem {
  return {
    storage: "guest",
    id: item.id,
    title: item.title,
    sourceMode: item.sourceMode,
    rawText: item.rawText,
    parsedDraft: item.parsedDraft,
    v2Draft: item.v2Draft,
    weeklyFrequency: item.weeklyFrequency,
    experienceLevel: item.experienceLevel,
    updatedAt: item.updatedAt,
    readinessScore: item.lastAudit?.readinessScore ?? null,
    volumeAnalytics: item.lastAudit?.volumeAnalytics ?? null,
    auditOutput: item.lastAudit?.auditOutput ?? null,
    citations: item.lastAudit?.citations ?? [],
  };
}

function mapCloudToUnified(item: SavedUserRoutine): UnifiedSavedRoutineItem {
  return {
    storage: "cloud",
    id: item.id,
    title: item.title,
    sourceMode: item.source_mode,
    rawText: item.raw_text,
    parsedDraft: item.parsed_draft,
    v2Draft: item.v2_draft,
    weeklyFrequency: item.weekly_frequency,
    experienceLevel: item.experience_level,
    updatedAt: item.updated_at,
    readinessScore: item.latest_audit?.readiness_score ?? null,
    volumeAnalytics: item.latest_audit?.volume_analytics ?? null,
    auditOutput: item.latest_audit?.audit_output ?? null,
    citations: item.latest_audit?.citations ?? [],
  };
}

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

export function SavedRoutinesDrawer({
  refreshSignal = 0,
  activeRoutineId = null,
  onLoadRoutine,
}: SavedRoutinesDrawerProps) {
  const accountCtx = useOptionalAccountProfile();
  const profileId = accountCtx?.profile?.id ?? null;

  const [open, setOpen] = React.useState(false);
  const [guestItems, setGuestItems] = React.useState<GuestSavedRoutine[]>([]);
  const [cloudItems, setCloudItems] = React.useState<SavedUserRoutine[]>([]);
  const [loadingCloud, setLoadingCloud] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingTitle, setEditingTitle] = React.useState("");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [statusNote, setStatusNote] = React.useState<string | null>(null);

  const refreshGuestList = React.useCallback(() => {
    setGuestItems(readGuestRoutines());
  }, []);

  const refreshCloudList = React.useCallback(async () => {
    if (!profileId) {
      setCloudItems([]);
      return;
    }
    setLoadingCloud(true);
    try {
      const res = await loadSavedRoutinesAction();
      if (res.ok) {
        setCloudItems(res.routines);
      }
    } finally {
      setLoadingCloud(false);
    }
  }, [profileId]);

  React.useEffect(() => {
    refreshGuestList();
    if (profileId) {
      void refreshCloudList();
    } else {
      setCloudItems([]);
    }
  }, [profileId, refreshSignal, refreshGuestList, refreshCloudList]);

  React.useEffect(() => {
    function handleGuestChanged() {
      refreshGuestList();
    }
    function handleCloudSynced() {
      refreshGuestList();
      void refreshCloudList();
    }
    window.addEventListener(GUEST_ROUTINES_EVENT, handleGuestChanged);
    window.addEventListener(CLOUD_ROUTINES_SYNCED_EVENT, handleCloudSynced);
    return () => {
      window.removeEventListener(GUEST_ROUTINES_EVENT, handleGuestChanged);
      window.removeEventListener(CLOUD_ROUTINES_SYNCED_EVENT, handleCloudSynced);
    };
  }, [refreshGuestList, refreshCloudList]);

  const items: UnifiedSavedRoutineItem[] = React.useMemo(() => {
    if (profileId) {
      return cloudItems.map(mapCloudToUnified);
    }
    return guestItems.map(mapGuestToUnified);
  }, [profileId, cloudItems, guestItems]);

  async function handleRenameSubmit(item: UnifiedSavedRoutineItem) {
    const clean = editingTitle.trim();
    if (!clean) return;
    setStatusNote(null);

    if (item.storage === "guest") {
      const original = guestItems.find((g) => g.id === item.id);
      if (original) {
        saveGuestRoutine({
          id: original.id,
          title: clean,
          sourceMode: original.sourceMode,
          rawText: original.rawText,
          parsedDraft: original.parsedDraft,
          v2Draft: original.v2Draft,
          weeklyFrequency: original.weeklyFrequency,
          experienceLevel: original.experienceLevel,
          lastAudit: original.lastAudit,
        });
        refreshGuestList();
      }
      setEditingId(null);
      return;
    }

    const res = await renameRoutineAction({ routineId: item.id, title: clean });
    if (res.ok) {
      setCloudItems((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, title: res.title } : r))
      );
      setEditingId(null);
    } else {
      setStatusNote(res.message);
    }
  }

  async function handleDelete(item: UnifiedSavedRoutineItem) {
    setStatusNote(null);
    if (item.storage === "guest") {
      removeGuestRoutine(item.id);
      refreshGuestList();
      return;
    }
    const res = await deleteRoutineAction({ routineId: item.id });
    if (res.ok) {
      setCloudItems((prev) => prev.filter((r) => r.id !== item.id));
    } else {
      setStatusNote(res.message);
    }
  }

  async function handleCopyMarkdown(item: UnifiedSavedRoutineItem) {
    try {
      const md = exportRoutineMarkdown(
        item.parsedDraft,
        item.volumeAnalytics,
        item.auditOutput,
        item.citations,
        {
          title: item.title,
          v2Draft: item.v2Draft,
        }
      );
      await navigator.clipboard.writeText(md);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setStatusNote("Clipboard access unavailable.");
    }
  }

  const maxSlots = profileId ? 10 : MAX_GUEST_ROUTINES;

  return (
    <Card variant="default" className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <History className="h-4 w-4 text-accent" />
          <h2 className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
            SAVED SPLITS
          </h2>
          <Badge variant="default">
            {items.length}/{maxSlots} {profileId ? "CLOUD" : "GUEST"}
          </Badge>
          {profileId && guestItems.length > 0 && (
            <Badge variant="trained">
              {guestItems.length} LOCAL OVERFLOW KEPT
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="gap-1.5"
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>{open ? "Hide Saved Splits" : `View Saved (${items.length})`}</span>
        </Button>
      </div>

      {open && (
        <div className="mt-4 space-y-3 border-t border-divider pt-4">
          {!profileId && (
            <p className="font-mono text-[11px] text-muted">
              Guest splits stay in this browser (max 3). Sign in free to sync up
              to 10 splits and audit history across devices.
            </p>
          )}

          {profileId && guestItems.length > 0 && (
            <p className="rounded-sm border border-border bg-canvas p-2.5 font-mono text-[11px] text-ink">
              {guestItems.length} local guest{" "}
              {guestItems.length === 1 ? "split was" : "splits were"} preserved
              in your browser because your cloud account reached the 10-split cap.
            </p>
          )}

          {statusNote && (
            <p className="font-mono text-xs font-semibold text-ink">
              {statusNote}
            </p>
          )}

          {loadingCloud ? (
            <p className="font-mono text-xs text-muted">
              Loading cloud splits...
            </p>
          ) : items.length === 0 ? (
            <p className="rounded-sm border border-divider bg-canvas p-3 font-sans text-xs text-muted">
              No saved splits yet. Parse or run a checkup, then click &ldquo;Save
              Split&rdquo; to store it here.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => {
                const exportDraft = item.v2Draft ?? item.parsedDraft;
                const slugName = item.title
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "") || "sbl-split";
                const isActive = activeRoutineId === item.id;
                const isEditing = editingId === item.id;

                return (
                  <li
                    key={`${item.storage}-${item.id}`}
                    className={`rounded-sm border-2 p-3 ${
                      isActive
                        ? "border-accent bg-surface"
                        : "border-divider bg-canvas"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              maxLength={120}
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              aria-label="Rename split title"
                              className="h-8 flex-1 rounded-sm border-2 border-border bg-surface px-2 font-sans text-xs font-semibold text-ink"
                            />
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => void handleRenameSubmit(item)}
                            >
                              Save
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate font-display text-sm font-bold text-ink">
                              {item.title}
                            </h3>
                            <Badge variant="muted" className="text-[10px]">
                              {item.sourceMode === "quick-form"
                                ? "QUICK-FORM"
                                : "PASTED SPLIT"}
                            </Badge>
                            {item.v2Draft && (
                              <Badge variant="accent" className="text-[10px]">
                                HAS V2
                              </Badge>
                            )}
                            {item.readinessScore !== null && (
                              <Badge variant="meta" className="text-[10px]">
                                {item.readinessScore}/100
                              </Badge>
                            )}
                          </div>
                        )}
                        <p className="font-mono text-[11px] text-muted">
                          {item.weeklyFrequency
                            ? `${item.weeklyFrequency} days/wk`
                            : "Frequency unset"}{" "}
                          • {item.experienceLevel} • Updated{" "}
                          {new Date(item.updatedAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => onLoadRoutine(item)}
                        >
                          Load
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Rename ${item.title}`}
                          onClick={() => {
                            setEditingId(item.id);
                            setEditingTitle(item.title);
                          }}
                          className="h-8 w-8"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => void handleDelete(item)}
                          className="h-8 w-8 text-muted hover:text-ink"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-divider pt-2">
                      {exportDraft ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              triggerCsvDownload(
                                `${slugName}-hevy.csv`,
                                exportToHevyCsv(exportDraft, item.title)
                              )
                            }
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Document className="h-3 w-3" />
                            <span>Hevy CSV</span>
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              triggerCsvDownload(
                                `${slugName}-strong.csv`,
                                exportToStrongCsv(exportDraft, item.title)
                              )
                            }
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Document className="h-3 w-3" />
                            <span>Strong CSV</span>
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              triggerCsvDownload(
                                `${slugName}-generic.csv`,
                                exportToGenericCsv(exportDraft, item.title)
                              )
                            }
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Document className="h-3 w-3" />
                            <span>Generic CSV</span>
                          </Button>
                        </>
                      ) : (
                        <span className="font-mono text-[10px] text-muted">
                          CSV export requires a parsed split.
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopyMarkdown(item)}
                        className="h-7 gap-1 px-2 text-[11px]"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copied MD</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy Markdown</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="font-mono text-[10px] text-muted">
            {TRACKED_GG_EXPORT_NOTE}
          </p>
        </div>
      )}
    </Card>
  );
}
