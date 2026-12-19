import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Drawer } from "vaul";
import {
  Bell,
  Cloud,
  CloudFog,
  CloudRain,
  Compass,
  HelpCircle,
  Home,
  MapPin,
  Menu,
  Moon,
  Plus,
  QrCode,
  Radio,
  Search,
  ShieldAlert,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import heroAvatarImg from "@/assets/hero-avatar.webp";
import { useAuth } from "@/context/AuthContext";
import { useWorld } from "@/context/WorldContext";
import { VanrahLogo } from "@/components/VanrahLogo";
import { EditorialBackdrop } from "@/components/EditorialBackdrop";
import { Moon3DBackdrop } from "@/components/Moon3DBackdrop";
import { SensorSetupModal } from "@/components/SensorSetupModal";
import { CommandPalette } from "@/components/CommandPalette";
import { VemStoryGuide } from "@/components/VemStoryGuide";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, backendError } = useAuth();
  const {
    theme,
    toggleTheme,
    liveWeather,
    weatherLabel,
    tempLabel,
    weatherPlace,
    requestGpsWeather,
    soundEnabled,
    toggleSound,
    usingLocalFallback,
    signals,
    setSelectedSignalId,
  } = useWorld();

  const [menuOpen, setMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const location = useLocation();
  const isHero = location.pathname === "/";
  const firstName = user?.displayName?.split(" ")[0] || "Explorer";

  const WeatherIcon = liveWeather?.isRaining
    ? CloudRain
    : liveWeather?.isFoggy
      ? CloudFog
      : liveWeather?.condition === "clouds"
        ? Cloud
        : Sun;

  const leftRailTabs = [
    { to: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
    {
      to: "/radar",
      label: "Find vems",
      icon: Compass,
      match: (p: string) => p.startsWith("/radar") || p.startsWith("/nearby") || p.startsWith("/discover"),
    },
    {
      to: "/create",
      label: "Drop a vem",
      icon: Plus,
      match: (p: string) => p.startsWith("/create") || p.startsWith("/capsules"),
    },
    {
      to: "/qr",
      label: "QR & Vaults",
      icon: QrCode,
      match: (p: string) => p.startsWith("/qr") || p.startsWith("/countdown"),
    },
  ];

  const dockTabs = [
    { to: "/", label: "Home", aria: "Home", icon: Home, match: (p: string) => p === "/" },
    {
      to: "/radar",
      label: "Vems",
      aria: "Vems (Nearby voices)",
      icon: Radio,
      match: (p: string) => p.startsWith("/radar") || p.startsWith("/nearby") || p.startsWith("/discover"),
    },
    {
      to: "/create",
      label: "Drop",
      aria: "Drop a vem",
      icon: Plus,
      isCenter: true,
      match: (p: string) => p.startsWith("/create") || p.startsWith("/capsules"),
    },
    {
      to: "/qr",
      label: "QR",
      aria: "QR Scanner",
      icon: QrCode,
      match: (p: string) => p.startsWith("/qr"),
    },
    {
      to: user ? "/profile" : "/login",
      label: user ? "You" : "Sign In",
      aria: user ? "Your account" : "Sign in",
      icon: User,
      match: (p: string) =>
        p.startsWith("/profile") || p.startsWith("/login") || p.startsWith("/register") || p.startsWith("/my-"),
    },
  ];

  return (
    <div className="relative min-h-[100dvh] flex flex-col text-[var(--ink-primary)] transition-colors duration-300 md:px-4 md:py-3">
      {/* Pure 2D Editorial Frosted Backdrop (Zero clunky 3D) */}
      <EditorialBackdrop />

      {/* First-Time Swipeable Story Guide */}
      <VemStoryGuide forceOpen={guideOpen} onClose={() => setGuideOpen(false)} />

      {/* Post-Login Location & Microphone Setup Modal */}
      <SensorSetupModal />

      {/* Global Search / Command Palette (cmdk) */}
      <CommandPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onOpenGuide={() => setGuideOpen(true)}
      />

      {/* Swipeable Vaul Notification & Live Sky Drawer */}
      <Drawer.Root open={alertsOpen} onOpenChange={setAlertsOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#0C1A12]/35 backdrop-blur-xs" />
          <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-lg rounded-t-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface-solid)] p-5 shadow-2xl focus:outline-none">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--border-strong)]" />
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
              <div>
                <Drawer.Title className="font-display text-lg font-extrabold text-[var(--ink-primary)]">
                  Live Sky · {weatherPlace}
                </Drawer.Title>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {liveWeather?.summary || `${weatherLabel} ${tempLabel}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void requestGpsWeather()}
                  title="Update using your exact GPS location"
                  className="inline-flex items-center gap-1 rounded-full bg-[#B4F0CB] px-2.5 py-1.5 text-[11px] font-bold text-[#0C1A12] hover:bg-[#16A357] hover:text-white transition-colors cursor-pointer"
                >
                  <MapPin className="h-3 w-3" />
                  GPS
                </button>
                <button
                  type="button"
                  onClick={() => void toggleSound()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
                >
                  {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#16A357]" /> : <VolumeX className="h-3.5 w-3.5" />}
                  {soundEnabled ? "Sound On" : "Ambient Off"}
                </button>
              </div>
            </div>
            <div className="mt-4 space-y-2 max-h-[45dvh] overflow-y-auto">
              {signals.slice(0, 4).map((s) => (
                <Link
                  key={s.id}
                  to={s.withinDiscoveryRange ? `/discover/${s.id}` : "/radar"}
                  onClick={() => {
                    setSelectedSignalId(s.id);
                    setAlertsOpen(false);
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 hover:bg-[#DDF7E7] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[var(--ink-primary)]">{s.title}</div>
                    <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                      {s.hintPreview || `${s.coarseSector.label} · ${s.bandLabel}`}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#16A357]">
                    ~{s.approxMeters}m
                  </span>
                </Link>
              ))}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[#16A357] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Dribbble-Inspired Frosted Window Container */}
      <div className="relative z-10 mx-auto flex flex-1 w-full max-w-[1220px] flex-col md:rounded-[34px] md:border md:border-[var(--border-glass)] md:bg-white/64 md:dark:bg-[#0D1A13]/76 md:backdrop-blur-2xl md:shadow-[0_28px_88px_-24px_rgba(12,26,18,0.14)] overflow-x-clip">
        {/* Live Procedural 3D Moon in Upper-Right Sky */}
        <Moon3DBackdrop subtle={!isHero} />

        {/* Minimal Floating Header inside Window */}
        <header className="relative z-30 flex h-16 items-center justify-between gap-2 px-4 sm:px-7 pt-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0 hover:opacity-85 transition-opacity">
              <VanrahLogo size="sm" />
            </Link>

            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              title={liveWeather?.summary || "Live regional weather"}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/75 dark:bg-[#172920]/85 border border-[var(--border-glass)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)] shadow-xs hover:scale-[1.02] transition-transform cursor-pointer"
            >
              <WeatherIcon className="h-3.5 w-3.5 text-[#16A357]" />
              <span>{weatherLabel}</span>
              {tempLabel !== "—" && <span className="text-[var(--ink-secondary)]">· {tempLabel}</span>}
              {weatherPlace && weatherPlace !== "Checking sky..." && (
                <span className="hidden md:inline text-[11px] text-[var(--ink-muted)]">· {weatherPlace}</span>
              )}
            </button>
          </div>

          {/* Right Action Cluster matching Dribbble "Search + Bell + Profile Avatar" */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search vems and commands"
              className="inline-flex items-center gap-2 rounded-full bg-white/80 dark:bg-[#172920]/85 border border-[var(--border-glass)] px-3 sm:px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] shadow-xs transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-[var(--ink-primary)]" />
              <span className="hidden xs:inline sm:inline">Search</span>
              <kbd className="hidden md:inline-block rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink-muted)]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label="Nearby signals & sky alerts"
              className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-full bg-white/80 dark:bg-[#172920]/85 border border-[var(--border-glass)] text-[var(--ink-primary)] shadow-xs hover:bg-[#EAF7EF] transition-colors cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#D46B8B]" />
            </button>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="What is a vem?"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full bg-white/80 dark:bg-[#172920]/85 border border-[var(--border-glass)] text-[var(--ink-primary)] shadow-xs hover:bg-[#B4F0CB] hover:text-[#0C1A12] transition-colors cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "day" ? "Switch to night mint" : "Switch to light mint"}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full bg-white/80 dark:bg-[#172920]/85 border border-[var(--border-glass)] text-[var(--ink-primary)] shadow-xs hover:bg-[#B4F0CB] hover:text-[#0C1A12] transition-colors cursor-pointer"
            >
              {theme === "day" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#6EE7A2]" />}
            </button>

            {/* User Pill + Editorial Avatar (mirrors "Hi,liza" + circular avatar) */}
            <Link
              to={user ? "/profile" : "/login"}
              className="hidden md:inline-flex items-center gap-2 rounded-full bg-white/85 dark:bg-[#172920]/90 border border-[var(--border-glass)] pl-3 pr-1 py-1 text-xs font-semibold text-[var(--ink-primary)] shadow-xs hover:bg-[#EAF7EF] transition-colors"
            >
              <span>{user ? `Hi, ${firstName}` : "Sign In"}</span>
              <img
                src={heroAvatarImg}
                alt=""
                className="h-6.5 w-6.5 rounded-full object-cover object-top ring-1 ring-[#B4F0CB]"
              />
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Open menu"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full bg-white/80 dark:bg-[#172920]/85 border border-[var(--border-glass)] text-[var(--ink-primary)] shadow-xs hover:bg-[#B4F0CB] hover:text-[#0C1A12] transition-colors cursor-pointer"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Dribbble Signature Left Vertical Circular Icon Rail (Desktop & Tablet) */}
        <aside
          aria-label="Primary navigation rail"
          className="hidden md:flex flex-col gap-3 fixed md:absolute left-5 top-28 z-30"
        >
          {leftRailTabs.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={`flex h-10.5 w-10.5 items-center justify-center rounded-full transition-all shadow-sm ${
                  active
                    ? "bg-[#16A357] text-white shadow-[0_8px_20px_-4px_rgba(22,163,87,0.5)] scale-105"
                    : "bg-white/90 dark:bg-[#172920]/90 text-[var(--ink-primary)] border border-[var(--border-glass)] hover:bg-[#B4F0CB] hover:text-[#0C1A12]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </Link>
            );
          })}
        </aside>

        {/* Main View */}
        <main id="main-content" className={`relative z-20 flex-1 ${isHero ? "" : "md:pl-16 pb-24 md:pb-8 pt-2"}`}>
          {children}
        </main>
      </div>

      {/* Slide-Over Clean Full Directory Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-[#0C1A12]/25 backdrop-blur-xs" onClick={() => setMenuOpen(false)}>
          <div
            className="fixed right-0 top-0 bottom-0 w-76 max-w-[85vw] border-l border-[var(--border-soft)] bg-[var(--bg-surface-solid)] p-5 space-y-5 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-soft)] pb-3">
              <VanrahLogo size="sm" />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(backendError || usingLocalFallback) && (
              <div className="rounded-2xl bg-[#EAF7EF] border border-[#B4F0CB] p-3 text-xs text-[#0C1A12] space-y-1">
                <p className="font-bold">Demo Vems Active</p>
                <p className="text-[#486053]">{backendError || "Showing curated street signals locally."}</p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs">
              <span className="font-semibold text-[var(--ink-primary)]">Ambient Audio</span>
              <button
                type="button"
                onClick={() => void toggleSound()}
                className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                  soundEnabled
                    ? "bg-[#16A357] text-white"
                    : "bg-[var(--bg-surface-solid)] text-[var(--ink-secondary)] border border-[var(--border-soft)]"
                }`}
              >
                {soundEnabled ? "On" : "Off"}
              </button>
            </div>

            <div className="space-y-1 text-sm">
              {[
                { to: "/about", label: "About Vanrah" },
                { to: "/onboarding", label: "How Vems Work" },
                { to: "/nearby", label: "Browse All Nearby" },
                { to: "/hints", label: "Street Clues" },
                { to: "/countdowns", label: "Sealed Time Vaults" },
                { to: "/share", label: "Share Story Card" },
                { to: "/my-capsules", label: "My Dropped Vems" },
                { to: "/my-discoveries", label: "Saved Vems" },
                { to: "/settings/privacy", label: "Privacy & Backup" },
                { to: "/report", label: "Report Content" },
                { to: "/contact", label: "Contact & Grievance" },
                { to: "/legal/privacy", label: "Privacy Policy" },
                { to: "/legal/terms", label: "Terms & Conditions" },
                { to: "/legal/guidelines", label: "Community Guidelines" },
              ].map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-xl px-3 py-2 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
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
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#16A357] font-bold hover:bg-[var(--bg-subtle)]"
                >
                  <ShieldAlert className="h-4 w-4" /> Moderation Queue
                </Link>
                {user.role === "admin" && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-xl px-3 py-2 text-[var(--ink-primary)] font-bold hover:bg-[var(--bg-subtle)]"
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
                className="w-full rounded-full border border-[var(--border-strong)] py-2.5 text-xs font-bold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                Sign out ({user.displayName})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sleek Mobile-Only Floating Bottom Dock */}
      <nav
        aria-label="Mobile quick game dock"
        className="md:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)]"
      >
        <div className="grid grid-cols-5 items-center rounded-full vanrah-card px-2 py-1.5">
          {dockTabs.map((tab) => {
            const Icon = tab.icon;
            if (tab.isCenter) {
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  aria-label={tab.aria}
                  title={tab.aria}
                  className="flex flex-col items-center justify-center -mt-5"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#B4F0CB] via-[#A9ECC3] to-[#FAD9E3] border-2 border-white text-[#0C1A12] shadow-[0_10px_24px_-6px_rgba(22,163,87,0.42)] hover:scale-105 transition-transform">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold tracking-wide text-[var(--ink-primary)]">
                    {tab.label}
                  </span>
                </NavLink>
              );
            }

            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                aria-label={tab.aria}
                title={tab.aria}
                className={({ isActive }) => {
                  const active = isActive || tab.match(location.pathname);
                  return `flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold transition-colors ${
                    active ? "text-[#16A357]" : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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
