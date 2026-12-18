-- ============================================================================
-- GHOST STREET — 0004 DEMO SIGNAL ZONE CAPSULES (CLEARLY LABELLED FICTIONAL)
-- Allows first-time visitors to experience 3D Demo Mode Radar & unlock seals
-- on live Supabase Cloud without needing real-world GPS nearby.
-- ============================================================================

-- 1. Create a locked non-login system curator user for fictional demo capsules
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-000000000010',
  'authenticated',
  'authenticated',
  'demo-curator@system.ghoststreet.invalid',
  '',
  '{"provider":"system","providers":["system"]}',
  '{"display_name":"Archivist (Demo Signal Curator)","adult_confirmed":true}',
  now(),
  now()
)
on conflict (id) do nothing;

insert into public.profiles (id, display_name, email_ref, role, account_status, adult_confirmed)
values (
  '00000000-0000-4000-8000-000000000010',
  'Archivist (Demo Signal Curator)',
  null,
  'user',
  'active',
  true
)
on conflict (id) do nothing;

-- 2. Seed 8 clearly labelled Demo Mode capsules around Cubbon Park Demo Zone (12.9763, 77.5929)
insert into public.capsules (
  id, creator_id, launch_zone_id, title, description, category,
  status, moderation_status, under_urgent_review, is_demo,
  rights_consent_confirmed, public_location_confirmed, creator_seal_note, published_at
)
select
  d.id::uuid,
  '00000000-0000-4000-8000-000000000010'::uuid,
  (select id from public.launch_zones where slug = 'bengaluru-cubbon-demo-zone' limit 1),
  d.title,
  d.description,
  d.category,
  'published',
  'approved',
  false,
  true,
  true,
  true,
  d.seal_note,
  now()
from (
  values
    ('11111111-1111-4111-8111-111111111101', 'The Raincoat Under the Banyan Tree [Demo]', 'Fictional demo echo: Two friends shelter from an October downpour near the old library steps.', 'nostalgia', 'Listen closely near the stone bench.'),
    ('11111111-1111-4111-8111-111111111102', 'Monsoon Kettle at Mile Marker Four [Demo]', 'Fictional demo echo: A weather-locked note recorded during an evening drizzle. Opens only when rain is verified.', 'memories', 'Wait for the sky to darken.'),
    ('11111111-1111-4111-8111-111111111103', 'Last Tram Before the Curfew Bell [Demo]', 'Fictional demo echo: A midnight confession unlocked only between 01:00 AM and 03:00 AM IST.', 'mystery', 'Discover in daylight; listen at night.'),
    ('11111111-1111-4111-8111-111111111104', 'Signalman''s Lantern in January Mist [Demo]', 'Fictional demo echo: A short folklore story sealed behind morning fog observations.', 'fiction', 'Opens when mist reduces street visibility.'),
    ('11111111-1111-4111-8111-111111111105', 'Letter to Myself Next Winter [Demo]', 'Fictional demo echo: Sealed for exactly one calendar year.', 'future_messages', 'Bookmark the server countdown.'),
    ('11111111-1111-4111-8111-111111111106', 'Three Monsoons From Tonight [Demo]', 'Fictional demo echo: Sealed for three full years on the server clock.', 'secret_letters', 'For whoever remembers this corner in three years.'),
    ('11111111-1111-4111-8111-111111111107', 'Fourteen-Day Midnight Postcard [Demo]', 'Fictional demo echo: Sealed until a custom future timestamp.', 'history', 'Patience keeps the street alive.'),
    ('11111111-1111-4111-8111-111111111108', 'The Philosopher Auto Driver on MG Road [Demo]', 'Fictional demo echo: A light-hearted street comedy recording that opens immediately within 25 metres.', 'humour', 'No meter required.')
) as d(id, title, description, category, seal_note)
on conflict (id) do nothing;

insert into public.capsule_locations (capsule_id, latitude, longitude, radius_meters, timezone, location_label_coarse, safety_status)
values
  ('11111111-1111-4111-8111-111111111101', 12.97641, 77.59294, 25, 'Asia/Kolkata', 'Demo Origin · ~13m NE', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111102', 12.97675, 77.59342, 25, 'Asia/Kolkata', 'Demo Sector · ~75m NE', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111103', 12.97520, 77.59190, 25, 'Asia/Kolkata', 'Demo Sector · ~160m SW', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111104', 12.97760, 77.59210, 25, 'Asia/Kolkata', 'Demo Sector · ~170m NNW', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111105', 12.97625, 77.59410, 25, 'Asia/Kolkata', 'Demo Sector · ~130m E', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111106', 12.97490, 77.59480, 25, 'Asia/Kolkata', 'Demo Sector · ~260m SE', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111107', 12.97810, 77.59440, 25, 'Asia/Kolkata', 'Demo Sector · ~255m NE', 'verified_safe_public'),
  ('11111111-1111-4111-8111-111111111108', 12.97655, 77.59245, 25, 'Asia/Kolkata', 'Demo Sector · ~55m WNW', 'verified_safe_public')
on conflict (capsule_id) do nothing;

insert into public.capsule_unlock_rules (capsule_id, unlock_type, start_time, end_time, timezone, weather_condition, unlock_at_utc, unlock_timezone)
values
  ('11111111-1111-4111-8111-111111111101', 'always', null, null, 'Asia/Kolkata', null, null, 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111102', 'weather', null, null, 'Asia/Kolkata', 'rain', null, 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111103', 'time_window', '01:00', '03:00', 'Asia/Kolkata', null, null, 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111104', 'weather', null, null, 'Asia/Kolkata', 'fog', null, 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111105', 'one_year', null, null, 'Asia/Kolkata', null, now() + interval '1 year', 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111106', 'three_year', null, null, 'Asia/Kolkata', null, now() + interval '3 years', 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111107', 'custom_date', null, null, 'Asia/Kolkata', null, now() + interval '14 days', 'Asia/Kolkata'),
  ('11111111-1111-4111-8111-111111111108', 'always', null, null, 'Asia/Kolkata', null, null, 'Asia/Kolkata')
on conflict (capsule_id) do nothing;

insert into public.capsule_hints (capsule_id, creator_id, hint_text, moderation_status)
values
  ('11111111-1111-4111-8111-111111111101', '00000000-0000-4000-8000-000000000010', 'The old stone bench remembers October''s first shower.', 'approved'),
  ('11111111-1111-4111-8111-111111111102', '00000000-0000-4000-8000-000000000010', 'Someone left a memory near the tea stall canopy.', 'approved'),
  ('11111111-1111-4111-8111-111111111103', '00000000-0000-4000-8000-000000000010', 'Listen where the avenue bends toward the iron gate.', 'approved')
on conflict do nothing;

-- Demo QR plaque token: gsqr_v1_demo_banyan_bench_token_001
insert into public.qr_codes (capsule_id, token_hash, public_label, authority_permission_confirmed, status, created_by)
values (
  '11111111-1111-4111-8111-111111111101',
  encode(digest('gsqr_v1_demo_banyan_bench_token_001', 'sha256'), 'hex'),
  'Demo Plaque #01 — Banyan Steps (Demo Only)',
  true,
  'active',
  '00000000-0000-4000-8000-000000000010'
)
on conflict (token_hash) do nothing;
