import { createPublicClient } from "@/lib/supabase/server";
import {
  CREATOR_SLUG_REGEX,
  CreatorSlugParamSchema,
  YOUTUBE_CHANNEL_ID_REGEX,
  isPlaceholderCreatorName,
  toSafeYouTubeChannelUrl,
} from "@/lib/creators/links";

export const PUBLIC_CREATOR_COLUMNS =
  "youtube_channel_id, creator_slug, display_name, handle, is_active" as const;

export const PUBLIC_CHANNEL_CREATOR_COLUMNS =
  "channel_id, display_name, channel_url, is_active" as const;

const STUDY_CREATOR_FALLBACK_COLUMNS = "creator_name, channel_url" as const;

export interface PublicCreatorProfile {
  /** Authoritative YouTube channel ID (e.g., UCSoSg7Zhjsjl1-Vo7coevDA). */
  channelId: string;
  /** Canonical URL segment: creators.creator_slug when active, otherwise channelId. */
  canonicalSlug: string;
  /** Human-readable creator display name resolved with placeholder fallbacks. */
  displayName: string;
  /** Validated safe external YouTube channel URL, or null if unavailable/unsafe. */
  channelUrl: string | null;
  /** Whether the creator is marked active in public.creators / curated_channels. */
  isActive: boolean;
  /** Resolution source for diagnostics and unit test verification. */
  resolutionSource: "creators" | "curated_channels";
}

export type CreatorSlugMap = Readonly<Record<string, string>>;

interface PublicCreatorRow {
  youtube_channel_id: string;
  creator_slug: string;
  display_name: string;
  handle: string;
  is_active: boolean;
}

interface PublicChannelCreatorRow {
  channel_id: string;
  display_name: string;
  channel_url: string;
  is_active: boolean;
}

interface StudyCreatorFallbackRow {
  creator_name: string | null;
  channel_url: string | null;
}

function hasPublicSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function resolveDisplayName(
  channelId: string,
  creatorName: string | null | undefined,
  curatedChannelName: string | null | undefined,
  studyCreatorName: string | null | undefined
): string {
  if (!isPlaceholderCreatorName(creatorName)) {
    return creatorName!.trim();
  }
  if (!isPlaceholderCreatorName(curatedChannelName)) {
    return curatedChannelName!.trim();
  }
  if (!isPlaceholderCreatorName(studyCreatorName)) {
    return studyCreatorName!.trim();
  }
  if (typeof creatorName === "string" && creatorName.trim().length > 0) {
    return creatorName.trim();
  }
  if (
    typeof curatedChannelName === "string" &&
    curatedChannelName.trim().length > 0
  ) {
    return curatedChannelName.trim();
  }
  return channelId;
}

export async function fetchCreatorSlugMap(): Promise<CreatorSlugMap> {
  if (!hasPublicSupabaseEnv()) {
    return {};
  }

  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("creators")
      .select("youtube_channel_id, creator_slug")
      .eq("is_active", true);

    if (error || !data) {
      if (error) {
        console.error("Error fetching creator slug map:", error.message);
      }
      return {};
    }

    const map: Record<string, string> = {};
    for (const row of data) {
      if (
        typeof row.youtube_channel_id === "string" &&
        typeof row.creator_slug === "string" &&
        YOUTUBE_CHANNEL_ID_REGEX.test(row.youtube_channel_id) &&
        CREATOR_SLUG_REGEX.test(row.creator_slug)
      ) {
        map[row.youtube_channel_id] = row.creator_slug;
      }
    }

    return map;
  } catch (error) {
    console.error(
      "Unexpected error fetching creator slug map:",
      error instanceof Error ? error.message : String(error)
    );
    return {};
  }
}

export async function resolvePublicCreator(
  rawSlug: string
): Promise<PublicCreatorProfile | null> {
  const parsed = CreatorSlugParamSchema.safeParse(rawSlug);
  if (!parsed.success || !hasPublicSupabaseEnv()) {
    return null;
  }

  const slug = parsed.data;
  const supabase = createPublicClient();

  let creatorRow: PublicCreatorRow | null = null;
  let curatedChannelRow: PublicChannelCreatorRow | null = null;

  if (YOUTUBE_CHANNEL_ID_REGEX.test(slug)) {
    const [creatorResult, curatedResult] = await Promise.all([
      supabase
        .from("creators")
        .select(PUBLIC_CREATOR_COLUMNS)
        .eq("youtube_channel_id", slug)
        .maybeSingle(),
      supabase
        .from("curated_channels")
        .select(PUBLIC_CHANNEL_CREATOR_COLUMNS)
        .eq("channel_id", slug)
        .maybeSingle(),
    ]);

    if (creatorResult.error) {
      console.error(
        "Error resolving creator by channel ID:",
        creatorResult.error.message
      );
    } else {
      creatorRow = (creatorResult.data as PublicCreatorRow | null) ?? null;
    }

    if (curatedResult.error) {
      console.error(
        "Error resolving curated channel by ID:",
        curatedResult.error.message
      );
    } else {
      curatedChannelRow =
        (curatedResult.data as PublicChannelCreatorRow | null) ?? null;
    }

    if (!creatorRow && !curatedChannelRow) {
      return null;
    }
  } else {
    const creatorResult = await supabase
      .from("creators")
      .select(PUBLIC_CREATOR_COLUMNS)
      .eq("creator_slug", slug)
      .maybeSingle();

    if (creatorResult.error) {
      console.error(
        "Error resolving creator by slug:",
        creatorResult.error.message
      );
      return null;
    }

    creatorRow = (creatorResult.data as PublicCreatorRow | null) ?? null;
    if (!creatorRow) {
      return null;
    }

    const curatedResult = await supabase
      .from("curated_channels")
      .select(PUBLIC_CHANNEL_CREATOR_COLUMNS)
      .eq("channel_id", creatorRow.youtube_channel_id)
      .maybeSingle();

    if (curatedResult.error) {
      console.error(
        "Error fetching curated channel for creator:",
        curatedResult.error.message
      );
    } else {
      curatedChannelRow =
        (curatedResult.data as PublicChannelCreatorRow | null) ?? null;
    }
  }

  const channelId =
    creatorRow?.youtube_channel_id ?? curatedChannelRow!.channel_id;
  const curatedChannelUrl = toSafeYouTubeChannelUrl(
    curatedChannelRow?.channel_url
  );
  const needsDisplayNameFallback =
    isPlaceholderCreatorName(creatorRow?.display_name) &&
    isPlaceholderCreatorName(curatedChannelRow?.display_name);
  const needsChannelUrlFallback = curatedChannelUrl === null;

  let studyRow: StudyCreatorFallbackRow | null = null;
  if (needsDisplayNameFallback || needsChannelUrlFallback) {
    const { data, error } = await supabase
      .from("studies")
      .select(STUDY_CREATOR_FALLBACK_COLUMNS)
      .eq("publication_status", "published")
      .eq("channel_id", channelId)
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error(
        "Error fetching study creator fallback:",
        error.message
      );
    } else {
      studyRow = (data as StudyCreatorFallbackRow | null) ?? null;
    }
  }

  const canonicalSlug =
    creatorRow && CREATOR_SLUG_REGEX.test(creatorRow.creator_slug)
      ? creatorRow.creator_slug
      : channelId;

  const displayName = resolveDisplayName(
    channelId,
    creatorRow?.display_name,
    curatedChannelRow?.display_name,
    studyRow?.creator_name
  );

  const channelUrl =
    curatedChannelUrl ?? toSafeYouTubeChannelUrl(studyRow?.channel_url) ?? null;

  return {
    channelId,
    canonicalSlug,
    displayName,
    channelUrl,
    isActive: creatorRow
      ? Boolean(creatorRow.is_active)
      : Boolean(curatedChannelRow?.is_active),
    resolutionSource: creatorRow ? "creators" : "curated_channels",
  };
}
