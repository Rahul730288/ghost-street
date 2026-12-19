import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowRight, CloudRain, Mic, Radio, Sparkles, Timer, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const GUIDE_KEY = "vanrah_vem_guide_v1";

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
        const t = window.setTimeout(() => setOpen(true), 500);
        return () => clearTimeout(t);
      }
    } catch {
      // ignore storage errors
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

  function goToSlide(nextIndex: number) {
    setIdx(nextIndex);
    emblaApi?.scrollTo(nextIndex);
  }

  function dismiss() {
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

  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Quick guide to Vanrah and Vems"
      className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)] rounded-[28px] border border-[var(--border-glass)] bg-white/95 dark:bg-[#14231B]/95 text-[var(--ink-primary)] p-4 sm:p-5 shadow-[0_24px_70px_-14px_rgba(12,26,18,0.22)] backdrop-blur-2xl"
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

      {/* Smooth Swipeable Embla Track */}
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {/* Slide 1 */}
          <div className="min-w-full pr-1 space-y-2.5" aria-hidden={idx !== 0}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE8EE] px-2.5 py-0.5 text-[11px] font-bold text-[#9C3E57]">
              <Sparkles className="h-3 w-3" />
              meet Vanrah
            </div>
            <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
              A vem is a voice hidden at a real spot.
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
              Only someone standing at your chosen place — or matching real weather and your timer — can unlock and listen.
            </p>
          </div>

          {/* Slide 2 */}
          <div className="min-w-full pr-1 space-y-2.5" aria-hidden={idx !== 1}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
              how to drop a vem
            </div>
            <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
              Three taps. Total control.
            </h2>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <Mic className="h-4 w-4 mx-auto text-[#16A357]" />
                <span>Record 60s</span>
              </div>
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <CloudRain className="h-4 w-4 mx-auto text-[#16A357]" />
                <span>Auto Sky</span>
              </div>
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-2.5 space-y-1">
                <Timer className="h-4 w-4 mx-auto text-[#16A357]" />
                <span>Any Timer</span>
              </div>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Record outside in rain to seal to rain. Pick any daily hours or wait timer (minutes, days, months, or years).
            </p>
          </div>

          {/* Slide 3 */}
          <div className="min-w-full pr-1 space-y-2.5" aria-hidden={idx !== 2}>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
              you&apos;re in
            </div>
            <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
              Ready to hunt your first vem?
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
              Try Demo Walk indoors right away, or tap Drop to hide a voice at your favorite spot.
            </p>
          </div>
        </div>
      </div>

      {/* Single Clean Action Bar */}
      <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)]">
        {idx === 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={dismiss}>
            Skip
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
          <Button
            type="button"
            size="sm"
            onClick={goFindVems}
            className="flex-1 bg-[#16A357] text-white hover:bg-[#128949]"
          >
            <Radio className="h-3.5 w-3.5" />
            Find vems near me
          </Button>
        )}
      </div>
    </aside>
  );
}
