import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Mic, Sparkles } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { Button } from "@/components/ui/button";

export function LandingPage() {
  const navigate = useNavigate();
  const { triggerSonarPing, weatherLabel, tempLabel } = useWorld();

  function handleExplore() {
    triggerSonarPing(0, 0, true);
    navigate("/radar");
  }

  return (
    <div className="relative min-h-[calc(100dvh-3.75rem)] flex flex-col justify-between px-4 pb-24 pt-5 sm:px-10 sm:pb-28 pointer-events-none">
      {/* Subtle Top Greeting Pill */}
      <div className="mx-auto w-full max-w-7xl flex items-center justify-between">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full sooril-glass px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-emerald)]" />
          <span>Drag to spin · Tap rings to ripple</span>
        </div>
        <button
          type="button"
          onClick={() => triggerSonarPing(0, 0, true)}
          className="pointer-events-auto hidden sm:inline-flex items-center gap-1.5 rounded-full sooril-glass px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-coral)] hover:scale-[1.03] transition-transform cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Send Ripple
        </button>
      </div>

      {/* Bottom Editorial Hero Anchor (center 3D monument stays completely open!) */}
      <div className="mx-auto w-full max-w-7xl flex flex-col items-start justify-end">
        <div className="pointer-events-auto max-w-lg rounded-3xl sooril-glass p-5 sm:p-7 space-y-3.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-coral)]">
            <span>sooril</span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span className="text-[var(--ink-secondary)]">
              Live sky: {weatherLabel}{tempLabel !== "—" ? ` ${tempLabel}` : ""}
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.04em] leading-[1.02] text-[var(--ink-primary)]">
            Leave a voice.
            <span className="block text-[var(--accent-coral)]">
              Let the place keep it.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[var(--ink-secondary)] leading-relaxed max-w-md">
            Drop audio memories locked to a real spot, the live weather right now, any time of day,
            or your own timer from minutes to years.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button type="button" size="lg" onClick={handleExplore}>
              Start Exploring
              <ArrowRight className="h-4 w-4" />
            </Button>

            <Link to="/create">
              <Button type="button" size="lg" variant="outline">
                <Mic className="h-4 w-4 text-[var(--accent-coral)]" />
                Drop a Voice
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
