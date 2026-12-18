-- 0016_update_curated_channels.sql
-- Upsert curated YouTube channels with updated display names and active flags.

INSERT INTO public.curated_channels (
  channel_id,
  display_name,
  is_active
)
VALUES
  ('UCSoSg7Zhjsjl1-Vo7coevDA', 'Hypertrophy Academy (Dxklan)', true),
  ('UCZMLNVZW6RVGzyYOfos4TYg', 'Keenan Malloy', false),
  ('UCPGKTqWgO_XtDOL1ECRRmKg', 'Elijah Mundy', false),
  ('UCnZH_HMJwxseGWN1qyG4Y1g', 'TNF', false),
  ('UC2vtoPWPQ9monjgRl_yZR5w', 'Pending Resolve 5', false),
  ('UCGlWEW-B0qyCGaq0FUgWLEw', 'Pending Resolve 6', false)
ON CONFLICT (channel_id) DO UPDATE SET
  display_name = excluded.display_name,
  is_active = excluded.is_active,
  updated_at = now();
