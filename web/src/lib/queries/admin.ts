import { assertAdmin } from "@/lib/supabase/admin-guard";
import {
  STUDY_SUMMARY_COLUMNS,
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

export interface PendingReviewQueue {
  pendingStudies: PendingStudyItem[];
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
 * Fetches pending creator videos, pending Consensus Drift 19-variable diff
 * alerts, and recent published creator videos. Enforces server-side admin RBAC.
 */
export async function getPendingReviewQueue(): Promise<PendingReviewQueue> {
  const { supabase } = await assertAdmin();

  const [studiesRes, alertsRes, publishedRes] = await Promise.all([
    supabase
      .from("studies")
      .select(
        `${STUDY_SUMMARY_COLUMNS}, extracted_claims, limitations, ingestion_source, created_at`
      )
      .eq("publication_status", "pending")
      .order("created_at", { ascending: false })
      .limit(50),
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

  const pendingStudies: PendingStudyItem[] = (
    (studiesRes.data ?? []) as Record<string, unknown>[]
  ).map((row) => ({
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
