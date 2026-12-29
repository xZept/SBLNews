import type { ProfileVideoCardSummary } from "@/lib/queries/projections";

export const GUEST_BOOKMARKS_STORAGE_KEY = "sbl_saved_studies";
export const GUEST_BOOKMARKS_EVENT = "sbl:guest-bookmarks-changed";
const MAX_GUEST_BOOKMARKS = 100;

export interface GuestBookmarkEntry {
  study_id: string;
  bookmarked_at: string;
  study: ProfileVideoCardSummary;
}

function isValidEntry(raw: unknown): raw is GuestBookmarkEntry {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.study_id !== "string" || typeof obj.bookmarked_at !== "string") {
    return false;
  }
  if (!obj.study || typeof obj.study !== "object") return false;
  const study = obj.study as Record<string, unknown>;
  return (
    typeof study.id === "string" &&
    typeof study.title === "string" &&
    typeof study.creator_name === "string"
  );
}

export function readGuestBookmarks(): GuestBookmarkEntry[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(GUEST_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).slice(0, MAX_GUEST_BOOKMARKS);
  } catch {
    return [];
  }
}

export function writeGuestBookmarks(entries: GuestBookmarkEntry[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      GUEST_BOOKMARKS_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_GUEST_BOOKMARKS))
    );
    window.dispatchEvent(new CustomEvent(GUEST_BOOKMARKS_EVENT));
  } catch {
    // Ignore private-mode or quota errors.
  }
}

export function isGuestBookmarked(studyId: string): boolean {
  return readGuestBookmarks().some((entry) => entry.study_id === studyId);
}

export function toggleGuestBookmark(study: ProfileVideoCardSummary): {
  bookmarked: boolean;
  entries: GuestBookmarkEntry[];
} {
  const current = readGuestBookmarks();
  const exists = current.some((entry) => entry.study_id === study.id);
  if (exists) {
    const next = current.filter((entry) => entry.study_id !== study.id);
    writeGuestBookmarks(next);
    return { bookmarked: false, entries: next };
  }

  const nextEntry: GuestBookmarkEntry = {
    study_id: study.id,
    bookmarked_at: new Date().toISOString(),
    study,
  };
  const next = [nextEntry, ...current].slice(0, MAX_GUEST_BOOKMARKS);
  writeGuestBookmarks(next);
  return { bookmarked: true, entries: next };
}

export function removeGuestBookmark(studyId: string): GuestBookmarkEntry[] {
  const next = readGuestBookmarks().filter((entry) => entry.study_id !== studyId);
  writeGuestBookmarks(next);
  return next;
}

export function clearGuestBookmarks(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_BOOKMARKS_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(GUEST_BOOKMARKS_EVENT));
  } catch {
    // Ignore storage access errors.
  }
}
