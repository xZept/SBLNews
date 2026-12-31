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
import { getAiSearchConfig } from "@/lib/ai-search/config";
import { synthesizeWithFailover } from "@/lib/ai-search/failover-client";
import {
  checkAndIncrementAiQuota,
  getCachedAiSynthesisServer,
  getMyAiQuotaStatus,
  putCachedAiSynthesis,
  refundAiQuota,
} from "@/lib/ai-search/quota-and-cache";
import { getLivingGuidelines } from "@/lib/queries/guidelines";
import type { AiQuotaStatus, AiTierName } from "@/lib/queries/projections";
import { getAiCitationStudies } from "@/lib/queries/studies";
import { normalizeRoutineCheckupCacheKey } from "@/lib/routine-checkup/cache-key";
import {
  ROUTINE_CHECKUP_SYSTEM_PROMPT,
  buildRoutineCheckupContext,
  buildRoutineRetrievalQuery,
  formatUserRoutineBlock,
} from "@/lib/routine-checkup/prompt-builder";
import {
  RoutineCheckupRequestSchema,
  type RoutineCheckupOutput,
  assessWorkoutTextSafety,
  parseRoutineCheckupJson,
} from "@/lib/routine-checkup/schema";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_SERIALIZED_AUDIT_CHARS = 7890;

function boundRoutineCheckupOutput(
  output: RoutineCheckupOutput,
  includeRewrite: boolean
): RoutineCheckupOutput {
  if (!includeRewrite) {
    if (output.rewrittenSplit !== undefined && output.rewrittenSplit !== null) {
      return { ...output, rewrittenSplit: null };
    }
    return output;
  }

  let current: RoutineCheckupOutput = output;
  if (JSON.stringify(current).length <= MAX_SERIALIZED_AUDIT_CHARS) {
    return current;
  }

  // Progressively trim rewrittenSplit days/exercises if oversized so serialized JSON stays < 7,900 chars
  if (current.rewrittenSplit) {
    const trimmedDays = current.rewrittenSplit.days.slice(0, 7).map((day) => ({
      dayLabel: day.dayLabel.slice(0, 40),
      exercises: day.exercises.slice(0, 8).map((ex) => ({
        ...ex,
        exerciseName: ex.exerciseName.slice(0, 50),
        muscleGroup: ex.muscleGroup.slice(0, 30),
        reps: ex.reps.slice(0, 16),
        rirRpe: ex.rirRpe.slice(0, 20),
      })),
    }));
    current = {
      ...current,
      rewrittenSplit: {
        rationale: current.rewrittenSplit.rationale.slice(0, 180),
        days: trimmedDays,
      },
    };
    if (JSON.stringify(current).length <= MAX_SERIALIZED_AUDIT_CHARS) {
      return current;
    }

    // Drop rewrittenSplit as final safety valve if base items already fill budget
    current = { ...current, rewrittenSplit: null };
  }

  return current;
}

function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

async function collectStreamText(stream: AsyncGenerator<string>): Promise<string> {
  let out = "";
  for await (const chunk of stream) {
    out += chunk;
  }
  return out;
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
      { error: "VALIDATION_ERROR", message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = RoutineCheckupRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Please check your workout routine inputs.",
      },
      { status: 400 }
    );
  }

  // Deterministic non-workout & prompt-injection guard BEFORE quota or LLM calls
  if (parsed.data.mode === "paste") {
    const safety = assessWorkoutTextSafety(parsed.data.routineText);
    if (!safety.ok) {
      return NextResponse.json(
        {
          error: "NON_WORKOUT_INPUT",
          reason: safety.reason,
          message: safety.message,
        },
        { status: 422 }
      );
    }
  } else if (parsed.data.notes) {
    const noteSafety = assessWorkoutTextSafety(
      `workout ${parsed.data.notes}`
    );
    if (!noteSafety.ok && noteSafety.reason === "PROMPT_INJECTION") {
      return NextResponse.json(
        {
          error: "NON_WORKOUT_INPUT",
          reason: noteSafety.reason,
          message: noteSafety.message,
        },
        { status: 422 }
      );
    }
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
    const ip = extractClientIpFromHeaders(request.headers);
    anonIpHash = await hashClientIp(ip);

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
    await normalizeRoutineCheckupCacheKey(parsed.data);

  // 1. Pre-quota normalized cache lookup via service_role
  const cached = await getCachedAiSynthesisServer(serviceSupabase, cacheKey);
  if (cached) {
    const cachedOutput = parseRoutineCheckupJson(cached.answerMarkdown);
    if (cachedOutput) {
      const quota =
        isAuthenticated && user
          ? await getMyAiQuotaStatus(supabase, config.dailyQuotaLimit)
          : await getAnonAiQuotaStatus(
              serviceSupabase,
              anonIpHash!,
              config.anonDailyQuotaLimit,
              24
            );

      void recordSanitizedAiTelemetry(serviceSupabase, {
        endpoint: "routine_checkup",
        cacheHit: true,
        latencyMs: Date.now() - startedAt,
        tierUsed: cached.tierUsed,
      });

      return NextResponse.json({
        cached: true,
        tierUsed: cached.tierUsed,
        audit: cachedOutput,
        citations: cached.citations,
        quota,
      });
    }
  }

  // 2. Atomic quota reservation (shared anon hashed-IP or authenticated member quota)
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
          message:
            "You've used all 3 free AI audits/questions for this 24-hour window. Sign in free for 10 daily runs and Saved Library sync.",
          quota,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message:
          "Daily AI quota reached. Your quota resets at UTC midnight.",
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

  // 3. Ground against active Training Playbook guidelines + hybrid pgvector videos
  const retrievalQuery = buildRoutineRetrievalQuery(parsed.data);
  const [guidelines, studies] = await Promise.all([
    getLivingGuidelines(),
    getAiCitationStudies({ q: retrievalQuery }, 5),
  ]);

  const built = buildRoutineCheckupContext({ guidelines, studies });
  const userPrompt = `${formatUserRoutineBlock(parsed.data)}\n\n${built.contextText}`;

  // 4. Execute 3-tier failover with 1 automatic JSON-format retry before refunding
  let tierUsed: AiTierName | null = null;
  let validatedOutput = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const attemptPrompt =
        attempt === 0
          ? userPrompt
          : `${userPrompt}\n\nIMPORTANT: Return ONLY a valid raw JSON object matching the required schema.`;
      const result = await synthesizeWithFailover({
        question: retrievalQuery,
        contextText: built.contextText,
        config,
        systemPrompt: ROUTINE_CHECKUP_SYSTEM_PROMPT,
        userPrompt: attemptPrompt,
      });
      tierUsed = result.tierUsed;
      const rawText = await collectStreamText(result.stream);
      const parsedOutput = parseRoutineCheckupJson(rawText);
      if (parsedOutput) {
        validatedOutput = boundRoutineCheckupOutput(
          parsedOutput,
          Boolean(parsed.data.includeRewrite)
        );
        break;
      }
    } catch (err) {
      console.error("Routine Checkup failover error:", err);
      if (attempt === 1) {
        break;
      }
    }
  }

  if (!validatedOutput || !tierUsed) {
    const refundedQuota = await refundCurrentQuota();
    return NextResponse.json(
      {
        error: "CHECKUP_FAILED",
        message:
          "We couldn't generate a structured Routine Checkup right now. Your quota was refunded — please retry.",
        quota: refundedQuota,
      },
      { status: 503 }
    );
  }

  const serializedJson = JSON.stringify(validatedOutput);
  if (serializedJson.length <= 7900) {
    await putCachedAiSynthesis(serviceSupabase, {
      cacheKey,
      normalizedQuery,
      filterSignature,
      answerMarkdown: serializedJson,
      citations: built.includedStudies,
      tierUsed,
      ttlDays: config.cacheTtlDays,
    });
  }

  void recordSanitizedAiTelemetry(serviceSupabase, {
    endpoint: "routine_checkup",
    cacheHit: false,
    latencyMs: Date.now() - startedAt,
    tierUsed,
  });

  return NextResponse.json({
    cached: false,
    tierUsed,
    audit: validatedOutput,
    citations: built.includedStudies,
    quota,
  });
}
