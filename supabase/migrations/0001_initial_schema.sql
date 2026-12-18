-- ============================================================================
-- GHOST STREET — 0001 INITIAL RELATIONAL SCHEMA
-- PostgreSQL / Supabase Migration
-- Security-first schema: private exact coordinates, immutable unlock timestamps,
-- strict moderation gating, and audit trails.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 60),
  email_ref text,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended', 'banned', 'deleted')),
  adult_confirmed boolean not null default false,
  audio_consent_default boolean not null default false,
  location_consent_granted boolean not null default false,
  weather_lookup_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_status on public.profiles(account_status);

-- 2. CURATED LAUNCH ZONES
create table if not exists public.launch_zones (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  city text not null,
  country text not null default 'IN',
  center_lat double precision not null check (center_lat between -90 and 90),
  center_lon double precision not null check (center_lon between -180 and 180),
  radius_meters integer not null default 2000 check (radius_meters between 100 and 15000),
  is_demo boolean not null default false,
  active boolean not null default true,
  safety_notes text not null default 'Public pedestrian streets and parks only.',
  created_at timestamptz not null default now()
);

-- 3. CAPSULES
create table if not exists public.capsules (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  launch_zone_id uuid references public.launch_zones(id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 120),
  description text not null check (char_length(trim(description)) between 5 and 600),
  category text not null check (
    category in (
      'memories',
      'mystery',
      'fiction',
      'humour',
      'nostalgia',
      'history',
      'secret_letters',
      'future_messages'
    )
  ),
  status text not null default 'draft' check (
    status in ('draft', 'submitted', 'published', 'unpublished', 'archived')
  ),
  moderation_status text not null default 'private_draft' check (
    moderation_status in (
      'private_draft',
      'pending_moderation',
      'approved',
      'rejected',
      'changes_requested',
      'removed'
    )
  ),
  under_urgent_review boolean not null default false,
  is_demo boolean not null default false,
  is_synthetic_audio boolean not null default false,
  synthetic_disclosure text,
  rights_consent_confirmed boolean not null default false,
  public_location_confirmed boolean not null default false,
  creator_seal_note text check (creator_seal_note is null or char_length(creator_seal_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists idx_capsules_creator on public.capsules(creator_id);
create index if not exists idx_capsules_public_visibility on public.capsules(status, moderation_status, under_urgent_review);
create index if not exists idx_capsules_category on public.capsules(category);

-- 4. CAPSULE LOCATIONS (RESTRICTED — NEVER EXPOSED DIRECTLY TO PUBLIC)
create table if not exists public.capsule_locations (
  capsule_id uuid primary key references public.capsules(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_meters integer not null default 25 check (radius_meters between 15 and 100),
  timezone text not null default 'Asia/Kolkata',
  location_label_coarse text not null default 'Public street zone',
  safety_status text not null default 'pending_safety_check' check (
    safety_status in ('pending_safety_check', 'verified_safe_public', 'restricted_rejected')
  ),
  created_at timestamptz not null default now()
);

-- 5. CAPSULE AUDIO (PRIVATE STORAGE REFERENCE)
create table if not exists public.capsule_audio (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null unique references public.capsules(id) on delete cascade,
  storage_bucket text not null default 'capsule-audio-private',
  storage_path text not null unique,
  duration_seconds integer not null check (duration_seconds between 1 and 60),
  mime_type text not null,
  file_size_bytes integer not null check (file_size_bytes between 1 and 5242880),
  checksum_sha256 text not null,
  metadata_stripped boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. CAPSULE UNLOCK RULES
create table if not exists public.capsule_unlock_rules (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null unique references public.capsules(id) on delete cascade,
  unlock_type text not null check (
    unlock_type in ('always', 'time_window', 'weather', 'one_year', 'three_year', 'custom_date')
  ),
  start_time text default '01:00',
  end_time text default '03:00',
  timezone text not null default 'Asia/Kolkata',
  weather_condition text check (weather_condition in ('rain', 'fog') or weather_condition is null),
  unlock_at_utc timestamptz,
  unlock_timezone text default 'Asia/Kolkata',
  require_revisit_after_unlock boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chk_weather_rule_condition check (
    (unlock_type <> 'weather') or (weather_condition in ('rain', 'fog'))
  ),
  constraint chk_future_date_present check (
    (unlock_type not in ('one_year', 'three_year', 'custom_date')) or (unlock_at_utc is not null)
  )
);

-- 7. CAPSULE DISCOVERIES
create table if not exists public.capsule_discoveries (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  discovered_at timestamptz not null default now(),
  unlocked_at timestamptz,
  discovery_method text not null default 'radar_proximity' check (
    discovery_method in ('radar_proximity', 'qr_token', 'demo_simulation')
  ),
  unique (capsule_id, user_id)
);

create index if not exists idx_discoveries_user on public.capsule_discoveries(user_id, discovered_at desc);

-- 8. COMMUNITY HINTS
create table if not exists public.capsule_hints (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  hint_text text not null check (char_length(trim(hint_text)) between 4 and 180),
  moderation_status text not null default 'pending_moderation' check (
    moderation_status in ('pending_moderation', 'approved', 'rejected', 'removed')
  ),
  created_at timestamptz not null default now()
);

create index if not exists idx_hints_capsule_status on public.capsule_hints(capsule_id, moderation_status);

-- 9. QR CODES (HASHED OPAQUE TOKENS ONLY — NEVER ENCODE COORDINATES)
create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  token_hash text not null unique,
  public_label text not null check (char_length(trim(public_label)) between 2 and 120),
  authority_permission_confirmed boolean not null default false,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 10. REPORTS & MODERATION WORKFLOW
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  capsule_id uuid references public.capsules(id) on delete cascade,
  hint_id uuid references public.capsule_hints(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete cascade,
  category_code text not null,
  reason text not null,
  description text not null check (char_length(trim(description)) between 5 and 1000),
  status text not null default 'open' check (
    status in ('open', 'urgent_quarantine', 'resolved_removed', 'resolved_dismissed', 'escalated')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.moderation_reviews (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  moderator_id uuid not null references public.profiles(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected', 'changes_requested', 'removed')),
  reason text not null,
  transcript_aid_used boolean not null default false,
  reviewed_at timestamptz not null default now()
);

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('warn', 'suspend', 'ban', 'reinstate')),
  reason text not null,
  administrator_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid references public.capsules(id) on delete cascade,
  appellant_id uuid not null references public.profiles(id) on delete cascade,
  appeal_reason text not null check (char_length(trim(appeal_reason)) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending', 'upheld', 'overturned')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_user_id)
);

-- 11. AUDIT LOGS
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_created on public.audit_logs(created_at desc);

-- 12. WEATHER CACHE & RADAR RATE LIMITS (SERVER-SIDE ONLY)
create table if not exists public.weather_cache (
  cache_key text primary key,
  provider_name text not null,
  source_kind text not null check (source_kind in ('observation', 'forecast', 'unavailable')),
  payload jsonb not null,
  observed_at_utc timestamptz,
  fetched_at_utc timestamptz not null default now(),
  expires_at_utc timestamptz not null
);

create table if not exists public.radar_rate_limits (
  subject_key text primary key,
  window_start timestamptz not null default now(),
  request_count integer not null default 1
);

-- 13. GRIEVANCES (INDIA IT RULES 2021 & DPDP ACT 2023)
create table if not exists public.grievances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  contact_email text not null,
  subject text not null check (char_length(trim(subject)) between 4 and 160),
  category text not null,
  message text not null check (char_length(trim(message)) between 10 and 2000),
  status text not null default 'received' check (status in ('received', 'acknowledged', 'resolved')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- SECURITY TRIGGERS (PREVENT PRIVILEGE ESCALATION & TIMESTAMP TAMPERING)
-- ============================================================================

create or replace function public.is_admin_or_moderator(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid
      and role in ('admin', 'moderator')
      and account_status = 'active'
  );
$$;

create or replace function public.is_admin(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid
      and role = 'admin'
      and account_status = 'active'
  );
$$;

-- Trigger: block ordinary users from elevating role/account_status
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin(auth.uid()) then
    if new.role <> old.role or new.account_status <> old.account_status then
      raise exception 'Forbidden: only administrators may modify role or account_status';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_columns on public.profiles;
create trigger trg_protect_profile_columns
before update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- Trigger: force moderation workflow on capsule inserts/updates by ordinary users
create or replace function public.enforce_capsule_moderation_gate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  creator_status text;
begin
  select account_status into creator_status from public.profiles where id = new.creator_id;
  if creator_status is null or creator_status <> 'active' then
    raise exception 'Account is not active and cannot submit or modify capsules';
  end if;

  if auth.role() <> 'service_role' and not public.is_admin_or_moderator(auth.uid()) then
    if tg_op = 'INSERT' then
      if new.moderation_status not in ('private_draft', 'pending_moderation') then
        new.moderation_status := 'pending_moderation';
      end if;
      if new.status not in ('draft', 'submitted') then
        new.status := 'submitted';
      end if;
      new.published_at := null;
    elsif tg_op = 'UPDATE' then
      if new.moderation_status = 'approved' and old.moderation_status <> 'approved' then
        raise exception 'Forbidden: moderation approval requires an authorized moderator';
      end if;
      if new.status = 'published' and old.moderation_status <> 'approved' then
        raise exception 'Forbidden: capsule cannot be published prior to moderation approval';
      end if;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_capsule_moderation_gate on public.capsules;
create trigger trg_enforce_capsule_moderation_gate
before insert or update on public.capsules
for each row execute function public.enforce_capsule_moderation_gate();

-- Trigger: prevent creators from altering sealed unlock_at_utc timestamps after creation
create or replace function public.protect_unlock_rule_immutability()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin(auth.uid()) then
    if old.unlock_at_utc is distinct from new.unlock_at_utc or old.unlock_type is distinct from new.unlock_type then
      raise exception 'Forbidden: unlock rules and server timestamps cannot be modified after creation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_unlock_rule on public.capsule_unlock_rules;
create trigger trg_protect_unlock_rule
before update on public.capsule_unlock_rules
for each row execute function public.protect_unlock_rule_immutability();

-- Auto-create profile when a new Supabase auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email_ref, role, account_status, adult_confirmed)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'Street Explorer'),
    new.email,
    'user',
    'active',
    coalesce((new.raw_user_meta_data->>'adult_confirmed')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();
