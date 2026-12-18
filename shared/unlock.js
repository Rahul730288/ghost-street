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

export const WEATHER_CONDITIONS = ["rain", "fog"];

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

    const matched =
      (required === "rain" && weatherStatus.isRaining) ||
      (required === "fog" && weatherStatus.isFoggy);

    if (matched) {
      return {
        unlocked: true,
        preservedFromDiscovery: false,
        reason: "weather_matched",
        message: `Unlocked by ${weatherStatus.sourceKind === "simulated_local_only" ? "SIMULATED LOCAL" : weatherStatus.sourceKind} ${required} condition.`,
        weatherMeta: weatherStatus,
      };
    }

    return {
      unlocked: false,
      preservedFromDiscovery: false,
      reason: "weather_not_met",
      message: `Waiting for ${required === "rain" ? "rain" : "fog"} near the capsule location. Last check: ${weatherStatus.summary || "clear/other"}.`,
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
