import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  GUIDELINE_HUB_VALUES,
  parseYouTubeVideoId,
} from "@/lib/validations/moderation";
import type {
  ExtractedClaim,
  GuidelineHubType,
  ResearchAnchor,
} from "@/lib/queries/projections";

const GEMINI_EXTRACTION_MODEL = "gemini-3.5-flash-lite";
const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
const SUPADATA_TRANSCRIPT_ENDPOINT = "https://api.supadata.ai/v1/transcript";
const DEFAULT_MONTHLY_CAPTION_CAP = 95;
const MAX_MONTHLY_CAPTION_CAP = 99;
const MAX_TRANSCRIPT_CHARS = 60_000;

const DOI_URL_RE = /(?:https?:\/\/)?(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[^\s)\]>"',;]+)/i;
const PUBMED_URL_RE = /(?:https?:\/\/)?pubmed\.ncbi\.nlm\.nih\.gov\/(\d{5,10})(?:\/|\b)/i;
const RAW_DOI_RE = /^(?:doi:\s*)?(10\.\d{4,9}\/[^\s]+)$/i;
const RAW_PMID_RE = /^(?:pmid:\s*)?(\d{5,10})$/i;
const CHANNEL_ID_IN_URL_RE = /\/channel\/(UC[A-Za-z0-9_-]{22})/;

const GeminiExtractionSchema = z.object({
  primary_hub: z.enum(GUIDELINE_HUB_VALUES),
  summary_takeaway: z.string().trim().min(20).max(650),
  extracted_claims: z
    .array(
      z.object({
        claim: z.string().trim().min(10).max(320),
        variable_slug: z.string().trim().min(2).max(64),
        evidence_context: z.string().trim().min(5).max(320),
        start_seconds: z.number().int().min(0).nullable().optional(),
        stance: z.enum(["agrees", "dissents", "nuanced"]).nullable().optional(),
      })
    )
    .min(1)
    .max(8),
  limitations: z.array(z.string().trim().min(3).max(320)).min(1).max(5),
  matched_guideline_slugs: z.array(z.string().trim()).default([]),
  cites_meta_analysis: z.boolean().default(false),
  cites_human_rct: z.boolean().default(false),
  is_trained_population: z.boolean().default(false),
  referenced_dois_or_pmids: z.array(z.string().trim()).default([]),
  proposed_guideline_diffs: z
    .array(
      z.object({
        guideline_slug: z.string().trim().min(2).max(64),
        drift_type: z
          .enum(["update_proposal", "conflict_detected"])
          .default("update_proposal"),
        drift_rationale: z.string().trim().min(15).max(600),
        supporting_claims: z.array(z.string().trim().min(3)).min(1).max(5),
        proposed_practical_prescription: z
          .string()
          .trim()
          .max(300)
          .nullable()
          .optional(),
        proposed_consensus_summary: z
          .string()
          .trim()
          .max(800)
          .nullable()
          .optional(),
        proposed_evidence_grade: z
          .enum(["A", "B", "C", "D"])
          .nullable()
          .optional(),
      })
    )
    .default([]),
});

type GeminiExtraction = z.infer<typeof GeminiExtractionSchema>;

interface GuidelineBaselineRow {
  id: string;
  slug: string;
  hub: GuidelineHubType;
  variable_name: string;
  evidence_grade: "A" | "B" | "C" | "D";
  practical_prescription: string;
  consensus_summary: string;
}

interface ReserveCreditRow {
  allowed: boolean;
  ledger_id: string;
  used_this_month: number;
  monthly_cap: number;
  reason: string | null;
}

export interface ManualVideoIngestInput {
  videoUrl: string;
  submittedBy: string;
  researchAnchorUrls?: string[];
}

export type ManualVideoIngestResult =
  | {
      ok: true;
      studyId: string;
      youtubeVideoId: string;
      title: string;
      creatorName: string;
      diffsQueued: number;
      creditsUsedThisMonth: number;
      message: string;
    }
  | {
      ok: false;
      error:
        | "INVALID_URL"
        | "DUPLICATE_VIDEO"
        | "QUOTA_DEFERRED"
        | "NO_NATIVE_CAPTIONS"
        | "INGESTION_FAILED";
      message: string;
      studyId?: string;
      creditsUsedThisMonth?: number;
    };

function resolveMonthlyCaptionCap(): number {
  const parsed = Number.parseInt(
    process.env.SUPADATA_MONTHLY_CREDIT_CAP ?? "",
    10
  );
  if (Number.isNaN(parsed) || parsed < 1) {
    return DEFAULT_MONTHLY_CAPTION_CAP;
  }
  return Math.min(parsed, MAX_MONTHLY_CAPTION_CAP);
}

function normalizeYouTubeChannelUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return "https://www.youtube.com/";
  }
  const normalized = rawUrl.trim().replace(/^http:\/\//i, "https://");
  if (/^https:\/\/(www\.)?youtube\.com\//i.test(normalized)) {
    return normalized;
  }
  return "https://www.youtube.com/";
}

function normalizeVideoTitle(rawTitle: unknown, videoId: string): string {
  if (typeof rawTitle === "string") {
    const cleaned = rawTitle.trim().slice(0, 300);
    if (cleaned.length >= 3) {
      return cleaned;
    }
  }
  return `YouTube Creator Video (${videoId})`;
}

function normalizeCreatorName(rawAuthor: unknown): string {
  if (typeof rawAuthor === "string") {
    const cleaned = rawAuthor.trim().slice(0, 120);
    if (cleaned.length >= 1) {
      return cleaned;
    }
  }
  return "YouTube Creator";
}

function parseResearchAnchorToken(token: string): ResearchAnchor | null {
  const trimmed = token.trim();
  if (!trimmed) {
    return null;
  }

  const doiUrlMatch = DOI_URL_RE.exec(trimmed);
  if (doiUrlMatch?.[1]) {
    const doi = doiUrlMatch[1].trim().replace(/[.,;:)>\"']+$/, "").toLowerCase();
    return {
      label: `DOI: ${doi}`.slice(0, 160),
      url: `https://doi.org/${doi}`,
      doi,
      pubmed_id: null,
    };
  }

  const pmidUrlMatch = PUBMED_URL_RE.exec(trimmed);
  if (pmidUrlMatch?.[1]) {
    const pmid = pmidUrlMatch[1].trim();
    return {
      label: `PubMed: ${pmid}`.slice(0, 160),
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      doi: null,
      pubmed_id: pmid,
    };
  }

  const rawDoiMatch = RAW_DOI_RE.exec(trimmed);
  if (rawDoiMatch?.[1]) {
    const doi = rawDoiMatch[1].trim().replace(/[.,;:)>\"']+$/, "").toLowerCase();
    return {
      label: `DOI: ${doi}`.slice(0, 160),
      url: `https://doi.org/${doi}`,
      doi,
      pubmed_id: null,
    };
  }

  const rawPmidMatch = RAW_PMID_RE.exec(trimmed);
  if (rawPmidMatch?.[1]) {
    const pmid = rawPmidMatch[1].trim();
    return {
      label: `PubMed: ${pmid}`.slice(0, 160),
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      doi: null,
      pubmed_id: pmid,
    };
  }

  return null;
}

function mergeResearchAnchors(
  adminUrls: readonly string[],
  extractedTokens: readonly string[]
): ResearchAnchor[] {
  const candidates: ResearchAnchor[] = [];
  for (const token of [...adminUrls, ...extractedTokens]) {
    const anchor = parseResearchAnchorToken(token);
    if (anchor) {
      candidates.push(anchor);
    }
  }

  const deduped: ResearchAnchor[] = [];
  const seenUrls = new Set<string>();
  const seenDois = new Set<string>();
  const seenPmids = new Set<string>();

  for (const anchor of candidates) {
    const urlKey = anchor.url.toLowerCase();
    if (seenUrls.has(urlKey)) continue;
    if (anchor.doi && seenDois.has(anchor.doi)) continue;
    if (anchor.pubmed_id && seenPmids.has(anchor.pubmed_id)) continue;

    seenUrls.add(urlKey);
    if (anchor.doi) seenDois.add(anchor.doi);
    if (anchor.pubmed_id) seenPmids.add(anchor.pubmed_id);
    deduped.push(anchor);
  }

  return deduped;
}

function buildClaimsSearchText(claims: readonly ExtractedClaim[]): string {
  return claims
    .map((c) => `${c.claim.trim()} ${c.evidence_context.trim()}`.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
}

async function fetchYouTubeOEmbed(canonicalWatchUrl: string): Promise<{
  title: string | null;
  authorName: string | null;
  authorUrl: string | null;
}> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      canonicalWatchUrl
    )}&format=json`;
    const resp = await fetch(oembedUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      return { title: null, authorName: null, authorUrl: null };
    }
    const data = (await resp.json()) as Record<string, unknown>;
    return {
      title: typeof data.title === "string" ? data.title : null,
      authorName: typeof data.author_name === "string" ? data.author_name : null,
      authorUrl: typeof data.author_url === "string" ? data.author_url : null,
    };
  } catch {
    return { title: null, authorName: null, authorUrl: null };
  }
}

async function extractWithGemini(params: {
  apiKey: string;
  creatorName: string;
  title: string;
  publishedAt: string;
  transcriptText: string;
  baselines: GuidelineBaselineRow[];
}): Promise<GeminiExtraction> {
  const activeSlugs = params.baselines.map((b) => b.slug);
  const baselinesBlock = params.baselines
    .map(
      (b) =>
        `- ${b.slug} [${b.hub} | Grade ${b.evidence_grade}]: Prescription: ${b.practical_prescription} | Summary: ${b.consensus_summary}`
    )
    .join("\n");

  const systemInstruction = [
    "You are an evidence-based resistance-training and exercise-science synthesizer.",
    "Analyze the provided creator video metadata and in-memory transcript to produce strictly non-verbatim structured JSON:",
    '1. primary_hub: one of "Program Design & Volume", "Execution, Selection & Intensity", "Recovery, Nutrition & Progress".',
    "2. summary_takeaway: 2-3 concise, original, non-verbatim sentences (20-650 chars). Never quote transcript lines verbatim.",
    "3. extracted_claims: array of 1-8 { claim (10-320 chars), variable_slug, evidence_context (5-320 chars) } mapped to canonical slugs.",
    "4. limitations: array of 1-5 concise scope caveats or population boundaries.",
    "5. matched_guideline_slugs: array of canonical slugs directly addressed.",
    "6. cites_meta_analysis, cites_human_rct, is_trained_population: booleans (true only when explicitly supported).",
    "7. referenced_dois_or_pmids: array of explicit DOIs or PubMed IDs mentioned/shown (empty [] if none).",
    "8. proposed_guideline_diffs: HIGH-PRECISION ONLY. Array of { guideline_slug, drift_type ('update_proposal'|'conflict_detected'), drift_rationale (15-600 chars), supporting_claims (1-5 strings), proposed_practical_prescription, proposed_consensus_summary, proposed_evidence_grade ('A'|'B'|'C'|'D'|null) }. Return [] if video aligns with baselines without material change.",
  ].join("\n");

  const userPrompt = [
    `Creator: ${params.creatorName}`,
    `Title: ${params.title}`,
    `Published Date: ${params.publishedAt}`,
    `Canonical Slugs (use ONLY these): ${activeSlugs.join(", ")}`,
    "",
    "Current Published Guideline Baselines:",
    baselinesBlock,
    "",
    "Transcript (process in-memory; synthesize non-verbatim only):",
    params.transcriptText.slice(0, MAX_TRANSCRIPT_CHARS),
  ].join("\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EXTRACTION_MODEL}:generateContent?key=${encodeURIComponent(
      params.apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(25000),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini extraction failed with status ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Empty Gemini extraction response");
  }

  const parsedJson = JSON.parse(rawText) as unknown;
  return GeminiExtractionSchema.parse(parsedJson);
}

async function generateDocumentEmbedding(
  apiKey: string,
  text: string
): Promise<number[] | null> {
  const trimmed = text.trim();
  if (!trimmed || !apiKey) {
    return null;
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBEDDING_MODEL}:embedContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `models/${GEMINI_EMBEDDING_MODEL}`,
          content: { parts: [{ text: trimmed }] },
          taskType: "RETRIEVAL_DOCUMENT",
          outputDimensionality: 768,
        }),
        signal: AbortSignal.timeout(6000),
      }
    );

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      embedding?: { values?: unknown };
    };
    const values = payload.embedding?.values;
    if (
      !Array.isArray(values) ||
      values.length !== 768 ||
      !values.every((v) => typeof v === "number" && Number.isFinite(v))
    ) {
      return null;
    }

    return values as number[];
  } catch {
    return null;
  }
}

async function dispatchDiscordWebhookAlert(params: {
  creatorName: string;
  title: string;
  slugs: string[];
  diffsQueued: number;
  creditsUsed: number;
  creditsCap: number;
}): Promise<void> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return;
  }

  const slugStr = params.slugs.map((s) => `\`${s}\``).join(", ");
  const itemLine = slugStr
    ? `• **${params.creatorName}** — *${params.title}* (${slugStr})`
    : `• **${params.creatorName}** — *${params.title}*`;

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "SBL News HITL Queue",
        embeds: [
          {
            title: "Manual Creator Video Queued for Review",
            color: 3718648,
            fields: [
              {
                name: "Consensus Drift Diffs",
                value: `${params.diffsQueued} pending`,
                inline: true,
              },
              {
                name: "Pending Videos",
                value: "1 pending",
                inline: true,
              },
              {
                name: "Monthly Caption Credits",
                value: `${params.creditsUsed} / ${params.creditsCap} used`,
                inline: true,
              },
              {
                name: "Submitted Video",
                value: itemLine.slice(0, 1024),
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Non-fatal: Discord delivery failure must not fail manual ingestion
  }
}

/**
 * Ingests an ad-hoc long-form YouTube creator video submitted by an admin:
 * 1. Parses video ID (rejecting /shorts/) and checks duplicates in `public.studies`.
 * 2. Resolves metadata via YouTube oEmbed (0 Supadata credits).
 * 3. Reserves 1 monthly credit via `reserve_supadata_credit`.
 * 4. Fetches native-only English captions from Supadata (`mode=native` immutable).
 * 5. Runs structured Gemini extraction + 768-dim embedding, discards transcript,
 *    persists pending `studies` + `consensus_drift_alerts`, finalizes ledger,
 *    and dispatches a non-fatal Discord review alert.
 */
export async function ingestManualCreatorVideoUrl(
  input: ManualVideoIngestInput
): Promise<ManualVideoIngestResult> {
  const parsedId = parseYouTubeVideoId(input.videoUrl);
  if ("error" in parsedId) {
    return {
      ok: false,
      error: "INVALID_URL",
      message: parsedId.error,
    };
  }

  const youtubeVideoId = parsedId.videoId;
  const canonicalWatchUrl = `https://www.youtube.com/watch?v=${youtubeVideoId}`;
  const videoEmbedUrl = `https://www.youtube-nocookie.com/embed/${youtubeVideoId}`;
  const supabaseAdmin = createServiceRoleClient();

  // 1. Check duplicate in public.studies
  const { data: existingStudy, error: duplicateError } = await supabaseAdmin
    .from("studies")
    .select("id, title")
    .eq("youtube_video_id", youtubeVideoId)
    .maybeSingle();

  if (duplicateError) {
    return {
      ok: false,
      error: "INGESTION_FAILED",
      message: "Failed to check for existing video in the database.",
    };
  }

  if (existingStudy) {
    return {
      ok: false,
      error: "DUPLICATE_VIDEO",
      studyId: existingStudy.id as string,
      message: `This video is already indexed ("${existingStudy.title as string}").`,
    };
  }

  // 2. Resolve oEmbed metadata (0 Supadata credits)
  const oembed = await fetchYouTubeOEmbed(canonicalWatchUrl);
  const title = normalizeVideoTitle(oembed.title, youtubeVideoId);
  const creatorName = normalizeCreatorName(oembed.authorName);
  const channelUrl = normalizeYouTubeChannelUrl(oembed.authorUrl);

  let channelId: string | null = null;
  if (oembed.authorUrl) {
    const channelMatch = CHANNEL_ID_IN_URL_RE.exec(oembed.authorUrl);
    if (channelMatch?.[1]) {
      const { data: curated } = await supabaseAdmin
        .from("curated_channels")
        .select("channel_id")
        .eq("channel_id", channelMatch[1])
        .maybeSingle();
      if (curated?.channel_id) {
        channelId = curated.channel_id as string;
      }
    }
  }

  // 3. Reserve 1 Supadata credit atomically
  const monthlyCap = resolveMonthlyCaptionCap();
  const { data: reserveRaw, error: reserveError } = await supabaseAdmin.rpc(
    "reserve_supadata_credit",
    {
      p_youtube_video_id: youtubeVideoId,
      p_video_url: canonicalWatchUrl,
      p_source: "manual_admin",
      p_submitted_by: input.submittedBy,
      p_monthly_cap: monthlyCap,
    }
  );

  const reserveRow = (
    Array.isArray(reserveRaw) ? reserveRaw[0] : reserveRaw
  ) as ReserveCreditRow | null;

  if (reserveError || !reserveRow) {
    return {
      ok: false,
      error: "INGESTION_FAILED",
      message: "Failed to reserve monthly native-caption credit.",
    };
  }

  if (!reserveRow.allowed) {
    return {
      ok: false,
      error: "QUOTA_DEFERRED",
      creditsUsedThisMonth: reserveRow.used_this_month,
      message:
        reserveRow.reason ||
        `Monthly Supadata native-caption cap (${reserveRow.monthly_cap}) reached. Video deferred to next billing month.`,
    };
  }

  const ledgerId = reserveRow.ledger_id;
  const supadataApiKey = process.env.SUPADATA_API_KEY?.trim();
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();

  if (!supadataApiKey || !geminiApiKey) {
    await supabaseAdmin.rpc("finalize_supadata_credit", {
      p_ledger_id: ledgerId,
      p_status: "failed_transient",
      p_credits_charged: 0,
      p_video_title: title,
      p_study_id: null,
      p_detail_message: "Missing SUPADATA_API_KEY or GEMINI_API_KEY",
    });
    return {
      ok: false,
      error: "INGESTION_FAILED",
      message: "Server ingestion keys are not configured.",
    };
  }

  // 4. Fetch native-only transcript from Supadata (mode=native immutable)
  let transcriptText: string | null = null;
  let supadataCreditsCharged = 0;

  try {
    const supadataUrl = `${SUPADATA_TRANSCRIPT_ENDPOINT}?url=${encodeURIComponent(
      canonicalWatchUrl
    )}&mode=native&text=true&lang=en`;
    const supadataResp = await fetch(supadataUrl, {
      method: "GET",
      headers: {
        "x-api-key": supadataApiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });

    const headerCredits =
      supadataResp.headers.get("x-credits-used")?.trim() === "1" ? 1 : 0;

    if (supadataResp.status === 206 || supadataResp.status === 404) {
      await supabaseAdmin.rpc("finalize_supadata_credit", {
        p_ledger_id: ledgerId,
        p_status: "skipped_no_captions",
        p_credits_charged: headerCredits,
        p_video_title: title,
        p_study_id: null,
        p_detail_message:
          "Video skipped: no native captions available (AI speech-to-text fallback disabled).",
      });
      return {
        ok: false,
        error: "NO_NATIVE_CAPTIONS",
        creditsUsedThisMonth: reserveRow.used_this_month - (1 - headerCredits),
        message:
          "Video skipped: no native captions available (AI speech-to-text fallback disabled).",
      };
    }

    if (!supadataResp.ok) {
      await supabaseAdmin.rpc("finalize_supadata_credit", {
        p_ledger_id: ledgerId,
        p_status: "failed_transient",
        p_credits_charged: headerCredits,
        p_video_title: title,
        p_study_id: null,
        p_detail_message: `Supadata HTTP ${supadataResp.status}`,
      });
      return {
        ok: false,
        error: "INGESTION_FAILED",
        message: `Supadata transcript request failed (HTTP ${supadataResp.status}).`,
      };
    }

    const supadataPayload = (await supadataResp.json()) as {
      content?: unknown;
    };
    const content =
      typeof supadataPayload.content === "string"
        ? supadataPayload.content.trim()
        : "";

    if (!content) {
      await supabaseAdmin.rpc("finalize_supadata_credit", {
        p_ledger_id: ledgerId,
        p_status: "skipped_no_captions",
        p_credits_charged: headerCredits,
        p_video_title: title,
        p_study_id: null,
        p_detail_message:
          "Video skipped: no native captions available (AI speech-to-text fallback disabled).",
      });
      return {
        ok: false,
        error: "NO_NATIVE_CAPTIONS",
        creditsUsedThisMonth: reserveRow.used_this_month - (1 - headerCredits),
        message:
          "Video skipped: no native captions available (AI speech-to-text fallback disabled).",
      };
    }

    transcriptText = content;
    supadataCreditsCharged = 1;
  } catch {
    await supabaseAdmin.rpc("finalize_supadata_credit", {
      p_ledger_id: ledgerId,
      p_status: "failed_transient",
      p_credits_charged: 0,
      p_video_title: title,
      p_study_id: null,
      p_detail_message: "Transient Supadata network error",
    });
    return {
      ok: false,
      error: "INGESTION_FAILED",
      message: "Transient network error while checking native captions.",
    };
  }

  // 5. Fetch 19-variable baseline, extract claims & embedding, discard transcript immediately
  try {
    const { data: baselinesData, error: baselinesError } = await supabaseAdmin
      .from("guidelines")
      .select(
        "id, slug, hub, variable_name, evidence_grade, practical_prescription, consensus_summary"
      )
      .order("display_order", { ascending: true });

    if (baselinesError || !baselinesData) {
      throw new Error("Failed to load 19-variable guideline baselines");
    }

    const baselines = baselinesData as GuidelineBaselineRow[];
    const slugToGuidelineId = new Map(baselines.map((b) => [b.slug, b.id]));
    const activeSlugSet = new Set(baselines.map((b) => b.slug));

    const nowDate = new Date();
    const publishedAt = nowDate.toISOString().slice(0, 10);
    const publicationYear = nowDate.getUTCFullYear();

    const extraction = await extractWithGemini({
      apiKey: geminiApiKey,
      creatorName,
      title,
      publishedAt,
      transcriptText,
      baselines,
    });

    // Discard raw transcript immediately after extraction
    transcriptText = null;

    const filteredClaims: ExtractedClaim[] = extraction.extracted_claims.filter(
      (c) => activeSlugSet.has(c.variable_slug)
    );
    const filteredSlugs = Array.from(
      new Set(
        extraction.matched_guideline_slugs.filter((s) => activeSlugSet.has(s))
      )
    );
    const filteredDiffs = extraction.proposed_guideline_diffs.filter((d) =>
      slugToGuidelineId.has(d.guideline_slug)
    );

    const claimsSearchText = buildClaimsSearchText(filteredClaims);
    const researchAnchors = mergeResearchAnchors(
      input.researchAnchorUrls ?? [],
      extraction.referenced_dois_or_pmids
    );

    const embeddingText = [
      title,
      creatorName,
      extraction.summary_takeaway,
      claimsSearchText,
    ]
      .filter(Boolean)
      .join("\n");
    const embedding = await generateDocumentEmbedding(
      geminiApiKey,
      embeddingText
    );

    const { data: insertedStudy, error: insertStudyError } = await supabaseAdmin
      .from("studies")
      .insert({
        youtube_video_id: youtubeVideoId,
        channel_id: channelId,
        creator_name: creatorName,
        channel_url: channelUrl,
        title,
        publication_year: publicationYear,
        published_at: publishedAt,
        primary_url: canonicalWatchUrl,
        video_embed_url: videoEmbedUrl,
        primary_hub: extraction.primary_hub,
        matched_guideline_slugs: filteredSlugs,
        summary_takeaway: extraction.summary_takeaway,
        extracted_claims: filteredClaims,
        limitations: extraction.limitations,
        research_anchors: researchAnchors,
        cites_meta_analysis: extraction.cites_meta_analysis,
        cites_human_rct: extraction.cites_human_rct,
        is_trained_population: extraction.is_trained_population,
        ingestion_source: "manual_admin",
        publication_status: "pending",
        claims_search_text: claimsSearchText,
        embedding,
      })
      .select("id")
      .single();

    if (insertStudyError || !insertedStudy) {
      throw new Error("Failed to insert pending creator video");
    }

    const studyId = insertedStudy.id as string;

    let diffsQueued = 0;
    if (filteredDiffs.length > 0) {
      const alertRows = filteredDiffs
        .map((diff) => {
          const guidelineId = slugToGuidelineId.get(diff.guideline_slug);
          if (!guidelineId) return null;
          return {
            guideline_id: guidelineId,
            trigger_study_id: studyId,
            drift_type: diff.drift_type,
            drift_rationale: diff.drift_rationale,
            supporting_claims: diff.supporting_claims,
            proposed_consensus_summary:
              diff.proposed_consensus_summary ?? null,
            proposed_practical_prescription:
              diff.proposed_practical_prescription ?? null,
            proposed_evidence_grade: diff.proposed_evidence_grade ?? null,
            status: "pending",
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (alertRows.length > 0) {
        const { error: alertInsertError } = await supabaseAdmin
          .from("consensus_drift_alerts")
          .insert(alertRows);

        if (!alertInsertError) {
          diffsQueued = alertRows.length;
        }
      }
    }

    await supabaseAdmin.rpc("finalize_supadata_credit", {
      p_ledger_id: ledgerId,
      p_status: "processed",
      p_credits_charged: 1,
      p_video_title: title,
      p_study_id: studyId,
      p_detail_message:
        diffsQueued > 0
          ? `Processed manual submission (${diffsQueued} consensus drift diff(s) queued)`
          : "Processed manual submission",
    });

    await dispatchDiscordWebhookAlert({
      creatorName,
      title,
      slugs: filteredSlugs,
      diffsQueued,
      creditsUsed: reserveRow.used_this_month,
      creditsCap: reserveRow.monthly_cap,
    });

    return {
      ok: true,
      studyId,
      youtubeVideoId,
      title,
      creatorName,
      diffsQueued,
      creditsUsedThisMonth: reserveRow.used_this_month,
      message: `Video "${title}" ingested and queued for review (${diffsQueued} Consensus Drift diff${diffsQueued === 1 ? "" : "s"} queued).`,
    };
  } catch (err) {
    transcriptText = null;
    await supabaseAdmin.rpc("finalize_supadata_credit", {
      p_ledger_id: ledgerId,
      p_status: "failed_transient",
      p_credits_charged: supadataCreditsCharged,
      p_video_title: title,
      p_study_id: null,
      p_detail_message:
        err instanceof Error
          ? err.message.slice(0, 200)
          : "Gemini extraction or database persistence failed",
    });
    return {
      ok: false,
      error: "INGESTION_FAILED",
      message:
        err instanceof Error
          ? err.message
          : "Failed to extract or persist creator video.",
    };
  }
}
