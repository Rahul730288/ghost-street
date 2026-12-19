import { useEffect, useState } from "react";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import {
  Compass,
  Clock,
  HelpCircle,
  Moon,
  Plus,
  QrCode,
  Radio,
  Search,
  Share2,
  Sun,
  X,
} from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { unlockTypeLabel } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenGuide: () => void;
}

export function CommandPalette({ open, onOpenChange, onOpenGuide }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { signals, setSelectedSignalId, theme, toggleTheme } = useWorld();
  const [query, setQuery] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  function go(to: string, signalId?: string) {
    if (signalId) setSelectedSignalId(signalId);
    onOpenChange(false);
    setQuery("");
    navigate(to);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search vems and quick actions"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0C1A12]/30 px-4 pt-16 sm:pt-24 backdrop-blur-sm"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-[26px] vanrah-card shadow-2xl"
      >
        <Command label="Command Menu" className="w-full">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-soft)] px-4 py-3">
            <Search className="h-4 w-4 text-[var(--accent-emerald)] shrink-0" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Search vems, rain seals, or actions..."
              className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close search"
              className="rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Command.List className="max-h-[340px] overflow-y-auto p-2 space-y-2 text-sm">
            <Command.Empty className="py-8 text-center text-xs text-[var(--ink-secondary)]">
              No matching vems or pages found.
            </Command.Empty>

            <Command.Group
              heading="Nearby & Demo Vems"
              className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]"
            >
              {signals.slice(0, 8).map((sig) => (
                <Command.Item
                  key={sig.id}
                  value={`${sig.title} ${sig.category} ${sig.hintPreview || ""}`}
                  onSelect={() => go(sig.withinDiscoveryRange ? `/discover/${sig.id}` : "/radar", sig.id)}
                  className="mt-1 flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-[var(--ink-primary)] aria-selected:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-xs sm:text-sm">{sig.title}</div>
                    <div className="truncate text-[11px] text-[var(--ink-secondary)]">
                      ~{sig.approxMeters}m · {unlockTypeLabel(sig.unlockType, sig.weatherCondition)}
                    </div>
                  </div>
                  <Radio className="h-3.5 w-3.5 text-[var(--accent-emerald)] shrink-0" />
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Quick Actions"
              className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]"
            >
              {[
                { label: "Find Vems Near Me", icon: Compass, action: () => go("/radar") },
                { label: "Drop a New Vem", icon: Plus, action: () => go("/create") },
                { label: "Scan Physical QR Plaque", icon: QrCode, action: () => go("/qr") },
                { label: "Sealed Time Vaults", icon: Clock, action: () => go("/countdowns") },
                { label: "Share Story Card", icon: Share2, action: () => go("/share") },
                {
                  label: "How Vanrah Works",
                  icon: HelpCircle,
                  action: () => {
                    onOpenChange(false);
                    onOpenGuide();
                  },
                },
                {
                  label: theme === "day" ? "Switch to Night Mint" : "Switch to Light Mint",
                  icon: theme === "day" ? Moon : Sun,
                  action: () => {
                    toggleTheme();
                    onOpenChange(false);
                  },
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.label}
                    value={item.label}
                    onSelect={item.action}
                    className="mt-1 flex items-center gap-2.5 rounded-2xl px-3 py-2 text-xs sm:text-sm font-medium text-[var(--ink-primary)] aria-selected:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Icon className="h-4 w-4 text-[var(--accent-emerald)]" />
                    <span>{item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
