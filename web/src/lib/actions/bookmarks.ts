"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type {
  CursorPage,
  ProfileBookmarkStudyItem,
} from "@/lib/queries/projections";
import { getMyBookmarkedStudies } from "@/lib/queries/bookmarks";
import {
  BookmarksCursorSchema,
  SyncGuestBookmarksSchema,
  ToggleBookmarkSchema,
  type BookmarksCursor,
  type SyncGuestBookmarksInput,
  type ToggleBookmarkInput,
} from "@/lib/validations/bookmarks";

export type BookmarkActionErrorCode =
  | "AUTH_REQUIRED"
  | "VALIDATION_ERROR"
  | "DB_ERROR";

export type ToggleBookmarkResult =
  | { ok: true; bookmarked: boolean; studyId: string }
  | { ok: false; error: BookmarkActionErrorCode; message: string };

export type SyncGuestBookmarksResult =
  | { ok: true; syncedCount: number }
  | { ok: false; error: BookmarkActionErrorCode; message: string };

export type LoadMoreBookmarksResult =
  | {
      ok: true;
      page: CursorPage<ProfileBookmarkStudyItem, BookmarksCursor>;
    }
  | { ok: false; error: BookmarkActionErrorCode; message: string };

export async function toggleBookmarkAction(
  input: ToggleBookmarkInput
): Promise<ToggleBookmarkResult> {
  const parsed = ToggleBookmarkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid video ID.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to sync bookmarks to your account.",
    };
  }

  const { studyId } = parsed.data;

  const { data: existing, error: lookupError } = await supabase
    .from("user_bookmarks")
    .select("study_id")
    .eq("user_id", user.id)
    .eq("study_id", studyId)
    .maybeSingle();

  if (lookupError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to check bookmark state.",
    };
  }

  if (existing) {
    const { error: deleteError } = await supabase
      .from("user_bookmarks")
      .delete()
      .eq("user_id", user.id)
      .eq("study_id", studyId);

    if (deleteError) {
      return {
        ok: false,
        error: "DB_ERROR",
        message: "Failed to remove bookmark.",
      };
    }

    revalidatePath("/profile");
    revalidatePath(`/study/${studyId}`);
    return { ok: true, bookmarked: false, studyId };
  }

  const { error: insertError } = await supabase
    .from("user_bookmarks")
    .insert({ user_id: user.id, study_id: studyId });

  if (insertError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to save bookmark. Only published videos can be saved.",
    };
  }

  revalidatePath("/profile");
  revalidatePath(`/study/${studyId}`);
  return { ok: true, bookmarked: true, studyId };
}

export async function removeBookmarkAction(
  input: ToggleBookmarkInput
): Promise<ToggleBookmarkResult> {
  const parsed = ToggleBookmarkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid video ID.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to manage your saved library.",
    };
  }

  const { studyId } = parsed.data;
  const { error } = await supabase
    .from("user_bookmarks")
    .delete()
    .eq("user_id", user.id)
    .eq("study_id", studyId);

  if (error) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to remove bookmark.",
    };
  }

  revalidatePath("/profile");
  revalidatePath(`/study/${studyId}`);
  return { ok: true, bookmarked: false, studyId };
}

export async function syncGuestBookmarksAction(
  input: SyncGuestBookmarksInput
): Promise<SyncGuestBookmarksResult> {
  const parsed = SyncGuestBookmarksSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid bookmark list.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to sync saved videos.",
    };
  }

  const uniqueIds = Array.from(new Set(parsed.data.studyIds));
  if (uniqueIds.length === 0) {
    return { ok: true, syncedCount: 0 };
  }

  const { data: publishedRows, error: pubError } = await supabase
    .from("studies")
    .select("id")
    .eq("publication_status", "published")
    .in("id", uniqueIds);

  if (pubError || !publishedRows) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to verify saved videos.",
    };
  }

  const validIds = publishedRows.map((row) => row.id as string);
  if (validIds.length === 0) {
    return { ok: true, syncedCount: 0 };
  }

  const { error: upsertError } = await supabase
    .from("user_bookmarks")
    .upsert(
      validIds.map((studyId) => ({ user_id: user.id, study_id: studyId })),
      { onConflict: "user_id,study_id", ignoreDuplicates: true }
    );

  if (upsertError) {
    return {
      ok: false,
      error: "DB_ERROR",
      message: "Failed to sync local bookmarks.",
    };
  }

  revalidatePath("/profile");
  return { ok: true, syncedCount: validIds.length };
}

export async function loadMoreBookmarksAction(
  input: BookmarksCursor
): Promise<LoadMoreBookmarksResult> {
  const parsed = BookmarksCursorSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid pagination cursor.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "AUTH_REQUIRED",
      message: "Sign in to view your saved library.",
    };
  }

  const page = await getMyBookmarkedStudies(user.id, parsed.data);
  return { ok: true, page };
}
