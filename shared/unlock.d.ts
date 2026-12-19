export type UnlockType =
  | "always"
  | "time_window"
  | "weather"
  | "one_year"
  | "three_year"
  | "custom_date";

export type WeatherCondition =
  | "rain"
  | "drizzle"
  | "fog"
  | "thunderstorm"
  | "clouds"
  | "clear";

export interface UnlockRuleRecord {
  unlockType: UnlockType;
  startTime?: string | null;
  endTime?: string | null;
  timezone?: string | null;
  weatherCondition?: WeatherCondition | null;
  unlockAtUtc?: string | null;
  unlockTimezone?: string | null;
}

export interface WeatherStatus {
  available: boolean;
  sourceKind: "observation" | "forecast" | "simulated_local_only" | "unavailable";
  providerName: string;
  observedAtUtc?: string | null;
  stationId?: string | null;
  condition?: WeatherCondition | null;
  temperatureC?: number | null;
  isRaining: boolean;
  isFoggy: boolean;
  summary: string;
  severeWeatherWarning?: boolean;
  message?: string;
}

export interface UnlockEvaluationResult {
  unlocked: boolean;
  preservedFromDiscovery?: boolean;
  reason: string;
  message: string;
  remainingMs?: number;
  remainingDays?: number;
  unlockAtUtc?: string;
  unlockTimezone?: string;
  nextEligibleAtUtc?: string;
  weatherMeta?: WeatherStatus | null;
  meta?: Record<string, unknown>;
}

export const UNLOCK_TYPES: UnlockType[];
export const WEATHER_CONDITIONS: WeatherCondition[];

export function isValidTimeZone(timeZone: string): boolean;
export function isLeapYear(year: number): boolean;
export function computeAnniversaryUnlockUtc(
  createdIso: string,
  yearsToAdd: number,
  timeZone?: string
): {
  unlockAtUtc: string;
  unlockTimezone: string;
  leapFallbackApplied: boolean;
  localWallClockSummary: string;
};
export function computeDurationUnlockUtc(
  createdIso: string,
  duration: { years?: number; months?: number; days?: number; hours?: number; minutes?: number },
  timeZone?: string
):
  | { ok: true; unlockAtUtc: string; unlockTimezone: string; localWallClockSummary: string }
  | { ok: false; error: string };
export function validateCustomUnlockInput(
  input: { isoUtc?: string; wallClock?: string; timeZone?: string },
  nowUtc?: Date
): { ok: true; unlockAtUtc: string; unlockTimezone: string } | { ok: false; error: string };
export function evaluateTimeWindow(
  startTime?: string,
  endTime?: string,
  timeZone?: string,
  nowUtc?: Date
): {
  active: boolean;
  timeZone?: string;
  localTimeFormatted?: string;
  windowLabel?: string;
  nextWindowStartUtc?: string;
  error?: string;
};
export function evaluateUnlockRule(
  rule: UnlockRuleRecord,
  context?: {
    nowUtc?: Date;
    weatherStatus?: WeatherStatus | null;
    existingDiscovery?: { discoveredAt?: string; unlockedAt?: string | null } | null;
  }
): UnlockEvaluationResult;
