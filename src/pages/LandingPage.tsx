import { Link, useNavigate } from "react-router-dom";
import { useWorld } from "@/context/WorldContext";

export function LandingPage() {
  const navigate = useNavigate();
  const { triggerSonarPing } = useWorld();

  function handleTuneIn() {
    triggerSonarPing(0, -10.5, true);
    navigate("/radar");
  }

  return (
    <div className="relative min-h-[calc(100dvh-3rem)] flex flex-col justify-end px-4 pb-24 pt-10 sm:px-8 sm:pb-28 pointer-events-none">
      {/* Keep center 65% of viewport completely unobstructed for the 3D rainy Indian street */}
      <div className="mx-auto w-full max-w-7xl flex flex-col items-start justify-end">
        <div className="pointer-events-auto max-w-lg space-y-3.5 rounded-xl bg-[#06080d]/35 backdrop-blur-[2px] p-3 sm:p-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.04em] leading-[0.98] text-[#edf2f7] chromatic-title">
            VANRAH
            <span className="block text-xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#3de8ff] mt-1">
              THE WRONG COACH
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[#edf2f7]/88 leading-snug max-w-md">
            Voices stay where you leave them. Locked to rain, night, or time.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            {/* Tactical Crosshair CTA Button */}
            <button
              type="button"
              onClick={handleTuneIn}
              className="group relative inline-flex items-center justify-center px-6 py-3 font-mono-tech text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#3de8ff] bg-[#06080d]/85 border border-[#3de8ff]/60 hover:bg-[#3de8ff]/18 hover:border-[#3de8ff] hover:scale-[1.02] transition-all cursor-pointer shadow-[0_0_24px_rgba(61,232,255,0.22)]"
            >
              {/* Crosshair corner ticks */}
              <span className="absolute -top-1 -left-1 h-2 w-2 border-t-2 border-l-2 border-[#3de8ff]" />
              <span className="absolute -top-1 -right-1 h-2 w-2 border-t-2 border-r-2 border-[#3de8ff]" />
              <span className="absolute -bottom-1 -left-1 h-2 w-2 border-b-2 border-l-2 border-[#3de8ff]" />
              <span className="absolute -bottom-1 -right-1 h-2 w-2 border-b-2 border-r-2 border-[#3de8ff]" />
              [ TUNE IN ]
            </button>

            <div className="flex items-center gap-4 text-xs font-mono-tech text-[#7a889b]">
              <Link to="/onboarding" className="hover:text-[#edf2f7] transition-colors">
                How it works
              </Link>
              <span>·</span>
              <Link to="/create" className="hover:text-[#3de8ff] transition-colors">
                Drop a Voice
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
