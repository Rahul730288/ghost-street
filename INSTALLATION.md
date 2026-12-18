# Installation Guide

## Prerequisites

- **Node.js** `v22.x` (`v22.15.0` verified)
- **npm** `v10.x`
- **Git**

Optional (only for deploying to Supabase Cloud):
- Supabase CLI (`npx supabase`)
- Free Supabase account (no credit card required for Free tier)
- Free Cloudflare account (no credit card required for Cloudflare Pages Free)

---

## 1. Install Dependencies

```bash
cd ghost-street
npm install
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

By default, `VITE_BACKEND_MODE=local` runs cleanly with zero external credentials.

## 3. Run Local Development Environment

```bash
npm run dev
```

This runs:
- `server/index.mjs` on `http://127.0.0.1:8787`
- `vite` on `http://localhost:5173` (proxying `/api` to `8787`)

## 4. Bootstrap First Local Admin (No Hard-Coded Passwords)

On first run, `server/index.mjs` prints a one-time bootstrap token to stdout:

```bash
node scripts/bootstrap-admin.mjs --email admin@example.com --token <PRINTED_TOKEN>
```

You will be prompted interactively for a password (minimum 10 characters). No admin credentials are ever hard-coded in source files.

## 5. Run Tests & Production Build

```bash
npm run typecheck
npm test
npm run build
```
