import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import {
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Mic,
  Pause,
  Play,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const GUIDE_KEY = "vanrah_vem_guide_v1";

function buildSampleChimeDataUrl() {
  if (typeof window === "undefined") return "";
  const sampleRate = 8000;
  const durationSeconds = 3;
  const numSamples = sampleRate * durationSeconds;
  const dataSize = numSamples * 2;
  const buf = new Uint8Array(44 + dataSize);
  const view = new DataView(buf.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const f = t < 1 ? 392 : t < 2 ? 493.88 : 587.33;
    const env = Math.min(1, t / 0.12) * Math.min(1, (durationSeconds - t) / 0.35);
    const wave = 0.45 * Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * (f * 1.5) * t);
    view.setInt16(44 + i * 2, Math.round(wave * env * 12000), true);
  }
  let bin = "";
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

export function VemStoryGuide({
  forceOpen,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });

  // Interactive demo session preview state (Step 1)
  const [sampleMethod, setSampleMethod] = useState<"mic" | "file">("mic");
  const [sampleLock, setSampleLock] = useState<"rain" | "timer">("rain");
  const [sampleCap, setSampleCap] = useState<"1" | "5" | "25">("5");

  // Live playable audio sample inside Step 3
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingSample, setPlayingSample] = useState(false);

  useEffect(() => {
    if (forceOpen) {
      setIdx(0);
      setOpen(true);
      emblaApi?.scrollTo(0, true);
      return;
    }
    if (pathname !== "/") return;
    try {
      if (localStorage.getItem(GUIDE_KEY) !== "1") {
        const t = window.setTimeout(() => setOpen(true), 450);
        return () => clearTimeout(t);
      }
    } catch {
      // ignore
    }
  }, [forceOpen, pathname, emblaApi]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setIdx(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("select", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi, onSelect]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  function goToSlide(nextIndex: number) {
    setIdx(nextIndex);
    emblaApi?.scrollTo(nextIndex);
  }

  function dismiss() {
    audioRef.current?.pause();
    setPlayingSample(false);
    setOpen(false);
    try {
      localStorage.setItem(GUIDE_KEY, "1");
    } catch {
      // ignore
    }
    onClose?.();
  }

  function goFindVems() {
    dismiss();
    navigate("/radar");
  }

  function goDropVem() {
    dismiss();
    navigate("/create");
  }

  async function toggleSampleListen() {
    if (!audioRef.current) {
      const a = new Audio(buildSampleChimeDataUrl());
      a.onended = () => setPlayingSample(false);
      a.onpause = () => setPlayingSample(false);
      audioRef.current = a;
    }
    if (playingSample) {
      audioRef.current.pause();
      setPlayingSample(false);
    } else {
      audioRef.current.currentTime = 0;
      await audioRef.current.play().catch(() => {});
      setPlayingSample(true);
    }
  }

  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Quick guide to Vanrah and Vems"
      className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,450px)] rounded-[28px] border border-[var(--border-glass)] bg-white/96 dark:bg-[#14231B]/96 text-[var(--ink-primary)] p-4 sm:p-5 shadow-[0_26px_76px_-14px_rgba(12,26,18,0.28)] backdrop-blur-2xl"
    >
      {/* Top Progress Dots */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="grid grid-cols-3 gap-1.5 flex-1">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              aria-label={`Card ${i + 1}`}
              onClick={() => goToSlide(i)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i <= idx ? "bg-[#16A357]" : "bg-[#E5F7EC] dark:bg-[#223C2F]"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close quick guide"
          className="rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Interactive Walkthrough Session */}
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {/* Step 1: How to Create a Vem */}
          <div className="min-w-full pr-1 space-y-3" aria-hidden={idx !== 0}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE8EE] px-2.5 py-0.5 text-[11px] font-bold text-[#9C3E57]">
              <Sparkles className="h-3 w-3" />
              Step 1 · How to create a vem
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
              A vem is a voice hidden at a real spot.
            </h2>

            {/* Mini interactive try-it creator bar */}
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-3 space-y-2 text-[11px]">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSampleMethod("mic")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                    sampleMethod === "mic" ? "bg-[#16A357] text-white" : "bg-white text-[#0C1A12]"
                  }`}
                >
                  <Mic className="h-3 w-3" /> Mic
                </button>
                <button
                  type="button"
                  onClick={() => setSampleMethod("file")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                    sampleMethod === "file" ? "bg-[#16A357] text-white" : "bg-white text-[#0C1A12]"
                  }`}
                >
                  <Upload className="h-3 w-3" /> Upload Audio
                </button>
                <button
                  type="button"
                  onClick={() => setSampleLock(sampleLock === "rain" ? "timer" : "rain")}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-[#0C1A12] cursor-pointer"
                >
                  <CloudRain className="h-3 w-3 text-[#16A357]" />
                  {sampleLock === "rain" ? "Lock: Live Rain" : "Lock: 7-Day Timer"}
                </button>
                <button
                  type="button"
                  onClick={() => setSampleCap(sampleCap === "1" ? "5" : sampleCap === "5" ? "25" : "1")}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FCE8EE] px-2.5 py-1 font-semibold text-[#9C3E57] cursor-pointer"
                >
                  <Users className="h-3 w-3" />
                  {sampleCap} {sampleCap === "1" ? "listener" : "listeners"}
                </button>
              </div>
              <p className="text-[var(--ink-secondary)] leading-snug">
                Preview: <strong>{sampleMethod === "mic" ? "60s voice note" : "MP3/WAV upload"}</strong> ·{" "}
                {sampleLock === "rain" ? "stamped with live regional sky" : "opens on your countdown"} ·{" "}
                stops after <strong>{sampleCap}</strong> listen{sampleCap === "1" ? "" : "s"}.
              </p>
            </div>
          </div>

          {/* Step 2: How to Upload & Auto-Delete */}
          <div className="min-w-full pr-1 space-y-3" aria-hidden={idx !== 1}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/60 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
              Step 2 · How upload &amp; server cleanup work
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
              Three taps. Total control.
            </h2>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <Upload className="h-4 w-4 mx-auto text-[#16A357]" />
                <span>Private Upload</span>
              </div>
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <Users className="h-4 w-4 mx-auto text-[#16A357]" />
                <span>Listener Cap</span>
              </div>
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <Trash2 className="h-4 w-4 mx-auto text-[#D46B8B]" />
                <span>Auto-Deletes</span>
              </div>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Pick any duration &amp; max listeners when dropping. When those spots fill or time expires, Vanrah removes the audio from the server automatically—or delete it anytime from My Drops.
            </p>
          </div>

          {/* Step 3: How to Listen to Someone's Vem */}
          <div className="min-w-full pr-1 space-y-3" aria-hidden={idx !== 2}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/60 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
              Step 3 · How to listen to someone&apos;s vem
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
              Ready to hunt your first vem?
            </h2>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-subtle)] p-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                  Sample Banyan Tree Echo
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  Tap play to hear how a vem unlocks within 25m
                </div>
              </div>
              <button
                type="button"
                onClick={() => void toggleSampleListen()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#16A357] px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:bg-[#128949]"
              >
                {playingSample ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playingSample ? "Playing" : "Hear Sample"}
              </button>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Walk into the 25m ring on <strong>Find Vems</strong> (or try Demo Walk indoors) to unlock &amp; play real street voices.
            </p>
          </div>
        </div>
      </div>

      {/* Single Clean Action Bar */}
      <div className="mt-4 flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-soft)]">
        {idx === 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={goDropVem}>
            <Plus className="h-3.5 w-3.5" />
            Try Dropping
          </Button>
        ) : (
          <button
            type="button"
            onClick={() => goToSlide(idx - 1)}
            className="px-2 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Back
          </button>
        )}

        {idx < 2 ? (
          <Button
            type="button"
            size="sm"
            onClick={() => goToSlide(idx + 1)}
            className="bg-[#0C1A12] text-white hover:bg-[#193324]"
          >
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" onClick={dismiss}>
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A357]" />
              Done
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={goFindVems}
              className="bg-[#16A357] text-white hover:bg-[#128949]"
            >
              <Radio className="h-3.5 w-3.5" />
              Find vems
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
