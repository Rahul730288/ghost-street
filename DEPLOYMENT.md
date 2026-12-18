# Zero-Budget Deployment Guide (₹0)

Ghost Street is designed to deploy at **₹0** using **GitHub** (source code), **Supabase Free** (Auth, PostgreSQL, Private Storage, Deno Edge Functions), and **Cloudflare Pages Free** (static frontend on `*.pages.dev` free subdomain).

---

## Verified Free-Tier Quotas & Rules (Checked Dec 18, 2026)

| Service | Free Limits | Credit Card Required? | Critical Operational Caveats |
| :--- | :--- | :--- | :--- |
| **Cloudflare Pages Free** | Unlimited static bandwidth/requests; 500 builds/month; 1 concurrent build; 25 MiB max file | **No** | Never activate Workers Paid or custom paid domains. Uses free `*.pages.dev` subdomain. |
| **Supabase Free** | 500 MB DB; 1 GB Storage; 5 GB/mo egress; 50,000 MAUs; 500,000 Edge Function calls/mo; max 2 active projects | **No** | **Auto-pauses after 7 consecutive days of zero DB requests.** No automatic multi-year backup SLA. |

---

## Step-by-Step Deployment Checklist

### 1. Push Code to GitHub
Initialize a GitHub repository and push all source files (verify `.env` and `local-data/` remain ignored in `.gitignore`).

### 2. Provision Supabase Free Project
1. Create a free project at `https://supabase.com/dashboard` (no billing upgrade).
2. Apply SQL migrations in order via Supabase CLI or SQL Editor:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_storage.sql`
   - `supabase/migrations/0003_seed_launch_zones.sql`
3. Deploy Edge Functions (`supabase functions deploy`):
   - `radar-scan`
   - `unlock-capsule`
   - `upload-capsule`
   - `qr-resolve`
   - `admin-moderation`
   - `account-export-delete`
4. Set Edge Function secrets (never prefix with `VITE_`):
   - `WEATHER_PROVIDER=aviationweather`
   - `WEATHER_USER_AGENT=GhostStreet/1.0 (contact: your-email)`
   - `ALLOWED_ORIGIN=https://<your-project>.pages.dev`
5. Configure Supabase Auth URLs:
   - Site URL: `https://<your-project>.pages.dev`
   - Redirect URLs: `https://<your-project>.pages.dev/**`
6. Promote the first Administrator manually in Supabase Dashboard SQL Editor (never hard-code an admin password):
   ```sql
   update public.profiles set role = 'admin' where email_ref = 'your-admin@example.com';
   ```

### 3. Deploy Frontend to Cloudflare Pages Free
1. Connect your GitHub repository in Cloudflare Pages (Free plan).
2. Build command: `npm run build`
3. Build output directory: `dist`
4. Environment variables (Public `VITE_*` ONLY — NEVER add `SUPABASE_SERVICE_ROLE_KEY`!):
   - `VITE_BACKEND_MODE=supabase`
   - `VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>`
   - `VITE_APP_ORIGIN=https://<your-project>.pages.dev`
5. Verify `_headers` and `_redirects` from `public/` are copied into `dist/` so SPA routes and strict CSP/Permissions-Policy headers apply on `*.pages.dev`.

### 4. Post-Deployment Verification
1. Open `https://<your-project>.pages.dev`, verify landing page & Demo Radar load.
2. Register a test user, verify profile creation, and check RLS blocks unapproved capsules.
3. Submit a test capsule, verify audio lands in `capsule-audio-private` (not public), approve as admin, verify radar proximity discovery & server-time unlock.
4. Export a baseline JSON/SQL backup (see `BACKUP_AND_RESTORE.md`).
