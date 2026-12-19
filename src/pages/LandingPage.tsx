import { Link } from "react-router-dom";
import { ArrowUpRight, Plus, Radio } from "lucide-react";
import heroListenerImg from "@/assets/hero-listener.jpg";
import { useWorld } from "@/context/WorldContext";

export function LandingPage() {
  const { weatherLabel, tempLabel, signals, theme } = useWorld();
  const isNight = theme === "night";

  return (
    <div className="relative min-h-[calc(100dvh-5rem)] md:min-h-[640px] flex flex-col justify-between px-4 sm:px-8 md:pl-20 md:pr-7 pt-2 sm:pt-4 pb-24 md:pb-6 overflow-hidden">
      {/* Upper Editorial Hero Stage */}
      <div className="relative flex-1 flex flex-col md:block">
        {/* Stacked Display Headline Left of Character (Mirrors Dribbble 24670514) */}
        <div className="relative z-20 max-w-md pt-1 sm:pt-4 md:pt-8">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/80 dark:bg-[#172920]/80 border border-[var(--border-glass)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-blush-deep)]" />
            Street Voice Archive · Free &amp; Open
          </p>

          <h1 className="mt-3 font-display text-[36px] sm:text-[46px] lg:text-[54px] font-extrabold uppercase leading-[0.94] tracking-[-0.03em] text-[var(--ink-primary)]">
            VOICES IN
            <br />
            SILENT <span className="font-serif-brand italic font-semibold text-[#16A357] px-0.5">声</span>
            <br />
            STREETS
          </h1>

          <p className="mt-3 max-w-[300px] sm:max-w-xs text-xs sm:text-sm font-medium text-[var(--ink-secondary)] leading-relaxed">
            Hide a vem at a real spot — sealed to rain, daily hours, or any future date.
          </p>
        </div>

        {/* Center 2D Editorial Anime Illustration Overlapping Behind Frosted Bottom Bento Cards */}
        <div
          className="relative z-10 mx-auto -mt-2 -mb-8 md:my-0 md:absolute md:left-1/2 md:-translate-x-[36%] md:bottom-[58px] lg:bottom-[42px] pointer-events-none select-none flex justify-center"
        >
          <div
            className={`relative transition-all duration-300 ${
              isNight
                ? "rounded-t-full bg-gradient-to-b from-[#EDF8F1]/90 via-[#FAFDFB]/85 to-transparent p-2"
                : ""
            }`}
          >
            <img
              src={heroListenerImg}
              alt="Listener wearing headphones waiting for quiet street echoes"
              className={`hero-art-fade h-[285px] sm:h-[360px] md:h-[475px] lg:h-[535px] w-auto object-contain ${
                isNight ? "rounded-t-full" : "mix-blend-multiply"
              }`}
            />
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Frosted Bento Row (Signature of Dribbble 24670514) */}
      <div className="relative z-20 grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-4 items-end">
        {/* Card 1: Left Action ("Explore, listen, and LISTEN -> Find vems ↗") */}
        <div className="col-span-1 sm:col-span-4 rounded-[24px] sm:rounded-[28px] vanrah-bento-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-5">
          <div>
            <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)]">
              Explore, walk, and
            </p>
            <h2 className="mt-0.5 font-display text-xl sm:text-[26px] font-extrabold tracking-tight text-[var(--ink-primary)]">
              LISTEN
            </h2>
          </div>

          <Link
            to="/radar"
            className="group flex w-full items-center justify-between gap-2 rounded-full bg-white dark:bg-[#15251D] pl-3.5 sm:pl-5 pr-1.5 py-1.5 text-xs sm:text-sm font-bold text-[var(--ink-primary)] shadow-sm hover:scale-[1.02] transition-transform"
          >
            <span>Find vems</span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#B4F0CB] text-[#0C1A12] group-hover:bg-[#16A357] group-hover:text-white transition-colors">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        {/* Card 2: Center Connected Dual-Tile Status ("Live Radar" — mirrors "Complete: 120 / 350") */}
        <div className="col-span-2 order-3 sm:order-none sm:col-span-4 rounded-[24px] sm:rounded-[28px] vanrah-bento-glass p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] sm:text-xs font-semibold text-[var(--ink-secondary)]">
              Live Field
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#16A357]">
              <Radio className="h-3 w-3" />
              Active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            <Link
              to="/radar"
              className="group relative rounded-2xl bg-white/95 dark:bg-[#15251D]/95 p-3 shadow-xs hover:scale-[1.02] transition-transform"
            >
              <span className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#B4F0CB] text-[#0C1A12]">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
              <div className="font-display text-2xl sm:text-[26px] font-extrabold leading-none text-[var(--ink-primary)]">
                {signals.length}
              </div>
              <div className="mt-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                Vems Nearby
              </div>
            </Link>

            <Link
              to="/countdowns"
              className="group relative sm:-mt-3 rounded-2xl bg-white/95 dark:bg-[#15251D]/95 p-3 shadow-xs hover:scale-[1.02] transition-transform"
            >
              <span className="absolute bottom-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#FAD9E3] text-[#9C3E57]">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-none text-[var(--ink-primary)] truncate">
                {tempLabel !== "—" ? tempLabel : "Open"}
              </div>
              <div className="mt-1 pr-6 text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                {weatherLabel}
              </div>
            </Link>
          </div>
        </div>

        {/* Card 3: Right Action ("Speak, seal, and HIDE ONE -> Drop a vem ↗") */}
        <div className="col-span-1 sm:col-span-4 rounded-[24px] sm:rounded-[28px] vanrah-bento-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-5">
          <div>
            <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)]">
              Record a voice and
            </p>
            <h2 className="mt-0.5 font-display text-xl sm:text-[26px] font-extrabold tracking-tight text-[var(--ink-primary)]">
              HIDE ONE
            </h2>
          </div>

          <Link
            to="/create"
            className="group flex w-full items-center justify-between gap-2 rounded-full bg-white dark:bg-[#15251D] pl-3.5 sm:pl-5 pr-1.5 py-1.5 text-xs sm:text-sm font-bold text-[var(--ink-primary)] shadow-sm hover:scale-[1.02] transition-transform"
          >
            <span>Drop a vem</span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#B4F0CB] to-[#FAD9E3] text-[#0C1A12] group-hover:brightness-95 transition-all">
              <Plus className="h-4 w-4" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
