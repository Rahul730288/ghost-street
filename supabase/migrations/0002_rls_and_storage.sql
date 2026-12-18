-- ============================================================================
-- GHOST STREET — 0002 ROW LEVEL SECURITY & PRIVATE STORAGE POLICIES
-- ============================================================================

-- Enable RLS on EVERY table
alter table public.profiles enable row level security;
alter table public.launch_zones enable row level security;
alter table public.capsules enable row level security;
alter table public.capsule_locations enable row level security;
alter table public.capsule_audio enable row level security;
alter table public.capsule_unlock_rules enable row level security;
alter table public.capsule_discoveries enable row level security;
alter table public.capsule_hints enable row level security;
alter table public.qr_codes enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_reviews enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.moderation_appeals enable row level security;
alter table public.user_blocks enable row level security;
alter table public.audit_logs enable row level security;
alter table public.weather_cache enable row level security;
alter table public.radar_rate_limits enable row level security;
alter table public.grievances enable row level security;

-- PROFILES
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin_or_moderator(auth.uid()));

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- LAUNCH ZONES (public safe zones only, no private capsule coordinates)
create policy "launch_zones_public_read" on public.launch_zones
  for select using (active = true or public.is_admin(auth.uid()));

create policy "launch_zones_admin_write" on public.launch_zones
  for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- CAPSULES (strict moderation visibility + owner access + admin/mod)
create policy "capsules_read_approved_or_own_or_mod" on public.capsules
  for select using (
    (status = 'published' and moderation_status = 'approved' and under_urgent_review = false)
    or auth.uid() = creator_id
    or public.is_admin_or_moderator(auth.uid())
  );

create policy "capsules_insert_own_active" on public.capsules
  for insert with check (
    auth.uid() = creator_id
    and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.account_status = 'active'
    )
  );

create policy "capsules_update_own_or_mod" on public.capsules
  for update using (auth.uid() = creator_id or public.is_admin_or_moderator(auth.uid()))
  with check (auth.uid() = creator_id or public.is_admin_or_moderator(auth.uid()));

create policy "capsules_delete_own_or_admin" on public.capsules
  for delete using (
    (auth.uid() = creator_id and under_urgent_review = false)
    or public.is_admin(auth.uid())
  );

-- CAPSULE LOCATIONS — STRICTLY RESTRICTED (NO PUBLIC READ POLICY!)
-- Public radar scanning runs via Edge Function (service_role) and never returns raw lat/lon.
create policy "capsule_locations_owner_or_mod_only" on public.capsule_locations
  for select using (
    exists (
      select 1 from public.capsules c where c.id = capsule_id and c.creator_id = auth.uid()
    )
    or public.is_admin_or_moderator(auth.uid())
  );

create policy "capsule_locations_insert_own" on public.capsule_locations
  for insert with check (
    exists (
      select 1 from public.capsules c where c.id = capsule_id and c.creator_id = auth.uid()
    )
  );

create policy "capsule_locations_admin_all" on public.capsule_locations
  for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- CAPSULE AUDIO METADATA (only owner, moderator, or user who legitimately discovered + unlocked)
create policy "capsule_audio_restricted_select" on public.capsule_audio
  for select using (
    exists (select 1 from public.capsules c where c.id = capsule_id and c.creator_id = auth.uid())
    or public.is_admin_or_moderator(auth.uid())
    or exists (
      select 1 from public.capsule_discoveries d
      join public.capsules c on c.id = d.capsule_id
      where d.capsule_id = capsule_audio.capsule_id
        and d.user_id = auth.uid()
        and d.unlocked_at is not null
        and c.status = 'published'
        and c.moderation_status = 'approved'
        and c.under_urgent_review = false
    )
  );

-- UNLOCK RULES (visible for approved capsules, own capsules, or mods)
create policy "unlock_rules_read" on public.capsule_unlock_rules
  for select using (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id
        and (
          (c.status = 'published' and c.moderation_status = 'approved' and c.under_urgent_review = false)
          or c.creator_id = auth.uid()
          or public.is_admin_or_moderator(auth.uid())
        )
    )
  );

-- DISCOVERIES (users read only their own; writes happen via service_role Edge Functions)
create policy "discoveries_read_own_or_admin" on public.capsule_discoveries
  for select using (auth.uid() = user_id or public.is_admin(auth.uid()));

-- HINTS
create policy "hints_read_approved_or_own_or_mod" on public.capsule_hints
  for select using (
    moderation_status = 'approved'
    or auth.uid() = creator_id
    or public.is_admin_or_moderator(auth.uid())
  );

create policy "hints_insert_own" on public.capsule_hints
  for insert with check (
    auth.uid() = creator_id
    and moderation_status = 'pending_moderation'
  );

-- QR CODES (only creator, admin/mod can list; resolution happens via Edge Function)
create policy "qr_codes_owner_or_mod" on public.qr_codes
  for select using (
    auth.uid() = created_by
    or public.is_admin_or_moderator(auth.uid())
  );

-- REPORTS
create policy "reports_insert_authenticated" on public.reports
  for insert with check (auth.uid() = reporter_id);

create policy "reports_read_own_or_mod" on public.reports
  for select using (auth.uid() = reporter_id or public.is_admin_or_moderator(auth.uid()));

create policy "reports_mod_update" on public.reports
  for update using (public.is_admin_or_moderator(auth.uid()));

-- MODERATION TABLES & AUDIT LOGS (ADMIN / MODERATOR ONLY)
create policy "mod_reviews_mod_only" on public.moderation_reviews
  for all using (public.is_admin_or_moderator(auth.uid())) with check (public.is_admin_or_moderator(auth.uid()));

create policy "mod_actions_admin_only" on public.moderation_actions
  for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

create policy "appeals_own_or_mod" on public.moderation_appeals
  for select using (auth.uid() = appellant_id or public.is_admin_or_moderator(auth.uid()));

create policy "appeals_insert_own" on public.moderation_appeals
  for insert with check (auth.uid() = appellant_id);

create policy "appeals_mod_update" on public.moderation_appeals
  for update using (public.is_admin_or_moderator(auth.uid()));

create policy "user_blocks_own" on public.user_blocks
  for all using (auth.uid() = blocker_id) with check (auth.uid() = blocker_id);

create policy "audit_logs_admin_read" on public.audit_logs
  for select using (public.is_admin_or_moderator(auth.uid()));

-- GRIEVANCES
create policy "grievances_insert_any" on public.grievances
  for insert with check (user_id is null or user_id = auth.uid());

create policy "grievances_read_own_or_admin" on public.grievances
  for select using (auth.uid() = user_id or public.is_admin(auth.uid()));

-- ============================================================================
-- PRIVATE STORAGE BUCKET FOR AUDIO CAPSULES
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'capsule-audio-private',
  'capsule-audio-private',
  false,
  5242880,
  array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/aac']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/aac'];

-- Storage RLS: Only creator can upload into their own folder `pending/<uid>/...`;
-- Downloads happen via short-lived signed URLs minted by Edge Functions after unlock verification.
create policy "storage_upload_own_pending" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'capsule-audio-private'
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy "storage_read_own_or_mod" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'capsule-audio-private'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or public.is_admin_or_moderator(auth.uid())
    )
  );
