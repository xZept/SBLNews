-- 0014_grant_guidelines_delete_authenticated.sql
-- Grant DELETE privilege on public.guidelines to authenticated callers.
-- Row-Level Security policy `guidelines_delete_admin` (`USING (public.is_admin())`)
-- in 0003_rls_policies_and_triggers.sql enforces that only admins can delete rows.
-- Foreign key `consensus_drift_alerts.guideline_id` cascades deletes automatically.

GRANT DELETE ON TABLE public.guidelines TO authenticated;
