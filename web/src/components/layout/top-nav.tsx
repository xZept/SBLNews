"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, MessageSquare } from "@/components/ui/pixel-icons";
import { createClient } from "@/lib/supabase/client";
import { AccountBubble } from "@/components/layout/account-bubble";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { BrandLogo } from "@/components/layout/brand-logo";
import { DisplayModeToggle } from "@/components/layout/display-mode-toggle";
import { useSocialDrawer } from "@/components/layout/social-drawer-provider";
import { Button } from "@/components/ui/button";
import { APP_COPY } from "@/lib/copy";
import { isSocialFeaturesEnabled } from "@/lib/features";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/", label: "Feed" },
  { href: "/guidelines", label: APP_COPY.playbookNavLabel },
  { href: "/routine-checkup", label: "Checkup" },
  { href: "/profile?tab=saved", matchPath: "/profile", label: APP_COPY.savedNavLabel, icon: "bookmark" as const },
  { href: "/methodology", label: "Methodology" },
] as const;

export async function fetchIsAdmin(
  supabase: ReturnType<typeof createClient>,
  _userId?: string
): Promise<boolean> {
  void _userId;
  const { data, error } = await supabase.rpc("get_my_account_profile");

  if (error || !data) {
    return false;
  }

  const profile = Array.isArray(data)
    ? (data[0] as { role?: string } | undefined)
    : (data as { role?: string });

  return profile?.role === "admin";
}

export function TopNav() {
  const pathname = usePathname();
  const { profile, loading } = useAccountProfile();
  const { counts, openDrawer, triggerRef } = useSocialDrawer();
  const socialEnabled = isSocialFeaturesEnabled();

  async function handleOAuthSignIn(provider: "google" | "github") {
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      pathname || "/"
    )}`;
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-divider bg-canvas">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 lg:gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 font-pixel text-sm font-bold tracking-tight text-ink sm:text-base"
          >
            <BrandLogo size="sm" />
            <span>SBL NEWS</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((link) => {
              const target = "matchPath" in link ? link.matchPath : link.href;
              const isActive =
                target === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(target);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-pixel text-[11px] font-bold uppercase tracking-wider transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px]",
                    isActive
                      ? "border-accent-ink bg-accent text-accent-ink shadow-control"
                      : "border-transparent text-muted hover:border-divider hover:bg-surface hover:text-ink"
                  )}
                >
                  {"icon" in link && link.icon === "bookmark" && (
                    <Bookmark className="h-3 w-3 shrink-0" />
                  )}
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <DisplayModeToggle className="hidden sm:inline-flex" />

          {loading ? (
            <div className="h-8 w-8" aria-hidden="true" />
          ) : profile ? (
            <div className="flex items-center gap-2">
              {socialEnabled && (
                <button
                  ref={triggerRef}
                  type="button"
                  aria-label={
                    counts.totalBadge > 0
                      ? `Open Friends and Chat (${counts.totalBadge} unread)`
                      : "Open Friends and Chat"
                  }
                  onClick={() => openDrawer("friends")}
                  className="relative inline-flex h-8 w-8 items-center justify-center rounded-sm border-[1.5px] border-divider bg-surface text-ink transition-transform duration-75 hover:border-border active:translate-x-[2px] active:translate-y-[2px] cursor-pointer"
                >
                  <MessageSquare className="h-4 w-4" />
                  {counts.totalBadge > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-sm border-[1.5px] border-accent-ink bg-accent px-1 font-mono text-[10px] font-bold leading-tight text-accent-ink">
                      {counts.totalBadge > 99 ? "99+" : counts.totalBadge}
                    </span>
                  )}
                </button>
              )}
              <AccountBubble />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleOAuthSignIn("google")}
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in with Google</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleOAuthSignIn("github")}
                className="hidden lg:inline-flex"
              >
                GitHub
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile navigation strip + mode toggle */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-between gap-2 overflow-x-auto border-t border-divider bg-canvas px-4 py-2 md:hidden"
      >
        <div className="flex items-center gap-1">
          {NAV_LINKS.map((link) => {
            const target = "matchPath" in link ? link.matchPath : link.href;
            const isActive =
              target === "/"
                ? pathname === "/"
                : pathname?.startsWith(target);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-sm border px-2 py-1 font-pixel text-[10px] font-bold uppercase tracking-wider",
                  isActive
                    ? "border-accent-ink bg-accent text-accent-ink shadow-control"
                    : "border-transparent bg-surface text-muted hover:text-ink"
                )}
              >
                {"icon" in link && link.icon === "bookmark" && (
                  <Bookmark className="h-3 w-3 shrink-0" />
                )}
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
        <DisplayModeToggle className="shrink-0 sm:hidden" />
      </nav>
    </header>
  );
}
