import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  SensorPermissionControls,
  querySensorStates,
} from "@/components/SensorPermissionControls";
import { Button } from "@/components/ui/button";

export function SensorSetupModal() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) {
      setOpen(false);
      return;
    }

    let pending = false;
    try {
      pending = sessionStorage.getItem("vanrah_sensor_prompt_pending") === "1";
    } catch {
      pending = false;
    }
    if (!pending) return;

    try {
      sessionStorage.removeItem("vanrah_sensor_prompt_pending");
    } catch {
      // ignore
    }

    let cancelled = false;
    void querySensorStates(user.id).then((states) => {
      if (cancelled) return;
      if (states.location !== "granted" || states.microphone !== "granted") {
        setOpen(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!open || !user) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sensor-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A12]/45 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-[28px] vanrah-card p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB] px-3 py-0.5 text-[11px] font-bold text-[#0C1A12]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A357]" />
              Quick Sensor Setup
            </span>
            <h2
              id="sensor-setup-title"
              className="font-display text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)] pt-1"
            >
              Ready to drop &amp; discover vems?
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Allow Location and Microphone once now so you can drop voice notes at your spot right away.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close setup prompt"
            className="rounded-full p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <SensorPermissionControls onBothReady={() => setTimeout(() => setOpen(false), 600)} />

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
            Continue to Vanrah
          </Button>
        </div>
      </div>
    </div>
  );
}
