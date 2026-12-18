# Database Schema

Migrations live in `supabase/migrations/`:
- `0001_initial_schema.sql` — Tables, foreign keys, check constraints, indexes, privilege-protection triggers.
- `0002_rls_and_storage.sql` — Row Level Security across all 18 tables and private storage bucket policies.
- `0003_seed_launch_zones.sql` — Non-fictional safe launch zone (`Indiranagar`) and isolated Demo zone (`Cubbon Demo`).

## Core Tables

| Table | Purpose | Access Control |
| :--- | :--- | :--- |
| `profiles` | Display name, role (`user`/`moderator`/`admin`), `account_status`, DPDP adult & consent flags | Read own or admin; trigger blocks self-elevation of `role`/`account_status`. |
| `launch_zones` | Approved public exploration zones (`is_demo` flag separates fictional zone) | Public read when `active = true`; admin write. |
| `capsules` | Title, description, category, status, `moderation_status`, `under_urgent_review`, SGI disclosure | Public read ONLY when `status='published'`, `moderation_status='approved'`, `under_urgent_review=false`. |
| `capsule_locations` | Exact `latitude`, `longitude`, `radius_meters`, `timezone`, `safety_status` | **Restricted:** Creator/Admin/Mod only. Public radar runs via `service_role` Edge Function. |
| `capsule_audio` | Storage path in `capsule-audio-private`, duration (`1..60s`), MIME, size (`<=5MB`), SHA-256 | Restricted to creator, moderator/admin, or users with an unlocked discovery row. |
| `capsule_unlock_rules` | `always`, `time_window`, `weather`, `one_year`, `three_year`, `custom_date`, `unlock_at_utc` | Trigger prevents non-admins from altering `unlock_at_utc` or `unlock_type` after creation. |
| `capsule_discoveries` | Preserves `discovered_at` & `unlocked_at` per user (`unique(capsule_id, user_id)`) | Users read own rows; inserts/updates happen only via verified Edge Functions. |
| `capsule_hints` | Community street clues (`pending_moderation` by default) | Public reads `approved` only. |
| `qr_codes` | SHA-256 `token_hash` of opaque `gsqr_v1_...` plaque tokens | Owner/Mod read; resolved server-side without GPS exposure. |
| `reports` | User reports mapped to the 15 prohibited categories | Reporter/Mod read; critical reports set `under_urgent_review=true`. |
| `moderation_reviews` | Moderator capsule decisions + mandatory reason | Moderator/Admin only. |
| `moderation_actions` | Account warnings, suspensions, bans, reinstatements | Admin only. |
| `moderation_appeals` | Creator appeals of rejections/removals | Appellant/Mod read. |
| `user_blocks` | Per-user creator block list | Blocker only. |
| `audit_logs` | Immutable action ledger (`actor_id`, `action`, `entity_type`, `entity_id`) | Moderator/Admin read. |
| `weather_cache` | Server-side 15-minute meteorological observation cache | Service role only. |
| `radar_rate_limits` | Sliding-window scan rate limiter | Service role only. |
| `grievances` | India IT Rules 2021 / DPDP grievance submissions | Submitter/Admin read. |
