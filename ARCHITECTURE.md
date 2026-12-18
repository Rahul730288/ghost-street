# System Architecture

## High-Level Topology

```text
[Browser: React 19 + Vite + Tailwind v4 + Web Audio + Geolocation + MediaRecorder]
       │
       ├── Local Dev Mode (VITE_BACKEND_MODE=local)
       │        └──> [Node 22 API Server (server/index.mjs)] ──> [./local-data/db.json + private storage/]
       │
       └── Cloud Free Mode (VITE_BACKEND_MODE=supabase)
                ├──> [Cloudflare Pages Free] (Static SPA + _headers security policy)
                └──> [Supabase Free]
                       ├── Postgres + RLS (capsule_locations isolated)
                       ├── Private Storage Bucket (capsule-audio-private)
                       └── Deno Edge Functions:
                             ├── radar-scan (Haversine + sector quantization + rate limit)
                             ├── unlock-capsule (Server clock + weather + short-lived signed URL)
                             ├── upload-capsule (Validation + pending moderation gate)
                             ├── qr-resolve (SHA-256 opaque plaque resolution)
                             ├── admin-moderation (Role-checked approvals & user status)
                             └── account-export-delete (DPDP portable JSON + erasure)
```

## Key Architectural Guarantees

1. **No Public Pin Map:** Public APIs never return `latitude` or `longitude` for any capsule. Only 8-sector compass orientation (`N, NE, E, SE, S, SW, W, NW`) and quantized distance bands (`5m` to `50m` increments) are returned.
2. **Server-Authoritative Seals:** Client countdown timers render using `serverClockOffsetMs` for display only. Actual unlock checks and protected audio streaming evaluate `new Date()` strictly on the server.
3. **Strict Moderation Isolation:** Every new user capsule defaults to `private_draft` or `pending_moderation`. Public radar queries enforce `status = 'published' AND moderation_status = 'approved' AND under_urgent_review = false`.
4. **Replaceable Weather Verification:**
   - Primary: `aviationweather.gov` METAR station API (Public Domain, actual station observations with `obsTime` and ICAO `stationId`).
   - Fallback: `api.met.no` Locationforecast 2.0 (CC BY 4.0, strictly tagged `sourceKind: "forecast"`).
   - Failure mode: Returns `sourceKind: "unavailable"` (`"Weather verification is temporarily unavailable"`) rather than faking rain/fog.
5. **Optional Local Transcription Aid (`whisper.cpp`):**
   - Operators may optionally run `github.com/ggml-org/whisper.cpp` (MIT License) locally offline to transcribe pending audio as a human reviewer aid. Private audio is never sent to external paid AI APIs without informed consent.
