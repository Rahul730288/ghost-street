import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Compass,
  Menu,
  Mic,
  QrCode,
  Radio,
  User,
  Volume2,
  VolumeX,
  X,
  Cpu,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useWorld } from "@/context/WorldContext";
import { GhostWorld3D } from "@/components/GhostWorld3D";
import { BootSequenceOverlay, SecretGlitchEchoModal } from "@/components/BootAndGlitchOverlays";

import { InteractiveDemoTour } from "@/components/InteractiveDemoTour";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, backendError } = useAuth();
  const {
    mood,
    cycleMood,
    weatherLabel,
    tempLabel,
    tunedFreqMhz,
    soundEnabled,
    toggleSound,
    liteMode,
    toggleLiteMode,
    routeGlitchActive,
    usingLocalFallback,
  } = useWorld();

  const [menuOpen, setMenuOpen] = useState(false);
  const [tourOpenManual, setTourOpenManual] = useState(false);
  const location = useLocation();
  const isHero = location.pathname === "/";

  const dockTabs = [
    { to: "/radar", label: "Radar", icon: Radio, match: (p: string) => p.startsWith("/radar") },
    { to: "/nearby", label: "Echoes", icon: Compass, match: (p: string) => p.startsWith("/nearby") || p.startsWith("/discover") },
    { to: "/create", label: "Drop", icon: Mic, isCenter: true, match: (p: string) => p.startsWith("/create") || p.startsWith("/capsules") },
    { to: "/qr", label: "QR Scan", icon: QrCode, match: (p: string) => p.startsWith("/qr") },
    { to: user ? "/profile" : "/login", label: user ? "Vault" : "Log In", icon: User, match: (p: string) => p.startsWith("/profile") || p.startsWith("/login") || p.startsWith("/register") || p.startsWith("/my-") },
  ];

  const activeIdx = dockTabs.findIndex((t) => t.match(location.pathname));

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-[#04050a] text-[#f4f7fb]">
      {/* Persistent Full-Bleed Procedural 3D Street World */}
      <GhostWorld3D />

      {/* Atmospheric Dark Scrim on Inner Pages (eliminates background-text clutter cleanly) */}
      {!isHero && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 bg-gradient-to-b from-[#04050a]/72 via-[#04050a]/64 to-[#04050a]/88 backdrop-blur-[3px]"
        />
      )}

      {/* Crisp 100ms Route Glitch Slice Overlay */}
      {routeGlitchActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-gradient-to-r from-[#00f0ff]/16 via-transparent to-[#ff3366]/16 hud-glitch-active"
        />
      )}

      {/* <= 1.0s Skippable Phosphor Boot Overlay */}
      <BootSequenceOverlay />

      {/* First-time Playable 3-Step Demo Tour */}
      <InteractiveDemoTour
        forceOpen={tourOpenManual}
        onClose={() => setTourOpenManual(false)}
      />

      {/* Secret 3-Tap Flicker Lamp Modal */}
      <SecretGlitchEchoModal />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[#00f0ff] focus:px-3 focus:py-2 focus:text-[#04050a]"
      >
        Skip to content
      </a>

      {/* Ultra-Thin Translucent Top HUD Strip */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#04050a]/60 backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-7xl items-center justify-between px-3 sm:px-6 gap-2">
          {/* Left: Sonar Reticle + VANRAH */}
          <Link to="/" className="flex items-center gap-2 group min-w-0">
            <svg viewBox="0 0 28 28" className="h-5 w-5 text-[#00f0ff] shrink-0" aria-hidden="true">
              <circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
              <circle cx="14" cy="14" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <line x1="14" y1="1" x2="14" y2="6" stroke="currentColor" strokeWidth="1.2" />
              <line x1="14" y1="22" x2="14" y2="27" stroke="currentColor" strokeWidth="1.2" />
              <line x1="1" y1="14" x2="6" y2="14" stroke="currentColor" strokeWidth="1.2" />
              <line x1="22" y1="14" x2="27" y2="14" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="14" cy="14" r="1.8" fill="#00f0ff" />
            </svg>
            <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em] text-[#f4f7fb] group-hover:text-[#00f0ff] transition-colors truncate">
              <span className="sm:hidden">VANRAH</span>
              <span className="hidden sm:inline">VANRAH — THE WRONG COACH</span>
            </span>
          </Link>

          {/* Center: Compact Live Telemetry */}
          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono-tech text-[#8b9bb4]">
            <span className="text-[#f4f7fb]">{tempLabel}</span>
            <span>·</span>
            <span className="text-[#00f0ff]">{weatherLabel}</span>
            <span>·</span>
            <span className="text-[#ff3366]">{tunedFreqMhz.toFixed(1)} MHz</span>
          </div>

          {/* Right: Play Demo, Mood Cycle, Sound Toggle, Menu */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTourOpenManual(true)}
              title="Open 3-step playable demo"
              className="rounded-full border border-[#00f0ff]/45 bg-[#00f0ff]/10 px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[#00f0ff] hover:bg-[#00f0ff]/20 cursor-pointer"
            >
              Demo
            </button>

            <button
              type="button"
              onClick={cycleMood}
              title="Cycle atmospheric weather & time mood"
              className="rounded-full border border-white/15 bg-[#070a12]/75 px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[#f4f7fb] hover:border-[#00f0ff]/60 hover:text-[#00f0ff] cursor-pointer"
            >
              {mood === "TWO_AM" ? "2 AM" : mood}
            </button>

            <button
              type="button"
              onClick={() => void toggleSound()}
              aria-label={soundEnabled ? "Mute procedural audio" : "Enable procedural audio"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono-tech cursor-pointer ${
                soundEnabled
                  ? "border-[#00f0ff]/60 bg-[#00f0ff]/12 text-[#00f0ff]"
                  : "border-white/15 bg-[#070a12]/75 text-[#8b9bb4] hover:text-[#f4f7fb]"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                    <span className="w-0.5 h-2.5 bg-[#00f0ff] eq-bar-1" />
                    <span className="w-0.5 h-3 bg-[#00f0ff] eq-bar-2" />
                    <span className="w-0.5 h-2 bg-[#00f0ff] eq-bar-3" />
                    <span className="w-0.5 h-2.5 bg-[#00f0ff] eq-bar-4" />
                  </span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">AUDIO</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Open menu"
              className="rounded-full border border-white/15 bg-[#070a12]/75 p-1.5 text-[#f4f7fb] hover:border-[#00f0ff]/60 cursor-pointer"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Diagnostic Moved Cleanly Inside Slide-Over Menu to Avoid Viewport Clutter */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs" onClick={() => setMenuOpen(false)}>
          <div
            className="fixed right-0 top-0 bottom-0 w-72 max-w-[85vw] border-l border-white/12 bg-[#04050a]/95 backdrop-blur-2xl p-5 space-y-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-mono-tech text-xs uppercase tracking-widest text-[#00f0ff]">
                SYSTEM MENU
              </span>
              <button type="button" onClick={() => setMenuOpen(false)} className="text-[#8b9bb4] hover:text-[#f4f7fb]">
                <X className="h-4 w-4" />
              </button>
            </div>

            {(backendError || usingLocalFallback) && (
              <div className="rounded-xl border border-[#ffb347]/35 bg-[#ffb347]/8 p-3 text-[11px] font-mono-tech text-[#ffb347] space-y-1">
                <p className="font-semibold">DEMO FREQ · LOCAL CACHE</p>
                <p className="text-[#8b9bb4]">{backendError || "Running seeded signals locally."}</p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070a12] p-3 text-xs">
              <span className="inline-flex items-center gap-2 font-mono-tech text-[#f4f7fb]">
                <Cpu className="h-3.5 w-3.5 text-[#00f0ff]" />
                Lite Mode (Battery)
              </span>
              <button
                type="button"
                onClick={toggleLiteMode}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono-tech cursor-pointer ${
                  liteMode ? "bg-[#00f0ff] text-[#04050a] font-bold" : "border border-white/15 text-[#8b9bb4]"
                }`}
              >
                {liteMode ? "ON" : "OFF"}
              </button>
            </div>

            <div className="space-y-1.5 text-xs font-mono-tech">
              <p className="text-[10px] uppercase tracking-widest text-[#7a889b] pb-1">Navigate</p>
              {[
                { to: "/about", label: "About Vanrah — The Wrong Coach" },
                { to: "/onboarding", label: "How It Works / Sensors" },
                { to: "/hints", label: "Community Clues" },
                { to: "/countdowns", label: "Time Capsules (1Y / 3Y)" },
                { to: "/share", label: "Radar Share Card" },
                { to: "/my-capsules", label: "My Created Capsules" },
                { to: "/my-discoveries", label: "My Discoveries" },
                { to: "/settings/privacy", label: "Privacy & Data Export" },
                { to: "/report", label: "Report Content" },
                { to: "/contact", label: "Grievance & Contact" },
                { to: "/legal/privacy", label: "Privacy Policy" },
                { to: "/legal/terms", label: "Terms & Conditions" },
                { to: "/legal/guidelines", label: "Community Guidelines" },
              ].map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded px-2 py-1.5 text-[#edf2f7]/85 hover:bg-white/5 hover:text-[#3de8ff]"
                >
                  {l.label}
                </Link>
              ))}
            </div>

            {(user?.role === "admin" || user?.role === "moderator") && (
              <div className="border-t border-white/10 pt-3 space-y-1.5 text-xs font-mono-tech">
                <Link
                  to="/moderation"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[#ff9a3c] hover:bg-white/5"
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> Moderation Queue
                </Link>
                {user.role === "admin" && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded px-2 py-1.5 text-[#3de8ff] hover:bg-white/5"
                  >
                    Admin Dashboard
                  </Link>
                )}
              </div>
            )}

            {user && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
                className="w-full rounded border border-white/15 py-2 text-xs font-mono-tech text-[#7a889b] hover:text-[#edf2f7] cursor-pointer"
              >
                SIGN OUT ({user.displayName})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Page Content Layer Over 3D World */}
      <main
        id="main-content"
        className={`relative z-20 flex-1 ${isHero ? "" : "pb-24 pt-2"}`}
      >
        {children}
      </main>

      {/* Floating Frosted-Glass Capsule Bottom Dock */}
      <nav
        aria-label="Mobile quick game dock"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)]"
      >
        <div className="relative grid grid-cols-5 items-center rounded-full border border-white/15 bg-[#04050a]/82 backdrop-blur-2xl px-2 py-1.5 shadow-[0_8px_40px_rgba(0,0,0,0.8)]">
          {/* Active Sliding Cyan Pip */}
          {activeIdx >= 0 && (
            <span
              aria-hidden="true"
              style={{ left: `calc(${activeIdx * 20 + 10}% - 10px)` }}
              className="pointer-events-none absolute -bottom-0.5 h-0.5 w-5 rounded-full bg-[#00f0ff] shadow-[0_0_10px_#00f0ff] transition-all duration-300"
            />
          )}

          {dockTabs.map((tab) => {
            const Icon = tab.icon;
            if (tab.isCenter) {
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  aria-label="Drop Voice Capsule"
                  className="flex flex-col items-center justify-center -mt-5"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#00f0ff]/80 bg-[#070d18] text-[#00f0ff] shadow-[0_0_24px_rgba(0,240,255,0.45)] hover:scale-105 transition-transform">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="mt-0.5 text-[9px] font-mono-tech uppercase tracking-wider text-[#f4f7fb]">
                    {tab.label}
                  </span>
                </NavLink>
              );
            }

            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 py-1 text-[9px] font-mono-tech uppercase tracking-wider transition-colors ${
                    isActive ? "text-[#00f0ff]" : "text-[#8b9bb4] hover:text-[#f4f7fb]"
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
