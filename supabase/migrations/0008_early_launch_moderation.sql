-- ============================================================================
-- GHOST STREET / VANRAH — 0008 EARLY-LAUNCH PUBLISHING THRESHOLD & SETTINGS
-- Allows clean adult user drops to publish immediately while under 1,000 users
-- (keeping intake PII/safety filtering, storage caps, and urgent reporting active),
-- and automatically engages strict pre-moderation once users reach the threshold.
-- ============================================================================

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  strict_moderation boolean not null default false,
  auto_strict_user_threshold integer not null default 1000 check (auto_strict_user_threshold >= 1),
  max_active_capsules_per_user integer not null default 5 check (max_active_capsules_per_user between 1 and 100),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (
  id,
  strict_moderation,
  auto_strict_user_threshold,
  max_active_capsules_per_user
)
values (1, false, 1000, 5)
on conflict (id) do nothing;

alter table public.platform_settings enable row level security;

drop policy if exists "platform_settings_read_all" on public.platform_settings;
create policy "platform_settings_read_all" on public.platform_settings
  for select using (true);

drop policy if exists "platform_settings_admin_update" on public.platform_settings;
create policy "platform_settings_admin_update" on public.platform_settings
  for update using (public.is_admin(auth.uid()));
