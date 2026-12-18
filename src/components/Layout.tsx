import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Compass,
  Menu,
  Mic,
  QrCode,
  Radio,
  ShieldAlert,
  User,
  X,
  Clock,
  MessageSquareQuote,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, backendError } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const navItems = [
    { to: "/radar", label: "Radar", icon: Radio },
    { to: "/nearby", label: "Nearby Echoes", icon: Compass },
    { to: "/create", label: "Leave a Voice", icon: Mic },
    { to: "/hints", label: "Clues", icon: MessageSquareQuote },
    { to: "/qr", label: "QR", icon: QrCode },
    { to: "/countdowns", label: "Time Capsules", icon: Clock },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0B0A] text-[#EDEAE0] ghost-grain">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[#E5A93B] focus:px-3 focus:py-2 focus:text-[#0A0B0A]"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-[#262A27] bg-[#0A0B0A]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group" onClick={() => setMobileOpen(false)}>
            <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#2D322E" strokeWidth="1.2" />
              <circle cx="18" cy="18" r="9" fill="none" stroke="#C85A32" strokeWidth="1.2" strokeDasharray="3 2" />
              <circle cx="18" cy="18" r="3" fill="#EDEAE0" />
              <circle cx="25" cy="11" r="2" fill="#7FA650" />
            </svg>
            <div>
              <span className="font-editorial text-lg tracking-wider text-[#EDEAE0] group-hover:text-[#E5A93B] transition-colors">
                GHOST STREET
              </span>
              <span className="block text-[10px] font-mono-tech uppercase tracking-[0.22em] text-[#8E9289]">
                Acoustic Archive
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                      isActive
                        ? "bg-[#181B19] text-[#E5A93B] border border-[#2D322E]"
                        : "text-[#B5B8AF] hover:text-[#EDEAE0] hover:bg-[#121413]"
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            {(user?.role === "admin" || user?.role === "moderator") && (
              <>
                <Link
                  to="/moderation"
                  className="inline-flex items-center gap-1 rounded-md border border-[#C85A32]/40 bg-[#C85A32]/10 px-2.5 py-1.5 text-xs font-mono-tech text-[#F08C67] hover:bg-[#C85A32]/20"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Moderation
                </Link>
                {user.role === "admin" && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5A93B]/40 bg-[#E5A93B]/10 px-2.5 py-1.5 text-xs font-mono-tech text-[#E5A93B] hover:bg-[#E5A93B]/20"
                  >
                    Admin
                  </Link>
                )}
              </>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 rounded-md border border-[#262A27] bg-[#121413] px-3 py-1.5 text-xs text-[#EDEAE0] hover:border-[#E5A93B]/60"
                >
                  <User className="h-3.5 w-3.5 text-[#7FA650]" />
                  <span>{user.displayName}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-md px-2.5 py-1.5 text-xs text-[#8E9289] hover:text-[#EDEAE0] cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="px-3 py-1.5 text-sm text-[#EDEAE0] hover:text-[#E5A93B]">
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-[#C85A32] px-3.5 py-1.5 text-sm font-medium text-[#EDEAE0] hover:bg-[#D9683F]"
                >
                  Join Archive
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="lg:hidden rounded-md border border-[#262A27] p-2 text-[#EDEAE0]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-[#262A27] bg-[#0A0B0A] px-4 py-4 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
                    location.pathname === item.to ? "bg-[#181B19] text-[#E5A93B]" : "text-[#EDEAE0]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="border-t border-[#262A27] pt-3 flex flex-wrap gap-2">
              {user ? (
                <>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-md border border-[#262A27] px-3 py-1.5 text-xs"
                  >
                    Profile ({user.displayName})
                  </Link>
                  <Link
                    to="/my-capsules"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-md border border-[#262A27] px-3 py-1.5 text-xs"
                  >
                    My Capsules
                  </Link>
                  <Link
                    to="/my-discoveries"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-md border border-[#262A27] px-3 py-1.5 text-xs"
                  >
                    My Discoveries
                  </Link>
                  {(user.role === "admin" || user.role === "moderator") && (
                    <Link
                      to="/moderation"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-md border border-[#C85A32]/50 px-3 py-1.5 text-xs text-[#F08C67]"
                    >
                      Moderation
                    </Link>
                  )}
                  {user.role === "admin" && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-md border border-[#E5A93B]/50 px-3 py-1.5 text-xs text-[#E5A93B]"
                    >
                      Admin
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="rounded-md px-3 py-1.5 text-xs text-[#8E9289]"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-md border border-[#262A27] px-4 py-2 text-sm"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-md bg-[#C85A32] px-4 py-2 text-sm font-medium"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {backendError && (
        <div role="alert" className="border-b border-[#C85A32]/40 bg-[#C85A32]/15 px-4 py-2 text-center text-xs text-[#F4B49D]">
          {backendError}
        </div>
      )}

      <main id="main-content" className="flex-1 pb-20 lg:pb-0">
        {children}
      </main>

      {/* Mobile Phone Environment Bottom Game Dock */}
      <nav
        aria-label="Mobile quick game dock"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#262A27] bg-[#0A0B0A]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <NavLink
            to="/radar"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10px] font-mono-tech ${
                isActive ? "text-[#E5A93B]" : "text-[#8E9289]"
              }`
            }
          >
            <Radio className="h-4 w-4" />
            <span>Radar</span>
          </NavLink>

          <NavLink
            to="/nearby"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10px] font-mono-tech ${
                isActive ? "text-[#E5A93B]" : "text-[#8E9289]"
              }`
            }
          >
            <Compass className="h-4 w-4" />
            <span>Echoes</span>
          </NavLink>

          <NavLink
            to="/create"
            aria-label="Create voice capsule"
            className="flex flex-col items-center justify-center -mt-4"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#C85A32] text-[#EDEAE0] shadow-[0_0_18px_rgba(200,90,50,0.55)] border-2 border-[#0A0B0A]">
              <Mic className="h-5 w-5" />
            </span>
            <span className="mt-0.5 text-[10px] font-mono-tech text-[#EDEAE0]">Drop</span>
          </NavLink>

          <NavLink
            to="/qr"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10px] font-mono-tech ${
                isActive ? "text-[#E5A93B]" : "text-[#8E9289]"
              }`
            }
          >
            <QrCode className="h-4 w-4" />
            <span>QR Scan</span>
          </NavLink>

          <NavLink
            to={user ? "/profile" : "/login"}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10px] font-mono-tech ${
                isActive ? "text-[#E5A93B]" : "text-[#8E9289]"
              }`
            }
          >
            <User className="h-4 w-4" />
            <span>{user ? "Vault" : "Log In"}</span>
          </NavLink>
        </div>
      </nav>

      <footer className="border-t border-[#262A27] bg-[#0A0B0A] pt-10 pb-24 lg:pb-10 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl grid gap-8 sm:grid-cols-2 lg:grid-cols-4 text-xs text-[#8E9289]">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="font-editorial text-base text-[#EDEAE0]">GHOST STREET</span>
              <Badge variant="muted">v1 · Zero-Budget MVP</Badge>
            </div>
            <p className="leading-relaxed">
              The city has a memory. Discoverable voices anchored to safe public streets—never
              pin maps, never background tracking.
            </p>
            <p className="text-[11px] text-[#666A63]">
              Free-tier notice: long-term storage relies on free hosting availability and creator
              backups. Always download a personal copy of long-term capsules.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono-tech uppercase tracking-wider text-[#EDEAE0] mb-2">Explore</p>
            <Link to="/about" className="block hover:text-[#E5A93B]">About Ghost Street</Link>
            <Link to="/onboarding" className="block hover:text-[#E5A93B]">How Permissions Work</Link>
            <Link to="/radar" className="block hover:text-[#E5A93B]">Open Ghost Radar</Link>
            <Link to="/share" className="block hover:text-[#E5A93B]">Radar Share Cards</Link>
            <Link to="/capsules/one-year" className="block hover:text-[#E5A93B]">1-Year Time Capsules</Link>
            <Link to="/capsules/three-year" className="block hover:text-[#E5A93B]">3-Year Time Capsules</Link>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono-tech uppercase tracking-wider text-[#EDEAE0] mb-2">Account & Safety</p>
            <Link to="/my-capsules" className="block hover:text-[#E5A93B]">My Created Capsules</Link>
            <Link to="/my-discoveries" className="block hover:text-[#E5A93B]">My Discoveries</Link>
            <Link to="/settings/privacy" className="block hover:text-[#E5A93B]">Privacy & Data Export</Link>
            <Link to="/settings/delete-account" className="block hover:text-[#E5A93B]">Delete Account</Link>
            <Link to="/report" className="block hover:text-[#E5A93B]">Report Content</Link>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono-tech uppercase tracking-wider text-[#EDEAE0] mb-2">Compliance (India-First)</p>
            <Link to="/legal/privacy" className="block hover:text-[#E5A93B]">Privacy Policy (DPDP Draft)</Link>
            <Link to="/legal/terms" className="block hover:text-[#E5A93B]">Terms & Conditions</Link>
            <Link to="/legal/guidelines" className="block hover:text-[#E5A93B]">Community Guidelines</Link>
            <Link to="/contact" className="block hover:text-[#E5A93B]">Grievance Officer & Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
