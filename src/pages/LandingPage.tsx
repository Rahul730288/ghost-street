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
    <div className="relative min-h-[calc(100dvh-3rem)] flex flex-col justify-end px-4 pb-24 pt-10 sm:px-10 sm:pb-28 pointer-events-none">
      {/* Bottom vignette legibility gradient so hero text pops over neon wet street without boxes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#04050a]/95 via-[#04050a]/55 to-transparent"
      />

      {/* Keep center 70% of viewport completely unobstructed for the 3D neon monsoon street */}
      <div className="relative mx-auto w-full max-w-7xl flex flex-col items-start justify-end">
        <div className="pointer-events-auto max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 text-[10px] font-mono-tech uppercase tracking-[0.22em] text-[#00f0ff]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]" />
            TAP STREET TO PING SONAR
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-[-0.04em] leading-[0.94] text-[#f4f7fb] chromatic-title">
            VANRAH
            <span className="block text-xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#00f0ff] mt-1.5">
              THE WRONG COACH
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[#f4f7fb]/85 leading-relaxed max-w-sm">
            Voices stay where you leave them. Locked to rain, night, or time.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleTuneIn}
              className="group relative inline-flex items-center justify-center rounded-full px-7 py-3 font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-[#04050a] bg-[#00f0ff] hover:bg-[#70f8ff] hover:scale-[1.03] transition-all cursor-pointer shadow-[0_0_28px_rgba(0,240,255,0.45)]"
            >
              [ TUNE IN ]
            </button>

            <div className="flex items-center gap-3 text-xs font-mono-tech text-[#8b9bb4]">
              <Link to="/onboarding" className="hover:text-[#f4f7fb] transition-colors">
                How it works
              </Link>
              <span className="text-white/25">·</span>
              <Link to="/create" className="hover:text-[#ff3366] transition-colors">
                Drop a Voice
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
