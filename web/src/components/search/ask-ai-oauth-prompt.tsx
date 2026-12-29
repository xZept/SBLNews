"use client";

import * as React from "react";
import { Lock, Sparkles, X } from "@/components/ui/pixel-icons";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

interface AskAiOAuthPromptProps {
  /** Optional query text to preserve in the post-login /search?ai=1&q=... destination. */
  query?: string;
  /** Optional active hub filter to preserve in the return URL. */
  hub?: string;
  /** Optional active guideline_slug filter to preserve in the return URL. */
  guidelineSlug?: string;
  /** Optional active channel_id filter to preserve in the return URL. */
  channelId?: string;
  /** Optional research_anchored_only filter to preserve in the return URL. */
  researchAnchoredOnly?: boolean;
  /** Optional trained_only filter to preserve in the return URL. */
  trainedOnly?: boolean;
  /** Optional callback to dismiss the inline prompt. */
  onDismiss?: () => void;
}

export interface SearchPathParams {
  query?: string;
  hub?: string;
  guidelineSlug?: string;
  channelId?: string;
  researchAnchoredOnly?: boolean;
  trainedOnly?: boolean;
}

function buildSearchParams(
  params: SearchPathParams,
  options?: { includeAi?: boolean }
): URLSearchParams {
  const sp = new URLSearchParams();
  if (options?.includeAi) {
    sp.set("ai", "1");
  }
  const trimmedQ = params.query?.trim();
  if (trimmedQ) {
    sp.set("q", trimmedQ);
  }
  if (params.hub && params.hub !== "all") {
    sp.set("hub", params.hub);
  }
  if (params.guidelineSlug && params.guidelineSlug !== "all") {
    sp.set("guideline_slug", params.guidelineSlug);
  }
  if (params.channelId && params.channelId !== "all") {
    sp.set("channel_id", params.channelId);
  }
  if (params.researchAnchoredOnly) {
    sp.set("research_anchored_only", "true");
  }
  if (params.trainedOnly) {
    sp.set("trained_only", "true");
  }
  return sp;
}

/** Build a public `/search` URL for standard keyword/filter search (no `ai=1`). */
export function buildStandardSearchPath(params: SearchPathParams): string {
  const qs = buildSearchParams(params).toString();
  return qs ? `/search?${qs}` : "/search";
}

/** Build an `/search?ai=1...` URL that triggers AI synthesis on arrival/return. */
export function buildAskAiReturnPath(params: SearchPathParams): string {
  return `/search?${buildSearchParams(params, { includeAi: true }).toString()}`;
}

export function AskAiOAuthPrompt({
  query,
  hub,
  guidelineSlug,
  channelId,
  researchAnchoredOnly,
  trainedOnly,
  onDismiss,
}: AskAiOAuthPromptProps) {
  const [signingInProvider, setSigningInProvider] = React.useState<
    "google" | "github" | null
  >(null);

  async function handleOAuthSignIn(provider: "google" | "github") {
    setSigningInProvider(provider);
    try {
      const supabase = createClient();
      const nextPath = buildAskAiReturnPath({
        query,
        hub,
        guidelineSlug,
        channelId,
        researchAnchoredOnly,
        trainedOnly,
      });
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath
      )}`;
      await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
    } finally {
      setSigningInProvider(null);
    }
  }

  return (
    <div
      role="region"
      aria-label="Sign in for Ask AI synthesis"
      className="rpg-dialog-frame rounded-sm border-2 border-hud-border bg-surface p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2 rounded-sm border-2 border-accent-ink bg-accent px-3 py-1.5 text-accent-ink">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-pixel text-[11px] font-bold uppercase tracking-wider">
            FREE LIMIT REACHED • SIGN IN FOR MORE
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-accent-ink bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            10 FREE / DAY
          </span>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close sign-in prompt"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border-[1.5px] border-accent-ink bg-surface text-ink hover:bg-canvas cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="font-pixel text-sm font-bold uppercase tracking-wide text-ink sm:text-base">
          Unlock 10 daily Ask AI answers &amp; Saved Library sync
        </h3>
        <p className="max-w-[68ch] text-sm leading-relaxed text-body">
          You&apos;ve used your 3 free uncached guest questions for this 24-hour
          window. Sign in free with Google or GitHub to get 10 daily syntheses,
          synced bookmarks across devices, and activity history. Standard search
          and cached answers remain open anytime.
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={signingInProvider !== null}
          onClick={() => void handleOAuthSignIn("google")}
        >
          {signingInProvider === "google"
            ? "Connecting Google..."
            : "Sign in with Google"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={signingInProvider !== null}
          onClick={() => void handleOAuthSignIn("github")}
        >
          {signingInProvider === "github"
            ? "Connecting GitHub..."
            : "Sign in with GitHub"}
        </Button>
      </div>
    </div>
  );
}
