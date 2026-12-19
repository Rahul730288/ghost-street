import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Cloud,
  CloudFog,
  CloudRain,
  Compass,
  HelpCircle,
  Home,
  Menu,
  Moon,
  Plus,
  QrCode,
  ShieldAlert,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
  Cpu,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useWorld } from "@/context/WorldContext";
import { SoorilLogo } from "@/components/SoorilLogo";
import { SoorilSculpture3D } from "@/components/SoorilSculpture3D";
import { SpotlightTour } from "@/components/SpotlightTour";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, backendError } = useAuth();
  const {
    theme,
    toggleTheme,
    liveWeather,
    weatherLabel,
    tempLabel,
    soundEnabled,
    toggleSound,
    liteMode,
    toggleLiteMode,
    usingLocalFallback,
  } = useWorld();

  const [menuOpen, setMenuOpen] = useState(false);
  const [tourManualOpen, setTourManualOpen] = useState(false);
  const location = useLocation();
  const isHero = location.pathname === "/";

  const WeatherIcon = liveWeather?.isRaining
    ? CloudRain
    : liveWeather?.isFoggy
      ? CloudFog
      : liveWeather?.condition === "clouds"
        ? Cloud
        : Sun;

  const dockTabs = [
    { to: "/", label: "Home", icon: Home, tour: "", match: (p: string) => p === "/" },
    {
      to: "/radar",
      label: "Explore",
      icon: Compass,
      tour: "nav-radar",
      match: (p: string) => p.startsWith("/radar") || p.startsWith("/nearby") || p.startsWith("/discover"),
    },
    {
      to: "/create",
      label: "Record",
      icon: Plus,
      isCenter: true,
      tour: "nav-create",
      match: (p: string) => p.startsWith("/create") || p.startsWith("/capsules"),
    },
    {
      to: "/qr",
      label: "Scan",
      icon: QrCode,
      tour: "nav-qr",
      match: (p: string) => p.startsWith("/qr"),
    },
    {
      to: user ? "/profile" : "/login",
      label: user ? "You" : "Sign In",
      icon: User,
      tour: "nav-auth",
      match: (p: string) =>
        p.startsWith("/profile") || p.startsWith("/login") || p.startsWith("/register") || p.startsWith("/my-"),
    },
  ];

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-300">
      {/* Persistent Sunlit / Twilight Interactive 3D Acoustic Monument */}
      <SoorilSculpture3D />

      {/* Soft translucent scrim on inner pages so text stays crisp like a native app */}
      {!isHero && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 backdrop-blur-[10px] transition-colors duration-300"
          style={{
            backgroundColor:
              theme === "night" ? "rgba(18, 21, 33, 0.72)" : "rgba(246, 243, 236, 0.76)",
          }}
        />
      )}

      {/* YouTube / Google / Instagram-Style Spotlight Coach-Mark Tour */}
      <SpotlightTour
        forceOpen={tourManualOpen}
        onClose={() => setTourManualOpen(false)}
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[var(--accent-coral)] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Friendly Clean Top Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-soft)] bg-[var(--bg-surface)] backdrop-blur-xl">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-3 sm:px-6 gap-2">
          {/* Left: Brand Logo */}
          <Link to="/" className="shrink-0">
            <SoorilLogo size="sm" />
          </Link>

          {/* Center: Live Region Weather Chip */}
          <div
            data-tour="nav-weather"
            title={liveWeather?.summary || "Live regional weather"}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)] max-w-[175px] sm:max-w-none truncate"
          >
            <WeatherIcon className="h-3.5 w-3.5 text-[var(--accent-cobalt)] shrink-0" />
            <span className="truncate">{weatherLabel}</span>
            {tempLabel !== "—" && (
              <span className="hidden sm:inline text-[var(--ink-secondary)]">· {tempLabel}</span>
            )}
          </div>

          {/* Right: Guide, Theme, Sound, Account / Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTourManualOpen(true)}
              aria-label="Open guided tour"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[var(--accent-coral)]" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "day" ? "Switch to twilight mode" : "Switch to daylight mode"}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {theme === "day" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleSound()}
              aria-label={soundEnabled ? "Mute sound" : "Enable gentle sound"}
              className={`hidden sm:inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border cursor-pointer ${
                soundEnabled
                  ? "border-[var(--accent-coral)]/40 bg-[var(--accent-coral)]/12 text-[var(--accent-coral)]"
                  : "border-[var(--border-soft)] bg-[var(--bg-surface-solid)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            <Link
              to={user ? "/profile" : "/login"}
              className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[var(--ink-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bg-surface-solid)] hover:opacity-90"
            >
              <User className="h-3.5 w-3.5" />
              {user ? user.displayName.split(" ")[0] : "Sign In"}
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Open menu"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Clean Slide-Over Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs" onClick={() => setMenuOpen(false)}>
          <div
            className="fixed right-0 top-0 bottom-0 w-76 max-w-[85vw] border-l border-[var(--border-soft)] bg-[var(--bg-surface-solid)] p-5 space-y-5 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-soft)] pb-3">
              <SoorilLogo size="sm" />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(backendError || usingLocalFallback) && (
              <div className="rounded-2xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber)]/10 p-3 text-xs text-[var(--ink-secondary)] space-y-1">
                <p className="font-semibold text-[var(--accent-amber)]">Demo Cache Active</p>
                <p>{backendError || "Showing local demo voices while cloud reconnects."}</p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                <Cpu className="h-4 w-4 text-[var(--accent-coral)]" />
                Lite 3D Mode
              </span>
              <button
                type="button"
                onClick={toggleLiteMode}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  liteMode
                    ? "bg-[var(--accent-coral)] text-white"
                    : "bg-[var(--bg-surface-solid)] text-[var(--ink-secondary)] border border-[var(--border-soft)]"
                }`}
              >
                {liteMode ? "On" : "Off"}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs sm:hidden">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                {soundEnabled ? <Volume2 className="h-4 w-4 text-[var(--accent-coral)]" /> : <VolumeX className="h-4 w-4" />}
                Ambient Sound
              </span>
              <button
                type="button"
                onClick={() => void toggleSound()}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  soundEnabled
                    ? "bg-[var(--accent-coral)] text-white"
                    : "bg-[var(--bg-surface-solid)] text-[var(--ink-secondary)] border border-[var(--border-soft)]"
                }`}
              >
                {soundEnabled ? "On" : "Off"}
              </button>
            </div>

            <div className="space-y-1 text-sm">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] pb-1">
                Menu
              </p>
              {[
                { to: "/about", label: "About Sooril" },
                { to: "/onboarding", label: "How It Works" },
                { to: "/hints", label: "Community Clues" },
                { to: "/countdowns", label: "Time Vaults" },
                { to: "/share", label: "Share Story Card" },
                { to: "/my-capsules", label: "My Voice Drops" },
                { to: "/my-discoveries", label: "Saved Discoveries" },
                { to: "/settings/privacy", label: "Privacy & Backup Export" },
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
                  className="block rounded-xl px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  {l.label}
                </Link>
              ))}
            </div>

            {(user?.role === "admin" || user?.role === "moderator") && (
              <div className="border-t border-[var(--border-soft)] pt-3 space-y-1 text-sm">
                <Link
                  to="/moderation"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[var(--accent-coral)] font-semibold hover:bg-[var(--bg-subtle)]"
                >
                  <ShieldAlert className="h-4 w-4" /> Moderation Queue
                </Link>
                {user.role === "admin" && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-xl px-2.5 py-2 text-[var(--accent-cobalt)] font-semibold hover:bg-[var(--bg-subtle)]"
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
                className="w-full rounded-full border border-[var(--border-strong)] py-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                Sign out ({user.displayName})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content" className={`relative z-20 flex-1 ${isHero ? "" : "pb-28 pt-2"}`}>
        {children}
      </main>

      {/* Intuitive Consumer Floating Bottom Pill Dock */}
      <nav
        aria-label="Mobile quick game dock"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(94vw,440px)]"
      >
        <div className="grid grid-cols-5 items-center rounded-full sooril-glass px-2 py-1.5">
          {dockTabs.map((tab) => {
            const Icon = tab.icon;
            if (tab.isCenter) {
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  data-tour={tab.tour || undefined}
                  aria-label="Record a new voice"
                  className="flex flex-col items-center justify-center -mt-5"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-coral)] text-white shadow-[0_10px_24px_-4px_rgba(240,80,46,0.62)] hover:scale-105 transition-transform">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-0.5 text-[10px] font-semibold text-[var(--ink-primary)]">
                    {tab.label}
                  </span>
                </NavLink>
              );
            }

            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                data-tour={tab.tour || undefined}
                className={({ isActive }) => {
                  const active = isActive || tab.match(location.pathname);
                  return `flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold transition-colors ${
                    active ? "text-[var(--accent-coral)]" : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`;
                }}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
