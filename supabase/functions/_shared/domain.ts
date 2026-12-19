import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const EARTH_RADIUS_METERS = 6371000;

export function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

export async function getAuthenticatedUser(req: Request, adminClient: ReturnType<typeof createServiceClient>) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await adminClient.auth.getUser(token);
  if (error || !data?.user) return null;
  const { data: profile } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .single();
  return profile ?? null;
}

export function computeExpiryIso(
  baseIso: string,
  unlockAtUtc: string | null,
  activeDurationHours: number | null
): string | null {
  if (activeDurationHours === null || activeDurationHours === undefined) return null;
  const hrs = Math.floor(Number(activeDurationHours));
  if (!Number.isFinite(hrs) || hrs < 1 || hrs > 43800) return null;
  const baseMs = new Date(baseIso).getTime();
  const unlockMs = unlockAtUtc ? new Date(unlockAtUtc).getTime() : NaN;
  const anchorMs = Number.isFinite(unlockMs) && unlockMs > baseMs ? unlockMs : baseMs;
  return new Date(anchorMs + hrs * 3600 * 1000).toISOString();
}

export async function purgeExpiredOrCompletedCapsules(
  adminClient: ReturnType<typeof createServiceClient>,
  limit = 40
): Promise<{ purgedCount: number; freedBytes: number }> {
  const nowMs = Date.now();
  const graceMs = 10 * 60 * 1000;

  const { data: candidates, error } = await adminClient
    .from("capsules")
    .select(
      "id, creator_id, is_demo, under_urgent_review, capsule_audio(storage_path, file_size_bytes), capsule_unlock_rules(max_listeners, listener_count, expires_at_utc, auto_delete_after_expiry, last_unlocked_at)"
    )
    .eq("is_demo", false)
    .eq("under_urgent_review", false)
    .limit(limit * 3);

  if (error || !candidates) return { purgedCount: 0, freedBytes: 0 };

  const toPurge: Array<{ id: string; path?: string; bytes: number; reason: string }> = [];
  for (const row of candidates) {
    if (toPurge.length >= limit) break;
    const rule = Array.isArray(row.capsule_unlock_rules) ? row.capsule_unlock_rules[0] : row.capsule_unlock_rules;
    const audio = Array.isArray(row.capsule_audio) ? row.capsule_audio[0] : row.capsule_audio;
    if (!rule || rule.auto_delete_after_expiry === false) continue;

    let reason: string | null = null;
    if (rule.expires_at_utc && nowMs >= new Date(rule.expires_at_utc).getTime()) {
      reason = "expired";
    } else if (
      rule.max_listeners !== null &&
      rule.max_listeners !== undefined &&
      (rule.listener_count || 0) >= rule.max_listeners &&
      rule.last_unlocked_at &&
      nowMs - new Date(rule.last_unlocked_at).getTime() >= graceMs
    ) {
      reason = "listener_limit_completed";
    }

    if (reason) {
      toPurge.push({
        id: row.id,
        path: audio?.storage_path,
        bytes: Number(audio?.file_size_bytes || 0),
        reason,
      });
    }
  }

  if (toPurge.length === 0) return { purgedCount: 0, freedBytes: 0 };

  const storagePaths = toPurge.map((p) => p.path).filter((p): p is string => Boolean(p));
  if (storagePaths.length > 0) {
    await adminClient.storage.from("capsule-audio-private").remove(storagePaths);
  }

  const ids = toPurge.map((p) => p.id);
  await adminClient.from("capsules").delete().in("id", ids);

  for (const item of toPurge) {
    await adminClient.from("audit_logs").insert({
      actor_id: null,
      action: "capsule_auto_purged",
      entity_type: "capsule",
      entity_id: item.id,
      metadata: { reason: item.reason, freedBytes: item.bytes },
    });
  }

  return {
    purgedCount: toPurge.length,
    freedBytes: toPurge.reduce((sum, p) => sum + p.bytes, 0),
  };
}

export function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeBearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const SECTORS = [
  { label: "N", angleDeg: 0 },
  { label: "NE", angleDeg: 45 },
  { label: "E", angleDeg: 90 },
  { label: "SE", angleDeg: 135 },
  { label: "S", angleDeg: 180 },
  { label: "SW", angleDeg: 225 },
  { label: "W", angleDeg: 270 },
  { label: "NW", angleDeg: 315 },
];

export function toCoarseSector(bearing: number) {
  return SECTORS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
}

export function toDistanceBand(distance: number, radius = 25) {
  if (distance <= radius) {
    return { state: "discovery_range", bandLabel: `Within ${radius}m · Ready to Reveal`, approxMeters: Math.max(5, Math.round(distance / 5) * 5), signalStrength: 1, withinDiscoveryRange: true };
  }
  if (distance <= 75) {
    return { state: "very_close", bandLabel: "25m – 75m · Rapid Pulse", approxMeters: Math.round(distance / 10) * 10, signalStrength: 0.82, withinDiscoveryRange: false };
  }
  if (distance <= 250) {
    return { state: "approaching", bandLabel: "75m – 250m · Signal Warming", approxMeters: Math.round(distance / 25) * 25, signalStrength: 0.54, withinDiscoveryRange: false };
  }
  if (distance <= 2500) {
    return { state: "far", bandLabel: "250m – 2.5km · Faint Echo", approxMeters: Math.round(distance / 50) * 50, signalStrength: 0.24, withinDiscoveryRange: false };
  }
  return { state: "out_of_range", bandLabel: "Beyond 2.5km", approxMeters: null, signalStrength: 0, withinDiscoveryRange: false };
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
