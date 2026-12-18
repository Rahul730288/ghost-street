# Security Architecture & Threat Mitigations

1. **Exact Coordinate Protection & Anti-Triangulation**
   - `capsule_locations` has no public `SELECT` RLS policy.
   - `/api/radar/scan` and `radar-scan` Edge Function quantize bearing into 8 coarse 45° sectors (`N, NE, E...`) and quantize distance into coarse bands (`5m` to `50m` steps), and enforce sliding-window rate limits (`24` scans/minute) to prevent triangulation.
   - QR plaques encode random SHA-256-hashed `gsqr_v1_...` tokens; raw `lat,lon` or `geo:` QR payloads are rejected.

2. **Server-Side Unlock Integrity**
   - Browser clocks are never trusted. `evaluateUnlockRule()` runs strictly against server UTC (`new Date()`) and explicit IANA timezones (`Asia/Kolkata`, etc.).
   - Database trigger `trg_protect_unlock_rule` blocks creators from mutating `unlock_at_utc` or `unlock_type` after creation.

3. **Upload & Storage Isolation**
   - Audio is limited to `5 MB` and `60 seconds`.
   - `validateAudioUpload()` verifies both MIME type and binary magic bytes (`OggS`, `RIFF....WAVE`, `ID3`/MPEG sync, `ftyp` MP4, EBML WebM) to block spoofed HTML/script uploads.
   - Storage bucket `capsule-audio-private` is strictly private (`public = false`). Playback streams through authenticated endpoints or short-lived (`120s`) signed URLs issued only after moderation and unlock verification.

4. **Privilege Escalation Prevention**
   - Public registration always sets `role = 'user'`.
   - Trigger `trg_protect_profile_columns` prevents users from editing their own `role` or `account_status` via Supabase PostgREST.
   - Trigger `trg_enforce_capsule_moderation_gate` rejects attempts to insert or update a capsule directly to `approved` or `published` without moderator/admin privileges.
   - Zero hard-coded admin passwords exist in the repository; the first admin uses an ephemeral/environment `GHOST_ADMIN_BOOTSTRAP_TOKEN` or manual Supabase promotion.
