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
  CloudRain,
  MapPinOff,
  Box,
  CircleDot,
} from "lucide-react";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { GhostRadarCanvas } from "@/components/GhostRadarCanvas";
import { GhostRadar3D } from "@/components/GhostRadar3D";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { unlockTypeLabel } from "@/lib/utils";
import type { WeatherStatus } from "@shared/unlock";

const DEMO_ORIGIN = { lat: 12.9763, lon: 77.5929 };

export function RadarPage() {
  const [demoMode, setDemoMode] = useState(true);
  const [view3D, setView3D] = useState(true);
  const [demoPos, setDemoPos] = useState(DEMO_ORIGIN);
  const [scanning, setScanning] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("Ready to scan");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [compassSupported, setCompassSupported] = useState<boolean>(false);
  const [signals, setSignals] = useState<RadarSignal[]>([]);
  const [selectedSignal, setSelectedSignal] = useState<RadarSignal | null>(null);
  const [weather, setWeather] = useState<WeatherStatus | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const prevLockIdsRef = useRef<Set<string>>(new Set());

  const runServerScan = useCallback(
    async (lat: number, lon: number, acc: number, isDemo: boolean) => {
      try {
        const res = await ghostApi.radarScan({
          latitude: lat,
          longitude: lon,
          accuracyMeters: acc,
          demoMode: isDemo,
        });
        setSignals(res.signals);

        // Optional haptic feedback on mobile browsers when newly entering 25m range
        const inRangeIds = res.signals.filter((s) => s.withinDiscoveryRange).map((s) => s.id);
        const newlyLocked = inRangeIds.some((id) => !prevLockIdsRef.current.has(id));
        if (newlyLocked && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([35, 30, 55]);
        }
        prevLockIdsRef.current = new Set(inRangeIds);

        setSelectedSignal((prev) => {
          if (prev) {
            const match = res.signals.find((s) => s.id === prev.id);
            if (match) return match;
          }
          return res.signals[0] || null;
        });
        setGpsError(null);
      } catch (err) {
        setGpsError(err instanceof Error ? err.message : "Radar scan failed");
      }
    },
    []
  );

  const stopLiveWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopLiveWatch();
    };
  }, [stopLiveWatch]);

  useEffect(() => {
    if (!demoMode) return;
    setScanning(true);
    setGpsStatus("Demo Mode · Cubbon Signal Field");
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
      setGpsError("Your browser does not support Geolocation. Switch to Demo Mode to test the radar.");
      return;
    }

    stopLiveWatch();
    setDemoMode(false);
    setScanning(true);
    setGpsStatus("Requesting browser GPS permission...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy: acc } = position.coords;
        setAccuracy(acc);
        setGpsStatus(`Live GPS · Accuracy ±${Math.round(acc)}m`);
        void runServerScan(latitude, longitude, acc, false);
        void ghostApi
          .getWeatherStatus(latitude, longitude)
          .then((res) => setWeather(res.weather))
          .catch(() => {});
      },
      (err) => {
        setScanning(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Location permission denied. Ghost Street cannot scan real streets without permission—enable location or use Demo Mode."
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError("GPS signal unavailable indoors or without location hardware.");
        } else {
          setGpsError("Location request timed out. Move toward open sky and retry.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 12000 }
    );
  }

  function nudgeDemo(dLat: number, dLon: number) {
    setDemoPos((p) => ({
      lat: Number((p.lat + dLat).toFixed(6)),
      lon: Number((p.lon + dLon).toFixed(6)),
    }));
  }

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8 space-y-5">
      {/* Compact Game HUD Control Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#262A27] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-editorial text-2xl sm:text-4xl">Invisible Ghost Radar</h1>
            <Badge variant={demoMode ? "amber" : "acid"}>
              {demoMode ? "Demo Mode · Fictional" : "Live Street GPS"}
            </Badge>
          </div>
          <p className="text-[11px] sm:text-xs text-[#8E9289] mt-0.5">
            Drag to orbit 3D field · Tap crystal beacons · No map pins or exact GPS leaked.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={demoMode ? "amber" : "outline"}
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
            variant={!demoMode ? "acid" : "outline"}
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
            onClick={() => setView3D((v) => !v)}
            title="Switch between 3D Hologram and 2D Classic Radar"
          >
            {view3D ? <CircleDot className="h-3.5 w-3.5" /> : <Box className="h-3.5 w-3.5" />}
            {view3D ? "2D View" : "3D View"}
          </Button>
          <Link to="/share">
            <Button type="button" variant="outline" size="sm">
              <Share2 className="h-3.5 w-3.5" />
              Share
            </Button>
          </Link>
        </div>
      </div>

      {gpsError && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-[#C85A32]/50 bg-[#C85A32]/15 p-3.5 text-xs sm:text-sm text-[#F4B49D]">
          <MapPinOff className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">{gpsError}</p>
            {!demoMode && (
              <button
                type="button"
                onClick={() => {
                  stopLiveWatch();
                  setDemoMode(true);
                }}
                className="text-xs text-[#E5A93B] underline cursor-pointer"
              >
                Switch back to Demo Mode
              </button>
            )}
          </div>
        </div>
      )}

      {weather?.severeWeatherWarning && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-[#B3392B]/60 bg-[#B3392B]/20 p-3 text-xs text-[#F28C82]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Severe weather observed ({weather.summary}). Stay indoors—never travel outdoors during
            storms.
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: 3D Holographic Radar + Mobile Thumb Walk D-Pad */}
        <div className="lg:col-span-7 space-y-3">
          {view3D ? (
            <GhostRadar3D
              signals={signals}
              selectedId={selectedSignal?.id || null}
              onSelectSignal={setSelectedSignal}
              headingDegrees={heading}
              scanning={scanning}
              demoMode={demoMode}
              statusLabel={demoMode ? "3D DEMO SIGNAL FIELD" : gpsStatus}
            />
          ) : (
            <GhostRadarCanvas
              signals={signals}
              selectedId={selectedSignal?.id || null}
              onSelectSignal={setSelectedSignal}
              headingDegrees={heading}
              scanning={scanning}
              demoMode={demoMode}
              statusLabel={demoMode ? "DEMO SIGNAL FIELD" : gpsStatus}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E9289] rounded-md border border-[#262A27] bg-[#121413] px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 font-mono-tech">
              <Compass className="h-3.5 w-3.5 text-[#E5A93B]" />
              {compassSupported ? `Compass active (${Math.round(heading || 0)}°)` : "Desktop/No Compass · North-up"}
            </span>
            <span className="font-mono-tech">
              {accuracy !== null ? `GPS ±${Math.round(accuracy)}m` : "Awaiting fix"}
            </span>
          </div>

          {demoMode && (
            <Card className="border-[#E5A93B]/35">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span className="font-mono-tech uppercase tracking-wider text-xs text-[#E5A93B]">
                    Demo Street Controller
                  </span>
                  <button
                    type="button"
                    onClick={() => setDemoPos(DEMO_ORIGIN)}
                    className="text-xs font-mono-tech text-[#8E9289] hover:text-[#EDEAE0] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Reset
                  </button>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-[#8E9289]">
                  Move virtually around the Cubbon demo sector to watch crystals pulse and lock within 25m.
                </p>
                <div className="grid grid-cols-3 gap-1.5 shrink-0 w-[210px]">
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0.00035, 0)}>
                    N
                  </Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, -0.00035)}>
                    W
                  </Button>
                  <Button type="button" size="sm" variant="amber" onClick={() => nudgeDemo(0.00011, 0.00004)}>
                    Lock
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(0, 0.00035)}>
                    E
                  </Button>
                  <div />
                  <Button type="button" size="sm" variant="outline" onClick={() => nudgeDemo(-0.00035, 0)}>
                    S
                  </Button>
                  <div />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Target Lock Card + Signal Roster */}
        <div className="lg:col-span-5 space-y-4">
          {selectedSignal ? (
            <Card className={selectedSignal.withinDiscoveryRange ? "border-[#7FA650] shadow-[0_0_24px_rgba(127,166,80,0.16)]" : "border-[#2D322E]"}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={selectedSignal.withinDiscoveryRange ? "acid" : "rust"}>
                    {selectedSignal.coarseSector.label} · {selectedSignal.bandLabel}
                  </Badge>
                  <Badge variant="muted">
                    {unlockTypeLabel(selectedSignal.unlockType, selectedSignal.weatherCondition)}
                  </Badge>
                </div>
                <CardTitle className="text-xl sm:text-2xl pt-2">{selectedSignal.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono-tech text-[#8E9289]">
                  <span>Approx distance: ~{selectedSignal.approxMeters ?? "?"}m</span>
                  <span>Category: {selectedSignal.category}</span>
                </div>

                {selectedSignal.hintPreview && (
                  <p className="rounded border border-[#262A27] bg-[#0A0B0A] p-3 font-editorial italic text-sm text-[#EDEAE0]">
                    Clue: “{selectedSignal.hintPreview}”
                  </p>
                )}

                {selectedSignal.withinDiscoveryRange ? (
                  <div className="space-y-2 rounded border border-[#7FA650]/45 bg-[#7FA650]/10 p-3.5">
                    <p className="text-[11px] font-mono-tech uppercase tracking-wider text-[#9CC76A]">
                      Target Locked (≤ 25m)
                    </p>
                    <Link to={`/discover/${selectedSignal.id}`} className="block">
                      <Button variant="acid" className="w-full">
                        <Radio className="h-4 w-4" />
                        Reveal Capsule
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#8E9289]">
                      Walk <strong className="text-[#EDEAE0]">{selectedSignal.coarseSector.label}</strong> to lock inside 25m.
                    </span>
                    <Link
                      to={`/countdown/${selectedSignal.id}`}
                      className="text-[#E5A93B] hover:underline shrink-0"
                    >
                      Inspect Seal →
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>No echoes inside 2.5 km</CardTitle>
              </CardHeader>
              <CardContent className="text-xs sm:text-sm text-[#8E9289] space-y-2">
                <p>No approved public capsules detected nearby yet.</p>
                <Link to="/create" className="text-[#E5A93B] underline inline-block">
                  Leave the first voice here →
                </Link>
              </CardContent>
            </Card>
          )}

          {weather && (
            <div className="rounded-lg border border-[#262A27] bg-[#121413] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[#EDEAE0]">
                  <CloudRain className="h-3.5 w-3.5 text-[#E5A93B]" />
                  Weather ({weather.sourceKind.replace(/_/g, " ")})
                </span>
                <span className="font-mono-tech text-[#8E9289]">
                  {weather.observedAtUtc ? new Date(weather.observedAtUtc).toLocaleTimeString() : "Unavailable"}
                </span>
              </div>
              <p className="text-[#8E9289]">{weather.summary}</p>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="text-[11px] font-mono-tech uppercase tracking-wider text-[#8E9289]">
              Detected Echoes ({signals.length})
            </h2>
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {signals.map((sig) => (
                <button
                  key={sig.id}
                  type="button"
                  onClick={() => setSelectedSignal(sig)}
                  className={`w-full text-left rounded-md border px-3 py-2.5 transition-colors cursor-pointer ${
                    selectedSignal?.id === sig.id
                      ? "border-[#E5A93B] bg-[#181B19]"
                      : "border-[#262A27] bg-[#121413] hover:border-[#3A403B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-editorial text-sm sm:text-base text-[#EDEAE0] truncate">{sig.title}</span>
                    <span className="text-[11px] font-mono-tech text-[#E5A93B] shrink-0">
                      {sig.coarseSector.label} · ~{sig.approxMeters}m
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#8E9289]">
                    <span>{unlockTypeLabel(sig.unlockType, sig.weatherCondition)}</span>
                    <span className={sig.withinDiscoveryRange ? "text-[#9CC76A]" : ""}>
                      {sig.withinDiscoveryRange ? "IN RANGE" : sig.state.replace(/_/g, " ")}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
