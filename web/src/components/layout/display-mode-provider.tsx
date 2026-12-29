"use client";

import * as React from "react";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { updateDisplayModeAction } from "@/lib/actions/profile";
import {
  DISPLAY_MODE_STORAGE_KEY,
  applyDisplayModeToDocument,
  parseDisplayMode,
  readStoredDisplayMode,
} from "@/lib/display-mode";
import type { DisplayModeType } from "@/lib/queries/projections";

export interface DisplayModeContextValue {
  mode: DisplayModeType;
  isNerdMode: boolean;
  setMode: (nextMode: DisplayModeType) => Promise<void>;
  toggleMode: () => Promise<void>;
}

const FALLBACK_CONTEXT: DisplayModeContextValue = {
  mode: "gym-floor",
  isNerdMode: false,
  setMode: async () => {},
  toggleMode: async () => {},
};

const DisplayModeContext =
  React.createContext<DisplayModeContextValue>(FALLBACK_CONTEXT);

export function DisplayModeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = useAccountProfile();
  // Always start on SSR-safe default ("gym-floor") to prevent hydration mismatch,
  // then hydrate persisted preference in useEffect.
  const [mode, setModeState] = React.useState<DisplayModeType>("gym-floor");

  React.useEffect(() => {
    const stored = readStoredDisplayMode();
    setModeState(stored);
    applyDisplayModeToDocument(stored, false);
  }, []);

  React.useEffect(() => {
    if (!profile?.display_mode) {
      return;
    }
    const profileMode = parseDisplayMode(profile.display_mode);
    setModeState(profileMode);
    applyDisplayModeToDocument(profileMode, true);
  }, [profile?.display_mode]);

  React.useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== DISPLAY_MODE_STORAGE_KEY) {
        return;
      }
      const next = parseDisplayMode(event.newValue);
      setModeState(next);
      applyDisplayModeToDocument(next, false);
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setMode = React.useCallback(
    async (nextMode: DisplayModeType) => {
      setModeState(nextMode);
      applyDisplayModeToDocument(nextMode, true);

      if (!profile) {
        return;
      }

      const result = await updateDisplayModeAction({ displayMode: nextMode });
      if (!result.ok) {
        console.error("Failed to sync display mode:", result.message);
      }
    },
    [profile]
  );

  const toggleMode = React.useCallback(async () => {
    await setMode(mode === "gym-floor" ? "nerd" : "gym-floor");
  }, [mode, setMode]);

  const value = React.useMemo<DisplayModeContextValue>(
    () => ({
      mode,
      isNerdMode: mode === "nerd",
      setMode,
      toggleMode,
    }),
    [mode, setMode, toggleMode]
  );

  return (
    <DisplayModeContext.Provider value={value}>
      {children}
    </DisplayModeContext.Provider>
  );
}

export function useDisplayMode(): DisplayModeContextValue {
  return React.useContext(DisplayModeContext);
}
