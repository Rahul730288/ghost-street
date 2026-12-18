import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { soundEngine, type WorldMood } from "@/lib/soundEngine";

export type CameraPreset = "hero" | "radar" | "echoes" | "drop" | "ambient";

export interface SignalWithFrequency extends RadarSignal {
  frequencyMhz: number;
}

export interface SonarPulseEvent {
  id: number;
  x: number;
  z: number;
  createdAtMs: number;
}

const OFFLINE_CACHE_SIGNALS: RadarSignal[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    title: "The Raincoat Under the Banyan Tree [Demo]",
    category: "nostalgia",
    isDemo: true,
    coarseSector: { label: "NE", angleDeg: 45 },
    bandLabel: "Within 25m · Ready to Reveal",
    approxMeters: 14,
    signalStrength: 1,
    state: "discovery_range",
    withinDiscoveryRange: true,
    discovered: false,
    unlocked: false,
    unlockType: "always",
    hintPreview: "The old stone bench remembers October's first shower.",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    title: "Monsoon Kettle at Mile Marker Four [Demo]",
    category: "memories",
    isDemo: true,
    coarseSector: { label: "N", angleDeg: 0 },
    bandLabel: "25m – 75m · Rapid Pulse",
    approxMeters: 42,
    signalStrength: 0.82,
    state: "very_close",
    withinDiscoveryRange: false,
    discovered: false,
    unlocked: false,
    unlockType: "weather",
    weatherCondition: "rain",
    hintPreview: "Someone left a memory near the tea stall canopy.",
  },
  {
    id: "11111111-1111-4111-8111-111111111108",
    title: "The Philosopher Auto Driver on MG Road [Demo]",
    category: "humour",
    isDemo: true,
    coarseSector: { label: "NW", angleDeg: 315 },
    bandLabel: "25m – 75m · Rapid Pulse",
    approxMeters: 55,
    signalStrength: 0.78,
    state: "very_close",
    withinDiscoveryRange: false,
    discovered: false,
    unlocked: false,
    unlockType: "always",
    hintPreview: "Where three traffic cones guard a puddle.",
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    title: "Last Tram Before the Curfew Bell [Demo]",
    category: "mystery",
    isDemo: true,
    coarseSector: { label: "SW", angleDeg: 225 },
    bandLabel: "75m – 250m · Signal Warming",
    approxMeters: 88,
    signalStrength: 0.56,
    state: "approaching",
    withinDiscoveryRange: false,
    discovered: false,
    unlocked: false,
    unlockType: "time_window",
    hintPreview: "Listen where the avenue bends toward the iron gate.",
  },
  {
    id: "11111111-1111-4111-8111-111111111105",
    title: "Letter to Myself Next Winter [Demo]",
    category: "future_messages",
    isDemo: true,
    coarseSector: { label: "E", angleDeg: 90 },
    bandLabel: "75m – 250m · Signal Warming",
    approxMeters: 140,
    signalStrength: 0.48,
    state: "approaching",
    withinDiscoveryRange: false,
    discovered: false,
    unlocked: false,
    unlockType: "one_year",
    unlockAtUtc: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    hintPreview: "Beneath the copper streetlamp beside the bookshop.",
  },
];

export function hashToFrequencyMhz(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const steps = Math.abs(h) % 98; // 88.2 .. 107.6 in 0.2 steps
  return Number((88.2 + steps * 0.2).toFixed(1));
}

function deriveLocalMoodFromClock(): "MONSOON" | "TWO_AM" | "DUSK" {
  const hr = new Date().getHours();
  if (hr >= 0 && hr < 5) return "TWO_AM";
  if (hr >= 17 && hr < 20) return "DUSK";
  return "MONSOON";
}

interface WorldContextValue {
  mood: WorldMood;
  resolvedMood: "MONSOON" | "TWO_AM" | "DUSK";
  cycleMood: () => void;
  weatherLabel: string;
  tempLabel: string;
  soundEnabled: boolean;
  toggleSound: () => Promise<void>;
  liteMode: boolean;
  toggleLiteMode: () => void;
  reducedMotion: boolean;
  cameraPreset: CameraPreset;
  rawSignals: RadarSignal[];
  setRawSignals: (signals: RadarSignal[]) => void;
  signals: SignalWithFrequency[];
  selectedSignalId: string | null;
  setSelectedSignalId: (id: string | null) => void;
  tunedFreqMhz: number;
  setTunedFreqMhz: (mhz: number) => void;
  sonarPulse: SonarPulseEvent | null;
  triggerSonarPing: (x?: number, z?: number, playAudio?: boolean) => void;
  routeGlitchActive: boolean;
  lampTapCount: number;
  secretGlitchOpen: boolean;
  setSecretGlitchOpen: (open: boolean) => void;
  glitchTintUntilMs: number;
  triggerLampTap: () => void;
  bootDone: boolean;
  skipBoot: () => void;
  audioEnergy: number;
  setAudioEnergy: (val: number) => void;
  usingLocalFallback: boolean;
  setUsingLocalFallback: (val: boolean) => void;
}

const WorldContext = createContext<WorldContextValue | null>(null);

const MOOD_ORDER: WorldMood[] = ["LIVE", "MONSOON", "TWO_AM", "DUSK"];

export function WorldProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [mood, setMood] = useState<WorldMood>("LIVE");
  const [weatherLabel, setWeatherLabel] = useState("MIST");
  const [tempLabel, setTempLabel] = useState("28°C");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [liteMode, setLiteMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [rawSignals, setRawSignals] = useState<RadarSignal[]>(OFFLINE_CACHE_SIGNALS);
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(OFFLINE_CACHE_SIGNALS[0].id);
  const [tunedFreqMhz, setTunedFreqMhz] = useState<number>(104.2);
  const [sonarPulse, setSonarPulse] = useState<SonarPulseEvent | null>(null);
  const [routeGlitchActive, setRouteGlitchActive] = useState(false);
  const [lampTapCount, setLampTapCount] = useState(0);
  const [secretGlitchOpen, setSecretGlitchOpen] = useState(false);
  const [glitchTintUntilMs, setGlitchTintUntilMs] = useState(0);
  const [bootDone, setBootDone] = useState(() =>
    typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);

  const pulseIdRef = useRef(1);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Fetch initial weather telemetry gracefully (never throws on offline/paused DB)
  useEffect(() => {
    void ghostApi
      .getWeatherStatus(12.9763, 77.5929)
      .then((res) => {
        if (res.weather?.available) {
          if (res.weather.isRaining) setWeatherLabel("RAIN");
          else if (res.weather.isFoggy) setWeatherLabel("FOG");
          else setWeatherLabel("MIST");
        }
      })
      .catch(() => {
        setUsingLocalFallback(true);
      });
  }, []);

  const resolvedMood = useMemo<"MONSOON" | "TWO_AM" | "DUSK">(() => {
    if (mood !== "LIVE") return mood;
    if (weatherLabel === "RAIN") return "MONSOON";
    return deriveLocalMoodFromClock();
  }, [mood, weatherLabel]);

  useEffect(() => {
    soundEngine.applyMood(mood);
    if (resolvedMood === "MONSOON") {
      setTempLabel("24°C");
    } else if (resolvedMood === "TWO_AM") {
      setTempLabel("21°C");
    } else {
      setTempLabel("28°C");
    }
  }, [mood, resolvedMood]);

  // Camera preset driven by route
  const cameraPreset: CameraPreset = useMemo(() => {
    const p = location.pathname;
    if (p === "/") return "hero";
    if (p.startsWith("/radar")) return "radar";
    if (p.startsWith("/nearby") || p.startsWith("/discover") || p.startsWith("/player") || p.startsWith("/countdown")) {
      return "echoes";
    }
    if (p.startsWith("/create") || p.startsWith("/capsules")) return "drop";
    return "ambient";
  }, [location.pathname]);

  // Route transition 100ms micro-glitch slice + mechanical tick
  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      soundEngine.playTick();
      if (!reducedMotion) {
        setRouteGlitchActive(true);
        const timer = window.setTimeout(() => setRouteGlitchActive(false), 115);
        return () => clearTimeout(timer);
      }
    }
  }, [location.pathname, reducedMotion]);

  const signals: SignalWithFrequency[] = useMemo(() => {
    const source = rawSignals.length > 0 ? rawSignals : OFFLINE_CACHE_SIGNALS;
    return source.map((s) => ({
      ...s,
      frequencyMhz: hashToFrequencyMhz(s.id),
    }));
  }, [rawSignals]);

  const cycleMood = useCallback(() => {
    setMood((prev) => MOOD_ORDER[(MOOD_ORDER.indexOf(prev) + 1) % MOOD_ORDER.length]);
    soundEngine.playTick();
  }, []);

  const toggleSound = useCallback(async () => {
    const next = !soundEnabled;
    const active = await soundEngine.setEnabled(next);
    setSoundEnabled(active);
  }, [soundEnabled]);

  const toggleLiteMode = useCallback(() => {
    setLiteMode((v) => !v);
    soundEngine.playTick();
  }, []);

  const triggerSonarPing = useCallback((x = 0, z = -7.5, playAudio = true) => {
    pulseIdRef.current += 1;
    setSonarPulse({ id: pulseIdRef.current, x, z, createdAtMs: performance.now() });
    if (playAudio) soundEngine.playSonarPing();
  }, []);

  const triggerLampTap = useCallback(() => {
    setLampTapCount((prev) => {
      const next = prev + 1;
      soundEngine.playTick();
      if (next >= 3) {
        setGlitchTintUntilMs(Date.now() + 4000);
        setSecretGlitchOpen(true);
        soundEngine.playGlitchCue();
        return 0;
      }
      return next;
    });
  }, []);

  const skipBoot = useCallback(() => setBootDone(true), []);

  return (
    <WorldContext.Provider
      value={{
        mood,
        resolvedMood,
        cycleMood,
        weatherLabel,
        tempLabel,
        soundEnabled,
        toggleSound,
        liteMode,
        toggleLiteMode,
        reducedMotion,
        cameraPreset,
        rawSignals,
        setRawSignals,
        signals,
        selectedSignalId,
        setSelectedSignalId,
        tunedFreqMhz,
        setTunedFreqMhz,
        sonarPulse,
        triggerSonarPing,
        routeGlitchActive,
        lampTapCount,
        secretGlitchOpen,
        setSecretGlitchOpen,
        glitchTintUntilMs,
        triggerLampTap,
        bootDone,
        skipBoot,
        audioEnergy,
        setAudioEnergy,
        usingLocalFallback,
        setUsingLocalFallback,
      }}
    >
      {children}
    </WorldContext.Provider>
  );
}

export function useWorld() {
  const ctx = useContext(WorldContext);
  if (!ctx) throw new Error("useWorld must be used inside WorldProvider");
  return ctx;
}
