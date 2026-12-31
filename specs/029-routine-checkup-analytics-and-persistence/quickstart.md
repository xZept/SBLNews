# Quickstart: Routine Checkup v2 Analytics, Hybrid v2, Exports & Persistence

**Feature**: `029-routine-checkup-analytics-and-persistence`

## Local Verification Steps

1. **Typecheck**:
   ```powershell
   cd web
   npx tsc --noEmit
   ```
2. **Run Routine Checkup v2 Unit & Component Tests**:
   ```powershell
   cd web
   npx vitest run tests/routine-checkup.test.ts tests/routine-analytics.test.ts tests/routine-persistence.test.ts tests/routine-preparser.test.ts
   ```
3. **Database Migration Inspection** (pushed to live Supabase in M6):
   - Review `supabase/migrations/20261231010000_user_routines_and_audits.sql`:
     - Verify `public.user_routines` allows `source_mode = 'quick-form'` with `parsed_draft IS NULL` and `raw_text = ''`.
     - Verify `enforce_user_routines_limit` uses `pg_advisory_xact_lock(hashtext('user_routines_' || NEW.user_id::text))` and rejects the 11th row.
     - Verify `public.routine_audits` `INSERT` RLS checks both `(select auth.uid()) = user_id` and `EXISTS (SELECT 1 FROM public.user_routines r WHERE r.id = routine_id AND r.user_id = (select auth.uid()))`.
     - Verify `REVOKE ALL FROM PUBLIC, anon, authenticated` on both tables with zero `anon` policies.
