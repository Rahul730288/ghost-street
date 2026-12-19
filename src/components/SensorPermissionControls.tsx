import { useEffect, useState } from "react";
import { CheckCircle2, MapPin, Mic, AlertCircle } from "lucide-react";
import { ghostApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useWorld } from "@/context/WorldContext";
import { Button } from "@/components/ui/button";

export type SensorPermState = "prompt" | "granted" | "denied" | "unsupported";

export async function querySensorStates(uid?: string): Promise<{
  location: SensorPermState;
  microphone: SensorPermState;
}> {
  let location: SensorPermState =
    typeof navigator !== "undefined" && "geolocation" in navigator ? "prompt" : "unsupported";
  let microphone: SensorPermState =
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function"
      ? "prompt"
      : "unsupported";

  if (typeof navigator !== "undefined" && navigator.permissions?.query) {
    try {
      const geo = await navigator.permissions.query({ name: "geolocation" as PermissionName });
      if (geo.state === "granted" || geo.state === "denied") location = geo.state;
    } catch {
      // ignore unsupported permission queries
    }
    try {
      const mic = await navigator.permissions.query({ name: "microphone" as PermissionName });
      if (mic.state === "granted" || mic.state === "denied") microphone = mic.state;
    } catch {
      // Safari / Firefox fallback handled via localStorage marker
    }
  }

  try {
    if (microphone === "prompt" && localStorage.getItem(`vanrah_mic_ok_${uid || "anon"}`) === "1") {
      microphone = "granted";
    }
  } catch {
    // ignore storage errors
  }

  return { location, microphone };
}

export function SensorPermissionControls({
  onBothReady,
}: {
  onBothReady?: () => void;
}) {
  const { user, setUser } = useAuth();
  const { refreshLiveWeather } = useWorld();
  const [locState, setLocState] = useState<SensorPermState>("prompt");
  const [micState, setMicState] = useState<SensorPermState>("prompt");
  const [busyLoc, setBusyLoc] = useState(false);
  const [busyMic, setBusyMic] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void querySensorStates(user?.id).then((res) => {
      if (!active) return;
      setLocState(res.location);
      setMicState(res.microphone);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (locState === "granted" && micState === "granted" && onBothReady) {
      onBothReady();
    }
  }, [locState, micState, onBothReady]);

  async function allowLocation() {
    setStatusMsg(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocState("unsupported");
      return;
    }
    setBusyLoc(true);
    try {
      await new Promise<void>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void refreshLiveWeather(pos.coords.latitude, pos.coords.longitude, "Your GPS", "gps");
            resolve();
          },
          (err) => reject(err),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 }
        );
      });
      setLocState("granted");
      if (user) {
        await ghostApi.updateProfile({ locationConsentGranted: true }).then(setUser).catch(() => {});
      }
    } catch (err) {
      const code = (err as { code?: number } | null)?.code;
      setLocState(code === 1 ? "denied" : "prompt");
      setStatusMsg(
        code === 1
          ? "Location blocked in browser settings. Enable Location for vanrah.pages.dev and retry."
          : "Could not read GPS signal right now. Step near a window or retry."
      );
    } finally {
      setBusyLoc(false);
    }
  }

  async function allowMicrophone() {
    setStatusMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicState("unsupported");
      return;
    }
    setBusyMic(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Release mic immediately — we never record until the user presses Tap to Record
      stream.getTracks().forEach((track) => track.stop());
      setMicState("granted");
      try {
        localStorage.setItem(`vanrah_mic_ok_${user?.id || "anon"}`, "1");
      } catch {
        // ignore storage errors
      }
      if (user) {
        await ghostApi.updateProfile({ audioConsentDefault: true }).then(setUser).catch(() => {});
      }
    } catch {
      setMicState("denied");
      setStatusMsg("Microphone blocked in browser settings. Enable Mic to record, or upload audio files instead.");
    } finally {
      setBusyMic(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-subtle)] p-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink-primary)]">
            <MapPin className="h-4 w-4 text-[#16A357] shrink-0" />
            <span>Location (GPS)</span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            Drops your vem at your street spot, syncs live weather, and detects nearby echoes within 25m.
          </p>
        </div>
        <div className="shrink-0">
          {locState === "granted" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB] px-3 py-1.5 text-xs font-bold text-[#0C1A12]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A357]" />
              Location Ready
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={busyLoc || locState === "unsupported"}
              onClick={() => void allowLocation()}
            >
              {busyLoc ? "Checking..." : locState === "denied" ? "Retry Location" : "Allow Location"}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-subtle)] p-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink-primary)]">
            <Mic className="h-4 w-4 text-[#16A357] shrink-0" />
            <span>Microphone (Audio)</span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            Lets you record up to 60s voice messages in Drop a Vem (or skip if you prefer uploading audio files).
          </p>
        </div>
        <div className="shrink-0">
          {micState === "granted" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4F0CB] px-3 py-1.5 text-xs font-bold text-[#0C1A12]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A357]" />
              Mic Ready
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={busyMic || micState === "unsupported"}
              onClick={() => void allowMicrophone()}
            >
              {busyMic ? "Checking..." : micState === "denied" ? "Retry Mic" : "Allow Microphone"}
            </Button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-[var(--ink-primary)]">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
    </div>
  );
}
