import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import * as PixelIcons from "@/components/ui/pixel-icons";

const mockUseAccountProfile = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock("@/components/layout/account-profile-provider", () => ({
  useAccountProfile: () => mockUseAccountProfile(),
}));

vi.mock("@/lib/actions/moderation", () => ({
  createGuidelineVariableAction: vi.fn(),
}));

import { AdminAddVariablePanel } from "@/components/guidelines/admin-add-variable-panel";

const SRC_ROOT = path.resolve(process.cwd(), "src");

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (fullPath.endsWith(".tsx") || fullPath.endsWith(".css")) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("16-bit retro-RPG Neo-Brutalist design system audit (008-ui-refactorization)", () => {
  it("defines Deep-Void Dark default & Light Mode Neo-Brutalist Sky Blue tokens, Silkscreen pixel font, and .rpg-dialog-frame in globals.css", () => {
    const css = readFileSync(path.join(SRC_ROOT, "app", "globals.css"), "utf8");

    expect(css).toContain("--color-*: initial;");
    // Default Deep-Void Dark Mode tokens (Constitution v1.4.0)
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("--color-canvas: #070A12;");
    expect(css).toContain("--color-surface: #0F172A;");
    expect(css).toContain("--color-divider: #1E293B;");
    expect(css).toContain("--color-ink: #F8FAFC;");
    expect(css).toContain("--color-body: #CBD5E1;");
    expect(css).toContain("--color-muted: #94A3B8;");
    expect(css).toContain("--color-accent: #38BDF8;");
    expect(css).toContain("--color-shadow: #020617;");

    // Opt-in Light Mode tokens
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain("--color-canvas: #F8FAFC;");
    expect(css).toContain("--color-surface: #FFFFFF;");
    expect(css).toContain("--color-ink: #0F172A;");
    expect(css).toContain("--color-muted: #475569;");

    // 5 semantic pastel badge tokens
    expect(css).toContain("--color-badge-meta: #A7F3D0;");
    expect(css).toContain("--color-badge-rct: #BAE6FD;");
    expect(css).toContain("--color-badge-trained: #FDE68A;");
    expect(css).toContain("--color-badge-fulltext: #BBF7D0;");
    expect(css).toContain("--color-badge-abstract: #FED7AA;");

    // Pixel font & double-frame RPG dialog
    expect(css).toContain("--font-pixel: var(--font-silkscreen)");
    expect(css).toContain("--shadow-rpg-dialog:");
    expect(css).toContain(".rpg-dialog-frame");
  });

  it("loads Silkscreen via next/font/google and keeps Deep-Void Dark Mode default in layout.tsx", () => {
    const layout = readFileSync(path.join(SRC_ROOT, "app", "layout.tsx"), "utf8");

    expect(layout).toContain("Silkscreen");
    expect(layout).toContain("--font-silkscreen");
    expect(layout).toContain("silkscreen.variable");
    expect(layout).toContain('localStorage.getItem("sbl_theme")==="light"');
  });

  it("exports < 2 KB inline crispEdges pixel SVG icons from pixel-icons.tsx", () => {
    const iconEntries = Object.entries(PixelIcons).filter(
      ([, value]) =>
        typeof value === "object" || typeof value === "function"
    );

    expect(iconEntries.length).toBeGreaterThanOrEqual(40);

    for (const [name, IconComponent] of iconEntries) {
      const Component = IconComponent as React.ComponentType<
        React.SVGProps<SVGSVGElement>
      >;
      const html = renderToStaticMarkup(React.createElement(Component));
      expect(html, `${name} should render <svg>`).toContain("<svg");
      expect(html, `${name} should have shape-rendering="crispEdges"`).toContain(
        'shape-rendering="crispEdges"'
      );
      expect(
        Buffer.byteLength(html, "utf8"),
        `${name} SVG markup must be < 2048 bytes`
      ).toBeLessThan(2048);
    }
  });

  it("enforces zero prohibited styles and zero lucide-react imports across web/src", () => {
    const files = collectSourceFiles(SRC_ROOT);
    const prohibitedPattern =
      /purple|violet|indigo|#6366f1|#8b5cf6|#a855f7|#7c3aed|bg-gradient-|linear-gradient|radial-gradient|conic-gradient|backdrop-blur|\bblur-|\bshadow-sm\b|\bshadow-md\b|\bshadow-lg\b|\bshadow-xl\b|\bshadow-2xl\b|\bdrop-shadow|\brounded-lg\b|\brounded-xl\b|\brounded-2xl\b|\brounded-3xl\b|\brounded-full\b/i;

    const violations: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      const rel = path.relative(SRC_ROOT, file);

      if (content.includes("lucide-react")) {
        violations.push(`${rel}: imports lucide-react`);
      }

      const match = content.match(prohibitedPattern);
      if (match) {
        // Allow the scoped bottom-edge hero-lab.webp blend into #070A12 on app/page.tsx
        if (rel === path.join("app", "page.tsx") && match[0] === "bg-gradient-") {
          continue;
        }
        violations.push(`${rel}: contains prohibited style token "${match[0]}"`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("applies double-frame RPG dialog inset borders to priority containers and duration-75 press states to interactive controls", () => {
    const dialogTargets = [
      "components/search/ai-synthesis-panel.tsx",
      "components/search/ask-ai-oauth-prompt.tsx",
      "components/study/metadata-breakdown.tsx",
      "components/admin/consensus-drift-card.tsx",
    ];

    for (const rel of dialogTargets) {
      const content = readFileSync(path.join(SRC_ROOT, rel), "utf8");
      const hasDialogFrame =
        content.includes("rpg-dialog-frame") ||
        content.includes('variant="dialog"');
      expect(hasDialogFrame, `${rel} must use rpg-dialog-frame or Card variant="dialog"`).toBe(true);
    }

    const pressTargets = [
      "components/ui/button.tsx",
      "components/ui/tabs.tsx",
      "components/feed/upvote-button.tsx",
      "components/feed/filter-bar.tsx",
    ];

    for (const rel of pressTargets) {
      const content = readFileSync(path.join(SRC_ROOT, rel), "utf8");
      expect(content, `${rel} must include duration-75`).toContain("duration-75");
      expect(content, `${rel} must include active:translate-x-[2px]`).toContain(
        "active:translate-x-[2px]"
      );
      expect(content, `${rel} must include active:translate-y-[2px]`).toContain(
        "active:translate-y-[2px]"
      );
    }
  });
});

describe("Guidelines page static/ISR & AdminAddVariablePanel client-gating contracts (011-admin-indexed-variables)", () => {
  it("preserves static/ISR rendering on guidelines/page.tsx without cookies() or assertAdmin()", () => {
    const pageSource = readFileSync(
      path.join(SRC_ROOT, "app", "guidelines", "page.tsx"),
      "utf8"
    );

    expect(pageSource).toContain("export const revalidate = 3600;");
    expect(pageSource).toContain("getLivingGuidelines");
    expect(pageSource).toContain("getPublishedAnchorStudyOptions");
    expect(pageSource).not.toContain("next/headers");
    expect(pageSource).not.toMatch(/\bcookies\s*\(/);
    expect(pageSource).not.toMatch(/\bassertAdmin\b/);
  });

  it("renders nothing in AdminAddVariablePanel when unauthenticated, non-admin, or loading", () => {
    const gatedStates = [
      { profile: null, loading: false },
      { profile: { role: "member" }, loading: false },
      { profile: { role: "admin" }, loading: true },
      { profile: null, loading: true },
    ];

    for (const state of gatedStates) {
      mockUseAccountProfile.mockReturnValue(state);
      const html = renderToStaticMarkup(
        React.createElement(AdminAddVariablePanel, { anchorStudyOptions: [] })
      );
      expect(html).toBe("");
    }
  });

  it("renders the + ADD VARIABLE button in AdminAddVariablePanel when profile.role is admin and loading is false", () => {
    mockUseAccountProfile.mockReturnValue({
      profile: { role: "admin" },
      loading: false,
    });

    const html = renderToStaticMarkup(
      React.createElement(AdminAddVariablePanel, { anchorStudyOptions: [] })
    );
    expect(html).toContain("+ ADD VARIABLE");
  });
});
