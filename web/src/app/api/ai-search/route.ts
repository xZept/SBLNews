import { NextResponse } from "next/server";
import {
  checkAndIncrementAnonAiQuota,
  checkAnonAiBurstLimit,
  extractClientIpFromHeaders,
  getAnonAiQuotaStatus,
  hashClientIp,
  recordSanitizedAiTelemetry,
  refundAnonAiQuota,
} from "@/lib/ai-search/anon-rate-limit";
import { normalizeAiQueryKey } from "@/lib/ai-search/cache-key";
import { getAiSearchConfig } from "@/lib/ai-search/config";
import { buildAiStudyContext } from "@/lib/ai-search/context-builder";
import {
  type TierStreamResult,
  synthesizeWithFailover,
} from "@/lib/ai-search/failover-client";
import {
  checkAndIncrementAiQuota,
  getCachedAiSynthesisServer,
  getMyAiQuotaStatus,
  putCachedAiSynthesis,
  refundAiQuota,
} from "@/lib/ai-search/quota-and-cache";
import type { AiQuotaStatus } from "@/lib/queries/projections";
import {
  attachRelevantTimestamps,
  matchVideoTranscriptChunks,
} from "@/lib/queries/chunks";
import { generateQueryEmbedding } from "@/lib/queries/embeddings";
import { getAiCitationStudies } from "@/lib/queries/studies";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { AiSearchRequestSchema } from "@/lib/validations/ai-search";

export const dynamic = "force-dynamic";

const ANON_QUOTA_EXCEEDED_MESSAGE =
  "You've used all 3 free Ask AI questions for this 24-hour window. Sign in with Google or GitHub for 10 daily syntheses, saved library sync, and history — cached starter questions stay open.";

const NO_MATCHING_STUDIES_MESSAGE =
  "No matching creator videos were found in SBL News for this question and filter combination. Try broadening your query or clearing hub, variable, channel, research-anchored, or experience-level filters.";

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function GET(request: Request) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { error: "SERVICE_UNAVAILABLE", message: "Supabase not configured." },
      { status: 503 }
    );
  }

  const config = getAiSearchConfig();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!authError && user) {
    const quota = await getMyAiQuotaStatus(supabase, config.dailyQuotaLimit);
    return NextResponse.json({ quota, authenticated: true });
  }

  try {
    const serviceSupabase = createServiceRoleClient();
    const clientIp = request
      ? extractClientIpFromHeaders(request.headers)
      : "unknown-anon";
    const ipHash = await hashClientIp(clientIp);
    const quota = await getAnonAiQuotaStatus(
      serviceSupabase,
      ipHash,
      config.anonDailyQuotaLimit,
      24
    );
    return NextResponse.json({ quota, authenticated: false });
  } catch (err) {
    console.error("Failed to fetch anonymous AI quota status:", err);
    return NextResponse.json({
      authenticated: false,
      quota: {
        allowed: true,
        isAdmin: false,
        isAnonymous: true,
        dailyLimit: config.anonDailyQuotaLimit,
        usedToday: 0,
        remainingToday: config.anonDailyQuotaLimit,
        resetsAtUtc: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      } satisfies AiQuotaStatus,
    });
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { error: "SERVICE_UNAVAILABLE", message: "Supabase not configured." },
      { status: 503 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "Invalid JSON request body.",
      },
      { status: 400 }
    );
  }

  const parsed = AiSearchRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: issues[0]?.message ?? "Invalid AI search request parameters.",
        issues,
      },
      { status: 400 }
    );
  }

  const config = getAiSearchConfig();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const isAuthenticated = !authError && Boolean(user);
  const serviceSupabase = createServiceRoleClient();

  let anonIpHash: string | null = null;
  if (!isAuthenticated) {
    const clientIp = extractClientIpFromHeaders(request.headers);
    anonIpHash = await hashClientIp(clientIp);

    // Anti-scraping burst protection applies BEFORE cache reads for anonymous callers
    const burst = await checkAnonAiBurstLimit(
      serviceSupabase,
      anonIpHash,
      config.anonBurstPerMin
    );
    if (!burst.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: `Too many requests. Please wait ${burst.retryAfterSeconds}s and try again.`,
          retryAfterSeconds: burst.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(burst.retryAfterSeconds) },
        }
      );
    }
  }

  const { cacheKey, normalizedQuery, filterSignature } =
    await normalizeAiQueryKey(parsed.data);

  // 1. Pre-quota shared TTL cache lookup via service_role (cache hits deduct 0 quota for everyone)
  const cached = await getCachedAiSynthesisServer(serviceSupabase, cacheKey);
  if (cached) {
    const quota = isAuthenticated && user
      ? await getMyAiQuotaStatus(supabase, config.dailyQuotaLimit)
      : await getAnonAiQuotaStatus(
          serviceSupabase,
          anonIpHash!,
          config.anonDailyQuotaLimit,
          24
        );

    void recordSanitizedAiTelemetry(serviceSupabase, {
      endpoint: "ai_search",
      cacheHit: true,
      latencyMs: Date.now() - startedAt,
      tierUsed: cached.tierUsed,
    });

    return NextResponse.json({
      mode: "cached",
      cached: true,
      tierUsed: cached.tierUsed,
      answerMarkdown: cached.answerMarkdown,
      citations: cached.citations,
      quota,
    });
  }

  // 2. Atomic quota reservation on cache miss (authenticated user OR hashed-IP anonymous)
  const quota: AiQuotaStatus =
    isAuthenticated && user
      ? await checkAndIncrementAiQuota(
          serviceSupabase,
          user.id,
          config.dailyQuotaLimit
        )
      : await checkAndIncrementAnonAiQuota(
          serviceSupabase,
          anonIpHash!,
          config.anonDailyQuotaLimit,
          24
        );

  if (!quota.allowed) {
    if (!isAuthenticated) {
      return NextResponse.json(
        {
          error: "ANON_QUOTA_EXCEEDED",
          requiresSignIn: true,
          message: ANON_QUOTA_EXCEEDED_MESSAGE,
          quota,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message:
          "Daily AI synthesis quota reached. Your quota resets at UTC midnight.",
        quota,
      },
      { status: 429 }
    );
  }

  const refundCurrentQuota = async (): Promise<AiQuotaStatus> => {
    if (isAuthenticated && user) {
      return refundAiQuota(serviceSupabase, user.id, config.dailyQuotaLimit);
    }
    return refundAnonAiQuota(
      serviceSupabase,
      anonIpHash!,
      config.anonDailyQuotaLimit,
      24
    );
  };

  // 3. Deterministic hybrid retrieval with single embedding call (refund quota if 0 studies match)
  const queryEmbedding = await generateQueryEmbedding(parsed.data.q);
  const citedStudies = await getAiCitationStudies(parsed.data, 5, {
    precomputedEmbedding: queryEmbedding,
  });
  if (citedStudies.length === 0) {
    const refundedQuota = await refundCurrentQuota();
    return NextResponse.json({
      mode: "no_matching_studies",
      cached: false,
      answerMarkdown: null,
      citations: [],
      message: NO_MATCHING_STUDIES_MESSAGE,
      quota: refundedQuota,
    });
  }

  // Scope chunk RAG strictly to retrieved citedStudies IDs; never expose chunk_text to clients.
  const matchedChunks = await matchVideoTranscriptChunks(serviceSupabase, {
    queryText: parsed.data.q,
    queryEmbedding,
    studyIds: citedStudies.map((study) => study.id),
    hub: parsed.data.hub ?? null,
    channelId: parsed.data.channelId ?? null,
    trainedOnly: parsed.data.trainedOnly ?? null,
    matchLimit: 6,
  });

  const studiesWithTimestamps = attachRelevantTimestamps(
    citedStudies,
    matchedChunks
  );
  const builtContext = buildAiStudyContext(
    studiesWithTimestamps,
    matchedChunks
  );

  // 4. 3-tier streaming failover (refund quota & skip cache if all tiers fail)
  let tierStream: TierStreamResult;
  try {
    tierStream = await synthesizeWithFailover({
      question: parsed.data.q,
      contextText: builtContext.contextText,
      config,
    });
  } catch (err) {
    console.error("AI synthesis tier error:", err);
    const refundedQuota = await refundCurrentQuota();
    return NextResponse.json(
      {
        error: "ALL_TIERS_FAILED",
        message:
          "AI synthesis providers are temporarily unavailable. Your quota was not deducted — please retry.",
        quota: refundedQuota,
      },
      { status: 503 }
    );
  }

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      let fullText = "";
      try {
        controller.enqueue(
          encoder.encode(
            formatSseEvent("meta", {
              cached: false,
              tierUsed: tierStream.tierUsed,
              citations: builtContext.includedStudies,
              quota,
              promptTokenEstimate: builtContext.estimatedTokens,
            })
          )
        );

        for await (const chunk of tierStream.stream) {
          fullText += chunk;
          controller.enqueue(
            encoder.encode(formatSseEvent("delta", { text: chunk }))
          );
        }

        const finalMarkdown = fullText.trim();
        if (
          finalMarkdown.length > 0 &&
          builtContext.includedStudies.length > 0
        ) {
          await putCachedAiSynthesis(serviceSupabase, {
            cacheKey,
            normalizedQuery,
            filterSignature,
            answerMarkdown: finalMarkdown,
            citations: builtContext.includedStudies,
            tierUsed: tierStream.tierUsed,
            ttlDays: config.cacheTtlDays,
          });
        }

        void recordSanitizedAiTelemetry(serviceSupabase, {
          endpoint: "ai_search",
          cacheHit: false,
          latencyMs: Date.now() - startedAt,
          tierUsed: tierStream.tierUsed,
        });

        controller.enqueue(
          encoder.encode(
            formatSseEvent("done", {
              answerMarkdown: finalMarkdown,
              tierUsed: tierStream.tierUsed,
              quota,
            })
          )
        );
      } catch (err) {
        console.error("AI synthesis stream interrupted:", err);
        let refundedQuota = quota;
        try {
          refundedQuota = await refundCurrentQuota();
        } catch (refundErr) {
          console.error(
            "Failed to refund AI quota after stream error:",
            refundErr
          );
        }
        controller.enqueue(
          encoder.encode(
            formatSseEvent("error", {
              error: "STREAM_INTERRUPTED",
              message:
                "AI synthesis interrupted. Your quota was not deducted — please retry.",
              quota: refundedQuota,
            })
          )
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
