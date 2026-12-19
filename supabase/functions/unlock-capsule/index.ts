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

  const notes = [261.63, 329.63, 392.0, 523.25];
  const baseFreq = notes[(seedStr.charCodeAt(seedStr.length - 1) || 0) % notes.length];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const step = Math.floor(t * 2) % 3;
    const chordF = baseFreq * (step === 0 ? 1 : step === 1 ? 1.25 : 1.5);
    const env = Math.min(1, t / 0.25) * Math.min(1, (durationSeconds - t) / 0.45);
    const wave =
      0.42 * Math.sin(2 * Math.PI * chordF * t) +
      0.28 * Math.sin(2 * Math.PI * baseFreq * 2 * t) +
      0.16 * Math.sin(2 * Math.PI * chordF * 0.5 * t);
    view.setInt16(44 + i * 2, Math.round(wave * env * 13500), true);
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

  const now = new Date();
  const rule = Array.isArray(cap.capsule_unlock_rules) ? cap.capsule_unlock_rules[0] : cap.capsule_unlock_rules;

  if (!isOwnerOrMod && rule?.expires_at_utc && now.getTime() >= new Date(rule.expires_at_utc).getTime()) {
    return jsonResponse(
      {
        serverNowUtc: now.toISOString(),
        unlocked: false,
        reason: "vem_expired",
        error: "This vem's active lifespan ended and its data is scheduled for removal.",
      },
      410
    );
  }

  if (
    !isOwnerOrMod &&
    rule?.max_listeners !== null &&
    rule?.max_listeners !== undefined &&
    (rule?.listener_count || 0) >= rule.max_listeners &&
    !discovery?.unlocked_at
  ) {
    return jsonResponse(
      {
        serverNowUtc: now.toISOString(),
        unlocked: false,
        reason: "listener_limit_reached",
        error: `All ${rule.max_listeners} listener spots have already been claimed.`,
      },
      410
    );
  }

  if (!isOwnerOrMod && !discovery && !cap.is_demo) {
    return jsonResponse({ error: "Discover within 25m on the radar before unlocking" }, 403);
  }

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
        ? `Window active (${rule.start_time}–${rule.end_time}).`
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
      const loc = Array.isArray(cap.capsule_locations) ? cap.capsule_locations[0] : cap.capsule_locations;
      const ua = Deno.env.get("WEATHER_USER_AGENT") ?? "Vanrah/1.0";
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
      const isRain = /(^|\s)[+-]?(SH|TS|FZ)?(RA|GR|GS)(\s|$)/.test(wx);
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

  // Record first unlock & increment distinct listener counter cleanly
  if (discovery && !discovery.unlocked_at && !isOwnerOrMod) {
    const nextCount = Number(rule?.listener_count || 0) + 1;
    let query = admin
      .from("capsule_unlock_rules")
      .update({ listener_count: nextCount, last_unlocked_at: now.toISOString() })
      .eq("capsule_id", capsuleId);
    if (rule?.max_listeners !== null && rule?.max_listeners !== undefined) {
      query = query.lt("listener_count", rule.max_listeners);
    }
    const { data: updatedRule } = await query.select("listener_count").maybeSingle();
    if (rule?.max_listeners !== null && rule?.max_listeners !== undefined && !updatedRule) {
      return jsonResponse({ unlocked: false, reason: "listener_limit_reached", error: "Last listener spot was just claimed." }, 410);
    }
    await admin.from("capsule_discoveries").update({ unlocked_at: now.toISOString() }).eq("id", discovery.id);
  } else if (discovery && !discovery.unlocked_at) {
    await admin.from("capsule_discoveries").update({ unlocked_at: now.toISOString() }).eq("id", discovery.id);
  }

  const audio = Array.isArray(cap.capsule_audio) ? cap.capsule_audio[0] : cap.capsule_audio;
  const audioPath = audio?.storage_path;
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
