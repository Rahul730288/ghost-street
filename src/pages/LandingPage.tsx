import { Link } from "react-router-dom";
import { ArrowUpRight, Plus, Radio } from "lucide-react";
import heroListenerImg from "@/assets/hero-listener.webp";
import { useWorld } from "@/context/WorldContext";

export function LandingPage() {
  const { weatherLabel, tempLabel, signals } = useWorld();

  return (
    <div className="relative min-h-[calc(100dvh-5rem)] md:min-h-[660px] flex flex-col justify-between px-4 sm:px-8 md:pl-20 md:pr-7 pt-2 sm:pt-4 pb-24 md:pb-6 overflow-hidden">
      {/* Upper Editorial Hero Stage */}
      <div className="relative flex-1 flex flex-col md:block">
        {/* Stacked Display Headline Left of Character (Mirrors Dribbble 24670514) */}
        <div className="relative z-20 max-w-[380px] pt-1 sm:pt-4 md:pt-8">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/85 dark:bg-[#172920]/85 border border-[var(--border-glass)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] shadow-xs backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-blush-deep)]" />
            Street Voice Archive · Free &amp; Open
          </p>

          <h1 className="mt-3 font-display text-[34px] sm:text-[42px] lg:text-[48px] font-extrabold uppercase leading-[0.95] tracking-[-0.03em] text-[var(--ink-primary)]">
            VOICES IN
            <br />
            SILENT <span className="font-serif-brand italic font-semibold text-[#16A357] px-0.5">声</span>
            <br />
            STREETS
          </h1>

          <p className="mt-3 max-w-[290px] sm:max-w-[320px] text-xs sm:text-sm font-medium text-[var(--ink-secondary)] leading-relaxed">
            Hide a vem at a real spot — sealed to rain, daily hours, or any future date.
          </p>
        </div>

        {/* Center Transparent 2D Editorial Anime Portrait Overlapping Behind Bottom Frosted Bento Cards */}
        <div
          className="relative z-10 mx-auto -mt-2 -mb-8 md:my-0 md:absolute md:left-[56%] md:-translate-x-1/2 md:bottom-[72px] lg:bottom-[58px] pointer-events-none select-none flex justify-center"
        >
          <img
            src={heroListenerImg}
            alt="Listener wearing headphones waiting for quiet street echoes"
            className="hero-art-fade h-[280px] sm:h-[345px] md:h-[430px] lg:h-[470px] w-auto object-contain drop-shadow-[0_18px_36px_rgba(12,26,18,0.10)]"
          />
        </div>
      </div>

      {/* Bottom 3-Column Frosted Bento Row (Signature of Dribbble 24670514) */}
      <div className="relative z-20 grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-4 items-end">
        {/* Card 1: Left Action ("Explore, walk, and LISTEN -> Find vems ↗") */}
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

        {/* Card 2: Center Connected Dual-Tile Status ("Live Field" — mirrors "Complete: 120 / 350") */}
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
              className="group relative rounded-2xl bg-white dark:bg-[#15251D] p-3 shadow-xs hover:scale-[1.02] transition-transform"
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
              className="group relative sm:-mt-3 rounded-2xl bg-white dark:bg-[#15251D] p-3 shadow-xs hover:scale-[1.02] transition-transform"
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

        {/* Card 3: Right Action ("Record a voice and HIDE ONE -> Drop a vem ↗") */}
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
