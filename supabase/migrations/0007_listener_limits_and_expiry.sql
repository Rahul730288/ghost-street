-- ============================================================================
-- GHOST STREET / VANRAH — 0007 LISTENER CAPS, ACTIVE LIFESPAN & AUTO-PURGE
-- ============================================================================

alter table public.capsule_unlock_rules
  add column if not exists max_listeners integer check (max_listeners is null or max_listeners between 1 and 10000),
  add column if not exists listener_count integer not null default 0 check (listener_count >= 0),
  add column if not exists active_duration_hours integer check (active_duration_hours is null or active_duration_hours between 1 and 43800),
  add column if not exists expires_at_utc timestamptz,
  add column if not exists auto_delete_after_expiry boolean not null default true,
  add column if not exists last_unlocked_at timestamptz;

create index if not exists idx_unlock_rules_expires_at
  on public.capsule_unlock_rules(expires_at_utc)
  where expires_at_utc is not null;

-- Allow creators to call Edge Functions / cleanup cleanly without orphaned audio files.
-- Existing RLS policies remain strict: anonymous users cannot read exact coordinates or private audio.
