import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser } from "../_shared/domain.ts";

function evaluateWindowServer(startTime = "01:00", endTime = "03:00", timeZone = "Asia/Kolkata", now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const cur = h * 60 + m;
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  const sMin = sh * 60 + sm;
  const eMin = eh * 60 + em;
  return sMin <= eMin ? cur >= sMin && cur < eMin : cur >= sMin || cur < eMin;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  if (!profile) return jsonResponse({ error: "Authentication required" }, 401);

  const { capsuleId } = await req.json();
  if (!capsuleId) return jsonResponse({ error: "capsuleId required" }, 400);

  const { data: cap } = await admin
    .from("capsules")
    .select("*, capsule_unlock_rules(*), capsule_audio(*), capsule_locations(latitude, longitude, timezone)")
    .eq("id", capsuleId)
    .single();

  if (!cap) return jsonResponse({ error: "Capsule not found" }, 404);

  const isOwnerOrMod = cap.creator_id === profile.id || ["admin", "moderator"].includes(profile.role);
  if (!isOwnerOrMod && (cap.status !== "published" || cap.moderation_status !== "approved" || cap.under_urgent_review)) {
    return jsonResponse({ error: "Capsule is not approved for public playback" }, 403);
  }

  const { data: discovery } = await admin
    .from("capsule_discoveries")
    .select("*")
    .eq("capsule_id", capsuleId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (!isOwnerOrMod && !discovery && !cap.is_demo) {
    return jsonResponse({ error: "Discover within 25m on the radar before unlocking" }, 403);
  }

  const now = new Date();
  const rule = cap.capsule_unlock_rules;
  let unlocked = Boolean(discovery?.unlocked_at) || isOwnerOrMod;
  let reason = unlocked ? "previously_unlocked" : "locked";

  if (!unlocked) {
    if (rule.unlock_type === "always") {
      unlocked = true;
      reason = "open_capsule";
    } else if (rule.unlock_type === "time_window") {
      unlocked = evaluateWindowServer(rule.start_time, rule.end_time, rule.timezone, now);
      reason = unlocked ? "time_window_active" : "outside_time_window";
    } else if (["one_year", "three_year", "custom_date"].includes(rule.unlock_type)) {
      const target = new Date(rule.unlock_at_utc);
      unlocked = now.getTime() >= target.getTime();
      reason = unlocked ? "seal_opened" : "sealed_until_date";
    } else if (rule.unlock_type === "weather") {
      const provider = Deno.env.get("WEATHER_PROVIDER") ?? "aviationweather";
      if (provider === "disabled") {
        return jsonResponse({ unlocked: false, reason: "weather_unavailable", error: "Weather verification temporarily unavailable." }, 403);
      }
      const loc = cap.capsule_locations;
      const ua = Deno.env.get("WEATHER_USER_AGENT") ?? "GhostStreet/1.0";
      const metarRes = await fetch(
        `https://aviationweather.gov/api/data/metar?bbox=${loc.latitude - 0.65},${loc.longitude - 0.65},${loc.latitude + 0.65},${loc.longitude + 0.65}&format=json`,
        { headers: { "User-Agent": ua } }
      );
      if (!metarRes.ok) {
        return jsonResponse({ unlocked: false, reason: "weather_unavailable", error: "Weather provider unavailable." }, 403);
      }
      const stations = await metarRes.json();
      const first = Array.isArray(stations) ? stations[0] : null;
      const wx = `${first?.wxString ?? ""} ${first?.rawOb ?? ""}`.toUpperCase();
      const rain = /(^|\s)[+-]?(SH|TS|FZ)?(RA|DZ|GR)(\s|$)/.test(wx);
      const fog = /(^|\s)[+-]?(MI|BC|PR|FZ)?(FG|BR)(\s|$)/.test(wx);
      unlocked = rule.weather_condition === "rain" ? rain : fog;
      reason = unlocked ? "weather_matched" : "weather_not_met";
    }
  }

  if (!unlocked) {
    return jsonResponse({ serverNowUtc: now.toISOString(), unlocked: false, reason }, 403);
  }

  if (discovery && !discovery.unlocked_at) {
    await admin
      .from("capsule_discoveries")
      .update({ unlocked_at: now.toISOString() })
      .eq("id", discovery.id);
  }

  const audioPath = cap.capsule_audio?.storage_path;
  let signedAudioUrl = null;
  if (audioPath) {
    const { data: signed } = await admin.storage
      .from("capsule-audio-private")
      .createSignedUrl(audioPath, 120);
    signedAudioUrl = signed?.signedUrl ?? null;
  }

  return jsonResponse({
    serverNowUtc: now.toISOString(),
    unlocked: true,
    reason,
    signedAudioUrl,
    expiresInSeconds: 120,
  });
});
