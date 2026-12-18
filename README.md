# GHOST STREET

**THE CITY HAS A MEMORY.**

Ghost Street is a zero-budget, open-source location-based mystery and audio time-capsule web application. Instead of rendering a map with public pins, Ghost Street gives walkers an **invisible acoustic radar** that displays only coarse directional sectors and signal warmth until you step within 25 metres of a hidden voice.

Voices may open immediately upon discovery, wait for a local `01:00 AM – 03:00 AM` night window, wait for verified rain or fog conditions, or remain server-sealed for 1 year, 3 years, or a chosen future date.

---

## Core Architecture

- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, Radix UI + shadcn/ui patterns, Motion for React, Lucide Icons.
- **Backend (Dual Mode):**
  - **Local Development Mode (`VITE_BACKEND_MODE=local`):** Built-in Node 22 HTTP API server (`server/index.mjs`) with persistent storage in `./local-data/` — runs with **zero cloud credentials** and zero paid services.
  - **Production Free-Tier Mode (`VITE_BACKEND_MODE=supabase`):** Supabase Free (PostgreSQL + Row Level Security + Auth + Private Storage + Deno Edge Functions) + Cloudflare Pages Free static hosting.
- **Weather Observations:** NOAA Aviation Weather Center METAR API (Public Domain, no API key required) for observed station weather, with optional MET Norway Locationforecast 2.0 (CC BY 4.0) clearly labelled as forecast rather than observation.

---

## Quick Start (Local, ₹0, No Cloud Credentials Needed)

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Local API Server: `http://127.0.0.1:8787`
- Check the terminal log on first run for the one-time `bootstrap-admin.mjs` command if you want to test Admin & Moderation workflows.
- Demo Mode on the Radar (`/radar`) loads 8 clearly labelled fictional echoes in the Cubbon Demo Sector so you can walk virtually and test proximity, weather, night-window, 1-year, 3-year, and custom-date seals without GPS hardware.

---

## Free-Tier Limitations & Honesty Notice

Ghost Street is engineered for ₹0 development and hosting using Cloudflare Pages Free and Supabase Free:
- **Supabase Free** caps databases at 500 MB, storage at 1 GB, and egress at 5 GB/month, and **automatically pauses projects after 7 consecutive days of inactivity**.
- Free hosting **does not guarantee three-year uninterrupted availability or automated backups**. Creators should always download personal backups of long-term recordings from `/my-capsules`.

---

## Project Documentation Index

- [INSTALLATION.md](./INSTALLATION.md) — Local setup & requirements
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System boundaries, radar math, and Edge Functions
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — Tables, triggers, constraints, and RLS
- [SECURITY.md](./SECURITY.md) — Anti-triangulation, server-clock seals, upload validation
- [PRIVACY.md](./PRIVACY.md) — India-first DPDP Act 2023 draft privacy posture
- [COMMUNITY_GUIDELINES.md](./COMMUNITY_GUIDELINES.md) — 15 prohibited categories & street safety
- [LEGAL_COMPLIANCE_CHECKLIST.md](./LEGAL_COMPLIANCE_CHECKLIST.md) — Verified Indian statutory checklist
- [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) — Verified open-source dependency & API licences
- [BACKUP_AND_RESTORE.md](./BACKUP_AND_RESTORE.md) — Export & recovery procedures
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Free Cloudflare Pages + Supabase deployment guide
