import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createEmptySystemStatus,
  mapPublicSystemStatusRow,
} from "@/lib/queries/telemetry";
import { ReadOnlyDriftPreview } from "@/components/architecture/read-only-drift-preview";
import ArchitecturePage, {
  dynamic as architectureDynamic,
} from "@/app/architecture/page";
import { revalidate as statusRevalidate } from "@/app/status/page";

describe("public system status telemetry mapping", () => {
  it("returns safe empty defaults when RPC row is null", () => {
    const status = mapPublicSystemStatusRow(null);
    expect(status.lastSyncStatus).toBe("unknown");
    expect(status.publishedVideoCount).toBe(0);
    expect(status.aiCacheHitRate7d).toBeNull();
    expect(status.aiAvgLatencyMs7d).toBeNull();
  });

  it("maps healthy aggregate RPC row cleanly", () => {
    const status = mapPublicSystemStatusRow({
      last_sync_started_at: "2026-12-29T00:00:00Z",
      last_sync_finished_at: "2026-12-29T00:04:12Z",
      last_sync_run_mode: "incremental",
      last_sync_status: "healthy",
      last_sync_processed_ok: 12,
      last_sync_failed: 0,
      published_video_count: 570,
      indexed_hours: "402.5",
      embedding_count: 654,
      active_creator_count: 16,
      active_guideline_count: 25,
      active_ai_cache_entries: 18,
      ai_requests_7d: 45,
      ai_cache_hit_rate_7d: "62.2",
      ai_avg_latency_ms_7d: 1420,
      snapshot_at: "2026-12-29T06:00:00Z",
    });

    expect(status.lastSyncStatus).toBe("healthy");
    expect(status.publishedVideoCount).toBe(570);
    expect(status.indexedHours).toBe(402.5);
    expect(status.aiCacheHitRate7d).toBe(62.2);
    expect(status.aiAvgLatencyMs7d).toBe(1420);
  });

  it("creates empty status object with valid ISO snapshot timestamp", () => {
    const empty = createEmptySystemStatus();
    expect(Number.isNaN(Date.parse(empty.snapshotAt))).toBe(false);
  });
});

describe("/status and /architecture contracts", () => {
  it("enforces ISR revalidation on /status and force-static on /architecture", () => {
    expect(statusRevalidate).toBe(300);
    expect(architectureDynamic).toBe("force-static");
  });

  it("keeps /architecture and ReadOnlyDriftPreview strictly read-only with zero admin mutation imports", () => {
    const archPageSource = fs.readFileSync(
      path.resolve(__dirname, "../src/app/architecture/page.tsx"),
      "utf8"
    );
    const previewSource = fs.readFileSync(
      path.resolve(
        __dirname,
        "../src/components/architecture/read-only-drift-preview.tsx"
      ),
      "utf8"
    );

    for (const source of [archPageSource, previewSource]) {
      expect(source).not.toContain("@/app/admin");
      expect(source).not.toContain("lib/actions");
      expect(source).not.toContain("createAdminClient");
      expect(source).not.toContain("createServiceRoleClient");
      expect(source).not.toContain("fetch(");
      expect(source).not.toContain(".from(");
    }
  });

  it("renders ArchitecturePage and ReadOnlyDriftPreview cleanly", () => {
    const archHtml = renderToStaticMarkup(
      React.createElement(ArchitecturePage)
    );
    expect(archHtml).toContain("ARCHITECTURE TOUR");
    expect(archHtml).toContain("READ-ONLY EVALUATION VIEW");
    expect(archHtml).toContain("SANDBOX");

    const previewHtml = renderToStaticMarkup(
      React.createElement(ReadOnlyDriftPreview)
    );
    expect(previewHtml).toContain("READ-ONLY HITL GOVERNANCE PREVIEW");
    expect(previewHtml).toContain("Training to Failure");
    expect(previewHtml).toContain("Preview Approve Flow");
  });
});
