-- 0013_grant_guidelines_insert_authenticated.sql
-- Grant INSERT privilege on public.guidelines to authenticated callers.
-- Row-Level Security policy `guidelines_insert_admin` (`WITH CHECK (public.is_admin())`)
-- in 0003_rls_policies_and_triggers.sql enforces that only admins can insert rows.

GRANT INSERT ON TABLE public.guidelines TO authenticated;
