/**
 * Idempotent AI cache-warming CLI for SBL News starter chips.
 *
 * Reuses the exact `normalizeAiQueryKey`, `getAiCitationStudies`,
 * `buildAiStudyContext`, `synthesizeWithFailover`, and `putCachedAiSynthesis`
 * pipeline used by `/api/ai-search` so clicking any hero starter chip hits
 * the shared Supabase TTL cache immediately.
 *
 * Usage (from `/web`, with `.env.local` or env vars exported):
 *   npx tsx scripts/warm_ai_cache.ts [--force] [--dry-run]
 */

import { normalizeAiQueryKey } from "../src/lib/ai-search/cache-key";
import { getAiSearchConfig } from "../src/lib/ai-search/config";
import { buildAiStudyContext } from "../src/lib/ai-search/context-builder";
import { synthesizeWithFailover } from "../src/lib/ai-search/failover-client";
import {
  getCachedAiSynthesisServer,
  putCachedAiSynthesis,
} from "../src/lib/ai-search/quota-and-cache";
import { ASK_AI_STARTER_CHIPS } from "../src/lib/ai-search/starter-chips";
import { getAiCitationStudies } from "../src/lib/queries/studies";
import { createServiceRoleClient } from "../src/lib/supabase/server";

export async function warmStarterChipsCache(options?: {
  force?: boolean;
  dryRun?: boolean;
}): Promise<{ warmed: number; skippedCached: number; skippedEmpty: number }> {
  const force = Boolean(options?.force);
  const dryRun = Boolean(options?.dryRun);
  const config = getAiSearchConfig();
  const serviceClient = createServiceRoleClient();

  let warmed = 0;
  let skippedCached = 0;
  let skippedEmpty = 0;

  for (const chip of ASK_AI_STARTER_CHIPS) {
    const requestPayload = { q: chip.query };
    const { cacheKey, normalizedQuery, filterSignature } =
      await normalizeAiQueryKey(requestPayload);

    if (!force) {
      const existing = await getCachedAiSynthesisServer(serviceClient, cacheKey);
      if (existing) {
        console.log(
          `[SKIP CACHED] "${chip.query}" -> key=${cacheKey.slice(0, 12)}...`
        );
        skippedCached += 1;
        continue;
      }
    }

    if (dryRun) {
      console.log(
        `[DRY RUN] Would warm "${chip.query}" -> key=${cacheKey.slice(0, 12)}... (${filterSignature})`
      );
      continue;
    }

    const studies = await getAiCitationStudies(requestPayload, 5);
    if (studies.length === 0) {
      console.warn(`[SKIP NO MATCHES] "${chip.query}"`);
      skippedEmpty += 1;
      continue;
    }

    const context = buildAiStudyContext(studies);
    const tierStream = await synthesizeWithFailover({
      question: chip.query,
      contextText: context.contextText,
      config,
    });

    let answerMarkdown = "";
    for await (const chunk of tierStream.stream) {
      answerMarkdown += chunk;
    }
    answerMarkdown = answerMarkdown.trim();

    if (!answerMarkdown) {
      console.warn(`[SKIP EMPTY OUTPUT] "${chip.query}"`);
      skippedEmpty += 1;
      continue;
    }

    await putCachedAiSynthesis(serviceClient, {
      cacheKey,
      normalizedQuery,
      filterSignature,
      answerMarkdown,
      citations: context.includedStudies,
      tierUsed: tierStream.tierUsed,
      ttlDays: config.cacheTtlDays,
    });

    console.log(
      `[WARMED] "${chip.query}" via ${tierStream.tierUsed} (${context.includedStudies.length} citations, key=${cacheKey.slice(0, 12)}...)`
    );
    warmed += 1;
  }

  return { warmed, skippedCached, skippedEmpty };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const force = args.has("--force");
  const dryRun = args.has("--dry-run");

  const summary = await warmStarterChipsCache({ force, dryRun });
  console.log(
    `Cache warm complete: warmed=${summary.warmed}, skippedCached=${summary.skippedCached}, skippedEmpty=${summary.skippedEmpty}`
  );
}

if (require.main === module) {
  void main().catch((err) => {
    console.error("warm_ai_cache failed:", err);
    process.exitCode = 1;
  });
}
