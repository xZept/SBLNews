import { createPublicClient } from "@/lib/supabase/server";

export type SyncHealthStatus = "healthy" | "degraded" | "unknown";

export interface PublicSystemStatus {
  lastSyncStartedAt: string | null;
  lastSyncFinishedAt: string | null;
  lastSyncRunMode: string | null;
  lastSyncStatus: SyncHealthStatus;
  lastSyncProcessedOk: number;
  lastSyncFailed: number;
  publishedVideoCount: number;
  indexedHours: number;
  embeddingCount: number;
  activeCreatorCount: number;
  activeGuidelineCount: number;
  activeAiCacheEntries: number;
  aiRequests7d: number;
  aiCacheHitRate7d: number | null;
  aiAvgLatencyMs7d: number | null;
  snapshotAt: string;
}

interface RawStatusRpcRow {
  last_sync_started_at: string | null;
  last_sync_finished_at: string | null;
  last_sync_run_mode: string | null;
  last_sync_status: string | null;
  last_sync_processed_ok: number | null;
  last_sync_failed: number | null;
  published_video_count: number | null;
  indexed_hours: number | string | null;
  embedding_count: number | null;
  active_creator_count: number | null;
  active_guideline_count: number | null;
  active_ai_cache_entries: number | null;
  ai_requests_7d: number | null;
  ai_cache_hit_rate_7d: number | string | null;
  ai_avg_latency_ms_7d: number | null;
  snapshot_at: string | null;
}

export function createEmptySystemStatus(): PublicSystemStatus {
  return {
    lastSyncStartedAt: null,
    lastSyncFinishedAt: null,
    lastSyncRunMode: null,
    lastSyncStatus: "unknown",
    lastSyncProcessedOk: 0,
    lastSyncFailed: 0,
    publishedVideoCount: 0,
    indexedHours: 0,
    embeddingCount: 0,
    activeCreatorCount: 0,
    activeGuidelineCount: 0,
    activeAiCacheEntries: 0,
    aiRequests7d: 0,
    aiCacheHitRate7d: null,
    aiAvgLatencyMs7d: null,
    snapshotAt: new Date().toISOString(),
  };
}

export function mapPublicSystemStatusRow(
  row: RawStatusRpcRow | null | undefined
): PublicSystemStatus {
  if (!row) {
    return createEmptySystemStatus();
  }

  const rawStatus = row.last_sync_status;
  const lastSyncStatus: SyncHealthStatus =
    rawStatus === "healthy" || rawStatus === "degraded" ? rawStatus : "unknown";

  const parsedHours = Number(row.indexed_hours ?? 0);
  const parsedHitRate =
    row.ai_cache_hit_rate_7d === null || row.ai_cache_hit_rate_7d === undefined
      ? null
      : Number(row.ai_cache_hit_rate_7d);

  return {
    lastSyncStartedAt: row.last_sync_started_at ?? null,
    lastSyncFinishedAt: row.last_sync_finished_at ?? null,
    lastSyncRunMode: row.last_sync_run_mode ?? null,
    lastSyncStatus,
    lastSyncProcessedOk: Number(row.last_sync_processed_ok ?? 0),
    lastSyncFailed: Number(row.last_sync_failed ?? 0),
    publishedVideoCount: Number(row.published_video_count ?? 0),
    indexedHours: Number.isFinite(parsedHours) ? parsedHours : 0,
    embeddingCount: Number(row.embedding_count ?? 0),
    activeCreatorCount: Number(row.active_creator_count ?? 0),
    activeGuidelineCount: Number(row.active_guideline_count ?? 0),
    activeAiCacheEntries: Number(row.active_ai_cache_entries ?? 0),
    aiRequests7d: Number(row.ai_requests_7d ?? 0),
    aiCacheHitRate7d:
      parsedHitRate !== null && Number.isFinite(parsedHitRate)
        ? parsedHitRate
        : null,
    aiAvgLatencyMs7d:
      typeof row.ai_avg_latency_ms_7d === "number"
        ? row.ai_avg_latency_ms_7d
        : null,
    snapshotAt: row.snapshot_at ?? new Date().toISOString(),
  };
}

/**
 * Fetches sanitized, aggregate operational telemetry via `public.get_public_system_status()`
 * using the cookie-free public Supabase client (ISR-compatible).
 */
export async function getPublicSystemStatus(): Promise<PublicSystemStatus> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return createEmptySystemStatus();
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_public_system_status");

  if (error || !data) {
    if (error) {
      console.error("Failed to fetch public system status:", error.message);
    }
    return createEmptySystemStatus();
  }

  const row = Array.isArray(data)
    ? (data[0] as RawStatusRpcRow | undefined)
    : (data as RawStatusRpcRow);

  return mapPublicSystemStatusRow(row);
}
