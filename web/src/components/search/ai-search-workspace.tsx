"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw, Search, Sparkles } from "@/components/ui/pixel-icons";
import type { GuidelineFilterOption } from "@/components/feed/feed-filter-context";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { AiSynthesisPanel } from "@/components/search/ai-synthesis-panel";
import {
  AskAiOAuthPrompt,
  buildAskAiReturnPath,
  buildStandardSearchPath,
} from "@/components/search/ask-ai-oauth-prompt";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  AiCitationStudy,
  AiQuotaStatus,
  AiTierName,
  CuratedChannel,
} from "@/lib/queries/projections";
import { cn } from "@/lib/utils";
import {
  AI_QUERY_MAX_LENGTH,
  AI_QUERY_MIN_LENGTH,
} from "@/lib/validations/ai-search";
import { GuidelineHubEnum } from "@/lib/validations/search";

interface AiSearchWorkspaceProps {
  initialQuery: string;
  initialHub?: string;
  initialGuidelineSlug?: string;
  initialChannelId?: string;
  initialResearchAnchoredOnly?: boolean;
  initialTrainedOnly?: boolean;
  initialAiActive: boolean;
  initialQuota?: AiQuotaStatus | null;
  hasActiveFilters: boolean;
  channels?: CuratedChannel[];
  guidelines?: GuidelineFilterOption[];
  creatorSlugByChannelId?: Readonly<Record<string, string>>;
}

interface SynthesisState {
  submittedQuery: string;
  answerMarkdown: string;
  citations: AiCitationStudy[];
  isStreaming: boolean;
  cached: boolean;
  tierUsed: AiTierName | null;
  emptyMessage: string | null;
  errorMessage: string | null;
  canRetry: boolean;
}

const INITIAL_SYNTHESIS_STATE: SynthesisState = {
  submittedQuery: "",
  answerMarkdown: "",
  citations: [],
  isStreaming: false,
  cached: false,
  tierUsed: null,
  emptyMessage: null,
  errorMessage: null,
  canRetry: false,
};

function formatUtcResetNotice(quota?: AiQuotaStatus): string {
  if (!quota?.resetsAtUtc) {
    return "Daily AI synthesis quota reached. Your allowance resets at 00:00 UTC. Standard search and cached AI answers remain available.";
  }
  const parsed = new Date(quota.resetsAtUtc);
  const formatted = Number.isNaN(parsed.getTime())
    ? quota.resetsAtUtc
    : `${parsed.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  return `Daily AI synthesis quota reached (${quota.remainingToday}/${quota.dailyLimit} left). Resets at ${formatted}. Standard search and cached AI answers remain available.`;
}

function parseSseChunk(
  rawBlock: string
): { event: string; data: Record<string, unknown> } | null {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (dataLines.length === 0) return null;
  try {
    const parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
    return { event: eventName, data: parsed };
  } catch {
    return null;
  }
}

export function AiSearchWorkspace({
  initialQuery,
  initialHub = "",
  initialGuidelineSlug = "",
  initialChannelId = "",
  initialResearchAnchoredOnly = false,
  initialTrainedOnly = false,
  initialAiActive,
  initialQuota = null,
  hasActiveFilters,
  channels = [],
  guidelines = [],
  creatorSlugByChannelId,
}: AiSearchWorkspaceProps) {
  const router = useRouter();
  const { profile, loading: authLoading } = useAccountProfile();

  const [query, setQuery] = React.useState(initialQuery);
  const [hub, setHub] = React.useState(initialHub);
  const [guidelineSlug, setGuidelineSlug] = React.useState(initialGuidelineSlug);
  const [channelId, setChannelId] = React.useState(initialChannelId);
  const [researchAnchoredOnly, setResearchAnchoredOnly] = React.useState(
    initialResearchAnchoredOnly
  );
  const [trainedOnly, setTrainedOnly] = React.useState(initialTrainedOnly);
  const [synthesisPanelOpen, setSynthesisPanelOpen] =
    React.useState(initialAiActive);
  const [oauthPromptOpen, setOauthPromptOpen] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );
  const [quota, setQuota] = React.useState<AiQuotaStatus | null>(initialQuota);
  const [synthesis, setSynthesis] = React.useState<SynthesisState>(
    INITIAL_SYNTHESIS_STATE
  );

  const queryInputRef = React.useRef<HTMLInputElement | null>(null);
  const autoTriggeredRef = React.useRef(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const visibleGuidelines = React.useMemo(() => {
    if (!hub) return guidelines;
    return guidelines.filter((g) => g.hub === hub);
  }, [guidelines, hub]);

  const guidelineNameBySlug = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of guidelines) {
      map[g.slug] = g.variable_name;
    }
    return map;
  }, [guidelines]);

  React.useEffect(() => {
    if (authLoading || quota !== null) {
      return;
    }

    let cancelled = false;
    fetch("/api/ai-search", { method: "GET" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { quota?: AiQuotaStatus };
      })
      .then((data) => {
        if (!cancelled && data?.quota) {
          setQuota(data.quota);
        }
      })
      .catch(() => {
        // Non-blocking quota badge hydration
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, profile, quota]);

  const runAiSynthesis = React.useCallback(
    async (targetQuery: string) => {
      const trimmed = targetQuery.trim();
      if (trimmed.length < AI_QUERY_MIN_LENGTH) {
        setSynthesis({
          ...INITIAL_SYNTHESIS_STATE,
          submittedQuery: trimmed,
          errorMessage: `Please enter at least ${AI_QUERY_MIN_LENGTH} characters to synthesize creator videos with Ask AI.`,
        });
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      autoTriggeredRef.current = true;

      setSynthesis({
        ...INITIAL_SYNTHESIS_STATE,
        submittedQuery: trimmed,
        isStreaming: true,
      });

      try {
        const response = await fetch("/api/ai-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            q: trimmed,
            hub: hub || undefined,
            guidelineSlug: guidelineSlug || undefined,
            channelId: channelId || undefined,
            researchAnchoredOnly: researchAnchoredOnly ? true : undefined,
            trainedOnly: trainedOnly ? true : undefined,
          }),
        });

        const contentType = response.headers.get("content-type") ?? "";

        if (!response.ok || contentType.includes("application/json")) {
          const payload = (await response.json()) as {
            mode?: string;
            cached?: boolean;
            tierUsed?: AiTierName | null;
            answerMarkdown?: string | null;
            citations?: AiCitationStudy[];
            quota?: AiQuotaStatus;
            message?: string;
            error?: string;
          };

          if (payload.quota) {
            setQuota(payload.quota);
          }

          if (payload.mode === "no_matching_studies") {
            setSynthesis({
              submittedQuery: trimmed,
              answerMarkdown: "",
              citations: [],
              isStreaming: false,
              cached: false,
              tierUsed: null,
              emptyMessage:
                payload.message ??
                "No matching creator videos were found for this question.",
              errorMessage: null,
              canRetry: false,
            });
            return;
          }

          if (payload.mode === "cached" && payload.answerMarkdown) {
            setSynthesis({
              submittedQuery: trimmed,
              answerMarkdown: payload.answerMarkdown,
              citations: payload.citations ?? [],
              isStreaming: false,
              cached: true,
              tierUsed: payload.tierUsed ?? null,
              emptyMessage: null,
              errorMessage: null,
              canRetry: false,
            });
            return;
          }

          if (
            response.status === 429 &&
            payload.error === "ANON_QUOTA_EXCEEDED"
          ) {
            setOauthPromptOpen(true);
            setSynthesis({
              ...INITIAL_SYNTHESIS_STATE,
              submittedQuery: trimmed,
              errorMessage:
                payload.message ??
                "You've used your 3 free Ask AI questions for this 24-hour window. Sign in for 10 daily syntheses.",
              canRetry: false,
            });
            return;
          }

          if (response.status === 429 || payload.error === "QUOTA_EXCEEDED") {
            setSynthesis({
              ...INITIAL_SYNTHESIS_STATE,
              submittedQuery: trimmed,
              errorMessage:
                payload.error === "RATE_LIMITED" && payload.message
                  ? payload.message
                  : formatUtcResetNotice(payload.quota),
              canRetry: payload.error === "RATE_LIMITED",
            });
            return;
          }

          setSynthesis({
            ...INITIAL_SYNTHESIS_STATE,
            submittedQuery: trimmed,
            errorMessage:
              payload.message ??
              "Unable to synthesize creator videos right now. Please try again.",
            canRetry:
              response.status === 503 || payload.error === "ALL_TIERS_FAILED",
          });
          return;
        }

        if (!response.body) {
          throw new Error("Empty synthesis stream");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const parsed = parseSseChunk(block);
            if (!parsed) continue;

            if (parsed.event === "meta") {
              const citations = Array.isArray(parsed.data.citations)
                ? (parsed.data.citations as AiCitationStudy[])
                : [];
              const tierUsed =
                typeof parsed.data.tierUsed === "string"
                  ? (parsed.data.tierUsed as AiTierName)
                  : null;
              if (parsed.data.quota && typeof parsed.data.quota === "object") {
                setQuota(parsed.data.quota as AiQuotaStatus);
              }
              setSynthesis((prev) => ({
                ...prev,
                citations,
                tierUsed,
              }));
            } else if (parsed.event === "delta") {
              const text =
                typeof parsed.data.text === "string" ? parsed.data.text : "";
              if (text) {
                setSynthesis((prev) => ({
                  ...prev,
                  answerMarkdown: prev.answerMarkdown + text,
                }));
              }
            } else if (parsed.event === "done") {
              const answerMarkdown =
                typeof parsed.data.answerMarkdown === "string"
                  ? parsed.data.answerMarkdown
                  : "";
              const tierUsed =
                typeof parsed.data.tierUsed === "string"
                  ? (parsed.data.tierUsed as AiTierName)
                  : null;
              if (parsed.data.quota && typeof parsed.data.quota === "object") {
                setQuota(parsed.data.quota as AiQuotaStatus);
              }
              setSynthesis((prev) => ({
                ...prev,
                answerMarkdown: answerMarkdown || prev.answerMarkdown,
                tierUsed: tierUsed ?? prev.tierUsed,
                isStreaming: false,
              }));
            } else if (parsed.event === "error") {
              const message =
                typeof parsed.data.message === "string"
                  ? parsed.data.message
                  : "AI synthesis interrupted. Your daily quota was not deducted — please retry.";
              if (parsed.data.quota && typeof parsed.data.quota === "object") {
                setQuota(parsed.data.quota as AiQuotaStatus);
              }
              setSynthesis((prev) => ({
                ...prev,
                isStreaming: false,
                errorMessage: message,
                canRetry: true,
              }));
            }
          }
        }

        setSynthesis((prev) => ({ ...prev, isStreaming: false }));
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setSynthesis((prev) => ({
          ...prev,
          isStreaming: false,
          errorMessage:
            "AI synthesis failed to connect. Standard search results remain available below.",
          canRetry: true,
        }));
      }
    },
    [channelId, guidelineSlug, hub, researchAnchoredOnly, trainedOnly]
  );

  React.useEffect(() => {
    if (
      initialAiActive &&
      initialQuery.trim().length >= AI_QUERY_MIN_LENGTH &&
      !autoTriggeredRef.current
    ) {
      autoTriggeredRef.current = true;
      setSynthesisPanelOpen(true);
      void runAiSynthesis(initialQuery);
    }
  }, [initialAiActive, initialQuery, runAiSynthesis]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  function handleStandardSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    abortControllerRef.current?.abort();
    setValidationError(null);
    setSynthesisPanelOpen(false);
    setOauthPromptOpen(false);
    setSynthesis(INITIAL_SYNTHESIS_STATE);
    router.push(
      buildStandardSearchPath({
        query,
        hub,
        guidelineSlug,
        channelId,
        researchAnchoredOnly,
        trainedOnly,
      })
    );
  }

  function handleAskAiClick() {
    const trimmed = query.trim();
    if (trimmed.length < AI_QUERY_MIN_LENGTH) {
      setValidationError(
        `Enter at least ${AI_QUERY_MIN_LENGTH} characters to ask AI.`
      );
      queryInputRef.current?.focus();
      return;
    }

    setValidationError(null);
    setOauthPromptOpen(false);
    setSynthesisPanelOpen(true);
    autoTriggeredRef.current = true;
    const nextUrl = buildAskAiReturnPath({
      query: trimmed,
      hub,
      guidelineSlug,
      channelId,
      researchAnchoredOnly,
      trainedOnly,
    });
    router.push(nextUrl, { scroll: false });
    void runAiSynthesis(trimmed);
  }

  const showSynthesisPanel =
    synthesisPanelOpen &&
    (synthesis.isStreaming ||
      Boolean(synthesis.answerMarkdown) ||
      Boolean(synthesis.emptyMessage) ||
      Boolean(synthesis.errorMessage));

  return (
    <div className="space-y-4">
      <Card className="border-2 border-hud-border bg-surface p-4 shadow-card sm:p-5">
        <div className="mb-3 flex items-center justify-between border-b-2 border-divider pb-2">
          <span className="font-pixel text-[10px] font-bold uppercase tracking-wider text-muted">
            SEARCH DECK • QUERY &amp; SYNTHESIS
          </span>
        </div>
        <form
          action="/search"
          method="GET"
          onSubmit={handleStandardSearchSubmit}
          className="space-y-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <label htmlFor="search-q" className="sr-only">
                Search creator videos
              </label>
              <Input
                ref={queryInputRef}
                id="search-q"
                name="q"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (validationError) {
                    setValidationError(null);
                  }
                }}
                maxLength={AI_QUERY_MAX_LENGTH}
                aria-invalid={Boolean(validationError) || undefined}
                aria-describedby={
                  validationError ? "search-validation-error" : undefined
                }
                placeholder='Search creator videos or ask a training question (e.g., "How many sets per session maximize hypertrophy?")'
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                variant="arcade"
                className="gap-1.5 font-pixel text-xs uppercase tracking-wider"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>SEARCH</span>
              </Button>

              <button
                type="button"
                onClick={handleAskAiClick}
                disabled={synthesis.isStreaming}
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border-2 border-hud-border bg-accent px-3.5 font-pixel text-xs font-bold uppercase tracking-wider text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{synthesis.isStreaming ? "SYNTHESIZING..." : "ASK AI"}</span>
              </button>

              {quota && (
                <span
                  data-testid="ai-quota-badge"
                  className={cn(
                    "inline-flex h-10 items-center rounded-sm border-[1.5px] border-border px-2.5 font-mono text-xs font-bold text-accent-ink",
                    quota.isAdmin
                      ? "bg-badge-meta"
                      : quota.remainingToday > 0
                        ? "bg-accent"
                        : "bg-badge-abstract"
                  )}
                >
                  {quota.isAdmin
                    ? "ADMIN • UNLIMITED"
                    : quota.isAnonymous || !profile
                      ? `${quota.remainingToday}/${quota.dailyLimit} FREE LEFT`
                      : `${quota.remainingToday}/${quota.dailyLimit} LEFT TODAY`}
                </span>
              )}

              {hasActiveFilters && (
                <Button asChild variant="secondary">
                  <Link href="/search" className="gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {validationError && (
            <p
              id="search-validation-error"
              role="alert"
              className="rounded-sm border-2 border-border bg-badge-abstract px-3 py-1.5 font-mono text-xs font-bold text-accent-ink"
            >
              {validationError}
            </p>
          )}

          <div className="grid gap-3 border-t border-border/15 pt-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="filter-hub"
                className="block font-mono text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Training Hub
              </label>
              <select
                id="filter-hub"
                name="hub"
                value={hub}
                onChange={(e) => {
                  const nextHub = e.target.value;
                  setHub(nextHub);
                  if (
                    nextHub &&
                    guidelineSlug &&
                    guidelines.length > 0 &&
                    !guidelines.some(
                      (g) => g.slug === guidelineSlug && g.hub === nextHub
                    )
                  ) {
                    setGuidelineSlug("");
                  }
                }}
                className="flex h-10 w-full rounded-md border-2 border-border bg-surface px-3 py-2 font-sans text-sm text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
              >
                <option value="">All Hubs</option>
                {GuidelineHubEnum.options.map((hubOption) => (
                  <option key={hubOption} value={hubOption}>
                    {hubOption}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-guideline"
                className="block font-mono text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Variable
              </label>
              <select
                id="filter-guideline"
                name="guideline_slug"
                value={guidelineSlug}
                onChange={(e) => setGuidelineSlug(e.target.value)}
                className="flex h-10 w-full rounded-md border-2 border-border bg-surface px-3 py-2 font-sans text-sm text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
              >
                <option value="">All {guidelines.length} Variables</option>
                {visibleGuidelines.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.variable_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-channel"
                className="block font-mono text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Channel
              </label>
              <select
                id="filter-channel"
                name="channel_id"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="flex h-10 w-full rounded-md border-2 border-border bg-surface px-3 py-2 font-sans text-sm text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
              >
                <option value="">All Channels</option>
                {channelId &&
                  !channels.some((c) => c.channel_id === channelId) && (
                    <option value={channelId}>
                      Selected creator ({channelId})
                    </option>
                  )}
                {channels.map((channel) => (
                  <option key={channel.channel_id} value={channel.channel_id}>
                    {channel.display_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="filter-research-anchored"
              className="flex cursor-pointer items-center gap-2.5 rounded-md border-2 border-border bg-canvas px-3 py-2 font-mono text-xs font-semibold text-ink shadow-control"
            >
              <input
                id="filter-research-anchored"
                name="research_anchored_only"
                type="checkbox"
                value="true"
                checked={researchAnchoredOnly}
                onChange={(e) => setResearchAnchoredOnly(e.target.checked)}
                className="h-4 w-4 accent-ink"
              />
              <span>Research Anchored</span>
            </label>

            <label
              htmlFor="filter-trained-only"
              title="Academic filter: Trained Population focus"
              className="flex cursor-pointer items-center gap-2.5 rounded-md border-2 border-border bg-canvas px-3 py-2 font-mono text-xs font-semibold text-ink shadow-control"
            >
              <input
                id="filter-trained-only"
                name="trained_only"
                type="checkbox"
                value="true"
                checked={trainedOnly}
                onChange={(e) => setTrainedOnly(e.target.checked)}
                className="h-4 w-4 accent-ink"
              />
              <span>Experience Level: Intermediate+</span>
            </label>
          </div>
        </form>
      </Card>

      {oauthPromptOpen && !authLoading && !profile && (
        <AskAiOAuthPrompt
          query={query}
          hub={hub}
          guidelineSlug={guidelineSlug}
          channelId={channelId}
          researchAnchoredOnly={researchAnchoredOnly}
          trainedOnly={trainedOnly}
          onDismiss={() => setOauthPromptOpen(false)}
        />
      )}

      {showSynthesisPanel && (
        <AiSynthesisPanel
          query={synthesis.submittedQuery}
          answerMarkdown={synthesis.answerMarkdown}
          citations={synthesis.citations}
          isStreaming={synthesis.isStreaming}
          cached={synthesis.cached}
          tierUsed={synthesis.tierUsed}
          emptyMessage={synthesis.emptyMessage}
          errorMessage={synthesis.errorMessage}
          guidelineNameBySlug={guidelineNameBySlug}
          creatorSlugByChannelId={creatorSlugByChannelId}
          onRetry={
            synthesis.canRetry
              ? () => void runAiSynthesis(synthesis.submittedQuery || query)
              : undefined
          }
        />
      )}
    </div>
  );
}
