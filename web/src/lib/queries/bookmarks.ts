import { createClient } from "@/lib/supabase/server";
import {
  PROFILE_BOOKMARK_STUDY_COLUMNS,
  type CursorPage,
  type ProfileBookmarkStudyItem,
  type ProfileVideoCardSummary,
} from "@/lib/queries/projections";
import { PROFILE_PAGE_SIZE } from "@/lib/validations/profile";
import type { BookmarksCursor } from "@/lib/validations/bookmarks";

function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function unwrapJoinedStudy(
  study: ProfileVideoCardSummary | ProfileVideoCardSummary[] | null
): ProfileVideoCardSummary | null {
  if (!study) return null;
  if (Array.isArray(study)) return study[0] ?? null;
  return study;
}

/**
 * Fetches keyset-paginated personal video bookmarks for the authenticated user,
 * strictly projecting PROFILE_BOOKMARK_STUDY_COLUMNS (zero embeddings/transcripts).
 */
export async function getMyBookmarkedStudies(
  userId: string,
  cursor?: BookmarksCursor | null,
  pageSize: number = PROFILE_PAGE_SIZE
): Promise<CursorPage<ProfileBookmarkStudyItem, BookmarksCursor>> {
  if (!hasSupabaseEnv()) {
    return { items: [], nextCursor: null, hasMore: false };
  }

  const supabase = await createClient();
  let query = supabase
    .from("user_bookmarks")
    .select(PROFILE_BOOKMARK_STUDY_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("study_id", { ascending: false })
    .limit(pageSize + 1);

  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.cursorBookmarkedAt},and(created_at.eq.${cursor.cursorBookmarkedAt},study_id.lt.${cursor.cursorStudyId})`
    );
  }

  const { data, error } = await query;

  if (error || !data) {
    if (error) {
      console.error("Failed to fetch bookmarked studies:", error.message);
    }
    return { items: [], nextCursor: null, hasMore: false };
  }

  type RawBookmarkRow = {
    study_id: string;
    created_at: string;
    study: ProfileVideoCardSummary | ProfileVideoCardSummary[] | null;
  };

  const rows = data as unknown as RawBookmarkRow[];
  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;

  const items: ProfileBookmarkStudyItem[] = [];
  for (const row of pageRows) {
    const study = unwrapJoinedStudy(row.study);
    if (!study) continue;
    items.push({
      study_id: row.study_id,
      bookmarked_at: row.created_at,
      study,
    });
  }

  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor: BookmarksCursor | null =
    hasMore && lastRow
      ? {
          cursorBookmarkedAt: lastRow.created_at,
          cursorStudyId: lastRow.study_id,
        }
      : null;

  return { items, nextCursor, hasMore };
}
