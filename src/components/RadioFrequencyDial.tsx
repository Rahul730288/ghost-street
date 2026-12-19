import { useMemo } from "react";
import { Radio } from "lucide-react";
import { useWorld } from "@/context/WorldContext";
import { soundEngine } from "@/lib/soundEngine";

export function RadioFrequencyDial() {
  const { signals, tunedFreqMhz, setTunedFreqMhz, setSelectedSignalId, triggerSonarPing } = useWorld();

  const nearestMatch = useMemo(() => {
    let best = signals[0] || null;
    let bestDiff = Infinity;
    for (const s of signals) {
      const d = Math.abs(s.frequencyMhz - tunedFreqMhz);
      if (d < bestDiff) {
        bestDiff = d;
        best = s;
      }
    }
    return { signal: best, diff: bestDiff };
  }, [signals, tunedFreqMhz]);

  const signalLock01 = Math.max(0, Math.min(1, 1 - nearestMatch.diff / 1.8));
  const locked = nearestMatch.diff <= 0.4 && Boolean(nearestMatch.signal);

  function handleChange(nextFreq: number) {
    setTunedFreqMhz(nextFreq);
    const closest = signals.reduce(
      (best, cur) =>
        Math.abs(cur.frequencyMhz - nextFreq) < Math.abs(best.frequencyMhz - nextFreq) ? cur : best,
      signals[0]
    );
    const diff = closest ? Math.abs(closest.frequencyMhz - nextFreq) : 10;
    const prox = Math.max(0, Math.min(1, 1 - diff / 1.8));
    soundEngine.setRadioDialScrub(true, prox);

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      if (diff <= 0.25) navigator.vibrate(18);
      else if (Math.round(nextFreq * 10) % 5 === 0) navigator.vibrate(8);
    }

    if (closest && diff <= 0.45) {
      setSelectedSignalId(closest.id);
    }
  }

  function handleRelease() {
    soundEngine.setRadioDialScrub(false, 0);
    if (locked) {
      triggerSonarPing(0, -10.5, false);
    }
  }

  return (
    <div className="rounded-3xl sooril-glass p-4 sm:p-5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 text-[var(--accent-coral)]">
          <Radio className="h-3.5 w-3.5" />
          FM BAND TUNER
        </span>
        <span className="text-[var(--ink-primary)] font-bold tabular-nums">
          {tunedFreqMhz.toFixed(1)} <span className="text-[var(--ink-secondary)] font-normal">MHz</span>
        </span>
      </div>

      {/* Signal Notch Track */}
      <div className="relative pt-1 pb-2">
        <div className="relative h-7 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="absolute inset-0 flex justify-between px-2 items-end pb-1 pointer-events-none">
            {Array.from({ length: 21 }, (_, idx) => (
              <span
                key={idx}
                className={`w-px ${idx % 5 === 0 ? "h-3 bg-[var(--ink-muted)]" : "h-1.5 bg-[var(--border-strong)]"}`}
              />
            ))}
          </div>

          {signals.map((sig) => {
            const pct = ((sig.frequencyMhz - 88.0) / 20.0) * 100;
            const isClose = Math.abs(sig.frequencyMhz - tunedFreqMhz) <= 0.45;
            return (
              <button
                key={sig.id}
                type="button"
                title={`${sig.title} (${sig.frequencyMhz.toFixed(1)} MHz)`}
                onClick={() => handleChange(sig.frequencyMhz)}
                style={{ left: `${pct}%` }}
                className={`absolute top-1.5 -translate-x-1/2 h-2.5 w-2.5 rounded-full transition-transform cursor-pointer ${
                  isClose ? "bg-[var(--accent-emerald)] scale-125" : "bg-[var(--accent-coral)]"
                }`}
              />
            );
          })}

          <div
            style={{ left: `${((tunedFreqMhz - 88.0) / 20.0) * 100}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 -translate-x-1/2 bg-[var(--accent-coral)]"
          />
        </div>

        <input
          type="range"
          min={88.0}
          max={108.0}
          step={0.1}
          value={tunedFreqMhz}
          aria-label="Tune radio frequency in MHz"
          onChange={(e) => handleChange(Number(e.target.value))}
          onMouseUp={handleRelease}
          onTouchEnd={handleRelease}
          onBlur={handleRelease}
          className="mt-2.5 w-full accent-[var(--accent-coral)] cursor-ew-resize"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-medium min-w-0">
        <span className="text-[var(--ink-secondary)] shrink-0">88.0</span>
        <span className={`truncate min-w-0 text-center ${locked ? "text-[var(--accent-emerald)] font-semibold" : "text-[var(--ink-secondary)]"}`}>
          {locked && nearestMatch.signal
            ? `Tuned to: ${nearestMatch.signal.title}`
            : `Signal ${Math.round(signalLock01 * 100)}%`}
        </span>
        <span className="text-[var(--ink-secondary)] shrink-0">108.0</span>
      </div>
    </div>
  );
}
