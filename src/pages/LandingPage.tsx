import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Plus } from "lucide-react";
import { useWorld } from "@/context/WorldContext";

export function LandingPage() {
  const navigate = useNavigate();
  const { triggerSonarPing } = useWorld();

  function handleFindVems() {
    triggerSonarPing(0, 0, true);
    navigate("/radar");
  }

  return (
    <div className="relative min-h-[calc(100dvh-4rem)] flex flex-col justify-between px-4 pb-24 pt-5 sm:px-8 sm:pb-28 pointer-events-none">
      {/* Subtle Top Micro-Hint — Leaves Center 3D Liquid Sphere 100% Open */}
      <div className="mx-auto w-full max-w-6xl flex justify-center">
        <button
          type="button"
          onClick={() => triggerSonarPing(0, 0, true)}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full vanrah-card px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer transition-transform hover:scale-[1.03]"
        >
          <span className="h-2 w-2 rounded-full bg-[#F29CB5] animate-pulse" />
          tap the moment to ripple
        </button>
      </div>

      {/* Slim Bottom Hero — Keeps the 3D snowy park confession diorama completely open! */}
      <div className="mx-auto w-full max-w-xl pointer-events-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.045em] leading-[1.0] text-[var(--ink-primary)]">
            hide a <span className="text-[#16A357]">vem</span>.
          </h1>
          <p className="text-sm sm:text-base font-medium text-[var(--ink-secondary)]">
            voices locked to real places, live sky, or any timer.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleFindVems}
            className="inline-flex items-center gap-2 rounded-full bg-[#0C1A12] px-6 py-3 text-sm font-bold text-white shadow-[0_12px_28px_-8px_rgba(12,26,18,0.45)] hover:scale-[1.03] transition-transform cursor-pointer"
          >
            <span className="h-2 w-2 rounded-full bg-[#F29CB5]" />
            Find vems
            <ArrowRight className="h-4 w-4" />
          </button>

          <Link
            to="/create"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#B4F0CB] via-[#B4F0CB] to-[#FAD9E3] px-6 py-3 text-sm font-bold text-[#0C1A12] shadow-[0_10px_24px_-8px_rgba(22,163,87,0.34)] hover:scale-[1.03] transition-all"
          >
            <Plus className="h-4 w-4" />
            Tiv a vem
          </Link>
        </div>
      </div>
    </div>
  );
}
