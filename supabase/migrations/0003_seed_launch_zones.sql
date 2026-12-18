-- ============================================================================
-- GHOST STREET — 0003 CURATED LAUNCH ZONES (NON-FICTIONAL PUBLIC ZONES ONLY)
-- Fictional demo audio signals remain strictly isolated in Demo Mode.
-- ============================================================================

insert into public.launch_zones (slug, name, city, country, center_lat, center_lon, radius_meters, is_demo, active, safety_notes)
values
  (
    'bengaluru-indiranagar-heritage',
    'Indiranagar 12th Main Pedestrian Quarter',
    'Bengaluru',
    'IN',
    12.9716,
    77.6412,
    1800,
    false,
    true,
    'Public sidewalks, parks, and well-lit avenues only. Never enter gated residential properties.'
  ),
  (
    'bengaluru-cubbon-demo-zone',
    'Cubbon Park & Church Street (Demo Signal Zone)',
    'Bengaluru',
    'IN',
    12.9763,
    77.5929,
    2000,
    true,
    true,
    'Demo Mode simulation zone containing clearly labelled fictional echoes for testing without GPS.'
  )
on conflict (slug) do nothing;
