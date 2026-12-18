# Backup & Restore Guide

Because free hosting tiers (Supabase Free, Cloudflare Pages Free) do not provide automated multi-year point-in-time recovery guarantees—and Supabase Free pauses after 7 days of inactivity—Ghost Street treats data portability as a core requirement.

## 1. User Self-Service Backups
- **Created Audio:** Every creator can download their original recording immediately after creation or anytime from `/my-capsules`.
- **DPDP Data Export:** Any logged-in user can export their profile, capsule records, discoveries, hints, and grievances as JSON from `/settings/privacy`.

## 2. Administrator Database & Media Backup (Local Mode)
In local mode, all state lives in `./local-data/`:
- `./local-data/db.json` — relational dataset
- `./local-data/storage/` — private audio binaries (`pending/` and `approved/`)

Admin UI (`/admin`) includes **Export Full Database Backup (JSON)** (`GET /api/admin/export-db`). Back up `./local-data/` by archiving the directory cleanly while the server is stopped.

## 3. Supabase Free Backup Procedure
With Supabase CLI (`npx supabase`):
```bash
# Export schema + data using pg_dump (read-only connection string from Supabase Dashboard)
pg_dump "$SUPABASE_DB_URL" --format=custom --file="ghost-street-backup-$(date +%F).dump"

# Restore into a fresh PostgreSQL / Supabase database
pg_restore --dbname="$NEW_SUPABASE_DB_URL" --no-owner --no-privileges ghost-street-backup.dump
```
For audio files in the private `capsule-audio-private` bucket, mirror objects using the Supabase Storage API or `rclone`/CLI admin script to an encrypted local drive before any project migration.
