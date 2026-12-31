import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(process.cwd(), "src", "app");
const HOME_PAGE_PATH = path.join(APP_ROOT, "page.tsx");
const FEED_PAGE_PATH = path.join(APP_ROOT, "feed", "page.tsx");

function collectPageFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectPageFiles(fullPath));
    } else if (entry === "page.tsx") {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Home hero & Routine Checkup pivot contract (030-routine-checkup-home-pivot)", () => {
  it("renders /img/space.webp with the expected alt text and updated subtitle in web/src/app/page.tsx", () => {
    const homePage = readFileSync(HOME_PAGE_PATH, "utf8");

    expect(homePage).toContain("/img/space.webp");
    expect(homePage).toContain('alt="SBL News pixel-art space research backdrop"');
    expect(homePage).toContain(
      "EVIDENCE-BASED LIFTING • ROUTINE CHECKUP &amp; CREATOR INTEL"
    );
  });

  it("uses the h-24 gradient fade and omits the legacy h-2 border divider in web/src/app/page.tsx", () => {
    const homePage = readFileSync(HOME_PAGE_PATH, "utf8");

    expect(homePage).toContain("h-24 bg-gradient-to-b from-transparent to-canvas");
    expect(homePage).not.toContain("h-2 border-t-2 border-border bg-canvas");
  });

  it("does not use /img/space.webp or bg-gradient-b on secondary routes including /feed", () => {
    const secondaryPages = collectPageFiles(APP_ROOT).filter(
      (filePath) => path.resolve(filePath) !== path.resolve(HOME_PAGE_PATH)
    );

    expect(secondaryPages.length).toBeGreaterThan(0);

    for (const pagePath of secondaryPages) {
      const content = readFileSync(pagePath, "utf8");
      expect(content, `${pagePath} should not reference /img/space.webp`).not.toContain(
        "/img/space.webp"
      );
      expect(content, `${pagePath} should not use bg-gradient-b`).not.toContain(
        "bg-gradient-b"
      );
    }
  });

  it("preserves ISR revalidate = 3600 and flagship RoutineCheckupClient + preview in web/src/app/page.tsx", () => {
    const homePage = readFileSync(HOME_PAGE_PATH, "utf8");

    expect(homePage).toContain("export const revalidate = 3600;");
    expect(homePage).toContain("BrandLogo");
    expect(homePage).toContain("FilterBar");
    expect(homePage).toContain("RoutineCheckupClient");
    expect(homePage).toContain("FeedFilterProvider");
    expect(homePage).toContain("StudyCard");
    expect(homePage).toContain("/feed");
  });

  it("preserves ISR revalidate = 3600 and full paginated feed components in web/src/app/feed/page.tsx", () => {
    const feedPage = readFileSync(FEED_PAGE_PATH, "utf8");

    expect(feedPage).toContain("export const revalidate = 3600;");
    expect(feedPage).toContain("CREATOR FEED");
    expect(feedPage).toContain("FeedFilterProvider");
    expect(feedPage).toContain("FilterBar");
    expect(feedPage).toContain("FeedClient");
    expect(feedPage).toContain("TopUsersRail");
    expect(feedPage).not.toContain("/img/space.webp");
    expect(feedPage).not.toContain("bg-gradient-b");
  });
});
