import type { DisplayModeType } from "@/lib/queries/projections";

export const DISPLAY_MODE_STORAGE_KEY = "sbl_display_mode";

export function parseDisplayMode(raw: unknown): DisplayModeType {
  return raw === "nerd" ? "nerd" : "gym-floor";
}

export function readStoredDisplayMode(): DisplayModeType {
  if (typeof window === "undefined") {
    return "gym-floor";
  }
  try {
    return parseDisplayMode(window.localStorage.getItem(DISPLAY_MODE_STORAGE_KEY));
  } catch {
    return "gym-floor";
  }
}

export function applyDisplayModeToDocument(
  mode: DisplayModeType,
  persistToStorage = true
): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.displayMode = mode;
  }

  if (persistToStorage && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }
}
