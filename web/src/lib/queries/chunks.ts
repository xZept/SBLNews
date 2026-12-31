import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeTimestampSeconds } from "@/lib/ai-search/timestamps";
import type {
  AiCitationStudy,
  GuidelineHubType,
  TranscriptChunkMatch,
} from "@/lib/queries/projections";

export interface MatchVideoTranscriptChunksParams {
  queryText: string;
  queryEmbedding?: number[] | null;
  studyIds?: string[];
  hub?: GuidelineHubType | null;
  channelId?: string | null;
  trainedOnly?: boolean | null;
  matchLimit?: number;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Retrieves top hybrid-matched transcript chunks strictly via the `service_role`
 * `match_video_transcript_chunks` RPC.
 *
 * When `studyIds` is passed as an empty array, returns `[]` immediately without
 * hitting PostgreSQL. Chunks are used strictly server-side for LLM prompt
 * grounding and `?t=` timestamp extraction; `chunk_text` MUST NEVER be forwarded
 * to clients.
 */
export async function matchVideoTranscriptChunks(
  serviceSupabase: SupabaseClient,
  params: MatchVideoTranscriptChunksParams
): Promise<TranscriptChunkMatch[]> {
  if (params.studyIds !== undefined && params.studyIds.length === 0) {
    return [];
  }

  const cleanStudyIds = params.studyIds
    ? params.studyIds.filter((id) => UUID_PATTERN.test(id))
    : undefined;

  if (cleanStudyIds !== undefined && cleanStudyIds.length === 0) {
    return [];
  }

  const cleanQuery = params.queryText.trim();
  const validEmbedding =
    Array.isArray(params.queryEmbedding) &&
    params.queryEmbedding.length === 768 &&
    params.queryEmbedding.every((v) => typeof v === "number" && Number.isFinite(v))
      ? params.queryEmbedding
      : null;

  if (!cleanQuery && !validEmbedding) {
    return [];
  }

  const rawLimit = params.matchLimit ?? 6;
  const safeLimit = Math.max(
    1,
    Math.min(12, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 6)
  );

  const queryEmbeddingParam = validEmbedding
    ? `[${validEmbedding.join(",")}]`
    : null;

  const { data, error } = await serviceSupabase.rpc(
    "match_video_transcript_chunks",
    {
      query_text: cleanQuery,
      query_embedding: queryEmbeddingParam,
      filter_study_ids: cleanStudyIds ?? null,
      filter_hub: params.hub ?? null,
      filter_channel_id: params.channelId ?? null,
      filter_trained_only: params.trainedOnly ?? null,
      match_limit: safeLimit,
    }
  );

  if (error || !Array.isArray(data)) {
    if (error) {
      console.error(
        "Error running match_video_transcript_chunks:",
        error.message
      );
    }
    return [];
  }

  const allowedStudyIds = cleanStudyIds ? new Set(cleanStudyIds) : null;
  const normalized: TranscriptChunkMatch[] = [];

  for (const item of data as Array<Record<string, unknown>>) {
    if (!item || typeof item !== "object") continue;
    const chunkId = typeof item.chunk_id === "string" ? item.chunk_id : "";
    const studyId = typeof item.study_id === "string" ? item.study_id : "";
    const youtubeVideoId =
      typeof item.youtube_video_id === "string" ? item.youtube_video_id : "";
    const chunkText =
      typeof item.chunk_text === "string" ? item.chunk_text.trim() : "";

    if (!chunkId || !studyId || !chunkText) continue;
    if (allowedStudyIds && !allowedStudyIds.has(studyId)) continue;

    const safeStart = sanitizeTimestampSeconds(item.start_seconds) ?? 0;
    const rawEnd = sanitizeTimestampSeconds(item.end_seconds);
    const safeEnd =
      rawEnd !== null && rawEnd >= safeStart ? rawEnd : safeStart;

    normalized.push({
      chunk_id: chunkId,
      study_id: studyId,
      youtube_video_id: youtubeVideoId,
      chunk_index:
        typeof item.chunk_index === "number" && Number.isFinite(item.chunk_index)
          ? Math.max(0, Math.floor(item.chunk_index))
          : 0,
      start_seconds: safeStart,
      end_seconds: safeEnd,
      chunk_text: chunkText,
      hybrid_score:
        typeof item.hybrid_score === "number" &&
        Number.isFinite(item.hybrid_score)
          ? item.hybrid_score
          : 0,
    });
  }

  return normalized.slice(0, safeLimit);
}

/**
 * Attaches sanitized, deduplicated, sorted `relevant_timestamps` (`0 <= t <= duration_seconds`)
 * from matched transcript chunks onto `AiCitationStudy` without ever exposing `chunk_text`.
 */
export function attachRelevantTimestamps(
  studies: AiCitationStudy[],
  matchedChunks: TranscriptChunkMatch[],
  maxPerStudy = 4
): AiCitationStudy[] {
  const chunksByStudy = new Map<string, TranscriptChunkMatch[]>();
  for (const chunk of matchedChunks) {
    const existing = chunksByStudy.get(chunk.study_id);
    if (existing) {
      existing.push(chunk);
    } else {
      chunksByStudy.set(chunk.study_id, [chunk]);
    }
  }

  return studies.map((study) => {
    const studyChunks = chunksByStudy.get(study.id) ?? [];
    const seen = new Set<number>();
    const timestamps: number[] = [];

    for (const chunk of studyChunks) {
      const safeSec = sanitizeTimestampSeconds(
        chunk.start_seconds,
        study.duration_seconds
      );
      if (safeSec === null || seen.has(safeSec)) continue;
      seen.add(safeSec);
      timestamps.push(safeSec);
      if (timestamps.length >= maxPerStudy) break;
    }

    timestamps.sort((a, b) => a - b);

    return {
      ...study,
      relevant_timestamps: timestamps,
    };
  });
}
