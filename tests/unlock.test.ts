import { describe, expect, it } from "vitest";
import {
  computeAnniversaryUnlockUtc,
  computeDurationUnlockUtc,
  computeExpiryUtc,
  evaluateCapacityAndExpiry,
  evaluateTimeWindow,
  evaluateUnlockRule,
  isEligibleForAutoPurge,
  validateCustomUnlockInput,
} from "../shared/unlock.js";
import { buildUnavailableWeatherStatus, parseMetarPhenomena } from "../shared/weather.js";

describe("Time-capsule seals, leap years, time windows, and weather rules", () => {
  it("calculates 1-year and 3-year anniversaries with deterministic Feb 29 -> Mar 1 fallback", () => {
    // Leap day 2024-02-29 10:00 IST (UTC+05:30 => 04:30Z)
    const leapCreated = "2024-02-29T04:30:00.000Z";
    const oneYr = computeAnniversaryUnlockUtc(leapCreated, 1, "Asia/Kolkata");
    expect(oneYr.leapFallbackApplied).toBe(true);
    expect(oneYr.localWallClockSummary).toContain("2025-03-01 10:00");

    // 2028 IS a leap year, so 4-year stays Feb 29 while 3-year (2027) falls back to Mar 1
    const threeYr = computeAnniversaryUnlockUtc(leapCreated, 3, "Asia/Kolkata");
    expect(threeYr.leapFallbackApplied).toBe(true);
    expect(threeYr.localWallClockSummary).toContain("2027-03-01 10:00");

    // Normal day 365-day / 1-year exact calendar anniversary
    const regular = computeAnniversaryUnlockUtc("2026-06-15T12:00:00.000Z", 1, "Asia/Kolkata");
    expect(regular.leapFallbackApplied).toBe(false);
    expect(regular.unlockAtUtc).toBe("2027-06-15T12:00:00.000Z");
  });

  it("rejects past dates and malformed timestamps in custom-date validation", () => {
    const serverNow = new Date("2026-12-18T15:00:00.000Z");
    expect(validateCustomUnlockInput({ isoUtc: "2026-12-18T14:59:00.000Z", timeZone: "Asia/Kolkata" }, serverNow).ok).toBe(false);
    expect(validateCustomUnlockInput({ wallClock: "not-a-date", timeZone: "Asia/Kolkata" }, serverNow).ok).toBe(false);
    expect(validateCustomUnlockInput({ wallClock: "2027-01-01T00:00", timeZone: "Invalid/Zone" }, serverNow).ok).toBe(false);

    const valid = validateCustomUnlockInput({ wallClock: "2027-01-01T00:00", timeZone: "Asia/Kolkata" }, serverNow);
    expect(valid.ok).toBe(true);
  });

  it("verifies 01:00–03:00 AM window in location timezone using server UTC only", () => {
    // 01:30 IST = 20:00 UTC previous day
    const insideIst = new Date("2026-12-18T20:00:00.000Z");
    // 14:30 IST = 09:00 UTC same day
    const outsideIst = new Date("2026-12-18T09:00:00.000Z");

    expect(evaluateTimeWindow("01:00", "03:00", "Asia/Kolkata", insideIst).active).toBe(true);
    expect(evaluateTimeWindow("01:00", "03:00", "Asia/Kolkata", outsideIst).active).toBe(false);

    // Preserves previously unlocked state even outside the night window
    const preserved = evaluateUnlockRule(
      { unlockType: "time_window", startTime: "01:00", endTime: "03:00", timezone: "Asia/Kolkata" },
      { nowUtc: outsideIst, existingDiscovery: { unlockedAt: insideIst.toISOString() } }
    );
    expect(preserved.unlocked).toBe(true);
    expect(preserved.preservedFromDiscovery).toBe(true);
  });

  it("evaluates METAR weather accurately and fails safely when unavailable", () => {
    expect(parseMetarPhenomena("-RA", "METAR VOBL 181500Z 24008KT 4000 -RA SCT020").isRaining).toBe(true);
    expect(parseMetarPhenomena("FG", "METAR VIDP 180200Z 00000KT 0200 FG VV001").isFoggy).toBe(true);
    expect(parseMetarPhenomena("+TSRA", "").severeWeatherWarning).toBe(true);

    const unavailable = buildUnavailableWeatherStatus();
    const res = evaluateUnlockRule(
      { unlockType: "weather", weatherCondition: "rain" },
      { weatherStatus: unavailable }
    );
    expect(res.unlocked).toBe(false);
    expect(res.reason).toBe("weather_unavailable");
  });

  it("computes flexible wait duration timers (minutes, hours, days, months, years) and matches live region sky", () => {
    const startIso = "2026-12-19T06:00:00.000Z";
    const fiveMin = computeDurationUnlockUtc(startIso, { minutes: 5 }, "Asia/Kolkata");
    expect(fiveMin.ok).toBe(true);
    if (fiveMin.ok) {
      expect(fiveMin.unlockAtUtc).toBe("2026-12-19T06:05:00.000Z");
    }

    const combo = computeDurationUnlockUtc(startIso, { years: 2, months: 3, days: 4, hours: 2 }, "Asia/Kolkata");
    expect(combo.ok).toBe(true);
    expect(computeDurationUnlockUtc(startIso, {}, "Asia/Kolkata").ok).toBe(false);

    // Matches live recorded "clear" or "clouds" weather automatically
    const clearEval = evaluateUnlockRule(
      { unlockType: "weather", weatherCondition: "clear" },
      {
        weatherStatus: {
          available: true,
          sourceKind: "observation",
          providerName: "NOAA",
          condition: "clear",
          isRaining: false,
          isFoggy: false,
          summary: "Clear sky",
        },
      }
    );
    expect(clearEval.unlocked).toBe(true);

    // Rejects clear sky when capsule was recorded during rain
    const mismatch = evaluateUnlockRule(
      { unlockType: "weather", weatherCondition: "rain" },
      {
        weatherStatus: {
          available: true,
          sourceKind: "observation",
          providerName: "NOAA",
          condition: "clear",
          isRaining: false,
          isFoggy: false,
          summary: "Clear sky",
        },
      }
    );
    expect(mismatch.unlocked).toBe(false);
  });

  it("enforces max listener limits, active lifespan expiry, and auto-purge eligibility", () => {
    const startIso = "2026-12-19T06:00:00.000Z";
    const expIso = computeExpiryUtc(startIso, null, 24);
    expect(expIso).toBe("2026-12-20T06:00:00.000Z");

    const maxedRule = {
      unlockType: "always" as const,
      maxListeners: 2,
      listenerCount: 2,
      expiresAtUtc: expIso,
      lastUnlockedAt: "2026-12-19T12:00:00.000Z",
      autoDeleteAfterExpiry: true,
    };

    // New visitor blocked when maxListeners reached
    const denied = evaluateCapacityAndExpiry(maxedRule, new Date("2026-12-19T12:05:00.000Z"), null);
    expect(denied.available).toBe(false);
    expect(denied.maxed).toBe(true);

    // Existing listener still retains access before expiry
    const preserved = evaluateCapacityAndExpiry(
      maxedRule,
      new Date("2026-12-19T12:05:00.000Z"),
      { unlockedAt: "2026-12-19T11:00:00.000Z" }
    );
    expect(preserved.available).toBe(true);

    // After 10-minute playback grace post final listen -> eligible for auto-purge
    expect(
      isEligibleForAutoPurge(maxedRule, { isDemo: false, underUrgentReview: false }, new Date("2026-12-19T12:11:00.000Z"))
    ).toBe("listener_limit_completed");

    // Past active lifespan -> eligible for expired auto-purge
    expect(
      isEligibleForAutoPurge(
        { unlockType: "always", expiresAtUtc: expIso, autoDeleteAfterExpiry: true },
        { isDemo: false, underUrgentReview: false },
        new Date("2026-12-20T06:01:00.000Z")
      )
    ).toBe("expired");
  });
});
