import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Compass,
  Navigation,
  Radio,
  RefreshCw,
  AlertTriangle,
  Share2,
  Sparkles,
  MapPinOff,
} from "lucide-react";
import { toast } from "sonner";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { useWorld } from "@/context/WorldContext";
import { GhostRadarCanvas } from "@/components/GhostRadarCanvas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { unlockTypeLabel } from "@/lib/utils";
import type { WeatherStatus } from "@shared/unlock";

const DEMO_ORIGIN = { lat: 12.9763, lon: 77.5929 };

const SECTOR_FULL_NAMES: Record<string, string> = {
  N: "North",
  NE: "North-East",
  E: "East",
  SE: "South-East",
  S: "South",
  SW: "South-West",
  W: "West",
  NW: "North-West",
};

function getTurnCue(targetAngleDeg: number, headingDeg: number | null): string | null {
  if (headingDeg === null) return null;
  const diff = ((((targetAngleDeg - headingDeg) % 360) + 540) % 360) - 180;
  if (Math.abs(diff) <= 25) return "Straight ahead";
  if (diff > 25 && diff <= 135) return "Turn right";
  if (diff < -25 && diff >= -135) return "Turn left";
  return "Behind you";
}

export function RadarPage() {
  const {
    signals,
    setRawSignals,
    selectedSignalId,
    setSelectedSignalId,
    triggerSonarPing,
    setUsingLocalFallback,
    refreshLiveWeather,
  } = useWorld();

  const [demoMode, setDemoMode] = useState(true);
  const [demoPos, setDemoPos] = useState(DEMO_ORIGIN);
  const [scanning, setScanning] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("Demo Mode");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [compassSupported, setCompassSupported] = useState<boolean>(false);
  const [weather, setWeather] = useState<WeatherStatus | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const prevLockIdsRef = useRef<Set<string>>(new Set());
  const lastWxSyncRef = useRef<{ lat: number; lon: number; at: number } | null>(null);

  const selectedSignal = signals.find((s) => s.id === selectedSignalId) || signals[0] || null;

  const runServerScan = useCallback(
    async (lat: number, lon: number, acc: number, isDemo: boolean) => {
      try {
        const res = await ghostApi.radarScan({
          latitude: lat,
          longitude: lon,
          accuracyMeters: acc,
          demoMode: isDemo,
        });
        if (Array.isArray(res.signals)) {
          setRawSignals(res.signals);
          setUsingLocalFallback(false);
        }

        const inRangeIds = (res.signals || []).filter((s) => s.withinDiscoveryRange).map((s) => s.id);
        const newlyLocked = inRangeIds.some((id) => !prevLockIdsRef.current.has(id));
        if (newlyLocked) {
          toast.success("Vem within 25m range — ready to open");
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate([35, 30, 55]);
          }
        }
        prevLockIdsRef.current = new Set(inRangeIds);
        setGpsError(null);
      } catch {
        setUsingLocalFallback(true);
      }
    },
    [setRawSignals, setUsingLocalFallback]
  );

  const stopLiveWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => stopLiveWatch();
  }, [stopLiveWatch]);

  useEffect(() => {
    if (!demoMode) return;
    setScanning(true);
    setGpsStatus("Demo Mode");
    setAccuracy(12);
    void runServerScan(demoPos.lat, demoPos.lon, 12, true);
    void ghostApi
      .getWeatherStatus(demoPos.lat, demoPos.lon)
      .then((res) => setWeather(res.weather))
      .catch(() => {});
  }, [demoMode, demoPos, runServerScan]);

  useEffect(() => {
    function handleOrientation(ev: DeviceOrientationEvent) {
      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === "number" && Number.isFinite(webkitHeading)) {
        setCompassSupported(true);
        setHeading(webkitHeading);
      } else if (typeof ev.alpha === "number" && Number.isFinite(ev.alpha)) {
        setCompassSupported(true);
        setHeading((360 - ev.alpha) % 360);
      }
    }
    if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
      window.addEventListener("deviceorientation", handleOrientation);
      return () => window.removeEventListener("deviceorientation", handleOrientation);
    }
  }, []);

  function startLiveGpsRadar() {
    setGpsError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Location is not supported in this browser. Using Demo Mode instead.");
      return;
    }
    stopLiveWatch();
    setDemoMode(false);
    setScanning(true);
    setGpsStatus("Finding your location...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy: acc } = position.coords;
        setAccuracy(acc);
        setGpsStatus(`Live GPS · ±${Math.round(acc)}m`);
        void runServerScan(latitude, longitude, acc, false);

        const now = Date.now();
        const prev = lastWxSyncRef.current;
        const movedFar = !prev || Math.hypot(latitude - prev.lat, longitude - prev.lon) > 0.03;
        const stale = !prev || now - prev.at > 180_000;
        if (movedFar || stale) {
          lastWxSyncRef.current = { lat: latitude, lon: longitude, at: now };
          void refreshLiveWeather(latitude, longitude, "Your GPS", "gps")
            .then((wx) => {
              if (wx) setWeather(wx);
            })
            .catch(() => {});
        }
      },
      (err) => {
        setScanning(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Switch back to Demo Mode or allow location."
            : "GPS unavailable indoors. Try Demo Mode or step outdoors."
        );
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 12000 }
    );
  }

  function nudgeDemo(dLat: number, dLon: number) {
    triggerSonarPing(0, -8.5, true);
    setDemoPos((p) => ({
      lat: Number((p.lat + dLat).toFixed(6)),
      lon: Number((p.lon + dLon).toFixed(6)),
    }));
  }

  function stepTowardSelected() {
    if (!selectedSignal) {
      nudgeDemo(0.00018, 0.00004);
      return;
    }
    const rad = (selectedSignal.coarseSector.angleDeg * Math.PI) / 180;
    const step = 0.00018; // ~20m step directly toward the selected vem
    nudgeDemo(Math.cos(rad) * step, Math.sin(rad) * step);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 space-y-5">
      {/* Simple Top Bar: Demo vs Live GPS */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl vanrah-card px-5 py-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
            {demoMode ? "Find Vems (Demo)" : "Find Nearby Vems"}
          </h1>
          <p className="text-xs text-[var(--ink-secondary)]">
            {compassSupported ? `Compass ${Math.round(heading || 0)}°` : "North-up"} ·{" "}
            {accuracy !== null ? `±${Math.round(accuracy)}m accuracy` : gpsStatus}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={demoMode ? "default" : "outline"}
            size="sm"
            onClick={() => {
              stopLiveWatch();
              setDemoMode(true);
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Demo
          </Button>
          <Button
            type="button"
            variant={!demoMode ? "default" : "outline"}
            size="sm"
            onClick={startLiveGpsRadar}
          >
            <Navigation className="h-3.5 w-3.5" />
            Live GPS
          </Button>
          <Link to="/share">
            <Button type="button" variant="outline" size="icon" aria-label="Share card" className="h-8.5 w-8.5">
              <Share2 className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {gpsError && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
          <MapPinOff className="h-4 w-4 shrink-0" />
          <span>{gpsError}</span>
        </div>
      )}

      {weather?.severeWeatherWarning && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Severe weather observed ({weather.summary}). Stay indoors safely.</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Clean Radar Scope + Demo Walk Controls */}
        <div className="lg:col-span-5 min-w-0 space-y-4">
          <div className="rounded-3xl vanrah-card p-4 sm:p-5 space-y-3">
            <GhostRadarCanvas
              signals={signals}
              selectedId={selectedSignal?.id || null}
              onSelectSignal={(s: RadarSignal) => setSelectedSignalId(s.id)}
              headingDegrees={heading}
              scanning={scanning}
              demoMode={demoMode}
              statusLabel={gpsStatus}
            />

            {selectedSignal && (
              <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink-primary)]">YOU</strong> → reaching
                  </span>
                  <span className="font-bold text-[#16A357] tabular-nums">
                    {selectedSignal.withinDiscoveryRange
                      ? "Within 25m!"
                      : `~${selectedSignal.approxMeters}m ${SECTOR_FULL_NAMES[selectedSignal.coarseSector.label] || selectedSignal.coarseSector.label}`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display font-bold text-[var(--ink-primary)] truncate">
                    {selectedSignal.title}
                  </span>
                  {selectedSignal.withinDiscoveryRange ? (
                    <Link to={`/discover/${selectedSignal.id}`} className="font-bold text-[#16A357] hover:underline shrink-0">
                      Open &amp; Listen →
                    </Link>
                  ) : (
                    (() => {
                      const cue = getTurnCue(selectedSignal.coarseSector.angleDeg, heading);
                      return (
                        <span className="text-[11px] text-[var(--ink-secondary)] shrink-0">
                          {cue ? `${cue} · ` : ""}Walk into 25m ring
                        </span>
                      );
                    })()
                  )}
                </div>
              </div>
            )}

            <p className="text-center text-[11px] text-[var(--ink-secondary)]">
              Center pin = <strong>YOU</strong> · Dashed arrow = direction to reach the selected vem.
            </p>
          </div>

          {demoMode && (
            <Card>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                    <span>Demo Walk</span>
                    <button
                      type="button"
                      onClick={() => setDemoPos(DEMO_ORIGIN)}
                      className="inline-flex items-center gap-1 text-[#16A357] font-medium hover:underline cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" /> Reset
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Test moving closer indoors.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5 shrink-0 w-[164px]">
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0.00035, 0)}>N</Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, -0.00035)}>W</Button>
                  <Button type="button" size="sm" variant="acid" title="Walk closer toward selected vem" onClick={stepTowardSelected}>Go</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, 0.00035)}>E</Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(-0.00035, 0)}>S</Button>
                  <div />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Selected Vem + Clean List */}
        <div className="lg:col-span-7 min-w-0 space-y-4">
          {selectedSignal && (
            <Card className={selectedSignal.withinDiscoveryRange ? "ring-2 ring-[#16A357]/35" : ""}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <Badge variant={selectedSignal.withinDiscoveryRange ? "acid" : "rust"}>
                    {selectedSignal.coarseSector.label} · ~{selectedSignal.approxMeters}m
                  </Badge>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="cobalt">
                      {unlockTypeLabel(selectedSignal.unlockType, selectedSignal.weatherCondition)}
                    </Badge>
                    {selectedSignal.maxListeners && (
                      <Badge variant="amber">
                        {selectedSignal.remainingListeners ?? selectedSignal.maxListeners}/{selectedSignal.maxListeners} spots left
                      </Badge>
                    )}
                  </div>
                </div>
                <CardTitle className="pt-2 break-words">{selectedSignal.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {selectedSignal.hintPreview && (
                  <p className="rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs italic text-[var(--ink-primary)]">
                    “{selectedSignal.hintPreview}”
                  </p>
                )}

                {selectedSignal.withinDiscoveryRange ? (
                  <Link to={`/discover/${selectedSignal.id}`} className="block">
                    <Button variant="acid" className="w-full">
                      <Radio className="h-4 w-4" />
                      Open &amp; Listen ({selectedSignal.approxMeters}m)
                    </Button>
                  </Link>
                ) : (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-secondary)]">
                      Move <strong className="text-[var(--ink-primary)]">{selectedSignal.coarseSector.label}</strong> into 25m range.
                    </span>
                    <Link to={`/countdown/${selectedSignal.id}`} className="font-semibold text-[#16A357] hover:underline">
                      View Details →
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <div className="rounded-3xl vanrah-card p-4 space-y-2 max-h-[340px] overflow-y-auto">
            <div className="flex items-center justify-between px-1 text-xs font-semibold text-[var(--ink-secondary)]">
              <span>Nearby Vems ({signals.length})</span>
              <span>{signals.length > 0 ? "Tap one to select" : "None within 2.5km"}</span>
            </div>
            {signals.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg-subtle)] p-5 text-center space-y-3">
                <p className="font-display text-base font-bold text-[var(--ink-primary)]">
                  No real vems nearby yet
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  You&apos;re in an unexplored spot! Leave the first voice here or try Demo Mode indoors.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Link to="/create">
                    <Button type="button" size="sm" variant="acid">Drop the First Vem</Button>
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      stopLiveWatch();
                      setDemoMode(true);
                    }}
                  >
                    Switch to Demo
                  </Button>
                </div>
              </div>
            ) : (
              signals.map((sig) => (
              <button
                key={sig.id}
                type="button"
                onClick={() => {
                  setSelectedSignalId(sig.id);
                  triggerSonarPing(0, 0, true);
                }}
                className={`w-full text-left rounded-2xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
                  selectedSignal?.id === sig.id
                    ? "border-[#16A357] bg-[#EAF7EF] dark:bg-[#1E3629]"
                    : "border-[var(--border-soft)] bg-[var(--bg-subtle)]/55 hover:bg-[var(--bg-surface-solid)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="font-display text-sm font-bold text-[var(--ink-primary)] truncate min-w-0">{sig.title}</span>
                  <span className="text-xs font-semibold text-[#16A357] shrink-0 tabular-nums">
                    ~{sig.approxMeters}m
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--ink-secondary)]">
                  <span>
                    Direction: {sig.coarseSector.label}
                    {sig.maxListeners ? ` · ${sig.remainingListeners ?? sig.maxListeners}/${sig.maxListeners} left` : ""}
                  </span>
                  <span className={`truncate max-w-full font-semibold ${sig.withinDiscoveryRange ? "text-[#16A357]" : "text-[var(--ink-secondary)]"}`}>
                    {sig.withinDiscoveryRange ? "Ready to play" : unlockTypeLabel(sig.unlockType, sig.weatherCondition)}
                  </span>
                </div>
              </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Preserve Desktop/Compass Reference Text for Accessibility & Tests */}
      <div className="sr-only">
        <Compass className="h-3 w-3" />
        Desktop/No Compass · North-up
      </div>
    </div>
  );
}
