/**
 * Egress-safe summary column projection for feed (/), search (/search),
 * and related creator-video list queries.
 *
 * Explicitly EXCLUDES `embedding` (vector(768)), `claims_search_text`,
 * and any raw transcript text (never persisted) to protect Supabase Free's
 * 5 GB monthly egress quota.
 */
export const STUDY_SUMMARY_COLUMNS = `
  id,
  youtube_video_id,
  channel_id,
  creator_name,
  channel_url,
  title,
  publication_year,
  published_at,
  primary_url,
  video_embed_url,
  duration_seconds,
  primary_hub,
  matched_guideline_slugs,
  summary_takeaway,
  research_anchors,
  has_research_anchor,
  cites_meta_analysis,
  cites_human_rct,
  is_trained_population,
  upvote_count,
  comment_count
` as const;

export type UserRole = "member" | "admin";

export type CommunityRoleType =
  | "Lifter"
  | "Strength Coach"
  | "Exercise Researcher"
  | "Clinician"
  | "Student";

export type ThemePreferenceType = "light" | "dark";

export type DisplayModeType = "gym-floor" | "nerd";

export type ActivityVisibilityType = "private" | "friends" | "public";

export type FriendshipStatusType = "pending" | "accepted" | "blocked";

export type ProfileFriendshipState =
  | "self"
  | "none"
  | "friends"
  | "outgoing_pending"
  | "incoming_pending"
  | "blocked_by_me"
  | "unavailable";

export type ShareChannelType =
  | "copy_citation"
  | "x"
  | "reddit"
  | "whatsapp"
  | "discord"
  | "web_share"
  | "friend_chat";

export const PUBLIC_PROFILE_COLUMNS = `
  id,
  display_name,
  avatar_url,
  affiliation_role,
  bio,
  aura_score
` as const;

export const TOP_AURA_USER_COLUMNS = `
  id,
  display_name,
  avatar_url,
  affiliation_role,
  aura_score
` as const;

export const STUDY_SHARE_CARD_COLUMNS = `
  id,
  youtube_video_id,
  title,
  creator_name,
  publication_year,
  published_at,
  primary_hub
` as const;

export const PROFILE_RECENT_VIEW_COLUMNS = `
  study_id,
  viewed_at,
  study:studies!recent_study_views_study_id_fkey (
    id,
    youtube_video_id,
    title,
    creator_name,
    publication_year,
    published_at,
    primary_hub
  )
` as const;

export const DIRECT_MESSAGE_COLUMNS = `
  id,
  sender_id,
  recipient_id,
  body,
  study_id,
  has_study_attachment,
  read_at,
  created_at,
  study:studies!direct_messages_study_id_fkey (
    id,
    youtube_video_id,
    title,
    creator_name,
    publication_year,
    published_at,
    primary_hub
  )
` as const;

export const PROFILE_COMMENT_HISTORY_COLUMNS = `
  id,
  study_id,
  body,
  created_at,
  study:studies!comments_study_id_fkey (
    id,
    youtube_video_id,
    title,
    creator_name,
    publication_year,
    published_at
  )
` as const;

export const PROFILE_UPVOTED_STUDY_COLUMNS = `
  study_id,
  created_at,
  study:studies!votes_study_id_fkey (
    id,
    youtube_video_id,
    title,
    creator_name,
    publication_year,
    published_at,
    primary_hub
  )
` as const;

export const PROFILE_BOOKMARK_STUDY_COLUMNS = `
  study_id,
  created_at,
  study:studies!user_bookmarks_study_id_fkey (
    id,
    youtube_video_id,
    title,
    creator_name,
    publication_year,
    published_at,
    primary_hub
  )
` as const;

export type PublicationStatusType = "pending" | "published" | "rejected";

export type GuidelineHubType =
  | "Program Design & Volume"
  | "Execution, Selection & Intensity"
  | "Recovery, Nutrition & Progress";

export type EvidenceGradeType = "A" | "B" | "C" | "D";

export type DriftAlertStatusType = "pending" | "approved" | "dismissed";

export type DriftType = "update_proposal" | "conflict_detected";

export type VideoIngestionSourceType = "scheduled_rss" | "manual_admin";

export type VideoIngestionStatusType =
  | "reserved"
  | "processed"
  | "skipped_no_captions"
  | "deferred_quota_cap"
  | "failed_transient";

export interface ResearchAnchor {
  label: string;
  url: string;
  doi: string | null;
  pubmed_id: string | null;
}

export type ClaimStanceType = "agrees" | "dissents" | "nuanced";

export interface ExtractedClaim {
  claim: string;
  variable_slug: string;
  evidence_context: string;
  start_seconds?: number | null;
  stance?: ClaimStanceType | null;
}

export interface CuratedChannel {
  channel_id: string;
  uulf_playlist_id: string;
  display_name: string;
  channel_url: string;
  is_active: boolean;
  last_polled_at: string | null;
  last_poll_status: string | null;
  consecutive_failures: number;
}

export interface AdminCuratedChannel {
  channel_id: string;
  display_name: string;
  handle: string;
  creator_slug: string | null;
  is_active: boolean;
  is_synced: boolean;
  updated_at: string;
}

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface PublicProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  affiliation_role: CommunityRoleType | null;
  bio: string | null;
  aura_score: number;
}

export interface AccountProfile extends PublicProfile {
  theme_preference: ThemePreferenceType;
  display_mode?: DisplayModeType;
  upvoted_studies_visibility: ActivityVisibilityType;
  viewed_studies_visibility: ActivityVisibilityType;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface TopAuraUser {
  id: string;
  display_name: string;
  avatar_url: string | null;
  affiliation_role: CommunityRoleType | null;
  aura_score: number;
}

export interface ProfileVideoCardSummary {
  id: string;
  youtube_video_id: string;
  title: string;
  creator_name: string;
  publication_year: number;
  published_at: string;
  primary_hub: GuidelineHubType;
}

export interface ProfileRecentViewItem {
  study_id: string;
  viewed_at: string;
  study: ProfileVideoCardSummary;
}

export interface ProfileSocialContext {
  canViewUpvotes: boolean;
  canViewRecentViews: boolean;
  friendshipState: ProfileFriendshipState;
  friendshipId: string | null;
}

export interface FriendConnectionItem {
  friendship_id: string;
  peer: TopAuraUser;
  status: FriendshipStatusType;
  direction: "incoming" | "outgoing" | "mutual" | "blocked_by_me";
  unread_count: number;
  last_message_at: string | null;
  updated_at: string;
}

export interface DirectMessageItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string | null;
  study_id: string | null;
  has_study_attachment: boolean;
  read_at: string | null;
  created_at: string;
  study: ProfileVideoCardSummary | null;
}

export interface ProfileUpvotedStudyItem {
  study_id: string;
  voted_at: string;
  study: ProfileVideoCardSummary;
}

export interface ProfileBookmarkStudyItem {
  study_id: string;
  bookmarked_at: string;
  study: ProfileVideoCardSummary;
}

export interface ProfileCommentHistoryItem {
  id: string;
  study_id: string;
  body_excerpt: string;
  created_at: string;
  study: {
    id: string;
    youtube_video_id: string;
    title: string;
    creator_name: string;
    publication_year: number;
    published_at: string;
  };
}

export interface CursorPage<T, C> {
  items: T[];
  nextCursor: C | null;
  hasMore: boolean;
}

export interface CreatorVideoSummary {
  id: string;
  youtube_video_id: string;
  channel_id: string | null;
  creator_name: string;
  channel_url: string;
  title: string;
  publication_year: number;
  published_at: string;
  primary_url: string;
  video_embed_url: string;
  duration_seconds: number | null;
  primary_hub: GuidelineHubType;
  matched_guideline_slugs: string[];
  summary_takeaway: string;
  research_anchors: ResearchAnchor[];
  has_research_anchor: boolean;
  cites_meta_analysis: boolean;
  cites_human_rct: boolean;
  is_trained_population: boolean;
  upvote_count: number;
  comment_count: number;
}

export interface CreatorVideoDetail extends CreatorVideoSummary {
  extracted_claims: ExtractedClaim[];
  limitations: string[];
  ingestion_source: VideoIngestionSourceType;
  publication_status: PublicationStatusType;
  created_at: string;
  updated_at: string;
}

/** Backwards-compatible aliases for shared community/study route plumbing */
export type StudySummary = CreatorVideoSummary;
export type StudyDetail = CreatorVideoDetail;

export interface StudyComment {
  id: string;
  study_id: string;
  author_id: string;
  parent_comment_id: string | null;
  body: string;
  is_deleted: boolean;
  helpful_count: number;
  viewer_has_endorsed?: boolean;
  created_at: string;
  updated_at: string;
  author?: Pick<
    PublicProfile,
    "id" | "display_name" | "avatar_url" | "affiliation_role" | "aura_score"
  >;
}

export interface GuidelineChangelogEntry {
  updated_at: string;
  summary: string;
  study_id: string | null;
}

export interface Guideline {
  id: string;
  slug: string;
  hub: GuidelineHubType;
  variable_name: string;
  display_order: number;
  evidence_grade: EvidenceGradeType;
  consensus_summary: string;
  practical_prescription: string;
  anchor_study_ids: string[];
  research_anchors: ResearchAnchor[];
  changelog: GuidelineChangelogEntry[];
  updated_at: string;
}

export interface ConsensusDriftAlert {
  id: string;
  guideline_id: string;
  trigger_study_id: string;
  drift_type: DriftType;
  drift_rationale: string;
  supporting_claims: string[];
  proposed_consensus_summary: string | null;
  proposed_practical_prescription: string | null;
  proposed_evidence_grade: EvidenceGradeType | null;
  status: DriftAlertStatusType;
  reviewer_id: string | null;
  reviewer_notes: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface VideoIngestionLedgerItem {
  id: string;
  youtube_video_id: string;
  billing_month: string;
  source: VideoIngestionSourceType;
  status: VideoIngestionStatusType;
  credits_charged: number;
  video_url: string;
  video_title: string | null;
  detail_message: string | null;
  study_id: string | null;
  submitted_by: string | null;
  attempted_at: string;
  updated_at: string;
}

/**
 * Egress-safe projection for AI-assisted creator-video synthesis citations.
 * Extends STUDY_SUMMARY_COLUMNS with `extracted_claims` and `limitations`
 * while strictly excluding `embedding`, `claims_search_text`, and any raw transcript.
 */
export const AI_CITATION_STUDY_COLUMNS = `
  ${STUDY_SUMMARY_COLUMNS},
  extracted_claims,
  limitations
` as const;

export type AiCitationLabel = "S1" | "S2" | "S3" | "S4" | "S5";

export type AiTierName = "groq" | "openrouter" | "gemini";

/**
 * Server-only transcript chunk match returned by `match_video_transcript_chunks`.
 * Never expose `chunk_text` in client payloads, API responses, SSE, or caches.
 */
export interface TranscriptChunkMatch {
  chunk_id: string;
  study_id: string;
  youtube_video_id: string;
  chunk_index: number;
  start_seconds: number;
  end_seconds: number;
  chunk_text: string;
  hybrid_score: number;
}

export interface AiCitationStudy {
  citation_label: AiCitationLabel;
  id: string;
  youtube_video_id: string;
  channel_id?: string | null;
  creator_name: string;
  title: string;
  publication_year: number;
  published_at: string;
  primary_url: string;
  duration_seconds?: number | null;
  primary_hub: GuidelineHubType;
  matched_guideline_slugs: string[];
  summary_takeaway: string;
  extracted_claims: ExtractedClaim[];
  limitations: string[];
  research_anchors: ResearchAnchor[];
  is_trained_population: boolean;
  relevant_timestamps?: number[];
}

export interface AiQuotaStatus {
  allowed: boolean;
  isAdmin: boolean;
  isAnonymous?: boolean;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  resetsAtUtc: string;
}
