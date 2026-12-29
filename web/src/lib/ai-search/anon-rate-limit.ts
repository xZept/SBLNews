import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiQuotaStatus, AiTierName } from "@/lib/queries/projections";

export interface AnonBurstCheckResult {
  allowed: boolean;
  countInWindow: number;
  retryAfterSeconds: number;
}

interface AnonQuotaRpcRow {
  allowed: boolean;
  daily_limit: number;
  used_in_window: number;
  remaining_in_window: number;
  resets_at_utc: string;
}

interface AnonBurstRpcRow {
  allowed: boolean;
  count_in_window: number;
  retry_after_seconds: number;
}

function extractFirstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] as T | undefined) ?? null;
  }
  if (data && typeof data === "object") {
    return data as T;
  }
  return null;
}

/**
 * Extracts a normalized client IP string from Vercel / reverse-proxy headers
 * strictly in memory for one-way salted SHA-256 hashing. Raw IPs are NEVER
 * persisted or logged.
 */
export function extractClientIpFromHeaders(headers: Headers): string {
  const candidates = [
    headers.get("x-vercel-forwarded-for"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for"),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const first = raw.split(",")[0]?.trim();
    if (first && first.length >= 3 && first.length <= 64) {
      return first.toLowerCase();
    }
  }

  return "unknown-anon";
}

function resolveRateLimitSalt(): string {
  const explicit = process.env.AI_RATE_LIMIT_SALT?.trim();
  if (explicit && explicit.length >= 8) {
    return explicit;
  }
  const fallbackSecret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (fallbackSecret) {
    return `sblnews-anon-salt::${fallbackSecret.slice(0, 24)}`;
  }
  return "sblnews-dev-anon-rate-limit-salt";
}

/**
 * Computes a deterministic 64-character salted SHA-256 hex hash of the client IP.
 */
export async function hashClientIp(
  ip: string,
  saltOverride?: string
): Promise<string> {
  const salt = saltOverride ?? resolveRateLimitSalt();
  const payload = `${salt}::${ip.trim().toLowerCase()}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function mapAnonQuotaRow(row: AnonQuotaRpcRow): AiQuotaStatus {
  return {
    allowed: Boolean(row.allowed),
    isAdmin: false,
    isAnonymous: true,
    dailyLimit: Number(row.daily_limit),
    usedToday: Number(row.used_in_window),
    remainingToday: Number(row.remaining_in_window),
    resetsAtUtc: String(row.resets_at_utc),
  };
}

export async function checkAnonAiBurstLimit(
  serviceClient: SupabaseClient,
  ipHash: string,
  maxPerMin: number
): Promise<AnonBurstCheckResult> {
  const { data, error } = await serviceClient.rpc("check_anon_ai_burst_limit", {
    p_ip_hash: ipHash,
    p_max_per_min: maxPerMin,
  });

  if (error) {
    throw new Error(`check_anon_ai_burst_limit failed: ${error.message}`);
  }

  const row = extractFirstRow<AnonBurstRpcRow>(data);
  if (!row) {
    return { allowed: true, countInWindow: 1, retryAfterSeconds: 0 };
  }

  return {
    allowed: Boolean(row.allowed),
    countInWindow: Number(row.count_in_window),
    retryAfterSeconds: Number(row.retry_after_seconds),
  };
}

export async function getAnonAiQuotaStatus(
  serviceClient: SupabaseClient,
  ipHash: string,
  limit = 3,
  windowHours = 24
): Promise<AiQuotaStatus> {
  const { data, error } = await serviceClient.rpc("get_anon_ai_quota_status", {
    p_ip_hash: ipHash,
    p_limit: limit,
    p_window_hours: windowHours,
  });

  if (error) {
    throw new Error(`get_anon_ai_quota_status failed: ${error.message}`);
  }

  const row = extractFirstRow<AnonQuotaRpcRow>(data);
  if (!row) {
    throw new Error("get_anon_ai_quota_status returned no rows");
  }

  return mapAnonQuotaRow(row);
}

export async function checkAndIncrementAnonAiQuota(
  serviceClient: SupabaseClient,
  ipHash: string,
  limit = 3,
  windowHours = 24
): Promise<AiQuotaStatus> {
  const { data, error } = await serviceClient.rpc(
    "check_and_increment_anon_ai_quota",
    {
      p_ip_hash: ipHash,
      p_limit: limit,
      p_window_hours: windowHours,
    }
  );

  if (error) {
    throw new Error(`check_and_increment_anon_ai_quota failed: ${error.message}`);
  }

  const row = extractFirstRow<AnonQuotaRpcRow>(data);
  if (!row) {
    throw new Error("check_and_increment_anon_ai_quota returned no rows");
  }

  return mapAnonQuotaRow(row);
}

export async function refundAnonAiQuota(
  serviceClient: SupabaseClient,
  ipHash: string,
  limit = 3,
  windowHours = 24
): Promise<AiQuotaStatus> {
  const { data, error } = await serviceClient.rpc("refund_anon_ai_quota", {
    p_ip_hash: ipHash,
    p_limit: limit,
    p_window_hours: windowHours,
  });

  if (error) {
    throw new Error(`refund_anon_ai_quota failed: ${error.message}`);
  }

  const row = extractFirstRow<AnonQuotaRpcRow>(data);
  if (!row) {
    throw new Error("refund_anon_ai_quota returned no rows");
  }

  return mapAnonQuotaRow(row);
}

/**
 * Best-effort sanitized telemetry insert (zero queries, zero IPs, zero user IDs).
 */
export async function recordSanitizedAiTelemetry(
  serviceClient: SupabaseClient,
  params: {
    endpoint: "ai_search" | "routine_checkup";
    cacheHit: boolean;
    latencyMs: number;
    tierUsed: AiTierName | null;
  }
): Promise<void> {
  try {
    const safeLatency = Math.max(0, Math.min(120_000, Math.round(params.latencyMs)));
    await serviceClient.from("ai_request_telemetry").insert({
      endpoint: params.endpoint,
      cache_hit: params.cacheHit,
      latency_ms: safeLatency,
      tier_used: params.tierUsed,
    });
  } catch {
    // Non-fatal: telemetry must never break user responses
  }
}
