import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, X, Sparkles } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { Button } from "@/components/ui/button";

export interface SpotlightStep {
  selector: string;
  title: string;
  description: string;
  badge: string;
  isWorldCenter?: boolean;
}

const TOUR_STEPS: SpotlightStep[] = [
  {
    selector: '[data-tour="world"]',
    badge: "3D World",
    title: "Spin & tap the sound monument",
    description:
      "Drag anywhere to orbit around nearby voice orbs. Tap the monument to send a ripple wave, or tap any floating orb to preview a memory.",
    isWorldCenter: true,
  },
  {
    selector: '[data-tour="nav-weather"]',
    badge: "Live Weather",
    title: "Automatic regional weather",
    description:
      "Sooril reads real live weather in your area right here. Go outside in rain and record — your voice locks to that exact real sky.",
  },
  {
    selector: '[data-tour="nav-radar"]',
    badge: "Listen",
    title: "Explore voices around you",
    description:
      "Tap Explore to discover memories hidden within 25 metres. Indoors? Turn on Demo Walk to test distance locks right from your sofa.",
  },
  {
    selector: '[data-tour="nav-create"]',
    badge: "Create",
    title: "Drop a voice memory",
    description:
      "Tap + to record or upload audio, pick any daily hours (morning, evening, midnight), or set a timer down to exact minutes, days, or years.",
  },
  {
    selector: '[data-tour="nav-qr"]',
    badge: "Street Tags",
    title: "Scan a Sooril tag",
    description:
      "Found a sticker on a cafe bench or park wall? Scan it here to jump straight to the hidden audio connected to that spot.",
  },
  {
    selector: '[data-tour="nav-auth"]',
    badge: "Your Account",
    title: "Sign in to save & publish",
    description:
      "Tap here to sign in, keep track of voices you discovered, download personal audio backups, and manage your privacy anytime.",
  },
];

const TOUR_KEY = "sooril_spotlight_done_v1";

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SpotlightTour({
  forceOpen,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const { pathname } = useLocation();
  const { triggerSonarPing } = useWorld();
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);

  useEffect(() => {
    if (forceOpen) {
      setStepIdx(0);
      setOpen(true);
      return;
    }
    if (pathname !== "/") return;
    try {
      if (localStorage.getItem(TOUR_KEY) !== "1") {
        const timer = window.setTimeout(() => setOpen(true), 450);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage error
    }
  }, [forceOpen, pathname]);

  const activeStep = TOUR_STEPS[stepIdx];

  // Measure target bounding box cleanly on step change / resize / scroll
  useEffect(() => {
    if (!open) return;

    function measure() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (activeStep.isWorldCenter) {
        const size = Math.min(vw * 0.62, vh * 0.44, 340);
        setRect({
          left: (vw - size) / 2,
          top: (vh - size) / 2 - 22,
          width: size,
          height: size,
        });
        return;
      }

      const el = document.querySelector(activeStep.selector) as HTMLElement | null;
      if (!el) {
        setRect({
          left: vw / 2 - 60,
          top: vh / 2 - 30,
          width: 120,
          height: 60,
        });
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect({ left: vw / 2 - 50, top: 80, width: 100, height: 40 });
        return;
      }
      const pad = 7;
      setRect({
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(vw - 8, r.width + pad * 2),
        height: Math.min(vh - 8, r.height + pad * 2),
      });
    }

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [activeStep, open]);

  function closeTour() {
    setOpen(false);
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      // ignore
    }
    onClose?.();
  }

  function nextStep() {
    if (stepIdx === 0) triggerSonarPing(0, 0, true);
    if (stepIdx < TOUR_STEPS.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      closeTour();
    }
  }

  if (!open || !rect) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardW = Math.min(340, vw - 24);
  const targetCenterX = rect.left + rect.width / 2;
  const placeBelow = rect.top + rect.height / 2 < vh * 0.52;

  const cardLeft = Math.max(12, Math.min(vw - cardW - 12, targetCenterX - cardW / 2));
  const cardTop = placeBelow
    ? Math.min(vh - 230, rect.top + rect.height + 16)
    : Math.max(14, rect.top - 210);

  const arrowLeft = Math.max(18, Math.min(cardW - 30, targetCenterX - cardLeft - 7));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sooril Guided Tour"
      className="fixed inset-0 z-50"
    >
      {/* Invisible backdrop click to stay clean without accidental dismiss */}
      <div className="fixed inset-0 bg-transparent" onClick={closeTour} />

      {/* True Spotlight Cutout Highlighting The Real UI Control */}
      <div
        aria-hidden="true"
        style={{
          top: `${rect.top}px`,
          left: `${rect.left}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        }}
        className={`pointer-events-none fixed transition-all duration-300 ease-out border-2 border-[#F0502E] spotlight-cutout ${
          activeStep.isWorldCenter ? "rounded-full" : "rounded-2xl"
        }`}
      />

      {/* Crisp White Coach-Mark Popover Bubble */}
      <div
        style={{
          width: `${cardW}px`,
          left: `${cardLeft}px`,
          top: `${cardTop}px`,
        }}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-50 rounded-3xl bg-white text-[#17161C] p-5 shadow-[0_24px_70px_-10px_rgba(17,16,22,0.42)] transition-all duration-300"
      >
        {/* Pointer Triangle pointing directly at highlighted element */}
        <span
          aria-hidden="true"
          style={{ left: `${arrowLeft}px` }}
          className={`absolute h-3.5 w-3.5 rotate-45 bg-white ${
            placeBelow ? "-top-1.5" : "-bottom-1.5"
          }`}
        />

        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0502E]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#F0502E]">
            <Sparkles className="h-3 w-3" />
            {activeStep.badge} · {stepIdx + 1}/{TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={closeTour}
            aria-label="Skip guided tour"
            className="rounded-full p-1 text-[#84838E] hover:bg-[#EFECE5] hover:text-[#17161C] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="font-display text-lg font-bold tracking-tight text-[#17161C]">
          {activeStep.title}
        </h3>
        <p className="mt-1.5 text-sm text-[#5E5D68] leading-relaxed">
          {activeStep.description}
        </p>

        {/* Progress dots + Controls */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.badge}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? "w-5 bg-[#F0502E]" : "w-1.5 bg-[#17161C]/15"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="text-[#5E5D68] hover:text-[#17161C] hover:bg-[#EFECE5]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            ) : (
              <button
                type="button"
                onClick={closeTour}
                className="px-2.5 py-1 text-xs font-semibold text-[#84838E] hover:text-[#17161C] cursor-pointer"
              >
                Skip
              </button>
            )}
            <Button type="button" size="sm" onClick={nextStep}>
              {stepIdx === TOUR_STEPS.length - 1 ? "Got it!" : "Next"}
              {stepIdx < TOUR_STEPS.length - 1 && <ArrowRight className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
