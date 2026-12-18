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
