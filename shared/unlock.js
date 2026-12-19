// Server-authoritative unlock rule validation & calendar anniversary calculations.
// Never rely on client device clocks for unlock enforcement.

export const UNLOCK_TYPES = [
  "always",
  "time_window",
  "weather",
  "one_year",
  "three_year",
  "custom_date",
];

export const WEATHER_CONDITIONS = ["rain", "drizzle", "fog", "thunderstorm", "clouds", "clear"];

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Extracts local date/time parts in an explicit IANA timeZone for a given Date.
 */
export function getLocalPartsInTimeZone(date, timeZone = "Asia/Kolkata") {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") {
      parts[part.type] = Number(part.value);
    }
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    timeZone: safeZone,
  };
}

/**
 * Converts wall-clock date/time components in an IANA time zone into an exact UTC Date.
 * Uses iterative offset refinement so DST transitions and non-UTC zones resolve accurately.
 */
export function zonedWallClockToUtcDate({ year, month, day, hour = 0, minute = 0, second = 0 }, timeZone) {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  let guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);

  for (let i = 0; i < 3; i++) {
    const actual = getLocalPartsInTimeZone(new Date(guessUtcMs), safeZone);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second
    );
    const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
    const diffMs = targetAsUtcMs - actualAsUtcMs;
    if (diffMs === 0) break;
    guessUtcMs += diffMs;
  }

  return new Date(guessUtcMs);
}

/**
 * Computes deterministic calendar anniversary unlock UTC ISO timestamp.
 * Leap-year rule: if created on Feb 29 and the target year is NOT a leap year,
 * the capsule deterministically unlocks on March 1 at the exact same local wall-clock time
 * so the capsule never opens early before a full calendar year has elapsed.
 */
export function computeAnniversaryUnlockUtc(createdIso, yearsToAdd, timeZone = "Asia/Kolkata") {
  const created = new Date(createdIso);
  if (Number.isNaN(created.getTime())) {
    throw new Error("Invalid creation timestamp");
  }
  if (!isValidTimeZone(timeZone)) {
    throw new Error("Invalid IANA timezone");
  }

  const local = getLocalPartsInTimeZone(created, timeZone);
  let targetYear = local.year + yearsToAdd;
  let targetMonth = local.month;
  let targetDay = local.day;
  let leapFallbackApplied = false;

  if (local.month === 2 && local.day === 29 && !isLeapYear(targetYear)) {
    targetMonth = 3;
    targetDay = 1;
    leapFallbackApplied = true;
  }

  const unlockUtc = zonedWallClockToUtcDate(
    {
      year: targetYear,
      month: targetMonth,
      day: targetDay,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
    },
    timeZone
  );

  return {
    unlockAtUtc: unlockUtc.toISOString(),
    unlockTimezone: timeZone,
    leapFallbackApplied,
    localWallClockSummary: `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")} ${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")} (${timeZone})`,
  };
}

/**
 * Computes deterministic UTC unlock timestamp from a flexible creator duration
 * (any combination of years, months, days, hours, minutes).
 * Enforces server-safe minimum (1 minute) and maximum (10 years).
 */
export function computeDurationUnlockUtc(
  createdIso,
  { years = 0, months = 0, days = 0, hours = 0, minutes = 0 } = {},
  timeZone = "Asia/Kolkata"
) {
  const created = new Date(createdIso);
  if (Number.isNaN(created.getTime())) {
    return { ok: false, error: "Invalid creation timestamp." };
  }
  const safeZone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const y = Math.max(0, Math.floor(Number(years) || 0));
  const mo = Math.max(0, Math.floor(Number(months) || 0));
  const d = Math.max(0, Math.floor(Number(days) || 0));
  const h = Math.max(0, Math.floor(Number(hours) || 0));
  const min = Math.max(0, Math.floor(Number(minutes) || 0));

  if (y === 0 && mo === 0 && d === 0 && h === 0 && min === 0) {
    return { ok: false, error: "Set at least 1 minute of wait duration." };
  }

  const local = getLocalPartsInTimeZone(created, safeZone);
  let targetYear = local.year + y;
  let targetMonth = local.month + mo;
  while (targetMonth > 12) {
    targetMonth -= 12;
    targetYear += 1;
  }

  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(local.day, maxDayInMonth);
  const baseDate = zonedWallClockToUtcDate(
    {
      year: targetYear,
      month: targetMonth,
      day: clampedDay,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
    },
    safeZone
  );

  const offsetMs = ((d * 24 + h) * 60 + min) * 60 * 1000;
  const unlockUtc = new Date(baseDate.getTime() + offsetMs);

  const minAllowedMs = created.getTime() + 60 * 1000;
  if (unlockUtc.getTime() < minAllowedMs) {
    return { ok: false, error: "Wait duration must be at least 1 minute." };
  }
  const maxAllowedMs = created.getTime() + 10 * 366 * 24 * 60 * 60 * 1000;
  if (unlockUtc.getTime() > maxAllowedMs) {
    return { ok: false, error: "Maximum wait duration is 10 years." };
  }

  return {
    ok: true,
    unlockAtUtc: unlockUtc.toISOString(),
    unlockTimezone: safeZone,
    localWallClockSummary: new Intl.DateTimeFormat("en-IN", {
      timeZone: safeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(unlockUtc),
  };
}

/**
 * Validates and normalizes custom future unlock date input.
 * Rejects past dates, malformed dates, or timestamps less than 60 seconds in the future.
 */
export function validateCustomUnlockInput({ isoUtc, wallClock, timeZone = "Asia/Kolkata" }, nowUtc = new Date()) {
  if (!isValidTimeZone(timeZone)) {
    return { ok: false, error: "Unsupported or invalid IANA timezone." };
  }

  let targetDate;
  if (isoUtc) {
    targetDate = new Date(isoUtc);
  } else if (wallClock) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(wallClock);
    if (!match) {
      return { ok: false, error: "Custom date must match YYYY-MM-DDTHH:mm format." };
    }
    targetDate = zonedWallClockToUtcDate(
      {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3]),
        hour: Number(match[4]),
        minute: Number(match[5]),
        second: Number(match[6] || "0"),
      },
      timeZone
    );
  } else {
    return { ok: false, error: "Missing custom unlock date." };
  }

  if (Number.isNaN(targetDate.getTime())) {
    return { ok: false, error: "Invalid unlock timestamp." };
  }

  const minAllowedMs = nowUtc.getTime() + 60 * 1000;
  if (targetDate.getTime() <= minAllowedMs) {
    return { ok: false, error: "Custom unlock date must be at least 1 minute in the future (server UTC)." };
  }

  const maxYears = 10;
  const maxAllowedMs = nowUtc.getTime() + maxYears * 366 * 24 * 60 * 60 * 1000;
  if (targetDate.getTime() > maxAllowedMs) {
    return { ok: false, error: `Custom unlock date cannot exceed ${maxYears} years in the future.` };
  }

  return {
    ok: true,
    unlockAtUtc: targetDate.toISOString(),
    unlockTimezone: timeZone,
  };
}

function parseMinutesOfDay(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm || "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Checks whether a daily local time window (default 01:00 - 03:00) is active at server `nowUtc`.
 */
export function evaluateTimeWindow(startTime = "01:00", endTime = "03:00", timeZone = "Asia/Kolkata", nowUtc = new Date()) {
  const startMin = parseMinutesOfDay(startTime);
  const endMin = parseMinutesOfDay(endTime);
  if (startMin === null || endMin === null) {
    return { active: false, error: "Invalid time window configuration" };
  }

  const local = getLocalPartsInTimeZone(nowUtc, timeZone);
  const currentMin = local.hour * 60 + local.minute;

  const active =
    startMin <= endMin
      ? currentMin >= startMin && currentMin < endMin
      : currentMin >= startMin || currentMin < endMin;

  // Compute next eligible window start in UTC
  const startHour = Math.floor(startMin / 60);
  const startMinute = startMin % 60;
  let nextStart = zonedWallClockToUtcDate(
    { year: local.year, month: local.month, day: local.day, hour: startHour, minute: startMinute, second: 0 },
    timeZone
  );
  if (!active && nextStart.getTime() <= nowUtc.getTime()) {
    const tomorrow = new Date(nowUtc.getTime() + 24 * 60 * 60 * 1000);
    const tParts = getLocalPartsInTimeZone(tomorrow, timeZone);
    nextStart = zonedWallClockToUtcDate(
      { year: tParts.year, month: tParts.month, day: tParts.day, hour: startHour, minute: startMinute, second: 0 },
      timeZone
    );
  }

  return {
    active,
    timeZone: local.timeZone,
    localTimeFormatted: `${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")}`,
    windowLabel: `${startTime} – ${endTime} (${local.timeZone})`,
    nextWindowStartUtc: active ? nowUtc.toISOString() : nextStart.toISOString(),
  };
}

export function computeExpiryUtc(baseIso, unlockAtUtc = null, activeDurationHours = null) {
  if (activeDurationHours === null || activeDurationHours === undefined || activeDurationHours === "") {
    return null;
  }
  const hours = Math.floor(Number(activeDurationHours));
  if (!Number.isFinite(hours) || hours < 1 || hours > 43800) {
    throw new Error("Active lifespan must be between 1 hour and 5 years (43,800 hours).");
  }
  const createdMs = new Date(baseIso).getTime();
  const unlockMs = unlockAtUtc ? new Date(unlockAtUtc).getTime() : NaN;
  const anchorMs = Number.isFinite(unlockMs) && unlockMs > createdMs ? unlockMs : createdMs;
  if (!Number.isFinite(anchorMs)) {
    throw new Error("Invalid timestamp for expiry calculation.");
  }
  return new Date(anchorMs + hours * 3600 * 1000).toISOString();
}

export function evaluateCapacityAndExpiry(rule, nowUtc = new Date(), existingDiscovery = null) {
  if (!rule) return { available: true, remainingListeners: null };

  if (rule.expiresAtUtc) {
    const expMs = new Date(rule.expiresAtUtc).getTime();
    if (Number.isFinite(expMs) && nowUtc.getTime() >= expMs) {
      return {
        available: false,
        expired: true,
        maxed: false,
        reason: "vem_expired",
        message: "This vem's active window ended and its server recording is queued for deletion.",
      };
    }
  }

  const maxListeners = rule.maxListeners !== null && rule.maxListeners !== undefined ? Number(rule.maxListeners) : null;
  const count = Number(rule.listenerCount || 0);
  if (maxListeners !== null && Number.isFinite(maxListeners) && count >= maxListeners && !existingDiscovery?.unlockedAt) {
    return {
      available: false,
      expired: false,
      maxed: true,
      remainingListeners: 0,
      reason: "listener_limit_reached",
      message: `All ${maxListeners} listener spot${maxListeners === 1 ? "" : "s"} for this vem have already been claimed.`,
    };
  }

  return {
    available: true,
    expired: false,
    maxed: false,
    remainingListeners: maxListeners !== null ? Math.max(0, maxListeners - count) : null,
  };
}

export function isEligibleForAutoPurge(rule, capsule, nowUtc = new Date()) {
  if (!capsule || capsule.isDemo || capsule.underUrgentReview) return null;
  if (rule?.autoDeleteAfterExpiry === false) return null;

  if (rule?.expiresAtUtc) {
    const expMs = new Date(rule.expiresAtUtc).getTime();
    if (Number.isFinite(expMs) && nowUtc.getTime() >= expMs) {
      return "expired";
    }
  }

  const maxL = rule?.maxListeners;
  const count = Number(rule?.listenerCount || 0);
  if (maxL !== null && maxL !== undefined && count >= maxL && rule?.lastUnlockedAt) {
    // Allow 10 minutes grace for the final listener's playback before removing files
    const graceMs = 10 * 60 * 1000;
    const lastMs = new Date(rule.lastUnlockedAt).getTime();
    if (Number.isFinite(lastMs) && nowUtc.getTime() - lastMs >= graceMs) {
      return "listener_limit_completed";
    }
  }

  return null;
}

/**
 * Authoritative server-side unlock evaluator.
 * Preserves unlocked state once legitimately unlocked for the user (`existingDiscovery.unlockedAt`).
 */
export function evaluateUnlockRule(
  rule,
  { nowUtc = new Date(), weatherStatus = null, existingDiscovery = null } = {}
) {
  if (!rule || !rule.unlockType) {
    return { unlocked: false, reason: "invalid_rule", message: "Unlock rule missing." };
  }

  const capCheck = evaluateCapacityAndExpiry(rule, nowUtc, existingDiscovery);
  if (!capCheck.available) {
    return {
      unlocked: false,
      preservedFromDiscovery: false,
      reason: capCheck.reason,
      message: capCheck.message,
      expired: capCheck.expired,
      maxed: capCheck.maxed,
    };
  }

  // Preserve previously unlocked access unless a hard future-date rule was never met
  if (existingDiscovery?.unlockedAt) {
    return {
      unlocked: true,
      preservedFromDiscovery: true,
      reason: "previously_unlocked",
      message: "Previously unlocked for your account.",
      unlockedAtUtc: existingDiscovery.unlockedAt,
    };
  }

  if (rule.unlockType === "always") {
    return {
      unlocked: true,
      preservedFromDiscovery: false,
      reason: "open_capsule",
      message: "Unlocked upon proximity discovery.",
    };
  }

  if (rule.unlockType === "time_window") {
    const win = evaluateTimeWindow(
      rule.startTime || "01:00",
      rule.endTime || "03:00",
      rule.timezone || "Asia/Kolkata",
      nowUtc
    );
    if (win.active) {
      return {
        unlocked: true,
        preservedFromDiscovery: false,
        reason: "time_window_active",
        message: `Night-window active (${win.windowLabel}).`,
        meta: win,
      };
    }
    return {
      unlocked: false,
      preservedFromDiscovery: false,
      reason: "outside_time_window",
      message: `Sealed until ${win.windowLabel}. You may discover this spot in daylight and listen from home during the window.`,
      nextEligibleAtUtc: win.nextWindowStartUtc,
      meta: win,
    };
  }

  if (rule.unlockType === "weather") {
    const required = rule.weatherCondition;
    if (!weatherStatus || weatherStatus.sourceKind === "unavailable" || !weatherStatus.available) {
      return {
        unlocked: false,
        preservedFromDiscovery: false,
        reason: "weather_unavailable",
        message:
          weatherStatus?.message ||
          "Weather verification is temporarily unavailable from free observation providers. Try again later.",
        weatherMeta: weatherStatus,
      };
    }

    const liveCond = String(weatherStatus.condition || "").toLowerCase();
    const matched =
      (required === "rain" && (weatherStatus.isRaining || liveCond === "rain" || liveCond === "drizzle")) ||
      (required === "drizzle" && (liveCond === "drizzle" || weatherStatus.isRaining)) ||
      (required === "fog" && (weatherStatus.isFoggy || liveCond === "fog")) ||
      (required === "thunderstorm" && liveCond === "thunderstorm") ||
      (required === "clouds" && liveCond === "clouds") ||
      (required === "clear" && liveCond === "clear");

    if (matched) {
      return {
        unlocked: true,
        preservedFromDiscovery: false,
        reason: "weather_matched",
        message: `Unlocked by matching ${weatherStatus.sourceKind === "simulated_local_only" ? "SIMULATED LOCAL" : weatherStatus.sourceKind} weather (${required}).`,
        weatherMeta: weatherStatus,
      };
    }

    return {
      unlocked: false,
      preservedFromDiscovery: false,
      reason: "weather_not_met",
      message: `Recorded during ${required}. Waiting for ${required} weather to return here. Latest: ${weatherStatus.summary || "other"}.`,
      weatherMeta: weatherStatus,
    };
  }

  if (rule.unlockType === "one_year" || rule.unlockType === "three_year" || rule.unlockType === "custom_date") {
    const unlockAt = new Date(rule.unlockAtUtc);
    if (Number.isNaN(unlockAt.getTime())) {
      return {
        unlocked: false,
        preservedFromDiscovery: false,
        reason: "invalid_unlock_timestamp",
        message: "Server unlock timestamp is invalid.",
      };
    }
    const remainingMs = unlockAt.getTime() - nowUtc.getTime();
    if (remainingMs <= 0) {
      return {
        unlocked: true,
        preservedFromDiscovery: false,
        reason: "seal_opened",
        message: "Time capsule seal date has passed.",
        unlockAtUtc: unlockAt.toISOString(),
        unlockTimezone: rule.unlockTimezone || "Asia/Kolkata",
      };
    }
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    return {
      unlocked: false,
      preservedFromDiscovery: false,
      reason: "sealed_until_date",
      message: `Time capsule sealed until ${unlockAt.toISOString()} (${remainingDays} day${remainingDays === 1 ? "" : "s"} remaining).`,
      remainingMs,
      remainingDays,
      unlockAtUtc: unlockAt.toISOString(),
      unlockTimezone: rule.unlockTimezone || "Asia/Kolkata",
    };
  }

  return { unlocked: false, reason: "unsupported_unlock_type", message: "Unsupported unlock rule." };
}
