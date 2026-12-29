# Data Model: Bundle 1 (`020-ux-modes-terminology-and-bookmarks`)

## 1. New Table: `public.user_bookmarks`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Owner (matches `auth.uid()`) |
| `study_id` | `uuid` | `NOT NULL REFERENCES public.studies(id) ON DELETE CASCADE` | Saved published creator video |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Bookmark timestamp |

- **Primary Key**: `(user_id, study_id)`
- **Indexes**:
  - `idx_user_bookmarks_user_created ON public.user_bookmarks (user_id, created_at DESC, study_id DESC)`
  - `idx_user_bookmarks_study_id ON public.user_bookmarks (study_id)`
- **RLS Policies**:
  - `user_bookmarks_select_own`: `FOR SELECT TO authenticated USING ((select auth.uid()) = user_id)`
  - `user_bookmarks_insert_own`: `FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.studies s WHERE s.id = study_id AND s.publication_status = 'published'))`
  - `user_bookmarks_delete_own`: `FOR DELETE TO authenticated USING ((select auth.uid()) = user_id)`
- **Grants**:
  - `REVOKE ALL ON TABLE public.user_bookmarks FROM PUBLIC, anon, authenticated;`
  - `GRANT SELECT, INSERT, DELETE ON TABLE public.user_bookmarks TO authenticated;`
  - `GRANT ALL ON TABLE public.user_bookmarks TO service_role;`

## 2. Additive Column: `public.profiles.display_mode`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `display_mode` | `text` | `NOT NULL DEFAULT 'gym-floor' CHECK (display_mode IN ('gym-floor', 'nerd'))` | Private UX density preference |

- **Grants**:
  - **Omitted** from `GRANT SELECT (...) ON public.profiles TO anon, authenticated` (never exposed on `/profile/[id]`).
  - Added to `GRANT UPDATE (..., display_mode, updated_at) ON public.profiles TO authenticated`.
- **RPC Update**:
  - Recreate `public.get_my_account_profile()` returning `display_mode text` alongside existing fields, restricted to `authenticated, service_role`.

## 3. Egress-Safe Projection (`web/src/lib/queries/projections.ts`)

`PROFILE_BOOKMARK_STUDY_COLUMNS` projects ONLY:
`study_id, created_at, study:studies!user_bookmarks_study_id_fkey (id, youtube_video_id, title, creator_name, publication_year, published_at, primary_hub)` — zero `embedding`, zero `claims_search_text`, zero raw transcripts.
