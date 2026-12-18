-- ============================================================================
-- GHOST STREET / VANRAH — 0005 ROLE GRANTS FOR POSTGREST & EDGE FUNCTIONS
-- Ensures anon, authenticated, and service_role hold PostgreSQL privileges
-- while Row Level Security (0002_rls_and_storage.sql) enforces per-row privacy.
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Service role (Edge Functions) gets full access across all tables, sequences, and functions
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Public / anonymous read privileges (filtered strictly by RLS policies)
grant select on public.launch_zones, public.capsules, public.capsule_unlock_rules, public.capsule_hints to anon;
grant insert on public.grievances to anon;

-- Authenticated user privileges (filtered strictly by RLS policies & triggers)
grant select, insert, update, delete on
  public.profiles,
  public.capsules,
  public.capsule_locations,
  public.capsule_audio,
  public.capsule_unlock_rules,
  public.capsule_discoveries,
  public.capsule_hints,
  public.qr_codes,
  public.reports,
  public.moderation_appeals,
  public.user_blocks,
  public.grievances
to authenticated;

grant select on public.launch_zones, public.moderation_reviews, public.moderation_actions, public.audit_logs to authenticated;

-- Ensure future tables/sequences created by migrations inherit service_role privileges
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
