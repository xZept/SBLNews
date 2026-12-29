import { createPublicClient } from "@/lib/supabase/server";
import { sanitizeTimestampSeconds } from "@/lib/ai-search/timestamps";
import type { ClaimStanceType } from "@/lib/queries/projections";

export interface CreatorConsensusQuote {
  guidelineSlug: string;
  creatorName: string;
  studyId: string;
  studyTitle: string;
  primaryUrl: string;
  publishedAt: string;
  durationSeconds: number | null;
  quoteText: string;
  startSeconds: number | null;
  stance: ClaimStanceType;
}

export interface GuidelineConsensusSummary {
  guidelineSlug: string;
  totalCreators: number;
  agreeCount: number;
  nuancedCount: number;
  dissentCount: number;
  agreePercent: number;
  hasEnoughData: boolean;
  summaryLabel: string;
  quotes: CreatorConsensusQuote[];
}

interface RawConsensusRow {
  guideline_slug: string;
  creator_name: string;
  study_id: string;
  study_title: string;
  primary_url: string;
  published_at: string;
  duration_seconds: number | null;
  quote_text: string;
  start_seconds: number | null;
  stance: string;
}

/**
 * Pure deterministic consensus math helper for unit testing and UI rendering.
 * Requires at least 2 distinct creators to display an Agreement Bar; otherwise
 * honestly flags `hasEnoughData = false` ("Limited consensus data yet").
 */
export function summarizeGuidelineConsensus(
  guidelineSlug: string,
  quotes: readonly CreatorConsensusQuote[]
): GuidelineConsensusSummary {
  const dedupedByCreator: CreatorConsensusQuote[] = [];
  const seenCreators = new Set<string>();

  for (const item of quotes) {
    const key = item.creatorName.trim().toLowerCase();
    if (!key || seenCreators.has(key)) continue;
    seenCreators.add(key);
    dedupedByCreator.push(item);
  }

  const totalCreators = dedupedByCreator.length;
  const agreeCount = dedupedByCreator.filter((q) => q.stance === "agrees").length;
  const nuancedCount = dedupedByCreator.filter(
    (q) => q.stance === "nuanced"
  ).length;
  const dissentCount = dedupedByCreator.filter(
    (q) => q.stance === "dissents"
  ).length;

  const hasEnoughData = totalCreators >= 2;
  const agreePercent =
    totalCreators > 0 ? Math.round((agreeCount / totalCreators) * 100) : 0;

  let summaryLabel = "Limited consensus data yet";
  if (hasEnoughData) {
    if (dissentCount === 0 && nuancedCount === 0) {
      summaryLabel = `${agreeCount} of ${totalCreators} creators agree`;
    } else if (dissentCount > 0 && nuancedCount > 0) {
      summaryLabel = `${agreeCount} of ${totalCreators} agree — ${nuancedCount} nuanced, ${dissentCount} ${dissentCount === 1 ? "dissents" : "dissent"}`;
    } else if (dissentCount > 0) {
      summaryLabel = `${agreeCount} of ${totalCreators} creators agree — ${dissentCount} ${dissentCount === 1 ? "dissents" : "dissent"}`;
    } else {
      summaryLabel = `${agreeCount} of ${totalCreators} creators agree — ${nuancedCount} nuanced`;
    }
  }

  return {
    guidelineSlug,
    totalCreators,
    agreeCount,
    nuancedCount,
    dissentCount,
    agreePercent,
    hasEnoughData,
    summaryLabel,
    quotes: dedupedByCreator,
  };
}

function normalizeStance(raw: string): ClaimStanceType {
  if (raw === "dissents" || raw === "nuanced") {
    return raw;
  }
  return "agrees";
}

function mapRawRow(row: RawConsensusRow): CreatorConsensusQuote {
  return {
    guidelineSlug: row.guideline_slug,
    creatorName: row.creator_name,
    studyId: row.study_id,
    studyTitle: row.study_title,
    primaryUrl: row.primary_url,
    publishedAt: row.published_at,
    durationSeconds: row.duration_seconds,
    quoteText: row.quote_text,
    startSeconds: sanitizeTimestampSeconds(
      row.start_seconds,
      row.duration_seconds
    ),
    stance: normalizeStance(row.stance),
  };
}

/**
 * Fetches published creator consensus summaries for all active guidelines (or a
 * single guideline slug) via the audited read-only RPC.
 */
export async function getGuidelineConsensusMap(
  guidelineSlug?: string | null
): Promise<Record<string, GuidelineConsensusSummary>> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return {};
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc(
    "get_guideline_creator_consensus",
    { p_guideline_slug: guidelineSlug ?? null }
  );

  if (error || !Array.isArray(data)) {
    if (error) {
      console.error("Failed to fetch creator consensus:", error.message);
    }
    return {};
  }

  const grouped = new Map<string, CreatorConsensusQuote[]>();
  for (const raw of data as RawConsensusRow[]) {
    const mapped = mapRawRow(raw);
    const list = grouped.get(mapped.guidelineSlug) ?? [];
    list.push(mapped);
    grouped.set(mapped.guidelineSlug, list);
  }

  const result: Record<string, GuidelineConsensusSummary> = {};
  for (const [slug, quotes] of grouped.entries()) {
    result[slug] = summarizeGuidelineConsensus(slug, quotes);
  }
  return result;
}
