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
  customUnlockWallClock: string;
  requireRevisitAfterUnlock: boolean;
  isSyntheticAudio: boolean;
  syntheticDisclosure: string;
  rightsConsentConfirmed: boolean;
  publicLocationConfirmed: boolean;
}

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
  timezone: "Asia/Kolkata",
  locationLabelCoarse: "Indiranagar 12th Main Sidewalk",
  launchZoneId: "zone-indiranagar",
  unlockType: "always",
  startTime: "01:00",
  endTime: "03:00",
  weatherCondition: "rain",
  customUnlockWallClock: "",
  requireRevisitAfterUnlock: false,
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
