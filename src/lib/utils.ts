import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function formatDurationSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function formatCountdownParts(targetIso: string, serverOffsetMs = 0) {
  const targetMs = new Date(targetIso).getTime();
  const nowMs = Date.now() + serverOffsetMs;
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  const seconds = Math.floor((diff % (60 * 1000)) / 1000);
  return {
    expired: diff <= 0,
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
  };
}

export function unlockTypeLabel(
  unlockType: string,
  weatherCondition?: string | null,
  startTime?: string | null,
  endTime?: string | null
): string {
  switch (unlockType) {
    case "always":
      return "Open on Arrival";
    case "time_window":
      return startTime && endTime
        ? `Daily ${startTime}–${endTime}`
        : "Custom Daily Time";
    case "weather": {
      const cond = String(weatherCondition || "rain").toLowerCase();
      if (cond === "clear") return "Clear-Sky Seal";
      if (cond === "clouds") return "Cloudy-Sky Seal";
      if (cond === "drizzle") return "Drizzle Seal";
      if (cond === "thunderstorm") return "Storm Seal";
      if (cond === "fog") return "Fog / Mist Seal";
      return "Rain Seal";
    }
    case "one_year":
      return "1-Year Time Vault";
    case "three_year":
      return "3-Year Time Vault";
    case "custom_date":
      return "Custom Timer";
    default:
      return unlockType;
  }
}
