import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Space_Grotesk: () => ({ variable: "--font-space-grotesk" }),
  Silkscreen: () => ({ variable: "--font-silkscreen" }),
  Inter: () => ({ variable: "--font-inter" }),
  JetBrains_Mono: () => ({ variable: "--font-jetbrains-mono" }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/components/layout/account-profile-provider", () => ({
  AccountProfileProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

vi.mock("@/components/layout/display-mode-provider", () => ({
  DisplayModeProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

vi.mock("@/components/layout/social-drawer-provider", () => ({
  SocialDrawerProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

vi.mock("@/components/layout/top-nav", () => ({
  TopNav: () => React.createElement("nav"),
}));

vi.mock("@/components/layout/friends-chat-drawer", () => ({
  FriendsChatDrawer: () => null,
}));

import { metadata as rootMetadata } from "@/app/layout";
import GuidePage from "@/app/guide/page";
import { SiteFooter } from "@/components/layout/site-footer";
import ArchitecturePage, {
  dynamic as architectureDynamic,
} from "@/app/architecture/page";
import { revalidate as statusRevalidate } from "@/app/status/page";

const SRC_ROOT = path.resolve(process.cwd(), "src");

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (
      fullPath.endsWith(".ts") ||
      fullPath.endsWith(".tsx") ||
      fullPath.endsWith(".css")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("028-product-positioning-cleanup: RPG jargon removal", () => {
  it("contains zero forbidden user-visible RPG jargon across web/src/**", () => {
    const files = collectSourceFiles(SRC_ROOT);
    const forbiddenCopyPattern =
      /\b(CHARACTER SHEET|GUILD MODERATION|QUEST LOG|QUEST BOARD|LOOT|DUNGEON|GUILD|QUEST)\b/i;

    const violations: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      const rel = path.relative(SRC_ROOT, file);

      const copyMatch = content.match(forbiddenCopyPattern);
      if (copyMatch) {
        violations.push(`${rel}: matched "${copyMatch[0]}"`);
      }

      // Strip intentional internal CSS hooks (.rpg-dialog-frame, --shadow-rpg-dialog)
      // before checking for standalone RPG copy.
      const withoutInternalCssTokens = content
        .replaceAll("--shadow-rpg-dialog", "")
        .replaceAll("rpg-dialog-frame", "");

      const rpgMatch = withoutInternalCssTokens.match(/\bRPG\b/i);
      if (rpgMatch) {
        violations.push(`${rel}: matched standalone "${rpgMatch[0]}"`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("replaces RPG labels in admin/review, profile, profile/[id], feed-client, and filter-bar", () => {
    const replacements = [
      {
        rel: "app/admin/review/page.tsx",
        expected: "EDITORIAL MODERATION • HITL QUEUE",
        forbidden: "GUILD MODERATION",
      },
      {
        rel: "app/profile/page.tsx",
        expected: "ACCOUNT • PROFILE",
        forbidden: "CHARACTER SHEET",
      },
      {
        rel: "app/profile/[id]/page.tsx",
        expected: "COMMUNITY • LIFTER PROFILE",
        forbidden: "CHARACTER SHEET",
      },
      {
        rel: "components/feed/feed-client.tsx",
        expected: "NO VIDEOS FOUND",
        forbidden: "QUEST LOG EMPTY",
      },
      {
        rel: "components/feed/filter-bar.tsx",
        expected: "CREATOR FEED • FILTER &amp; SEARCH DECK",
        forbidden: "QUEST BOARD",
      },
    ];

    for (const item of replacements) {
      const content = readFileSync(path.join(SRC_ROOT, item.rel), "utf8");
      expect(content, `${item.rel} should contain replacement copy`).toContain(
        item.expected
      );
      expect(content, `${item.rel} should not contain old RPG copy`).not.toContain(
        item.forbidden
      );
    }
  });

  it("preserves internal .rpg-dialog-frame and --shadow-rpg-dialog CSS tokens for visual continuity", () => {
    const css = readFileSync(path.join(SRC_ROOT, "app", "globals.css"), "utf8");
    const card = readFileSync(
      path.join(SRC_ROOT, "components", "ui", "card.tsx"),
      "utf8"
    );

    expect(css).toContain("--shadow-rpg-dialog:");
    expect(css).toContain(".rpg-dialog-frame");
    expect(card).toContain("rpg-dialog-frame");
  });
});

describe("028-product-positioning-cleanup: root metadata accuracy", () => {
  const expectedTitle =
    "SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup";
  const expectedDescription =
    "Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup.";

  it("updates title, description, openGraph, and twitter metadata to reflect curated SBL creators, Playbook, and Routine Checkup", () => {
    expect(rootMetadata.title).toBe(expectedTitle);
    expect(rootMetadata.description).toBe(expectedDescription);
    expect(rootMetadata.openGraph?.title).toBe(expectedTitle);
    expect(rootMetadata.openGraph?.description).toBe(expectedDescription);
    expect(rootMetadata.openGraph?.siteName).toBe("SBL News");
    expect(rootMetadata.twitter?.title).toBe(expectedTitle);
    expect(rootMetadata.twitter?.description).toBe(expectedDescription);
  });

  it("removes legacy Research Feed & Evidence Matrix wording from layout.tsx", () => {
    const layoutSrc = readFileSync(
      path.join(SRC_ROOT, "app", "layout.tsx"),
      "utf8"
    );
    expect(layoutSrc).not.toContain("Evidence Matrix");
    expect(layoutSrc).not.toContain("Daily peer-reviewed resistance training");
  });
});

describe("028-product-positioning-cleanup: unlisted /status & /architecture while routes remain live", () => {
  it("omits /status and /architecture from SiteFooter while preserving Checkup (/), Feed (/feed), Playbook, Guide, Methodology, and #disclaimer", () => {
    const html = renderToStaticMarkup(React.createElement(SiteFooter));

    expect(html).toContain('href="/"');
    expect(html).toContain(">Checkup<");
    expect(html).toContain('href="/feed"');
    expect(html).toContain(">Feed<");
    expect(html).toContain('href="/guidelines"');
    expect(html).toContain('href="/guide"');
    expect(html).toContain('href="/methodology"');
    expect(html).toContain('href="/guide#disclaimer"');

    expect(html).not.toContain('href="/status"');
    expect(html).not.toContain('href="/architecture"');
  });

  it("omits /architecture from GuidePage Go Deeper links while keeping /methodology and /profile Saved Library fix", () => {
    const html = renderToStaticMarkup(React.createElement(GuidePage));

    expect(html).toContain('href="/methodology"');
    expect(html).toContain('href="/profile"');
    expect(html).toContain("Open Profile");
    expect(html).not.toContain('href="/architecture"');
  });

  it("keeps /status and /architecture routes live and accessible by direct URL", () => {
    expect(statusRevalidate).toBe(300);
    expect(architectureDynamic).toBe("force-static");

    const archHtml = renderToStaticMarkup(
      React.createElement(ArchitecturePage)
    );
    expect(archHtml).toContain("ARCHITECTURE TOUR");
    expect(archHtml).toContain('href="/status"');

    const statusSrc = readFileSync(
      path.join(SRC_ROOT, "app", "status", "page.tsx"),
      "utf8"
    );
    expect(statusSrc).toContain('href="/architecture"');
  });
});
