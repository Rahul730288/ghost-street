import { useEffect, useState } from "react";
import { X, Sparkles, Radio } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { Button } from "@/components/ui/button";

export function BootSequenceOverlay() {
  const { bootDone, skipBoot, reducedMotion } = useWorld();
  const [freq, setFreq] = useState(88.0);

  useEffect(() => {
    if (bootDone || reducedMotion) return;
    const start = performance.now();
    const duration = 900; // <= 1.0s fast skippable boot sequence
    let raf = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setFreq(88.0 + p * (104.2 - 88.0));
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        skipBoot();
      }
    };
    raf = requestAnimationFrame(step);

    const safety = window.setTimeout(skipBoot, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(safety);
    };
  }, [bootDone, reducedMotion, skipBoot]);

  if (bootDone) return null;

  return (
    <div
      role="status"
      aria-label="Tuning frequency"
      onClick={skipBoot}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#04050a]/65 backdrop-blur-[2px] p-5 cursor-pointer select-none"
    >
      {/* Phosphor Scanline */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-0.5 bg-[#00f0ff]/75 shadow-[0_0_24px_#00f0ff] boot-scanline" />

      <div className="flex items-center justify-between text-[11px] font-mono-tech text-[#00f0ff]">
        <span>VANRAH // BOOT</span>
        <button type="button" onClick={skipBoot} className="text-[#8b9bb4] hover:text-[#f4f7fb]">
          [ SKIP ]
        </button>
      </div>

      <div className="my-auto text-center space-y-2">
        <p className="text-[11px] font-mono-tech uppercase tracking-[0.35em] text-[#8b9bb4]">
          LOCKING SIGNAL BAND
        </p>
        <p className="font-mono-tech text-3xl sm:text-5xl font-semibold text-[#00f0ff] drop-shadow-[0_0_18px_rgba(0,240,255,0.45)]">
          TUNING {freq.toFixed(1)} MHz
        </p>
      </div>

      <div className="text-center text-[10px] font-mono-tech text-[#8b9bb4]">
        TAP ANYWHERE TO SKIP
      </div>
    </div>
  );
}

export function SecretGlitchEchoModal() {
  const { secretGlitchOpen, setSecretGlitchOpen, triggerSonarPing } = useWorld();
  if (!secretGlitchOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Secret Glitch Echo Unlocked"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
    >
      <div className="relative w-full max-w-md rounded-xl border border-[#3de8ff]/60 bg-[#06080d]/95 p-6 shadow-[0_0_45px_rgba(61,232,255,0.22)] space-y-4">
        <button
          type="button"
          onClick={() => setSecretGlitchOpen(false)}
          aria-label="Close Glitch Echo"
          className="absolute right-4 top-4 text-[#7a889b] hover:text-[#edf2f7] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-2 text-[11px] font-mono-tech uppercase tracking-widest text-[#3de8ff]">
          <Sparkles className="h-4 w-4" />
          HIDDEN TRANSMITTER // LAMP #02 SURGE
        </div>

        <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[#edf2f7]">
          GLITCH ECHO — 108.9 MHz
        </h2>

        <p className="text-sm text-[#b9c3d1] leading-relaxed">
          You tapped the flickering sodium streetlight three times. Beneath its ballast hum sits
          an unindexed creator fragment:
        </p>

        <blockquote className="rounded border-l-2 border-[#3de8ff] bg-[#0b0f17] p-3.5 font-mono-tech text-xs text-[#edf2f7] leading-relaxed">
          “02:14 IST — Whenever the monsoon shorts this pole, someone’s old voicemail still cycles
          between the transformer sparks. Keep listening between the puddles.”
        </blockquote>

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              triggerSonarPing(4.5, -14.0, true);
              setSecretGlitchOpen(false);
            }}
          >
            <Radio className="h-4 w-4" />
            Ping Corridor &amp; Close
          </Button>
        </div>
      </div>
    </div>
  );
}
