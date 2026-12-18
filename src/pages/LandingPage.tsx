import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  CloudRain,
  Clock,
  Compass,
  Mic,
  Play,
  Radio,
  ShieldCheck,
  CalendarClock,
  QrCode,
  Sparkles,
} from "lucide-react";
import { HeroScene3D } from "@/components/HeroScene3D";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function LandingPage() {
  return (
    <div className="divide-y divide-[#1D201E]">
      {/* FULL-SCREEN INTERACTIVE 3D GAME TITLE STAGE */}
      <section className="relative min-h-[calc(100dvh-60px)] flex flex-col justify-between overflow-hidden px-4 py-6 sm:px-6 sm:py-10">
        {/* Live 3D Three.js Field */}
        <HeroScene3D />

        {/* Subtle radial dark vignette so HUD typography stays ultra crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0B0A]/80 via-transparent to-[#0A0B0A]/95"
        />

        {/* Top Game HUD Telemetry Strip */}
        <div className="relative z-10 mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 rounded-full border border-[#2D322E] bg-[#0A0B0A]/80 backdrop-blur-sm px-3 py-1 text-[11px] font-mono-tech text-[#EDEAE0]">
            <span className="h-2 w-2 rounded-full bg-[#7FA650] animate-pulse" />
            <span>SIGNAL FIELD // ACTIVE</span>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="amber" className="bg-[#0A0B0A]/80 backdrop-blur-sm">
              DRAG / SWIPE TO ORBIT 3D CORE
            </Badge>
          </div>
        </div>

        {/* Centerpiece Game Entry Overlay */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="relative z-10 mx-auto w-full max-w-4xl text-center space-y-5 my-auto py-8"
        >
          <p className="text-[11px] font-mono-tech uppercase tracking-[0.32em] text-[#E5A93B]">
            Acoustic Urban Exploration · India Launch
          </p>

          <h1 className="font-editorial text-4xl sm:text-6xl lg:text-7xl tracking-tight leading-[1.02] text-[#EDEAE0] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            THE CITY HAS A MEMORY.
          </h1>

          <p className="mx-auto max-w-xl text-sm sm:text-lg text-[#D1CEC3] leading-relaxed font-editorial drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            Somewhere around you, someone left a voice. Some messages are waiting for the rain.
            Others are waiting for years.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link to="/radar">
              <Button size="lg" variant="default" className="shadow-[0_0_25px_rgba(200,90,50,0.45)]">
                <Play className="h-4 w-4 fill-current" />
                ENTER GHOST STREET
              </Button>
            </Link>
            <a href="#how-discovery-works">
              <Button size="lg" variant="outline" className="bg-[#0A0B0A]/80 backdrop-blur-sm">
                HOW IT WORKS
              </Button>
            </a>
            <Link to="/create">
              <Button size="lg" variant="amber">
                <Mic className="h-4 w-4" />
                DROP A VOICE
              </Button>
            </Link>
          </div>
        </motion.div>

        {/* Bottom Tactical Loadout Mode Strip */}
        <div className="relative z-10 mx-auto w-full max-w-6xl grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {[
            {
              code: "01 // RADAR",
              title: "3D Echo Hunting",
              meta: "25m Lock · No Map Pins",
              to: "/radar",
              icon: Radio,
              accent: "border-[#7FA650]/45 hover:border-[#7FA650]",
            },
            {
              code: "02 // WEATHER",
              title: "Rain & Fog Seals",
              meta: "Live METAR Verification",
              to: "/nearby",
              icon: CloudRain,
              accent: "border-[#E5A93B]/40 hover:border-[#E5A93B]",
            },
            {
              code: "03 // NIGHT",
              title: "01:00–03:00 Window",
              meta: "Server-Clock Enforced",
              to: "/countdowns",
              icon: Clock,
              accent: "border-[#C85A32]/45 hover:border-[#C85A32]",
            },
            {
              code: "04 // VAULTS",
              title: "1–3 Year Capsules",
              meta: "Letters to the Future",
              to: "/capsules/three-year",
              icon: CalendarClock,
              accent: "border-[#2D322E] hover:border-[#EDEAE0]/60",
            },
          ].map((slot) => {
            const Icon = slot.icon;
            return (
              <Link
                key={slot.code}
                to={slot.to}
                className={`group rounded-lg border ${slot.accent} bg-[#0A0B0A]/82 backdrop-blur-md p-3 sm:p-4 transition-transform duration-200 hover:-translate-y-0.5`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-tech text-[#8E9289]">
                  <span>{slot.code}</span>
                  <Icon className="h-3.5 w-3.5 text-[#E5A93B]" />
                </div>
                <p className="mt-1.5 font-editorial text-base sm:text-lg text-[#EDEAE0] group-hover:text-[#E5A93B]">
                  {slot.title}
                </p>
                <p className="text-[11px] text-[#8E9289]">{slot.meta}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* MISSION BRIEFING (HOW DISCOVERY WORKS) */}
      <section id="how-discovery-works" className="px-4 py-14 sm:px-6 bg-[#0C0D0C]">
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-mono-tech uppercase tracking-[0.22em] text-[#C85A32]">
                Field Manual · 3 Steps
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#EDEAE0]">
                Play the street—not a pin map.
              </h2>
            </div>
            <Link to="/onboarding" className="text-xs font-mono-tech text-[#E5A93B] hover:underline">
              FULL SENSOR &amp; PERMISSIONS GUIDE →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                step: "PHASE 01",
                title: "Scan in 3D",
                body: "Orbit the 3D hologram with your finger or mouse. Faint ash crystals warm to amber and rust as you walk closer.",
                icon: Compass,
              },
              {
                step: "PHASE 02",
                title: "Lock at 25 Metres",
                body: "Enter the green 25m inner ring—or scan a physical plaque on /qr—to verify proximity on our server.",
                icon: Sparkles,
              },
              {
                step: "PHASE 03",
                title: "Crack the Seal",
                body: "Listen inside the 3D acoustic player immediately, or wait for rain, fog, 1 AM stillness, or future anniversaries.",
                icon: QrCode,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-lg border border-[#262A27] bg-[#121413] p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono-tech text-[#E5A93B]">{item.step}</span>
                    <Icon className="h-4 w-4 text-[#C85A32]" />
                  </div>
                  <h3 className="font-editorial text-xl text-[#EDEAE0]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#8E9289] leading-relaxed">{item.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SAFETY, MODERATION & FREE-TIER HONESTY BAR */}
      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-6xl rounded-xl border border-[#262A27] bg-[#121413] p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono-tech text-[#7FA650]">
              <ShieldCheck className="h-4 w-4" />
              MODERATED ARCHIVE · ZERO PAID APIS · INDIA-FIRST PRIVACY
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#EDEAE0]">
              Every voice is human-reviewed before appearing on any street.
            </h2>
            <p className="text-xs sm:text-sm text-[#8E9289]">
              Exact coordinates stay private on the server. Test the full 3D radar right now in{" "}
              <strong className="text-[#E5A93B]">Demo Mode</strong> on your phone or laptop without
              stepping outside.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/radar">
              <Button size="lg">Launch 3D Radar</Button>
            </Link>
            <Link to="/register">
              <Button size="lg" variant="outline">Create Account</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
