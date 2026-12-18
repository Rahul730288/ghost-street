import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import {
  computeBearingDegrees,
  createServiceClient,
  getAuthenticatedUser,
  haversineDistanceMeters,
  toCoarseSector,
  toDistanceBand,
} from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  const body = await req.json();
  const lat = Number(body.latitude);
  const lon = Number(body.longitude);
  const accuracy = Number(body.accuracyMeters ?? 20);
  const demoMode = Boolean(body.demoMode);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return jsonResponse({ error: "Invalid coordinates" }, 400);
  }
  if (!demoMode && (!Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 65)) {
    return jsonResponse({ error: `GPS accuracy ±${Math.round(accuracy)}m exceeds 65m threshold.` }, 422);
  }

  // Sliding-window DB rate limit (24 scans / minute)
  const subjectKey = profile ? `radar:${profile.id}` : `radar:anon`;
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { data: rl } = await admin.from("radar_rate_limits").select("*").eq("subject_key", subjectKey).maybeSingle();
  if (rl && rl.window_start > oneMinuteAgo && rl.request_count >= 24) {
    return jsonResponse({ error: "Rate limit exceeded. Wait briefly before scanning again." }, 429);
  }
  await admin.from("radar_rate_limits").upsert({
    subject_key: subjectKey,
    window_start: rl && rl.window_start > oneMinuteAgo ? rl.window_start : new Date().toISOString(),
    request_count: rl && rl.window_start > oneMinuteAgo ? rl.request_count + 1 : 1,
  });

  const { data: rows, error } = await admin
    .from("capsules")
    .select(`
      id, title, category, is_demo, creator_id,
      capsule_locations!inner(latitude, longitude, radius_meters, timezone, safety_status),
      capsule_unlock_rules!inner(unlock_type, unlock_at_utc, weather_condition),
      profiles!inner(account_status)
    `)
    .eq("status", "published")
    .eq("moderation_status", "approved")
    .eq("under_urgent_review", false)
    .eq("is_demo", demoMode);

  if (error) return jsonResponse({ error: error.message }, 500);

  const signals = [];
  for (const row of rows ?? []) {
    if (row.profiles?.account_status !== "active") continue;
    const loc = row.capsule_locations;
    const dist = haversineDistanceMeters(lat, lon, loc.latitude, loc.longitude);
    const band = toDistanceBand(dist, loc.radius_meters || 25);
    if (band.state === "out_of_range") continue;

    const sector = toCoarseSector(computeBearingDegrees(lat, lon, loc.latitude, loc.longitude));

    if (band.withinDiscoveryRange && profile) {
      await admin.from("capsule_discoveries").upsert(
        {
          capsule_id: row.id,
          user_id: profile.id,
          discovery_method: demoMode ? "demo_simulation" : "radar_proximity",
        },
        { onConflict: "capsule_id,user_id", ignoreDuplicates: true }
      );
    }

    signals.push({
      id: row.id,
      title: row.title,
      category: row.category,
      isDemo: row.is_demo,
      coarseSector: sector,
      bandLabel: band.bandLabel,
      approxMeters: band.approxMeters,
      signalStrength: band.signalStrength,
      state: band.state,
      withinDiscoveryRange: band.withinDiscoveryRange,
      unlockType: row.capsule_unlock_rules?.unlock_type,
      unlockAtUtc: row.capsule_unlock_rules?.unlock_at_utc,
      weatherCondition: row.capsule_unlock_rules?.weather_condition,
    });
  }

  return jsonResponse({
    serverNowUtc: new Date().toISOString(),
    demoMode,
    count: signals.length,
    signals: signals.sort((a, b) => b.signalStrength - a.signalStrength),
  });
});
