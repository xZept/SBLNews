import { z } from "zod";

export const CREATOR_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const YOUTUBE_CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{22}$/;

const ALLOWED_YOUTUBE_HOSTNAMES = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

export const CreatorSlugParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine(
    (value) =>
      CREATOR_SLUG_REGEX.test(value) || YOUTUBE_CHANNEL_ID_REGEX.test(value),
    {
      message: "Invalid creator slug or YouTube channel ID",
    }
  );

export function isPlaceholderCreatorName(
  name: string | null | undefined
): boolean {
  if (typeof name !== "string") return true;
  const trimmed = name.trim();
  if (trimmed.length === 0) return true;
  return (
    /^Pending Resolve\b/i.test(trimmed) ||
    /^Curated Creator \(UC/i.test(trimmed)
  );
}

export function buildCreatorHref(
  channelId: string | null | undefined,
  creatorSlugByChannelId?: Readonly<Record<string, string>>
): string | null {
  if (typeof channelId !== "string") return null;
  const trimmedChannelId = channelId.trim();
  if (!YOUTUBE_CHANNEL_ID_REGEX.test(trimmedChannelId)) return null;

  const rawSlug = creatorSlugByChannelId?.[trimmedChannelId];
  const trimmedSlug = typeof rawSlug === "string" ? rawSlug.trim() : "";
  if (trimmedSlug.length > 0 && CREATOR_SLUG_REGEX.test(trimmedSlug)) {
    return `/creators/${trimmedSlug}`;
  }

  return `/creators/${trimmedChannelId}`;
}

export function toSafeYouTubeChannelUrl(
  rawUrl: string | null | undefined
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (!ALLOWED_YOUTUBE_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  return parsed.toString();
}
