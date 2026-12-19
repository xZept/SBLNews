"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ExternalLink } from "@/components/ui/pixel-icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  submitCreatorVideoUrlAction,
  type SubmitCreatorVideoActionResult,
} from "@/lib/actions/moderation";

export function ManualVideoSubmissionForm() {
  const router = useRouter();
  const [videoUrl, setVideoUrl] = useState("");
  const [anchorUrlsRaw, setAnchorUrlsRaw] = useState("");
  const [result, setResult] = useState<SubmitCreatorVideoActionResult | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);

    const researchAnchorUrls = anchorUrlsRaw
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean)
      .slice(0, 5);

    startTransition(async () => {
      const actionResult = await submitCreatorVideoUrlAction({
        videoUrl,
        researchAnchorUrls:
          researchAnchorUrls.length > 0 ? researchAnchorUrls : undefined,
      });

      setResult(actionResult);

      if (actionResult.ok) {
        setVideoUrl("");
        setAnchorUrlsRaw("");
        router.refresh();
      } else if (
        actionResult.error === "NO_NATIVE_CAPTIONS" ||
        actionResult.error === "QUOTA_DEFERRED"
      ) {
        router.refresh();
      }
    });
  }

  return (
    <Card variant="dialog" className="p-4 sm:p-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label
            htmlFor="manual-video-url"
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Long-Form YouTube Video URL (Required)
          </label>
          <Input
            id="manual-video-url"
            type="url"
            required
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
            disabled={isPending}
          />
          <p className="font-mono text-[11px] text-muted">
            Supports <code>youtube.com/watch?v=</code>, <code>youtu.be/</code>,
            and <code>youtube.com/live/</code>. Shorts (<code>/shorts/</code>)
            are rejected. Transcript availability is checked automatically by
            the ingestion pipeline.
          </p>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="manual-anchor-urls"
            className="block font-mono text-xs font-semibold uppercase text-muted"
          >
            Optional DOI / PubMed Research Anchor URLs (0–5, comma or newline
            separated)
          </label>
          <textarea
            id="manual-anchor-urls"
            rows={2}
            value={anchorUrlsRaw}
            onChange={(e) => setAnchorUrlsRaw(e.target.value)}
            placeholder="https://doi.org/10.1007/s40279-023-01894-x"
            disabled={isPending}
            className="w-full rounded-md border-2 border-border bg-surface p-2.5 font-mono text-xs text-ink shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border"
          />
        </div>

        {result && result.ok && (
          <div
            role="status"
            className="rounded-md border-2 border-accent-ink bg-badge-fulltext px-3.5 py-2.5 font-mono text-xs text-accent-ink"
          >
            <div className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">{result.message}</p>
                <p>
                  Creator: {result.creatorName} • Credits used this month:{" "}
                  {result.creditsUsedThisMonth} •{" "}
                  <Link
                    href={`/study/${result.studyId}`}
                    className="inline-flex items-center gap-1 underline"
                  >
                    <span>Open Pending Video</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </p>
              </div>
            </div>
          </div>
        )}

        {result && !result.ok && (
          <div
            role="alert"
            className="rounded-md border-2 border-accent-ink bg-badge-abstract px-3.5 py-2.5 font-mono text-xs text-accent-ink"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {result.error === "NO_NATIVE_CAPTIONS" &&
                    "No Transcript Available"}
                  {result.error === "QUOTA_DEFERRED" &&
                    "Monthly Transcript Budget Reached"}
                  {result.error === "DUPLICATE_VIDEO" && "Duplicate Video"}
                  {result.error !== "NO_NATIVE_CAPTIONS" &&
                    result.error !== "QUOTA_DEFERRED" &&
                    result.error !== "DUPLICATE_VIDEO" &&
                    "Submission Error"}
                </p>
                <p>{result.message}</p>
                {result.error === "DUPLICATE_VIDEO" && result.studyId && (
                  <p>
                    <Link
                      href={`/study/${result.studyId}`}
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      <span>View Existing Creator Video</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isPending}
          >
            {isPending ? "Ingesting Video..." : "Ingest Creator Video"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
