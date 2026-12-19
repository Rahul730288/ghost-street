import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Plus, CloudSun, Radio } from "lucide-react";
import { useWorld } from "@/context/WorldContext";

export function LandingPage() {
  const navigate = useNavigate();
  const { triggerSonarPing, weatherLabel, tempLabel, signals } = useWorld();

  function handleFindVems() {
    triggerSonarPing(0, 0, true);
    navigate("/radar");
  }

  return (
    <div className="relative min-h-[calc(100dvh-4rem)] flex flex-col justify-between px-4 pb-24 pt-4 sm:px-8 sm:pb-26 pointer-events-none">
      {/* Subtle Top Pill Hint — Leaves Floating 3D Anime Island 100% Open */}
      <div className="mx-auto w-full max-w-6xl flex justify-center">
        <button
          type="button"
          onClick={() => triggerSonarPing(0, 0, true)}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full vanrah-card px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer transition-transform hover:scale-[1.03]"
        >
          <span className="h-2 w-2 rounded-full bg-[#F29CB5] animate-pulse" />
          drag to orbit · tap to ripple
        </button>
      </div>

      {/* Dribbble-Inspired Bottom Bento Strip — Compact, Airy & Thumb-Friendly */}
      <div className="mx-auto w-full max-w-3xl pointer-events-auto">
        <div className="grid gap-2.5 sm:grid-cols-12 items-stretch">
          {/* Primary Hero Pill Card */}
          <div className="sm:col-span-8 rounded-3xl vanrah-card px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.04em] leading-none text-[var(--ink-primary)]">
                hide a <span className="text-[#16A357]">vem</span>.
              </h1>
              <p className="mt-1 text-xs font-medium text-[var(--ink-secondary)]">
                voices locked to real places, live sky &amp; any timer
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleFindVems}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0C1A12] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(12,26,18,0.45)] hover:scale-[1.03] transition-transform cursor-pointer"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#F29CB5]" />
                Find vems
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <Link
                to="/create"
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#B4F0CB] via-[#B4F0CB] to-[#FAD9E3] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0C1A12] shadow-[0_8px_20px_-8px_rgba(22,163,87,0.34)] hover:scale-[1.03] transition-all"
              >
                <Plus className="h-3.5 w-3.5" />
                Drop a vem
              </Link>
            </div>
          </div>

          {/* 2 Compact Bento Status Tiles (Desktop + Tablet) */}
          <div className="hidden sm:grid sm:col-span-4 grid-cols-2 gap-2.5">
            <div className="rounded-3xl vanrah-card p-3 flex flex-col justify-between">
              <CloudSun className="h-4 w-4 text-[#16A357]" />
              <div>
                <div className="text-[11px] font-bold text-[var(--ink-primary)] truncate">
                  {weatherLabel}
                </div>
                <div className="text-[10px] text-[var(--ink-secondary)]">
                  {tempLabel !== "—" ? tempLabel : "Live sky"}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFindVems}
              className="rounded-3xl vanrah-card p-3 flex flex-col justify-between text-left hover:scale-[1.02] transition-transform cursor-pointer"
            >
              <Radio className="h-4 w-4 text-[#F29CB5]" />
              <div>
                <div className="text-[11px] font-bold text-[var(--ink-primary)]">
                  {signals.length} vems
                </div>
                <div className="text-[10px] text-[var(--ink-secondary)]">nearby</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
