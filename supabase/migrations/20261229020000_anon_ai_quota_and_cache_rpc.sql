-- 20261229020000_anon_ai_quota_and_cache_rpc.sql
-- Bundle 2 (021-open-ai-search-and-timestamps):
-- 1. Create service_role-only public.anon_ai_rate_limits (salted SHA-256 IP hash,
--    rolling 24h uncached quota + 60s burst guard; zero raw IPs stored).
-- 2. Create service_role-only public.ai_request_telemetry (sanitized latency and
--    cache-hit metrics; zero query text, zero user IDs, zero IP hashes).
-- 3. Add service_role-only server cache read RPC and atomic anon quota/burst RPCs.
-- 4. Relax ai_search_cache citations lower bound to 0..5 so Routine Checkup can
--    safely reuse the shared TTL cache when needed.

-- ============================================================================
-- 1. Relax ai_search_cache citations array length (0..5, non-destructive)
-- ============================================================================
ALTER TABLE public.ai_search_cache
  DROP CONSTRAINT IF EXISTS ai_search_cache_citations_check;

ALTER TABLE public.ai_search_cache
  ADD CONSTRAINT ai_search_cache_citations_check CHECK (
    jsonb_typeof(citations) = 'array'
    AND jsonb_array_length(citations) BETWEEN 0 AND 5
  );

-- ============================================================================
-- 2. Anonymous Hashed-IP Rate Limits Table (service_role only; zero raw IPs)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.anon_ai_rate_limits (
  ip_hash text PRIMARY KEY CHECK (char_length(ip_hash) = 64),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  uncached_count int NOT NULL DEFAULT 0 CHECK (uncached_count >= 0),
  burst_window_started_at timestamptz NOT NULL DEFAULT now(),
  burst_count int NOT NULL DEFAULT 0 CHECK (burst_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_anon_ai_rate_limits_updated_at
  ON public.anon_ai_rate_limits (updated_at);

ALTER TABLE public.anon_ai_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.anon_ai_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.anon_ai_rate_limits TO service_role;

-- ============================================================================
-- 3. Sanitized AI Request Telemetry (service_role only; zero PII / queries)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_request_telemetry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL CHECK (endpoint IN ('ai_search', 'routine_checkup')),
  cache_hit boolean NOT NULL,
  latency_ms int NOT NULL CHECK (latency_ms >= 0 AND latency_ms <= 120000),
  tier_used text NULL CHECK (tier_used IS NULL OR tier_used IN ('groq', 'openrouter', 'gemini')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_request_telemetry_created_at
  ON public.ai_request_telemetry (created_at DESC);

ALTER TABLE public.ai_request_telemetry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_request_telemetry FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.ai_request_telemetry TO service_role;

-- ============================================================================
-- 4. Server-Only Shared Cache Read RPC (service_role only)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_cached_ai_synthesis_server(
  p_cache_key text
)
RETURNS TABLE (
  cache_key text,
  normalized_query text,
  filter_signature text,
  answer_markdown text,
  citations jsonb,
  tier_used text,
  created_at timestamptz,
  expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    c.cache_key,
    c.normalized_query,
    c.filter_signature,
    c.answer_markdown,
    c.citations,
    c.tier_used,
    c.created_at,
    c.expires_at
  FROM public.ai_search_cache c
  WHERE c.cache_key = p_cache_key
    AND c.expires_at > now();
$$;

REVOKE ALL ON FUNCTION public.get_cached_ai_synthesis_server(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cached_ai_synthesis_server(text) TO service_role;

-- ============================================================================
-- 5. Atomic Anonymous Burst & Rolling 24h Quota RPCs (service_role only)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.check_anon_ai_burst_limit(
  p_ip_hash text,
  p_max_per_min int DEFAULT 15
)
RETURNS TABLE (
  allowed boolean,
  count_in_window int,
  retry_after_seconds int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_limit int := GREATEST(1, LEAST(COALESCE(p_max_per_min, 15), 120));
  v_count int;
  v_win_start timestamptz;
BEGIN
  IF p_ip_hash IS NULL OR char_length(p_ip_hash) <> 64 THEN
    RAISE EXCEPTION 'Valid 64-char SHA-256 ip_hash required';
  END IF;

  INSERT INTO public.anon_ai_rate_limits (
    ip_hash,
    window_started_at,
    uncached_count,
    burst_window_started_at,
    burst_count,
    updated_at
  )
  VALUES (p_ip_hash, v_now, 0, v_now, 1, v_now)
  ON CONFLICT (ip_hash) DO UPDATE
    SET burst_count = CASE
          WHEN public.anon_ai_rate_limits.burst_window_started_at <= v_now - interval '60 seconds'
            THEN 1
          ELSE public.anon_ai_rate_limits.burst_count + 1
        END,
        burst_window_started_at = CASE
          WHEN public.anon_ai_rate_limits.burst_window_started_at <= v_now - interval '60 seconds'
            THEN v_now
          ELSE public.anon_ai_rate_limits.burst_window_started_at
        END,
        updated_at = v_now
  RETURNING burst_count, burst_window_started_at INTO v_count, v_win_start;

  IF v_count <= v_limit THEN
    RETURN QUERY SELECT true, v_count, 0;
  ELSE
    RETURN QUERY SELECT
      false,
      v_count,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_win_start + interval '60 seconds') - v_now)))::int);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_anon_ai_quota_status(
  p_ip_hash text,
  p_limit int DEFAULT 3,
  p_window_hours int DEFAULT 24
)
RETURNS TABLE (
  allowed boolean,
  daily_limit int,
  used_in_window int,
  remaining_in_window int,
  resets_at_utc timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_limit int := GREATEST(1, LEAST(COALESCE(p_limit, 3), 20));
  v_window interval := make_interval(hours => GREATEST(1, LEAST(COALESCE(p_window_hours, 24), 168)));
  v_used int := 0;
  v_win_start timestamptz := v_now;
  v_found boolean := false;
BEGIN
  IF p_ip_hash IS NULL OR char_length(p_ip_hash) <> 64 THEN
    RAISE EXCEPTION 'Valid 64-char SHA-256 ip_hash required';
  END IF;

  SELECT r.uncached_count, r.window_started_at, true
  INTO v_used, v_win_start, v_found
  FROM public.anon_ai_rate_limits r
  WHERE r.ip_hash = p_ip_hash;

  IF NOT v_found OR v_win_start <= v_now - v_window THEN
    RETURN QUERY SELECT true, v_limit, 0, v_limit, (v_now + v_window);
    RETURN;
  END IF;

  RETURN QUERY SELECT
    (v_used < v_limit),
    v_limit,
    v_used,
    GREATEST(0, v_limit - v_used),
    (v_win_start + v_window);
END;
$$;

CREATE OR REPLACE FUNCTION public.check_and_increment_anon_ai_quota(
  p_ip_hash text,
  p_limit int DEFAULT 3,
  p_window_hours int DEFAULT 24
)
RETURNS TABLE (
  allowed boolean,
  daily_limit int,
  used_in_window int,
  remaining_in_window int,
  resets_at_utc timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_limit int := GREATEST(1, LEAST(COALESCE(p_limit, 3), 20));
  v_window interval := make_interval(hours => GREATEST(1, LEAST(COALESCE(p_window_hours, 24), 168)));
  v_new_count int;
  v_win_start timestamptz;
BEGIN
  IF p_ip_hash IS NULL OR char_length(p_ip_hash) <> 64 THEN
    RAISE EXCEPTION 'Valid 64-char SHA-256 ip_hash required';
  END IF;

  -- Opportunistic bounded cleanup of stale rate-limit rows older than 7 days
  DELETE FROM public.anon_ai_rate_limits
  WHERE ip_hash IN (
    SELECT r.ip_hash
    FROM public.anon_ai_rate_limits r
    WHERE r.updated_at < v_now - interval '7 days'
    LIMIT 50
  );

  INSERT INTO public.anon_ai_rate_limits (
    ip_hash,
    window_started_at,
    uncached_count,
    burst_window_started_at,
    burst_count,
    updated_at
  )
  VALUES (p_ip_hash, v_now, 1, v_now, 0, v_now)
  ON CONFLICT (ip_hash) DO UPDATE
    SET uncached_count = CASE
          WHEN public.anon_ai_rate_limits.window_started_at <= v_now - v_window
            THEN 1
          ELSE public.anon_ai_rate_limits.uncached_count + 1
        END,
        window_started_at = CASE
          WHEN public.anon_ai_rate_limits.window_started_at <= v_now - v_window
            THEN v_now
          ELSE public.anon_ai_rate_limits.window_started_at
        END,
        updated_at = v_now
    WHERE public.anon_ai_rate_limits.window_started_at <= v_now - v_window
       OR public.anon_ai_rate_limits.uncached_count < v_limit
  RETURNING uncached_count, window_started_at INTO v_new_count, v_win_start;

  IF v_new_count IS NOT NULL THEN
    RETURN QUERY SELECT
      true,
      v_limit,
      v_new_count,
      GREATEST(0, v_limit - v_new_count),
      (v_win_start + v_window);
  ELSE
    SELECT r.uncached_count, r.window_started_at
    INTO v_new_count, v_win_start
    FROM public.anon_ai_rate_limits r
    WHERE r.ip_hash = p_ip_hash;

    RETURN QUERY SELECT
      false,
      v_limit,
      COALESCE(v_new_count, v_limit),
      0,
      (COALESCE(v_win_start, v_now) + v_window);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.refund_anon_ai_quota(
  p_ip_hash text,
  p_limit int DEFAULT 3,
  p_window_hours int DEFAULT 24
)
RETURNS TABLE (
  allowed boolean,
  daily_limit int,
  used_in_window int,
  remaining_in_window int,
  resets_at_utc timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_ip_hash IS NULL OR char_length(p_ip_hash) <> 64 THEN
    RAISE EXCEPTION 'Valid 64-char SHA-256 ip_hash required';
  END IF;

  UPDATE public.anon_ai_rate_limits
  SET uncached_count = GREATEST(0, uncached_count - 1),
      updated_at = now()
  WHERE ip_hash = p_ip_hash;

  RETURN QUERY SELECT * FROM public.get_anon_ai_quota_status(p_ip_hash, p_limit, p_window_hours);
END;
$$;

REVOKE ALL ON FUNCTION public.check_anon_ai_burst_limit(text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_anon_ai_burst_limit(text, int) TO service_role;

REVOKE ALL ON FUNCTION public.get_anon_ai_quota_status(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_anon_ai_quota_status(text, int, int) TO service_role;

REVOKE ALL ON FUNCTION public.check_and_increment_anon_ai_quota(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_anon_ai_quota(text, int, int) TO service_role;

REVOKE ALL ON FUNCTION public.refund_anon_ai_quota(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_anon_ai_quota(text, int, int) TO service_role;
