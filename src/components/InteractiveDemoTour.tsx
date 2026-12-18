import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, CloudRain, Clock, Radio, Sliders, X, Waves } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { Button } from "@/components/ui/button";

const TOUR_STORAGE_KEY = "vanrah_demo_tour_done_v1";

export function InteractiveDemoTour({
  forceOpen,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    bootDone,
    tunedFreqMhz,
    setTunedFreqMhz,
    triggerSonarPing,
    soundEnabled,
    toggleSound,
  } = useWorld();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [pingTested, setPingTested] = useState(false);

  // Auto-launch once on first landing-page visit after the brief boot sweep
  useEffect(() => {
    if (forceOpen) {
      setOpen(true);
      setStep(0);
      return;
    }
    if (!bootDone || pathname !== "/") return;
    try {
      const seen = localStorage.getItem(TOUR_STORAGE_KEY);
      if (seen !== "1") {
        const timer = window.setTimeout(() => setOpen(true), 250);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [bootDone, forceOpen, pathname]);

  function dismissTour() {
    setOpen(false);
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    onClose?.();
  }

  function handleSendDemoPing() {
    if (!soundEnabled) {
      void toggleSound();
    }
    triggerSonarPing(0, -10.5, true);
    setPingTested(true);
  }

  function finishToRadar() {
    dismissTour();
    triggerSonarPing(0, -10.5, true);
    navigate("/radar");
  }

  if (!open) return null;

  const isMatched = Math.abs(tunedFreqMhz - 104.2) < 0.8;

  return (
    <aside
      role="dialog"
      aria-label="Interactive Vanrah Walkthrough"
      className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-6 sm:w-[400px] z-40 rounded-2xl border border-[#00f0ff]/35 bg-[#04050a]/88 backdrop-blur-2xl p-4 sm:p-5 shadow-[0_18px_60px_rgba(0,0,0,0.85),0_0_30px_rgba(0,240,255,0.12)]"
    >
      {/* Top Progress Strip */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#00f0ff] shadow-[0_0_10px_#00f0ff]" />
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#00f0ff]">
            PLAYABLE DEMO · 0{step + 1} / 03
          </span>
        </div>

        <button
          type="button"
          onClick={dismissTour}
          aria-label="Skip interactive demo"
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono-tech uppercase text-[#8b9bb4] hover:text-[#f4f7fb] hover:bg-white/5 cursor-pointer"
        >
          Skip
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Step Indicator Bars */}
      <div className="grid grid-cols-3 gap-1.5 my-3">
        {[0, 1, 2].map((idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Demo step ${idx + 1}`}
            onClick={() => setStep(idx as 0 | 1 | 2)}
            className={`h-1 rounded-full transition-all cursor-pointer ${
              step === idx
                ? "bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]"
                : idx < step
                  ? "bg-[#00f0ff]/45"
                  : "bg-white/12"
            }`}
          />
        ))}
      </div>

      {/* Step Body */}
      {step === 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono-tech text-[#f4f7fb]">
            <Waves className="h-4 w-4 text-[#00f0ff] shrink-0" />
            <h2 className="font-display text-base font-bold uppercase tracking-tight">
              Ping The Street
            </h2>
          </div>
          <p className="text-xs text-[#8b9bb4] leading-relaxed">
            No boring pin maps here. Tap anywhere on the wet lane to fire a live sonar pulse and expose hidden voices around you.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant={pingTested ? "acid" : "default"}
              onClick={handleSendDemoPing}
              className="flex-1"
            >
              {pingTested ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  SONAR SENT — TRY NEXT
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5" />
                  SEND SONAR PING
                </>
              )}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setStep(1)}>
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono-tech text-[#f4f7fb]">
              <Sliders className="h-4 w-4 text-[#00f0ff] shrink-0" />
              <h2 className="font-display text-base font-bold uppercase tracking-tight">
                Lock To 104.2 MHz
              </h2>
            </div>
            <span
              className={`font-mono-tech text-xs font-bold ${
                isMatched ? "text-[#00f0ff]" : "text-[#ff3366]"
              }`}
            >
              {tunedFreqMhz.toFixed(1)} MHz
            </span>
          </div>

          <p className="text-xs text-[#8b9bb4] leading-relaxed">
            Scrub the receiver slider. Once you lock onto an echo frequency within 25 metres, its tape decrypts.
          </p>

          <div className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-2">
            <input
              type="range"
              min={88.0}
              max={108.0}
              step={0.1}
              value={tunedFreqMhz}
              aria-label="Demo FM Frequency Slider"
              onChange={(e) => setTunedFreqMhz(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] font-mono-tech">
              <span className="text-[#8b9bb4]">88.0</span>
              <span className={isMatched ? "text-[#00f0ff]" : "text-[#ffb347]"}>
                {isMatched ? "SIGNAL LOCKED // PLATFORM 4" : "TARGET → 104.2 MHz"}
              </span>
              <span className="text-[#8b9bb4]">108.0</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setStep(2)}>
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono-tech text-[#f4f7fb]">
            <Clock className="h-4 w-4 text-[#ff3366] shrink-0" />
            <h2 className="font-display text-base font-bold uppercase tracking-tight">
              Locked To Moment Or Time
            </h2>
          </div>

          <p className="text-xs text-[#8b9bb4] leading-relaxed">
            Drop a voice capsule pinned to your street. Set a weather trigger, late-night window, or multi-year seal—then export a 9:16 Story Card.
          </p>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-mono-tech">
            <div className="rounded-lg border border-[#00f0ff]/35 bg-[#00f0ff]/8 px-2 py-1.5 text-[#00f0ff]">
              <CloudRain className="h-3.5 w-3.5 mx-auto mb-1" />
              RAIN LOCK
            </div>
            <div className="rounded-lg border border-[#ff3366]/40 bg-[#ff3366]/10 px-2 py-1.5 text-[#ff668c]">
              <Clock className="h-3.5 w-3.5 mx-auto mb-1" />
              1–3 AM
            </div>
            <div className="rounded-lg border border-[#ffb347]/40 bg-[#ffb347]/10 px-2 py-1.5 text-[#ffb347]">
              <Radio className="h-3.5 w-3.5 mx-auto mb-1" />
              1–3 YRS
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button type="button" size="sm" variant="acid" onClick={finishToRadar} className="flex-1">
              ENTER LIVE RADAR
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </aside>
  );
}
