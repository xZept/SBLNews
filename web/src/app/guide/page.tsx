import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import {
  PixelEmblemTile,
  type PixelEmblemIcon,
} from "@/components/ui/pixel-emblem-tile";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "User Guide & Creator Attribution Disclaimer — SBL News",
  description:
    "Plain-English guide to every active SBL News feature—feed modes, Ask AI, Training Playbook, Routine Checkup, timestamped video breakdowns, and saved library—plus our independent creator attribution and non-affiliation disclaimer.",
};

const CREATOR_CONTACT_ISSUES_URL = "https://github.com/xZept/SBLNews/issues";

interface GuideFeatureEntry {
  id: string;
  step: string;
  title: string;
  badgeLabel: string;
  badgeVariant: "meta" | "rct" | "trained" | "fulltext" | "abstract" | "accent";
  emblemIcon: PixelEmblemIcon;
  emblemBg: string;
  whatItDoes: string;
  whenToUse: string;
  launchHref: string;
  launchLabel: string;
  note?: string;
}

interface DisclaimerPolicyPoint {
  id: string;
  label: string;
  statement: string;
}

const GUIDE_FEATURES: readonly GuideFeatureEntry[] = [
  {
    id: "feed-modes",
    step: "01",
    title: "Feed & Gym-Floor vs. Nerd Mode",
    badgeLabel: "CORE FEED",
    badgeVariant: "meta",
    emblemIcon: "book",
    emblemBg: "bg-badge-meta",
    whatItDoes:
      "Browse daily breakdowns of long-form, evidence-based fitness videos (no Shorts) organized into clean cards. Toggle between Gym-Floor Mode for quick, actionable takeaways you can apply in your next workout and Nerd Mode for study context, caveats, and cited research anchors.",
    whenToUse:
      "Scan the feed between sessions when you want practical training updates without watching hour-long videos, or switch to Nerd Mode when you want to verify the reasoning behind a recommendation.",
    launchHref: "/",
    launchLabel: "Open Feed",
  },
  {
    id: "ask-ai",
    step: "02",
    title: "Ask AI & Hybrid Search",
    badgeLabel: "OPEN AI",
    badgeVariant: "rct",
    emblemIcon: "sparkles",
    emblemBg: "bg-badge-rct",
    whatItDoes:
      "Ask training questions in plain English and get grounded answers built from keyword and semantic search across ingested creator video takeaways and Training Playbook baselines—complete with clickable citations back to the original creator videos.",
    whenToUse:
      "Start with one of the hero starter chips on the feed or type your own question on the search page whenever you want to compare what multiple evidence-based creators say about a lift, volume target, or recovery question.",
    launchHref: "/search",
    launchLabel: "Try Ask AI",
    note: "Starter chips and cached answers are always free and do not count against your quota. Live AI generations allow 3 requests per 24 hours when signed out, or 10 per day when signed in.",
  },
  {
    id: "playbook",
    step: "03",
    title: "Training Playbook & Creator Consensus Meter",
    badgeLabel: "PLAYBOOK",
    badgeVariant: "trained",
    emblemIcon: "barbell",
    emblemBg: "bg-badge-trained",
    whatItDoes:
      "A standardized reference matrix covering core training variables—weekly volume, intensity, frequency, rest, exercise selection, and recovery. Each variable includes a Creator Consensus Meter showing how strongly curated creators agree and notes any notable disagreements.",
    whenToUse:
      "Check the Playbook before changing your program to see current best-practice ranges instead of chasing a single video take.",
    launchHref: "/guidelines",
    launchLabel: "Open Playbook",
  },
  {
    id: "routine-checkup",
    step: "04",
    title: "Routine Checkup",
    badgeLabel: "CHECKUP",
    badgeVariant: "fulltext",
    emblemIcon: "lightning",
    emblemBg: "bg-badge-fulltext",
    whatItDoes:
      "Enter or paste your current weekly workout split to check your volume, frequency, and exercise balance against the Playbook's baseline ranges and get clear, practical observations about potential gaps or redundancies.",
    whenToUse:
      "Run a checkup before starting a new training block or whenever you feel stalled and want a quick sanity check on your weekly programming.",
    launchHref: "/routine-checkup",
    launchLabel: "Run Checkup",
  },
  {
    id: "video-breakdowns",
    step: "05",
    title: "Video Breakdowns & Timestamped Proof",
    badgeLabel: "PROOF",
    badgeVariant: "abstract",
    emblemIcon: "scroll",
    emblemBg: "bg-badge-abstract",
    whatItDoes:
      "Opening any breakdown card from the feed reveals structured takeaways, scope caveats, linked study references, and direct ?t= timestamp links that jump straight to the exact moment on the creator's original YouTube video.",
    whenToUse:
      "Open a breakdown whenever a claim surprises you or you want to watch the creator's full explanation, nuance, and demonstrations in context on YouTube.",
    launchHref: "/",
    launchLabel: "Browse Breakdowns",
  },
  {
    id: "saved-library",
    step: "06",
    title: "Saved Library & Sync",
    badgeLabel: "LIBRARY",
    badgeVariant: "accent",
    emblemIcon: "document",
    emblemBg: "bg-badge-meta",
    whatItDoes:
      "Bookmark useful video breakdowns so you can revisit them quickly later without losing track of key training cues or references.",
    whenToUse:
      "Save breakdowns you plan to test in your upcoming mesocycle, exercise substitutions you want handy on leg day, or deep-dive videos to watch in full later.",
    launchHref: "/profile?tab=saved",
    launchLabel: "Open Saved",
    note: "Guests can save breakdowns locally in the browser with no account required. Sign in to sync your saved library across devices.",
  },
];

const DISCLAIMER_POLICY_POINTS: readonly DisclaimerPolicyPoint[] = [
  {
    id: "independent",
    label: "Independent & Non-Commercial",
    statement:
      "SBL News is an independent aggregator and index—a non-commercial educational project built to make evidence-based fitness knowledge easier to navigate and cross-reference.",
  },
  {
    id: "non-affiliated",
    label: "No Affiliation or Endorsement",
    statement:
      "SBL News is not affiliated with, sponsored by, authorized by, or endorsed by any featured YouTube creator, channel, brand, podcast, or research institution.",
  },
  {
    id: "zero-ownership",
    label: "Zero Ownership Claimed",
    statement:
      "All video content, titles, thumbnails, trademarks, channel names, and creator commentary remain the sole intellectual property of their respective owners.",
  },
  {
    id: "youtube-direct",
    label: "Direct Attribution to YouTube",
    statement:
      "SBL News embeds official YouTube players and links directly to YouTube—including ?t= timestamp jumps on every breakdown card, consensus note, and AI citation—so views and watch credit go directly to creators.",
  },
  {
    id: "no-transcripts",
    label: "No Public Raw Transcripts",
    statement:
      "SBL News does not host, redistribute, or expose raw video transcripts to visitors. Summaries are original, non-verbatim syntheses generated to point users back to the full source video.",
  },
  {
    id: "opt-out",
    label: "Creator Removal & Opt-Out",
    statement:
      "If you are a creator or channel representative and would like your channel excluded, a breakdown removed, or an attribution corrected, please open an issue using the contact link below and we will address it promptly.",
  },
];

const GO_DEEPER_LINKS = [
  {
    href: "/methodology",
    badge: "STANDARDS",
    badgeVariant: "meta" as const,
    title: "Methodology & Standards",
    description:
      "See how the curated YouTube allowlist, Shorts filter, deterministic hybrid search, and human-reviewed Playbook updates work.",
  },
  {
    href: "/architecture",
    badge: "ENGINEERING",
    badgeVariant: "rct" as const,
    title: "Architecture & Stack",
    description:
      "Explore the technical architecture, ingestion pipeline, data boundaries, and design system powering SBL News.",
  },
] as const;

const LAUNCH_BUTTON_CLASSES =
  "inline-flex items-center gap-1.5 rounded-sm border-[1.5px] border-accent-ink bg-accent px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wide text-accent-ink shadow-control transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none";

export default function GuidePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="lg" />
          <h1 className="font-pixel text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
            User Guide &amp; Creator Attribution
          </h1>
          <Badge variant="accent">USER GUIDE</Badge>
        </div>
        <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
          A plain-English walkthrough of every active feature in SBL News—from
          scanning daily video breakdowns to checking your weekly split—followed
          by our independent creator attribution and non-affiliation policy.{" "}
          <a
            href="#disclaimer"
            className="font-semibold text-ink underline underline-offset-2"
          >
            Jump to Creator Attribution &amp; Disclaimer →
          </a>
        </p>
      </header>

      <section aria-labelledby="guide-features-heading" className="space-y-6">
        <h2
          id="guide-features-heading"
          className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink"
        >
          How to Use SBL News
        </h2>

        <div className="space-y-6">
          {GUIDE_FEATURES.map((feature) => (
            <article
              key={feature.id}
              id={feature.id}
              className="scroll-mt-28 md:scroll-mt-20 space-y-4 border-b border-divider pb-6 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <PixelEmblemTile
                    size="methodology"
                    bgClassName={feature.emblemBg}
                    icon={feature.emblemIcon}
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-muted">
                        STEP {feature.step}
                      </span>
                      <Badge variant={feature.badgeVariant}>
                        {feature.badgeLabel}
                      </Badge>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-bold leading-snug text-ink">
                      {feature.title}
                    </h3>
                  </div>
                </div>

                <Link href={feature.launchHref} className={LAUNCH_BUTTON_CLASSES}>
                  {feature.launchLabel} →
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-divider bg-surface/30 p-3.5">
                  <p className="font-mono text-xs font-semibold uppercase tracking-wide text-muted">
                    What it does
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-body">
                    {feature.whatItDoes}
                  </p>
                </div>
                <div className="border border-divider bg-surface/30 p-3.5">
                  <p className="font-mono text-xs font-semibold uppercase tracking-wide text-muted">
                    When to use it
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-body">
                    {feature.whenToUse}
                  </p>
                </div>
              </div>

              {feature.note && (
                <p className="max-w-[70ch] font-mono text-xs leading-relaxed text-muted">
                  Note: {feature.note}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="go-deeper-heading"
        className="space-y-4 border-t border-divider pt-8"
      >
        <h2
          id="go-deeper-heading"
          className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink"
        >
          Go Deeper
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {GO_DEEPER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group block border border-divider bg-surface/30 p-4 transition-colors hover:bg-surface/60"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                <span className="font-mono text-xs font-semibold text-muted group-hover:text-ink">
                  Read →
                </span>
              </div>
              <h3 className="mt-2.5 font-display text-base font-bold text-ink">
                {item.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-body">
                {item.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section
        id="disclaimer"
        className="scroll-mt-36 space-y-4 border-t border-divider pt-8 md:scroll-mt-20"
      >
        <div className="flex items-center gap-3">
          <PixelEmblemTile
            size="methodology"
            bgClassName="bg-badge-trained"
            icon="shield"
          />
          <h2 className="font-pixel text-base sm:text-lg font-bold uppercase tracking-wide text-ink">
            Creator Attribution &amp; Non-Affiliation Disclaimer
          </h2>
        </div>

        <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-body">
          SBL News exists to summarize and organize public, long-form
          evidence-based fitness videos while sending credit and traffic straight
          back to the creators who made them. The following principles govern
          every channel and breakdown listed on the site:
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          {DISCLAIMER_POLICY_POINTS.map((point) => (
            <div
              key={point.id}
              className="border border-divider bg-surface/30 p-4"
            >
              <p className="font-mono text-xs font-semibold uppercase tracking-wide text-ink">
                {point.label}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-body">
                {point.statement}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border border-divider bg-surface/30 p-4">
          <p className="max-w-[56ch] text-sm leading-relaxed text-body">
            Need a channel excluded, a video breakdown removed, or an
            attribution updated? Submit a request directly on GitHub Issues.
          </p>
          <a
            href={CREATOR_CONTACT_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={LAUNCH_BUTTON_CLASSES}
          >
            Creator Opt-Out / Issues ↗
          </a>
        </div>
      </section>
    </div>
  );
}
