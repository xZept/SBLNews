"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { syncGuestBookmarksAction } from "@/lib/actions/bookmarks";
import { syncGuestRoutinesAction } from "@/lib/actions/routines";
import { updateThemePreferenceAction } from "@/lib/actions/profile";
import {
  clearGuestBookmarks,
  readGuestBookmarks,
} from "@/lib/guest-bookmarks";
import {
  readGuestRoutines,
  removeGuestRoutinesByIds,
} from "@/lib/routine-checkup/guest-routines";
import { createClient } from "@/lib/supabase/client";
import type {
  AccountProfile,
  ThemePreferenceType,
} from "@/lib/queries/projections";
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  clearStoredThemeAndResetToDefault,
} from "@/lib/theme";

interface AccountProfileContextValue {
  profile: AccountProfile | null;
  email: string | null;
  loading: boolean;
  theme: ThemePreferenceType;
  setThemeLocalAndPersist: (theme: ThemePreferenceType) => Promise<void>;
  refreshAccountProfile: () => Promise<void>;
  signOutAndResetTheme: () => Promise<void>;
}

const AccountProfileContext =
  React.createContext<AccountProfileContextValue | null>(null);

function unwrapProfile(
  data: AccountProfile[] | AccountProfile | null
): AccountProfile | null {
  if (!data) return null;
  const raw = Array.isArray(data) ? data[0] ?? null : data;
  if (!raw) return null;
  return {
    ...raw,
    aura_score: typeof raw.aura_score === "number" ? raw.aura_score : 0,
    display_mode: raw.display_mode === "nerd" ? "nerd" : "gym-floor",
    upvoted_studies_visibility: raw.upvoted_studies_visibility ?? "private",
    viewed_studies_visibility: raw.viewed_studies_visibility ?? "private",
  };
}

export const CLOUD_ROUTINES_SYNCED_EVENT = "sbl:cloud-routines-synced";

export function AccountProfileProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [profile, setProfile] = React.useState<AccountProfile | null>(null);
  const [email, setEmail] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [theme, setTheme] = React.useState<ThemePreferenceType>("dark");
  const routineSyncInFlightRef = React.useRef<boolean>(false);
  const lastSyncedUserIdRef = React.useRef<string | null>(null);

  const refreshAccountProfile = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      lastSyncedUserIdRef.current = null;
      setProfile(null);
      setEmail(null);
      setTheme("dark");
      clearStoredThemeAndResetToDefault();
      setLoading(false);
      return;
    }

    const { data, error } = await supabase.rpc("get_my_account_profile");

    if (error) {
      console.error("Failed to load account profile:", error.message);
      setEmail(user.email ?? null);
      setLoading(false);
      return;
    }

    const nextProfile = unwrapProfile(
      data as AccountProfile[] | AccountProfile | null
    );
    setProfile(nextProfile);
    setEmail(user.email ?? null);

    if (nextProfile) {
      setTheme(nextProfile.theme_preference);
      applyThemeToDocument(nextProfile.theme_preference, true);

      // Best-effort sync of any browser-saved guest bookmarks on sign-in.
      const guestBookmarks = readGuestBookmarks();
      if (guestBookmarks.length > 0) {
        void syncGuestBookmarksAction({
          studyIds: guestBookmarks.map((b) => b.study_id),
        }).then((syncRes) => {
          if (syncRes.ok) {
            clearGuestBookmarks();
          }
        });
      }

      // Deduplicated, in-flight-locked auto-merge of guest routines on sign-in
      const guestRoutines = readGuestRoutines();
      if (
        guestRoutines.length > 0 &&
        !routineSyncInFlightRef.current &&
        lastSyncedUserIdRef.current !== nextProfile.id
      ) {
        routineSyncInFlightRef.current = true;
        lastSyncedUserIdRef.current = nextProfile.id;
        void syncGuestRoutinesAction({
          routines: guestRoutines.map((r) => ({
            id: r.id,
            title: r.title,
            sourceMode: r.sourceMode,
            rawText: r.rawText,
            parsedDraft: r.parsedDraft,
            v2Draft: r.v2Draft,
            weeklyFrequency: r.weeklyFrequency,
            experienceLevel: r.experienceLevel,
            lastAudit: r.lastAudit
              ? {
                  auditKind: r.lastAudit.auditKind,
                  readinessScore: r.lastAudit.readinessScore,
                  volumeAnalytics: r.lastAudit.volumeAnalytics,
                  auditOutput: r.lastAudit.auditOutput,
                  citations: r.lastAudit.citations,
                }
              : null,
          })),
        })
          .then((syncRes) => {
            if (syncRes.ok) {
              const idsToClear = [
                ...syncRes.importedIds,
                ...syncRes.skippedDuplicateIds,
              ];
              if (idsToClear.length > 0) {
                removeGuestRoutinesByIds(idsToClear);
              }
              if (typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent(CLOUD_ROUTINES_SYNCED_EVENT, {
                    detail: {
                      importedCount: syncRes.importedIds.length,
                      overflowCount: syncRes.overflowIds.length,
                    },
                  })
                );
              }
            } else {
              lastSyncedUserIdRef.current = null;
            }
          })
          .catch(() => {
            lastSyncedUserIdRef.current = null;
          })
          .finally(() => {
            routineSyncInFlightRef.current = false;
          });
      }
    }

    setLoading(false);
  }, []);

  React.useEffect(() => {
    void refreshAccountProfile();

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setProfile(null);
        setEmail(null);
        setTheme("dark");
        clearStoredThemeAndResetToDefault();
        setLoading(false);
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void refreshAccountProfile();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshAccountProfile]);

  React.useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }
      const nextTheme: ThemePreferenceType =
        event.newValue === "light" ? "light" : "dark";
      setTheme(nextTheme);
      applyThemeToDocument(nextTheme, false);
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setThemeLocalAndPersist = React.useCallback(
    async (nextTheme: ThemePreferenceType) => {
      setTheme(nextTheme);
      applyThemeToDocument(nextTheme, true);

      setProfile((prev) =>
        prev ? { ...prev, theme_preference: nextTheme } : prev
      );

      if (!profile) {
        return;
      }

      const result = await updateThemePreferenceAction({
        themePreference: nextTheme,
      });

      if (!result.ok) {
        console.error("Failed to persist theme preference:", result.message);
      }
    },
    [profile]
  );

  const signOutAndResetTheme = React.useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setProfile(null);
    setEmail(null);
    setTheme("dark");
    clearStoredThemeAndResetToDefault();
    router.refresh();
  }, [router]);

  const value = React.useMemo<AccountProfileContextValue>(
    () => ({
      profile,
      email,
      loading,
      theme,
      setThemeLocalAndPersist,
      refreshAccountProfile,
      signOutAndResetTheme,
    }),
    [
      profile,
      email,
      loading,
      theme,
      setThemeLocalAndPersist,
      refreshAccountProfile,
      signOutAndResetTheme,
    ]
  );

  return (
    <AccountProfileContext.Provider value={value}>
      {children}
    </AccountProfileContext.Provider>
  );
}

export function useOptionalAccountProfile(): AccountProfileContextValue | null {
  return React.useContext(AccountProfileContext);
}

export function useAccountProfile(): AccountProfileContextValue {
  const ctx = React.useContext(AccountProfileContext);
  if (!ctx) {
    throw new Error(
      "useAccountProfile must be used within an AccountProfileProvider"
    );
  }
  return ctx;
}
