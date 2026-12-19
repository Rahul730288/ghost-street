import React, { createContext, useContext, useState } from "react";
import type { CapsuleCategoryId } from "@shared/moderation";
import type { UnlockType, WeatherCondition } from "@shared/unlock";

export interface CapsuleDraftState {
  title: string;
  description: string;
  category: CapsuleCategoryId;
  hintText: string;
  creatorSealNote: string;
  audioBlob: Blob | null;
  audioDurationSeconds: number;
  audioSource: "recorded" | "uploaded" | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  locationLabelCoarse: string;
  launchZoneId: string;
  unlockType: UnlockType;
  startTime: string;
  endTime: string;
  weatherCondition: WeatherCondition;
  imprintLiveWeather: boolean;
  detectedWeatherSummary: string | null;
  customUnlockWallClock: string;
  timerYears: number;
  timerMonths: number;
  timerDays: number;
  timerHours: number;
  timerMinutes: number;
  requireRevisitAfterUnlock: boolean;
  maxListeners: number | null;
  activeDurationHours: number | null;
  autoDeleteAfterExpiry: boolean;
  isSyntheticAudio: boolean;
  syntheticDisclosure: string;
  rightsConsentConfirmed: boolean;
  publicLocationConfirmed: boolean;
}

const detectedTz =
  typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
    : "Asia/Kolkata";

const defaultDraft: CapsuleDraftState = {
  title: "",
  description: "",
  category: "memories",
  hintText: "",
  creatorSealNote: "",
  audioBlob: null,
  audioDurationSeconds: 0,
  audioSource: null,
  latitude: 12.9716,
  longitude: 77.6412,
  timezone: detectedTz,
  locationLabelCoarse: "Indiranagar 12th Main Sidewalk",
  launchZoneId: "zone-indiranagar",
  unlockType: "always",
  startTime: "18:00",
  endTime: "21:00",
  weatherCondition: "clear",
  imprintLiveWeather: true,
  detectedWeatherSummary: null,
  customUnlockWallClock: "",
  timerYears: 0,
  timerMonths: 0,
  timerDays: 1,
  timerHours: 0,
  timerMinutes: 0,
  requireRevisitAfterUnlock: false,
  maxListeners: 25,
  activeDurationHours: 168,
  autoDeleteAfterExpiry: true,
  isSyntheticAudio: false,
  syntheticDisclosure: "",
  rightsConsentConfirmed: false,
  publicLocationConfirmed: false,
};

interface ComposerContextValue {
  draft: CapsuleDraftState;
  updateDraft: (patch: Partial<CapsuleDraftState>) => void;
  resetDraft: () => void;
}

const CapsuleComposerContext = createContext<ComposerContextValue | null>(null);

export function CapsuleComposerProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<CapsuleDraftState>(defaultDraft);

  function updateDraft(patch: Partial<CapsuleDraftState>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function resetDraft() {
    setDraft(defaultDraft);
  }

  return (
    <CapsuleComposerContext.Provider value={{ draft, updateDraft, resetDraft }}>
      {children}
    </CapsuleComposerContext.Provider>
  );
}

export function useCapsuleComposer() {
  const ctx = useContext(CapsuleComposerContext);
  if (!ctx) throw new Error("useCapsuleComposer must be used inside CapsuleComposerProvider");
  return ctx;
}
