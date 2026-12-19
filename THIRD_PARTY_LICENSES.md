# Third-Party Licenses & Open-Source Attributions

All direct npm dependencies, weather data sources, and optional local tools verified in `package.json` as of **December 19, 2026**. Zero proprietary templates, paid stock photos, or commercial-restricted APIs are bundled.

## Frontend & Tooling Packages (npm)

| Package | Verified Version | License | Role | Official Repository |
| :--- | :--- | :--- | :--- | :--- |
| `react` | 19.3.1 | MIT | UI runtime | https://github.com/facebook/react |
| `react-dom` | 19.3.1 | MIT | DOM renderer | https://github.com/facebook/react |
| `vite` | 8.4.4 | MIT | Build & dev server | https://github.com/vitejs/vite |
| `@vitejs/plugin-react` | 6.3.1 | MIT | React Fast Refresh / JSX | https://github.com/vitejs/vite-plugin-react |
| `tailwindcss` | 4.3.5 | MIT | Utility CSS framework | https://github.com/tailwindlabs/tailwindcss |
| `@tailwindcss/vite` | 4.3.5 | MIT | Tailwind v4 Vite plugin | https://github.com/tailwindlabs/tailwindcss |
| `radix-ui` | 1.9.1 | MIT | Accessible UI primitives (shadcn/ui pattern) | https://github.com/radix-ui/primitives |
| `motion` | 15.0.3 | MIT | Motion for React UI transitions | https://github.com/motiondivision/motion |
| `sonner` | 2.0.8 | MIT | Crisp toast notifications | https://github.com/emilkowalski/sonner |
| `cmdk` | 1.1.1 | MIT | Instant `⌘K` search & command palette | https://github.com/pacocoursey/cmdk |
| `vaul` | 1.1.2 | MIT | Physics-backed swipeable mobile drawers | https://github.com/emilkowalski/vaul |
| `embla-carousel-react` | 8.6.0 | MIT | Fluid touch carousel for vems & guides | https://github.com/davidjerleke/embla-carousel |
| `canvas-confetti` | 1.9.4 | ISC | Subtle unlock celebration micro-confetti | https://github.com/catdad/canvas-confetti |
| `lucide-react` | 1.94.0 | ISC | Minimal vector icons | https://github.com/lucide-icons/lucide |
| `@supabase/supabase-js` | 2.120.1 | MIT | Supabase client SDK | https://github.com/supabase/supabase-js |
| `react-router-dom` | 7.18.8 | MIT | Client routing | https://github.com/remix-run/react-router |
| `qrcode` | 1.5.4 | MIT | QR SVG plaque generation | https://github.com/soldair/node-qrcode |
| `jsqr` | 1.4.0 | Apache-2.0 | Pure-JS camera QR frame decoding | https://github.com/cozmo/jsQR |
| `class-variance-authority` | 0.7.1 | Apache-2.0 | Component variant styling | https://github.com/joe-bell/cva |
| `clsx` | 2.1.1 | MIT | Conditional class concatenation | https://github.com/lukeed/clsx |
| `tailwind-merge` | 3.7.3 | MIT | Tailwind class conflict resolution | https://github.com/dcastil/tailwind-merge |
| `vitest` | 5.1.2 | MIT | Automated test runner | https://github.com/vitest-dev/vitest |
| `@testing-library/react` | 16.3.3 | MIT | React component test utilities | https://github.com/testing-library/react-testing-library |
| `@testing-library/jest-dom` | 6.6.3 | MIT | DOM assertions | https://github.com/testing-library/jest-dom-vitest |
| `jsdom` | 31.3.0 | MIT | Simulated DOM test environment | https://github.com/jsdom/jsdom |

## Meteorological Data Providers

- **NOAA Aviation Weather Center (METAR API):** `https://aviationweather.gov/api/data/metar`
  - **License:** US Government Public Domain (`no API key`, commercial use allowed, fair-use cap 100 req/min with descriptive `User-Agent`).
- **MET Norway Weather API (Locationforecast 2.0):** `https://api.met.no/weatherapi/locationforecast/2.0/compact`
  - **License:** NLOD 2.0 / Creative Commons Attribution 4.0 International (**CC BY 4.0**), commercial use allowed with attribution (`Data from MET Norway, CC BY 4.0`) and descriptive `User-Agent`.

## Optional Local Reviewer Tool (Not Bundled)

- **whisper.cpp:** `https://github.com/ggml-org/whisper.cpp` — **MIT License**. Can be run locally by moderators on their workstation as an offline transcription aid; audio is never uploaded to external paid AI services.
