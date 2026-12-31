import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

import GuidePage, { dynamic as guideDynamic } from "../src/app/guide/page";
import { SiteFooter } from "../src/components/layout/site-footer";

const GUIDE_PAGE_PATH = path.resolve(__dirname, "../src/app/guide/page.tsx");

describe("GuidePage static contract", () => {
  it("exports force-static and contains zero database, AI, fetch, or server action references", () => {
    const src = fs.readFileSync(GUIDE_PAGE_PATH, "utf8");

    expect(guideDynamic).toBe("force-static");
    expect(src).toContain('export const dynamic = "force-static"');
    expect(src).not.toContain("@/lib/supabase");
    expect(src).not.toContain("supabase");
    expect(src).not.toContain("@google/genai");
    expect(src).not.toContain("fetch(");
    expect(src).not.toContain('"use server"');
  });
});

describe("GuidePage rendering", () => {
  it("renders the User Guide & Creator Attribution heading", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);

    expect(h1Match).not.toBeNull();
    expect(h1Match![1]).toContain("User Guide");
    expect(h1Match![1]).toContain("Creator Attribution");
  });

  it("renders all 6 active features, their descriptions, and all launch links", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    const expectedFeatures = [
      {
        id: "feed-modes",
        title: "Feed &amp; Gym-Floor vs. Nerd Mode",
        snippet:
          "Browse daily breakdowns of long-form, evidence-based fitness videos (no Shorts) organized into clean cards.",
        href: "/feed",
        label: "Open Feed",
      },
      {
        id: "ask-ai",
        title: "Ask AI &amp; Hybrid Search",
        snippet:
          "Ask training questions in plain English and get grounded answers built from keyword and semantic search",
        href: "/search",
        label: "Try Ask AI",
      },
      {
        id: "playbook",
        title: "Training Playbook &amp; Creator Consensus Meter",
        snippet:
          "A standardized reference matrix covering core training variables",
        href: "/guidelines",
        label: "Open Playbook",
      },
      {
        id: "routine-checkup",
        title: "Routine Checkup",
        snippet:
          "Enter or paste your current weekly workout split to check your volume, frequency, and exercise balance",
        href: "/",
        label: "Run Checkup",
      },
      {
        id: "video-breakdowns",
        title: "Video Breakdowns &amp; Timestamped Proof",
        snippet:
          "Opening any breakdown card from the feed reveals structured takeaways, scope caveats, linked study references",
        href: "/feed",
        label: "Browse Breakdowns",
      },
      {
        id: "saved-library",
        title: "Saved Library &amp; Sync",
        snippet:
          "Bookmark useful video breakdowns so you can revisit them quickly later",
        href: "/profile",
        label: "Open Profile",
      },
    ];

    for (const feature of expectedFeatures) {
      expect(html).toContain(`id="${feature.id}"`);
      expect(html).toContain(feature.title);
      expect(html).toContain(feature.snippet);
      expect(html).toContain(`href="${feature.href}"`);
      expect(html).toContain(feature.label);
    }
  });

  it("documents ?t= timestamp jump, Ask AI quota, and guest vs. signed-in saved library sync", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    expect(html).toContain("?t=");
    expect(html).toContain(
      "3 requests per 24 hours when signed out, or 10 per day when signed in."
    );
    expect(html).toContain(
      "Guests can save breakdowns locally in the browser with no account required. Sign in to sync your saved library across devices."
    );
  });

  it("does not list disabled social features as active features", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    for (const disabled of [
      "Friends",
      "Direct Messages",
      "Leaderboard",
      "Aura",
    ]) {
      expect(html).not.toContain(disabled);
    }
  });

  it("cross-links to /methodology while unlisting /architecture", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    expect(html).toContain('href="/methodology"');
    expect(html).toContain("Methodology &amp; Standards");
    expect(html).not.toContain('href="/architecture"');
    expect(html).not.toContain("Architecture &amp; Stack");
  });

  it("renders the #disclaimer section with sticky-header scroll margin offsets", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));
    const disclaimerOpenTagMatch = html.match(
      /<section[^>]*id="disclaimer"[^>]*>/
    );

    expect(disclaimerOpenTagMatch).not.toBeNull();
    expect(disclaimerOpenTagMatch![0]).toContain("scroll-mt-36");
    expect(disclaimerOpenTagMatch![0]).toContain("md:scroll-mt-20");
  });

  it("renders all 6 disclaimer policy statements", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    const expectedPolicies = [
      {
        label: "Independent &amp; Non-Commercial",
        statement:
          "SBL News is an independent aggregator and index—a non-commercial educational project built to make evidence-based fitness knowledge easier to navigate and cross-reference.",
      },
      {
        label: "No Affiliation or Endorsement",
        statement:
          "SBL News is not affiliated with, sponsored by, authorized by, or endorsed by any featured YouTube creator, channel, brand, podcast, or research institution.",
      },
      {
        label: "Zero Ownership Claimed",
        statement:
          "All video content, titles, thumbnails, trademarks, channel names, and creator commentary remain the sole intellectual property of their respective owners.",
      },
      {
        label: "Direct Attribution to YouTube",
        statement:
          "SBL News embeds official YouTube players and links directly to YouTube—including ?t= timestamp jumps on every breakdown card, consensus note, and AI citation—so views and watch credit go directly to creators.",
      },
      {
        label: "No Public Raw Transcripts",
        statement:
          "SBL News does not host, redistribute, or expose raw video transcripts to visitors. Summaries are original, non-verbatim syntheses generated to point users back to the full source video.",
      },
      {
        label: "Creator Removal &amp; Opt-Out",
        statement:
          "If you are a creator or channel representative and would like your channel excluded, a breakdown removed, or an attribution corrected, please open an issue using the contact link below and we will address it promptly.",
      },
    ];

    for (const policy of expectedPolicies) {
      expect(html).toContain(policy.label);
      expect(html).toContain(policy.statement);
    }
  });

  it("renders the outbound GitHub Issues opt-out link safely", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));
    const linkMatch = html.match(
      /<a[^>]*href="https:\/\/github\.com\/xZept\/SBLNews\/issues"[^>]*>[\s\S]*?<\/a>/
    );

    expect(linkMatch).not.toBeNull();
    expect(linkMatch![0]).toContain('target="_blank"');
    expect(linkMatch![0]).toContain('rel="noopener noreferrer"');
  });
});

describe("SiteFooter rendering", () => {
  it("includes expected routes in footer navigation while unlisting /status and /architecture", () => {
    const html = renderToStaticMarkup(React.createElement(SiteFooter));
    const navMatch = html.match(
      /<nav[^>]*aria-label="Footer navigation"[^>]*>([\s\S]*?)<\/nav>/
    );

    expect(navMatch).not.toBeNull();
    const navHtml = navMatch![1];

    expect(navHtml).toContain('href="/"');
    expect(navHtml).toContain(">Checkup<");
    expect(navHtml).toContain('href="/feed"');
    expect(navHtml).toContain(">Feed<");
    expect(navHtml).toContain('href="/guidelines"');
    expect(navHtml).toContain('href="/guide"');
    expect(navHtml).toContain(">Guide<");
    expect(navHtml).toContain('href="/methodology"');
    expect(navHtml).not.toContain('href="/status"');
    expect(navHtml).not.toContain('href="/architecture"');
  });

  it("renders the global non-affiliation notice linking to /guide#disclaimer", () => {
    const html = renderToStaticMarkup(React.createElement(SiteFooter));

    expect(html).toContain(
      "SBL News is an independent aggregator and is not affiliated with, sponsored by, or endorsed by any featured creator."
    );
    expect(html).toContain('href="/guide#disclaimer"');
    expect(html).toContain("Creator Attribution &amp; Disclaimer");
  });
});
