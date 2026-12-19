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

function buildDemoWavBase64Url(seedStr: string) {
  const sampleRate = 8000;
  const durationSeconds = 5;
  const numSamples = sampleRate * durationSeconds;
  const dataSize = numSamples * 2;
  const buf = new Uint8Array(44 + dataSize);
  const view = new DataView(buf.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const baseFreq = 196 + ((seedStr.charCodeAt(seedStr.length - 1) || 48) % 6) * 28;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.3) * Math.min(1, (durationSeconds - t) / 0.4);
    const wave = 0.5 * Math.sin(2 * Math.PI * baseFreq * t) + 0.3 * Math.sin(2 * Math.PI * baseFreq * 1.5 * t);
    view.setInt16(44 + i * 2, Math.round(wave * env * 12000), true);
  }
  let bin = "";
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  const { capsuleId } = await req.json();
  if (!capsuleId) return jsonResponse({ error: "capsuleId required" }, 400);

  const { data: cap } = await admin
    .from("capsules")
    .select("*, capsule_unlock_rules(*), capsule_audio(*), capsule_locations(latitude, longitude, timezone)")
    .eq("id", capsuleId)
    .single();

  if (!cap) return jsonResponse({ error: "Capsule not found" }, 404);

  // Non-demo capsules require authenticated user
  if (!cap.is_demo && !profile) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const isOwnerOrMod = Boolean(
    profile && (cap.creator_id === profile.id || ["admin", "moderator"].includes(profile.role))
  );
  if (!isOwnerOrMod && (cap.status !== "published" || cap.moderation_status !== "approved" || cap.under_urgent_review)) {
    return jsonResponse({ error: "Capsule is not approved for public playback" }, 403);
  }

  const { data: discovery } = profile
    ? await admin
        .from("capsule_discoveries")
        .select("*")
        .eq("capsule_id", capsuleId)
        .eq("user_id", profile.id)
        .maybeSingle()
    : { data: null };

  if (!isOwnerOrMod && !discovery && !cap.is_demo) {
    return jsonResponse({ error: "Discover within 25m on the radar before unlocking" }, 403);
  }

  const now = new Date();
  const rule = cap.capsule_unlock_rules;
  let unlocked = Boolean(discovery?.unlocked_at) || isOwnerOrMod;
  let reason = unlocked ? "previously_unlocked" : "locked";
  let message = unlocked ? "Unlocked." : "Unlock conditions not yet met.";

  if (!unlocked) {
    if (rule.unlock_type === "always") {
      unlocked = true;
      reason = "open_capsule";
      message = "Unlocked upon proximity discovery.";
    } else if (rule.unlock_type === "time_window") {
      unlocked = evaluateWindowServer(rule.start_time, rule.end_time, rule.timezone, now);
      reason = unlocked ? "time_window_active" : "outside_time_window";
      message = unlocked
        ? "Night window active."
        : `Sealed until ${rule.start_time} – ${rule.end_time} (${rule.timezone}).`;
    } else if (["one_year", "three_year", "custom_date"].includes(rule.unlock_type)) {
      const target = new Date(rule.unlock_at_utc);
      unlocked = now.getTime() >= target.getTime();
      reason = unlocked ? "seal_opened" : "sealed_until_date";
      message = unlocked ? "Seal open." : `Time capsule sealed until ${target.toISOString()}.`;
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
      const isTs = /(^|\s)[+-]?(TS)(\w*)(\s|$)/.test(wx);
      const isRain = /(^|\s)[+-]?(SH|TS|FZ)?(RA|DZ|GR|GS)(\s|$)/.test(wx);
      const isDz = /(^|\s)[+-]?(FZ)?(DZ)(\s|$)/.test(wx);
      const isFog = /(^|\s)[+-]?(MI|BC|PR|DR|BL|FZ)?(FG|BR|HZ)(\s|$)/.test(wx);
      const isClouds = /(^|\s)(BKN|OVC)\d{3}(\s|$)/.test(wx);
      const liveCond = isTs ? "thunderstorm" : isRain ? "rain" : isDz ? "drizzle" : isFog ? "fog" : isClouds ? "clouds" : "clear";
      const reqCond = String(rule.weather_condition || "rain").toLowerCase();
      unlocked =
        (reqCond === "rain" && (isRain || liveCond === "drizzle")) ||
        (reqCond === "fog" && isFog) ||
        liveCond === reqCond;
      reason = unlocked ? "weather_matched" : "weather_not_met";
      message = unlocked
        ? `Unlocked by live matching weather (${liveCond}).`
        : `Recorded during ${reqCond}. Waiting for ${reqCond} weather to return here (currently ${liveCond}).`;
    }
  }

  if (!unlocked) {
    return jsonResponse({ serverNowUtc: now.toISOString(), unlocked: false, reason, error: message }, 403);
  }

  if (discovery && !discovery.unlocked_at) {
    await admin.from("capsule_discoveries").update({ unlocked_at: now.toISOString() }).eq("id", discovery.id);
  }

  const audioPath = cap.capsule_audio?.storage_path;
  let signedAudioUrl: string | null = null;
  if (audioPath) {
    const { data: signed } = await admin.storage.from("capsule-audio-private").createSignedUrl(audioPath, 120);
    signedAudioUrl = signed?.signedUrl ?? null;
  } else if (cap.is_demo) {
    signedAudioUrl = buildDemoWavBase64Url(cap.id);
  }

  return jsonResponse({
    serverNowUtc: now.toISOString(),
    unlocked: true,
    audioAuthorized: true,
    unlockEvaluation: { unlocked: true, reason, message },
    signedAudioUrl,
    expiresInSeconds: 120,
  });
});
