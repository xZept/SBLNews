import { assertAdmin } from "@/lib/supabase/admin-guard";
import { FEED_PAGE_SIZE, clampPageNumber } from "@/lib/pagination";
import {
  STUDY_SUMMARY_COLUMNS,
  type AdminCuratedChannel,
  type ConsensusDriftAlert,
  type ExtractedClaim,
  type Guideline,
  type GuidelineHubType,
  type ResearchAnchor,
  type StudySummary,
  type VideoIngestionLedgerItem,
  type VideoIngestionSourceType,
} from "@/lib/queries/projections";

const DEFAULT_MONTHLY_CAPTION_CAP = 95;
const MAX_MONTHLY_CAPTION_CAP = 99;

const VIDEO_INGESTION_LEDGER_COLUMNS = `
  id,
  youtube_video_id,
  billing_month,
  source,
  status,
  credits_charged,
  video_url,
  video_title,
  detail_message,
  study_id,
  submitted_by,
  attempted_at,
  updated_at
` as const;

export interface PendingStudyItem extends StudySummary {
  extracted_claims: ExtractedClaim[];
  limitations: string[];
  ingestion_source: VideoIngestionSourceType;
  created_at: string;
}

export interface PendingDriftAlertTriggerStudy {
  id: string;
  youtube_video_id: string;
  creator_name: string;
  title: string;
  publication_year: number;
  published_at: string;
  primary_url: string;
  primary_hub: GuidelineHubType;
  summary_takeaway: string;
  research_anchors: ResearchAnchor[];
}

export interface PendingDriftAlertItem extends ConsensusDriftAlert {
  guideline: Pick<
    Guideline,
    | "id"
    | "slug"
    | "hub"
    | "variable_name"
    | "evidence_grade"
    | "consensus_summary"
    | "practical_prescription"
    | "research_anchors"
  > | null;
  trigger_study: PendingDriftAlertTriggerStudy | null;
}

export interface StudyOptionItem {
  id: string;
  title: string;
  creator_name: string;
  publication_year: number;
}

export interface PendingReviewQueueOptions {
  page?: number | string;
  pageSize?: number;
}

export interface PendingReviewQueue {
  pendingStudies: PendingStudyItem[];
  totalPendingCount: number;
  currentPage: number;
  totalPages: number;
  pendingAlerts: PendingDriftAlertItem[];
  recentPublishedStudies: StudyOptionItem[];
}

export interface MonthlyCaptionCreditUsage {
  billingMonth: string;
  usedThisMonth: number;
  cap: number;
  recentAttempts: VideoIngestionLedgerItem[];
}

function getCurrentUtcBillingMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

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

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === "string");
}

function normalizeResearchAnchors(raw: unknown): ResearchAnchor[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter(
      (entry): entry is Record<string, unknown> =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).label === "string" &&
        typeof (entry as Record<string, unknown>).url === "string"
    )
    .map((entry) => ({
      label: entry.label as string,
      url: entry.url as string,
      doi: typeof entry.doi === "string" ? entry.doi : null,
      pubmed_id: typeof entry.pubmed_id === "string" ? entry.pubmed_id : null,
    }));
}

function normalizeExtractedClaims(raw: unknown): ExtractedClaim[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (entry): entry is ExtractedClaim =>
      typeof entry === "object" &&
      entry !== null &&
      typeof (entry as ExtractedClaim).claim === "string" &&
      typeof (entry as ExtractedClaim).variable_slug === "string" &&
      typeof (entry as ExtractedClaim).evidence_context === "string"
  );
}

/**
 * Fetches a paginated slice of pending creator videos with an exact total count,
 * pending Consensus Drift 19-variable diff alerts, and recent published creator
 * videos. Enforces server-side admin RBAC.
 */
export async function getPendingReviewQueue(
  options: PendingReviewQueueOptions = {}
): Promise<PendingReviewQueue> {
  const { supabase } = await assertAdmin();
  const safePageSize =
    typeof options.pageSize === "number" &&
    Number.isFinite(options.pageSize) &&
    options.pageSize > 0
      ? Math.trunc(options.pageSize)
      : FEED_PAGE_SIZE;

  const [pendingCountRes, alertsRes, publishedRes] = await Promise.all([
    supabase
      .from("studies")
      .select("id", { head: true, count: "exact" })
      .eq("publication_status", "pending"),
    supabase
      .from("consensus_drift_alerts")
      .select(
        `
        id,
        guideline_id,
        trigger_study_id,
        drift_type,
        drift_rationale,
        supporting_claims,
        proposed_consensus_summary,
        proposed_practical_prescription,
        proposed_evidence_grade,
        status,
        reviewer_id,
        reviewer_notes,
        created_at,
        resolved_at,
        guideline:guidelines!consensus_drift_alerts_guideline_id_fkey (
          id,
          slug,
          hub,
          variable_name,
          evidence_grade,
          consensus_summary,
          practical_prescription,
          research_anchors
        ),
        trigger_study:studies!consensus_drift_alerts_trigger_study_id_fkey (
          id,
          youtube_video_id,
          creator_name,
          title,
          publication_year,
          published_at,
          primary_url,
          primary_hub,
          summary_takeaway,
          research_anchors
        )
      `
      )
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("studies")
      .select("id, title, creator_name, publication_year")
      .eq("publication_status", "published")
      .order("published_at", { ascending: false })
      .limit(50),
  ]);

  if (pendingCountRes.error) {
    console.error(
      "Error counting pending creator videos:",
      pendingCountRes.error.message
    );
  }

  const totalPendingCount =
    typeof pendingCountRes.count === "number" ? pendingCountRes.count : 0;
  const totalPages = Math.max(1, Math.ceil(totalPendingCount / safePageSize));
  const currentPage = clampPageNumber(
    options.page ?? 1,
    totalPendingCount,
    safePageSize
  );

  let pendingRows: Record<string, unknown>[] = [];
  if (totalPendingCount > 0) {
    const from = (currentPage - 1) * safePageSize;
    const to = from + safePageSize - 1;
    const studiesRes = await supabase
      .from("studies")
      .select(
        `${STUDY_SUMMARY_COLUMNS}, extracted_claims, limitations, ingestion_source, created_at`
      )
      .eq("publication_status", "pending")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (studiesRes.error) {
      console.error(
        "Error fetching pending creator videos page:",
        studiesRes.error.message
      );
    } else {
      pendingRows = (studiesRes.data ?? []) as Record<string, unknown>[];
    }
  }

  const pendingStudies: PendingStudyItem[] = pendingRows.map((row) => ({
    ...(row as unknown as PendingStudyItem),
    research_anchors: normalizeResearchAnchors(row.research_anchors),
    extracted_claims: normalizeExtractedClaims(row.extracted_claims),
    limitations: normalizeStringArray(row.limitations),
  }));

  const pendingAlerts: PendingDriftAlertItem[] = (
    (alertsRes.data ?? []) as unknown[]
  ).map((row) => {
    const r = row as Record<string, unknown>;
    const guidelineRaw = Array.isArray(r.guideline)
      ? r.guideline[0]
      : r.guideline;
    const studyRaw = Array.isArray(r.trigger_study)
      ? r.trigger_study[0]
      : r.trigger_study;

    const normalizedGuideline =
      guidelineRaw && typeof guidelineRaw === "object"
        ? {
            ...(guidelineRaw as Record<string, unknown>),
            research_anchors: normalizeResearchAnchors(
              (guidelineRaw as Record<string, unknown>).research_anchors
            ),
          }
        : null;

    const normalizedStudy =
      studyRaw && typeof studyRaw === "object"
        ? {
            ...(studyRaw as Record<string, unknown>),
            research_anchors: normalizeResearchAnchors(
              (studyRaw as Record<string, unknown>).research_anchors
            ),
          }
        : null;

    return {
      ...(r as unknown as Omit<
        PendingDriftAlertItem,
        "guideline" | "trigger_study" | "supporting_claims"
      >),
      supporting_claims: normalizeStringArray(r.supporting_claims),
      guideline: normalizedGuideline as PendingDriftAlertItem["guideline"],
      trigger_study: normalizedStudy as PendingDriftAlertItem["trigger_study"],
    };
  });

  return {
    pendingStudies,
    totalPendingCount,
    currentPage,
    totalPages,
    pendingAlerts,
    recentPublishedStudies: (publishedRes.data ?? []) as StudyOptionItem[],
  };
}

/**
 * Queries `public.video_ingestion_ledger` for the current UTC `YYYY-MM` billing
 * month to report native-caption credit consumption against the `< 100` monthly
 * cap along with recent ingestion attempts. Enforces server-side admin RBAC.
 */
export async function fetchMonthlyCaptionCreditUsage(): Promise<MonthlyCaptionCreditUsage> {
  const { supabase } = await assertAdmin();
  const billingMonth = getCurrentUtcBillingMonth();
  const cap = resolveMonthlyCaptionCap();

  const [creditsRes, attemptsRes] = await Promise.all([
    supabase
      .from("video_ingestion_ledger")
      .select("credits_charged")
      .eq("billing_month", billingMonth),
    supabase
      .from("video_ingestion_ledger")
      .select(VIDEO_INGESTION_LEDGER_COLUMNS)
      .eq("billing_month", billingMonth)
      .order("attempted_at", { ascending: false })
      .limit(25),
  ]);

  if (creditsRes.error) {
    console.error(
      "Error fetching monthly caption credit usage:",
      creditsRes.error.message
    );
  }
  if (attemptsRes.error) {
    console.error(
      "Error fetching recent caption ingestion attempts:",
      attemptsRes.error.message
    );
  }

  const usedThisMonth = (
    (creditsRes.data ?? []) as Array<{ credits_charged?: unknown }>
  ).reduce((sum, row) => {
    const charge =
      typeof row.credits_charged === "number" ? row.credits_charged : 0;
    return sum + charge;
  }, 0);

  return {
    billingMonth,
    usedThisMonth,
    cap,
    recentAttempts: (attemptsRes.data ?? []) as VideoIngestionLedgerItem[],
  };
}

interface CuratedChannelRow {
  channel_id: string;
  display_name: string;
  is_active: boolean;
  updated_at: string;
}

interface CreatorRow {
  youtube_channel_id: string;
  creator_slug: string;
  display_name: string;
  handle: string;
  is_active: boolean;
  updated_at: string;
}

/**
 * Fetches curated channels merged with pipeline creators so admins can see
 * synchronized state (`is_synced`) across `public.curated_channels` and
 * `public.creators`. Enforces server-side admin RBAC.
 */
export async function getAdminCuratedChannels(): Promise<AdminCuratedChannel[]> {
  const { supabase } = await assertAdmin();

  const [curatedRes, creatorsRes] = await Promise.all([
    supabase
      .from("curated_channels")
      .select("channel_id, display_name, is_active, updated_at")
      .order("display_name", { ascending: true }),
    supabase
      .from("creators")
      .select(
        "youtube_channel_id, creator_slug, display_name, handle, is_active, updated_at"
      )
      .order("display_name", { ascending: true }),
  ]);

  if (curatedRes.error) {
    console.error(
      "Error fetching admin curated_channels:",
      curatedRes.error.message
    );
  }
  if (creatorsRes.error) {
    console.error("Error fetching admin creators:", creatorsRes.error.message);
  }

  const curatedRows = (curatedRes.data ?? []) as CuratedChannelRow[];
  const creatorRows = (creatorsRes.data ?? []) as CreatorRow[];

  const creatorsByChannelId = new Map<string, CreatorRow>();
  for (const creator of creatorRows) {
    creatorsByChannelId.set(creator.youtube_channel_id, creator);
  }

  const merged: AdminCuratedChannel[] = [];
  const seenChannelIds = new Set<string>();

  for (const cc of curatedRows) {
    seenChannelIds.add(cc.channel_id);
    const creator = creatorsByChannelId.get(cc.channel_id);
    const isSynced = Boolean(
      creator &&
        creator.display_name === cc.display_name &&
        creator.is_active === cc.is_active
    );
    const updatedAt =
      creator && creator.updated_at > cc.updated_at
        ? creator.updated_at
        : cc.updated_at;

    merged.push({
      channel_id: cc.channel_id,
      display_name: cc.display_name,
      handle: creator?.handle ?? "",
      creator_slug: creator?.creator_slug ?? null,
      is_active: cc.is_active,
      is_synced: isSynced,
      updated_at: updatedAt,
    });
  }

  for (const creator of creatorRows) {
    if (seenChannelIds.has(creator.youtube_channel_id)) {
      continue;
    }
    merged.push({
      channel_id: creator.youtube_channel_id,
      display_name: creator.display_name,
      handle: creator.handle,
      creator_slug: creator.creator_slug,
      is_active: creator.is_active,
      is_synced: false,
      updated_at: creator.updated_at,
    });
  }

  merged.sort((a, b) => a.display_name.localeCompare(b.display_name));
  return merged;
}

export interface AiSearchCacheStats {
  activeEntries: number;
}

/**
 * Counts currently active (non-expired) entries in `public.ai_search_cache`.
 * Enforces server-side admin RBAC and uses an exact head-only count with an
 * explicit `cache_key` projection.
 */
export async function getAiSearchCacheStats(): Promise<AiSearchCacheStats> {
  const { supabase } = await assertAdmin();

  const { count, error } = await supabase
    .from("ai_search_cache")
    .select("cache_key", { head: true, count: "exact" })
    .gt("expires_at", new Date().toISOString());

  if (error) {
    console.error("Error fetching AI search cache stats:", error.message);
    return { activeEntries: 0 };
  }

  return {
    activeEntries: typeof count === "number" ? count : 0,
  };
}
