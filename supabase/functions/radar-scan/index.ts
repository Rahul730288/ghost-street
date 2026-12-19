import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import {
  computeBearingDegrees,
  createServiceClient,
  getAuthenticatedUser,
  haversineDistanceMeters,
  purgeExpiredOrCompletedCapsules,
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

  // Lazy server cleanup for expired/maxed non-demo items
  await purgeExpiredOrCompletedCapsules(admin, 20).catch(() => {});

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
      capsule_unlock_rules!inner(unlock_type, unlock_at_utc, weather_condition, max_listeners, listener_count, expires_at_utc, auto_delete_after_expiry),
      profiles!inner(account_status)
    `)
    .eq("status", "published")
    .eq("moderation_status", "approved")
    .eq("under_urgent_review", false)
    .eq("is_demo", demoMode);

  if (error) return jsonResponse({ error: error.message }, 500);

  const nowMs = Date.now();
  const signals = [];
  for (const row of rows ?? []) {
    if (row.profiles?.account_status !== "active") continue;
    const rule = Array.isArray(row.capsule_unlock_rules) ? row.capsule_unlock_rules[0] : row.capsule_unlock_rules;
    const loc = Array.isArray(row.capsule_locations) ? row.capsule_locations[0] : row.capsule_locations;
    if (!loc || !rule) continue;

    // Hide expired vems immediately
    if (rule.expires_at_utc && nowMs >= new Date(rule.expires_at_utc).getTime()) continue;

    const maxL = rule.max_listeners ?? null;
    const curL = Number(rule.listener_count || 0);

    // Check if caller already discovered/unlocked this capsule
    const { data: existingDisc } = profile
      ? await admin
          .from("capsule_discoveries")
          .select("id, unlocked_at")
          .eq("capsule_id", row.id)
          .eq("user_id", profile.id)
          .maybeSingle()
      : { data: null };

    if (maxL !== null && curL >= maxL && !existingDisc?.unlocked_at) continue;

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
      unlockType: rule.unlock_type,
      unlockAtUtc: rule.unlock_at_utc,
      weatherCondition: rule.weather_condition,
      maxListeners: maxL,
      listenerCount: curL,
      remainingListeners: maxL !== null ? Math.max(0, maxL - curL) : null,
      expiresAtUtc: rule.expires_at_utc || null,
    });
  }

  return jsonResponse({
    serverNowUtc: new Date().toISOString(),
    demoMode,
    count: signals.length,
    signals: signals.sort((a, b) => b.signalStrength - a.signalStrength),
  });
});
