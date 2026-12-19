import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CloudRain, Mic, Sparkles, Timer, X } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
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
  const { triggerSonarPing } = useWorld();
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (forceOpen) {
      setIdx(0);
      setOpen(true);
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
  }, [forceOpen, pathname]);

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
    triggerSonarPing(0, 0, true);
    navigate("/radar");
  }

  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Quick guide to Vanrah and Vems"
      className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)] rounded-3xl border border-[#B4F0CB] bg-white/95 text-[#0C1A12] p-4 sm:p-5 shadow-[0_24px_70px_-14px_rgba(12,26,18,0.22)] backdrop-blur-2xl"
    >
      {/* Top story-style progress bars */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="grid grid-cols-3 gap-1.5 flex-1">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              aria-label={`Card ${i + 1}`}
              onClick={() => setIdx(i as 0 | 1 | 2)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i <= idx ? "bg-[#16A357]" : "bg-[#E5F7EC]"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close quick guide"
          className="rounded-full p-1 text-[#486053] hover:bg-[#EAF7EF] hover:text-[#0C1A12] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {idx === 0 && (
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE8EE] px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
            <Sparkles className="h-3 w-3 text-[#D96888]" />
            meet vanrah
          </div>
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            A vem is a voice hidden at a real spot.
          </h2>
          <p className="text-xs sm:text-sm text-[#486053] leading-relaxed">
            <strong>Kov</strong> is home, <strong>Vems</strong> finds voices nearby, <strong>Tiv</strong> records &amp; hides one, and <strong>Vyr</strong> scans street tags.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => triggerSonarPing(0, 0, true)}
              className="border-[#16A357]/35 bg-[#EAF7EF] text-[#0C1A12] hover:bg-[#B4F0CB]"
            >
              Ripple Bubble
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIdx(1)}
              className="ml-auto bg-[#0C1A12] text-white hover:bg-[#193324]"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {idx === 1 && (
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
            how to drop a vem
          </div>
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            Three taps. Total control.
          </h2>
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
            <div className="rounded-2xl bg-[#EAF7EF] p-2.5 space-y-1">
              <Mic className="h-4 w-4 mx-auto text-[#16A357]" />
              <span>Record 60s</span>
            </div>
            <div className="rounded-2xl bg-[#EAF7EF] p-2.5 space-y-1">
              <CloudRain className="h-4 w-4 mx-auto text-[#16A357]" />
              <span>Auto Sky</span>
            </div>
            <div className="rounded-2xl bg-[#EAF7EF] p-2.5 space-y-1">
              <Timer className="h-4 w-4 mx-auto text-[#16A357]" />
              <span>Any Timer</span>
            </div>
          </div>
          <p className="text-xs text-[#486053]">
            Record in rain to lock it to rain. Pick any daily hours or wait timer (minutes, days, months, or years).
          </p>
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setIdx(0)}
              className="text-xs font-semibold text-[#486053] hover:text-[#0C1A12] cursor-pointer"
            >
              Back
            </button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIdx(2)}
              className="bg-[#0C1A12] text-white hover:bg-[#193324]"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {idx === 2 && (
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#0C1A12]">
            you&apos;re in
          </div>
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            Ready to hunt your first vem?
          </h2>
          <p className="text-xs sm:text-sm text-[#486053] leading-relaxed">
            Try Demo Walk indoors right away, or hit the center <strong>+ Tiv</strong> button to hide a vem on your street.
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={dismiss}
              className="px-2 text-xs font-semibold text-[#486053] hover:text-[#0C1A12] cursor-pointer"
            >
              Explore Kov
            </button>
            <Button
              type="button"
              size="sm"
              onClick={goFindVems}
              className="flex-1 bg-[#16A357] text-white hover:bg-[#128949]"
            >
              Find vems near me
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </aside>
  );
}
