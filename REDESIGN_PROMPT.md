# SOORIL — MASTER REDESIGN PROMPT (2026)

> **Leave a voice. Let the place keep it.**

## 1. Brand Identity
- **Name:** **Sooril** *(coined word blending melodic resonance "sur" + flowing water/ripple "ril" — unique, warm, easy to pronounce globally)*
- **Logo Mark:** Three offset concentric acoustic ripple arcs around a luminous resonance bead inside a soft rounded squircle (`#F0502E` Solar Coral -> `#FFB547` Warm Amber gradient).
- **Voice & Tone:** Warm, clear, human, effortless — like YouTube, Instagram, Google Maps, and Apple Voice Memos. Zero military/hacker jargon (`no "SONAR RADAR // DEMO FIELD"`, no cryptic monospace walls).

## 2. Visual Direction (Daylight-First Sculptural Warmth)
- **Theme:** Sunlit **Warm Alabaster** (`#F6F3EC` canvas, `#FFFFFF` soft-shadow cards, `#17161C` crisp charcoal ink, `#61606B` slate secondary) with a smooth optional **Twilight Mode** toggle (`#121521` indigo night, soft warm lantern glow).
- **Accents:**
  - Primary Action / Voice: **Solar Coral** (`#F0502E`)
  - Live Weather Seal: **Alpine Cobalt** (`#2063F0`)
  - Unlocked / Ready: **Sage Emerald** (`#149E63`)
  - Time Vaults: **Warm Amber** (`#E89212`)
- **Typography:** **`Bricolage Grotesque`** for expressive brand & display headings paired with **`Plus Jakarta Sans`** for clean, approachable UI copy and tabular numerals for clocks, timers, and distances.

## 3. Iterative Interactive 3D World (`SoorilSculpture3D`)
- Built 100% procedurally with **Three.js** (zero external `.glb`, textures, or audio files).
- **Hero Centerpiece:** A sunlit architectural **Acoustic Topographic Monument** — iterative stacked beveled concentric ring terraces radiating outward from a luminous frosted glass Resonance Core.
- **Direct Play:** Drag to orbit smoothly with inertia, tap the monument to trigger an outward harmonic wave rippling sequentially across every terrace ring, and tap floating capsule orbs suspended at their coarse bearing/distance to preview title, weather/time seal, and unlock CTA.
- **Weather-Reactive Atmosphere:** Dynamically responds to the region's live weather (sunbeams & floating motes when clear, soft diagonal rain streaks when raining, layered horizon mist when foggy, twilight lantern rings at night).

## 4. Consumer-Simple Product Mechanics
1. **Flexible Daily Time Window:** Creators pick **any** `Start` and `End` time (`HH:MM – HH:MM`) in their local timezone — not locked to 1–3 AM or 2–6 AM. Includes quick presets (`Morning`, `Golden Hour`, `Evening`, `Late Night`, `Custom`).
2. **Automatic Region Weather Imprinting:** Rather than manually picking "rain" from a dropdown, Sooril detects the **actual live weather** at the recording location (NOAA METAR station observations with MET Norway CC BY 4.0 fallback). Toggling **Imprint Live Weather** locks the capsule to that exact recorded sky condition (e.g., *Clear*, *Clouds*, *Rain*, *Drizzle*, *Fog*, *Thunderstorm*) so listeners unlock it when that same weather returns to that spot.
3. **Full Custom Duration Builder:** Creators choose **Open Now**, **Wait Duration** (any combination of **Years, Months, Days, Hours, Minutes** + 1-tap presets from `5 min` to `5 yrs`), or **Exact Calendar Date & Time** — all validated server-side in UTC with deterministic Feb 29 -> Mar 1 leap-year handling.

## 5. YouTube / Google-Style Spotlight Walkthrough
- On first visit, an anchored **Spotlight Coach-Mark Tour** dims the screen gently around each **real UI element** in order:
  1. Interactive 3D Monument (drag & tap to ripple)
  2. Live Region Weather Pill
  3. **Explore** Radar Tab
  4. Raised **+ Record** Drop Button
  5. **Scan** Place Tag Tab
  6. **Sign In / You** Account Button
- Directional white popover bubbles with arrow pointers, `Back` / `Next` / `Skip`, auto-clamped safely across `390px` mobile and `1280px` desktop viewports, plus a top-bar **`Guide`** button to replay anytime.
