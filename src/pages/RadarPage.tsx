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
  CircleDot,
} from "lucide-react";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { useWorld } from "@/context/WorldContext";
import { GhostRadarCanvas } from "@/components/GhostRadarCanvas";
import { RadioFrequencyDial } from "@/components/RadioFrequencyDial";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { unlockTypeLabel } from "@/lib/utils";
import type { WeatherStatus } from "@shared/unlock";

const DEMO_ORIGIN = { lat: 12.9763, lon: 77.5929 };

export function RadarPage() {
  const {
    signals,
    setRawSignals,
    selectedSignalId,
    setSelectedSignalId,
    triggerSonarPing,
    setUsingLocalFallback,
  } = useWorld();

  const [demoMode, setDemoMode] = useState(true);
  const [show2DScope, setShow2DScope] = useState(false);
  const [demoPos, setDemoPos] = useState(DEMO_ORIGIN);
  const [scanning, setScanning] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("SCANNING SECTOR");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [compassSupported, setCompassSupported] = useState<boolean>(false);
  const [weather, setWeather] = useState<WeatherStatus | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const prevLockIdsRef = useRef<Set<string>>(new Set());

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
        if (res.signals && res.signals.length > 0) {
          setRawSignals(res.signals);
          setUsingLocalFallback(false);
        }

        const inRangeIds = (res.signals || []).filter((s) => s.withinDiscoveryRange).map((s) => s.id);
        const newlyLocked = inRangeIds.some((id) => !prevLockIdsRef.current.has(id));
        if (newlyLocked && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([35, 30, 55]);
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
    setGpsStatus("DEMO SECTOR · 104.2 MHz");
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
      setGpsError("Geolocation unsupported in this browser. Using Demo Mode.");
      return;
    }
    stopLiveWatch();
    setDemoMode(false);
    setScanning(true);
    setGpsStatus("REQUESTING GPS FIX...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy: acc } = position.coords;
        setAccuracy(acc);
        setGpsStatus(`LIVE GPS · ±${Math.round(acc)}m`);
        void runServerScan(latitude, longitude, acc, false);
        void ghostApi
          .getWeatherStatus(latitude, longitude)
          .then((res) => setWeather(res.weather))
          .catch(() => {});
      },
      (err) => {
        setScanning(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Switch back to Demo Mode or enable location."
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

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 space-y-5">
      {/* Clean Minimal Tactical Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#070a12]/78 backdrop-blur-2xl px-4 py-3.5 shadow-xl">
        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-tight text-[#f4f7fb]">
            SONAR RADAR // {demoMode ? "DEMO FIELD" : "LIVE GPS"}
          </h1>
          <p className="text-[11px] font-mono-tech text-[#8b9bb4]">
            {compassSupported ? `COMPASS ${Math.round(heading || 0)}°` : "NORTH-UP"} ·{" "}
            {accuracy !== null ? `±${Math.round(accuracy)}m` : gpsStatus}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShow2DScope((v) => !v)}
          >
            <CircleDot className="h-3.5 w-3.5" />
            {show2DScope ? "Hide 2D" : "2D Scope"}
          </Button>
          <Button
            type="button"
            variant="acid"
            size="sm"
            onClick={() => triggerSonarPing(0, -10.5, true)}
          >
            <Radio className="h-3.5 w-3.5" />
            Ping
          </Button>
          <Link to="/share">
            <Button type="button" variant="outline" size="icon" aria-label="Share Radar Card" className="h-8 w-8">
              <Share2 className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {gpsError && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-[#ff3366]/50 bg-[#070a12]/85 backdrop-blur-md p-3 text-xs text-[#ff668c]">
          <MapPinOff className="h-4 w-4 shrink-0" />
          <span>{gpsError}</span>
        </div>
      )}

      {weather?.severeWeatherWarning && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-[#ff3366]/60 bg-[#070a12]/85 backdrop-blur-md p-3 text-xs text-[#ff8aa6]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Severe weather observed ({weather.summary}). Stay indoors—never walk outdoors in storms.</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Left: Radio Frequency Dial + Optional 2D Scope + Compact Demo Walk Pad */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          <RadioFrequencyDial />

          {show2DScope && (
            <div className="rounded-2xl border border-white/10 bg-[#070a12]/80 backdrop-blur-2xl p-4">
              <GhostRadarCanvas
                signals={signals}
                selectedId={selectedSignal?.id || null}
                onSelectSignal={(s: RadarSignal) => setSelectedSignalId(s.id)}
                headingDegrees={heading}
                scanning={scanning}
                demoMode={demoMode}
                statusLabel={gpsStatus}
              />
            </div>
          )}

          {demoMode && (
            <Card>
              <CardContent className="p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-[11px] font-mono-tech text-[#00f0ff]">
                    <span>SIMULATE WALKING</span>
                    <button
                      type="button"
                      onClick={() => setDemoPos(DEMO_ORIGIN)}
                      className="inline-flex items-center gap-1 text-[#8b9bb4] hover:text-[#f4f7fb] cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" /> Reset
                    </button>
                  </div>
                  <p className="text-xs text-[#8b9bb4]">
                    Step into the 25m lock zone to unlock audio.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5 shrink-0 w-[186px]">
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0.00035, 0)}>N</Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, -0.00035)}>W</Button>
                  <Button type="button" size="sm" variant="default" onClick={() => nudgeDemo(0.00011, 0.00004)}>LOCK</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, 0.00035)}>E</Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(-0.00035, 0)}>S</Button>
                  <div />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Active Echo Lock + Clean Scrollable Roster */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          {selectedSignal && (
            <Card className={`overflow-hidden ${selectedSignal.withinDiscoveryRange ? "border-[#00f0ff]/60 shadow-[0_0_28px_rgba(0,240,255,0.12)]" : "border-[#ff3366]/45"}`}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <Badge variant={selectedSignal.withinDiscoveryRange ? "acid" : "rust"}>
                    {selectedSignal.coarseSector.label} · ~{selectedSignal.approxMeters}m · {selectedSignal.frequencyMhz.toFixed(1)} MHz
                  </Badge>
                  <Badge variant="muted">
                    {unlockTypeLabel(selectedSignal.unlockType, selectedSignal.weatherCondition)}
                  </Badge>
                </div>
                <CardTitle className="pt-2 break-words">{selectedSignal.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {selectedSignal.hintPreview && (
                  <p className="rounded-xl border border-white/10 bg-[#04050a]/75 p-3 font-mono-tech text-[#f4f7fb]">
                    “{selectedSignal.hintPreview}”
                  </p>
                )}

                {selectedSignal.withinDiscoveryRange ? (
                  <Link to={`/discover/${selectedSignal.id}`} className="block">
                    <Button variant="acid" className="w-full">
                      <Radio className="h-4 w-4" />
                      OPEN FIELD TAPE ({selectedSignal.approxMeters}m LOCK)
                    </Button>
                  </Link>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-[#8b9bb4]">
                      Walk <strong className="text-[#f4f7fb]">{selectedSignal.coarseSector.label}</strong> into 25m range.
                    </span>
                    <Link to={`/countdown/${selectedSignal.id}`} className="text-[#00f0ff] hover:underline font-mono-tech">
                      INSPECT SEAL →
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#070a12]/80 backdrop-blur-2xl p-3.5 space-y-2 max-h-[260px] overflow-y-auto">
            <div className="flex items-center justify-between px-1 text-[10px] font-mono-tech uppercase tracking-wider text-[#8b9bb4]">
              <span>DETECTED ECHOES ({signals.length})</span>
              <span>TAP TO SELECT</span>
            </div>
            {signals.map((sig) => (
              <button
                key={sig.id}
                type="button"
                onClick={() => {
                  setSelectedSignalId(sig.id);
                  triggerSonarPing(0, -10.5, true);
                }}
                className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer ${
                  selectedSignal?.id === sig.id
                    ? "border-[#00f0ff]/75 bg-[#00f0ff]/10"
                    : "border-white/8 bg-[#04050a]/55 hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="font-display text-sm font-medium text-[#f4f7fb] truncate min-w-0">{sig.title}</span>
                  <span className="text-[11px] font-mono-tech text-[#00f0ff] shrink-0">
                    {sig.frequencyMhz.toFixed(1)} MHz
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-tech text-[#8b9bb4]">
                  <span>{sig.coarseSector.label} · ~{sig.approxMeters}m</span>
                  <span className={`truncate max-w-full ${sig.withinDiscoveryRange ? "text-[#00f0ff]" : "text-[#ff668c]"}`}>
                    {sig.withinDiscoveryRange ? "IN RANGE" : unlockTypeLabel(sig.unlockType, sig.weatherCondition)}
                  </span>
                </div>
              </button>
            ))}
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
