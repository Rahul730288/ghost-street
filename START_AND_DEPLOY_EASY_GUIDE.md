# Easy Step-by-Step Guide: Accounts, Login & Free Internet Deployment (₹0)

Follow these exact steps to test Ghost Street on your phone and deploy it live on the internet for **₹0** (no credit card required).

---

## Step 1: Test on Your Computer & Phone on Local Wi-Fi Right Now

1. Open PowerShell / Terminal inside `C:\Users\dheer\.gemini\antigravity\scratch\ghost-street`.
2. Start the app:
   ```powershell
   npm run dev
   ```
3. On your computer, open **`http://localhost:5173`**.
4. **To test on your phone browser on the same Wi-Fi:**
   - Run Vite with network access: `npx vite --host` (keep `node server/index.mjs` running in another terminal).
   - Check your computer's local IP (`ipconfig` on Windows, e.g. `192.168.1.25`).
   - Open `http://<YOUR_PC_IP>:5173` in Chrome/Safari on your phone.
   - *(Note: Real browser GPS requires HTTPS on live internet URLs; on local Wi-Fi, turn on **Demo Mode** inside the 3D Radar!)*

---

## Step 2: Create Your 3 Free Accounts (No Credit Card Needed)

You need **3 completely free accounts**:

### Account 1 — GitHub (Stores your source code)
- **Sign up / Login:** https://github.com/signup (or https://github.com/login)
- **What to do:**
  1. Click **New Repository** -> name it `ghost-street` -> click **Create repository**.
  2. Push this project folder to GitHub:
     ```powershell
     git init
     git add .
     git commit -m "Initial Ghost Street 3D release"
     git branch -M main
     git remote add origin https://github.com/<YOUR-USERNAME>/ghost-street.git
     git push -u origin main
     ```

### Account 2 — Supabase Free (Database, User Login, Private Audio Storage, Server Logic)
- **Sign up / Login:** https://supabase.com/dashboard (Choose **Continue with GitHub** — easiest!)
- **Free Limits:** 500 MB database, 1 GB file storage, 50,000 monthly users, 500,000 Edge Function calls (₹0, no credit card).
- **What to do after logging in:**
  1. Click **New Project** -> choose the **Free Plan** -> name it `ghost-street`, choose **Mumbai (`ap-south-1`)** region (fastest for India!), set a strong DB password, and click **Create new project**.
  2. Once ready, go to **SQL Editor** in the left sidebar -> open and run these 3 files in order:
     - `supabase/migrations/0001_initial_schema.sql`
     - `supabase/migrations/0002_rls_and_storage.sql`
     - `supabase/migrations/0003_seed_launch_zones.sql`
  3. Deploy Edge Functions using Supabase CLI (`npx supabase login`, `npx supabase link --project-ref <YOUR_PROJECT_REF>`, then `npx supabase functions deploy`).
  4. Go to **Project Settings → API** and copy two safe public values:
     - **Project URL** (`https://xxxx.supabase.co`)
     - **`anon` public key** *(Never put the `service_role` key into Cloudflare frontend variables!)*

### Account 3 — Cloudflare Pages Free (Hosts your website at a live `https://...pages.dev` URL)
- **Sign up / Login:** https://dash.cloudflare.com/sign-up (or https://dash.cloudflare.com/login) — **No credit card needed for Pages Free!**
- **What to do after logging in:**
  1. In the left sidebar, click **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
  2. Connect your GitHub account and select your **`ghost-street`** repository.
  3. Set build options:
     - **Framework preset:** `Vite` (or None)
     - **Build command:** `npm run build`
     - **Build output directory:** `dist`
  4. Open **Environment variables (Production)** and add ONLY these 4 public variables:
     - `VITE_BACKEND_MODE` = `supabase`
     - `VITE_SUPABASE_URL` = `<Your Supabase Project URL>`
     - `VITE_SUPABASE_ANON_KEY` = `<Your Supabase anon public key>`
     - `VITE_APP_ORIGIN` = `https://ghost-street.pages.dev` *(update after you see your exact `.pages.dev` URL)*
  5. Click **Save and Deploy**!

---

## Step 3: Finish Auth Redirects & Create Your First Admin

1. Copy your new live website URL (e.g. `https://ghost-street.pages.dev`).
2. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to `https://ghost-street.pages.dev`
   - Add `https://ghost-street.pages.dev/**` under **Redirect URLs**.
3. Open your live site on your phone (`https://ghost-street.pages.dev`), go to **`/register`**, and create your account.
4. Make yourself the Admin safely in **Supabase SQL Editor**:
   ```sql
   update public.profiles
   set role = 'admin'
   where email_ref = 'your-email@example.com';
   ```
5. Reload your site on your phone—now you have full access to `/admin` and `/moderation`, real HTTPS mobile GPS on `/radar`, real microphone recording on `/create/record`, and live internet sharing!

> **Important Free-Tier Reminder:** Supabase Free automatically pauses if a database receives zero requests for 7 consecutive days (no data is lost; simply click **Unpause** in Supabase Dashboard). Always download audio backups from `/my-capsules`.
