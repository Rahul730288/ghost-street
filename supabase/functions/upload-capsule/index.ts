import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import {
  computeExpiryIso,
  createServiceClient,
  getAuthenticatedUser,
  purgeExpiredOrCompletedCapsules,
} from "../_shared/domain.ts";

function runIntakeTextScreen(title = "", description = "", hint = "") {
  const combined = `${title} ${description} ${hint}`.toLowerCase();
  const flags: string[] = [];
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(combined)) {
    flags.push("Possible email address detected in text (review for doxxing/PII)");
  }
  if (/(?:\+91[\s-]?)?[6-9]\d{9}\b/.test(combined)) {
    flags.push("Possible Indian mobile number detected (review for doxxing/PII)");
  }
  if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(combined)) {
    flags.push("Possible 12-digit identifier detected (review for PII)");
  }
  if (/(child porn|csam|kill myself|commit suicide|how to make a bomb|rape threat|kill you|bomb threat)/i.test(combined)) {
    flags.push("High-risk safety keywords detected (mandatory moderator quarantine)");
  }
  return flags;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  if (!profile) return jsonResponse({ error: "Authentication required" }, 401);

  const body = await req.json();

  // Handle full deletion of audio from Supabase Storage + DB row cleanup
  if (body.action === "delete_capsule") {
    const capsuleId = String(body.capsuleId || "");
    if (!capsuleId) return jsonResponse({ error: "capsuleId required" }, 400);
    const { data: cap } = await admin
      .from("capsules")
      .select("id, creator_id, under_urgent_review, capsule_audio(storage_path)")
      .eq("id", capsuleId)
      .single();
    if (!cap) return jsonResponse({ error: "Capsule not found" }, 404);
    if (cap.creator_id !== profile.id && profile.role !== "admin") {
      return jsonResponse({ error: "Forbidden." }, 403);
    }
    if (cap.under_urgent_review && profile.role !== "admin") {
      return jsonResponse({ error: "Cannot delete capsule under urgent safety review." }, 409);
    }
    const audio = Array.isArray(cap.capsule_audio) ? cap.capsule_audio[0] : cap.capsule_audio;
    if (audio?.storage_path) {
      await admin.storage.from("capsule-audio-private").remove([audio.storage_path]);
    }
    await admin.from("capsules").delete().eq("id", capsuleId);
    await admin.from("audit_logs").insert({
      actor_id: profile.id,
      action: "capsule_deleted",
      entity_type: "capsule",
      entity_id: capsuleId,
    });
    return jsonResponse({ ok: true });
  }

  if (profile.account_status !== "active") {
    return jsonResponse({ error: "Suspended or banned accounts cannot submit capsules." }, 403);
  }

  // Sweep expired/maxed non-demo items lazily before storing new uploads
  await purgeExpiredOrCompletedCapsules(admin, 20).catch(() => {});

  // Handle registering private audio metadata after Storage upload
  if (body.action === "register_audio") {
    const { capsuleId, storagePath, durationSeconds, mimeType, fileSizeBytes, checksumSha256 } = body;
    const { data: cap } = await admin
      .from("capsules")
      .select("id, creator_id, status, intake_flags")
      .eq("id", capsuleId)
      .single();
    if (!cap || (cap.creator_id !== profile.id && profile.role !== "admin")) {
      return jsonResponse({ error: "Forbidden." }, 403);
    }
    if (fileSizeBytes <= 0 || fileSizeBytes > 5242880 || durationSeconds < 1 || durationSeconds > 60) {
      return jsonResponse({ error: "Audio exceeds 5MB or 60s limit." }, 400);
    }
    const { data: audioRow, error } = await admin
      .from("capsule_audio")
      .upsert(
        {
          capsule_id: capsuleId,
          storage_path: storagePath,
          duration_seconds: Math.round(durationSeconds),
          mime_type: mimeType,
          file_size_bytes: fileSizeBytes,
          checksum_sha256: checksumSha256 || "client-sha256",
        },
        { onConflict: "capsule_id" }
      )
      .select()
      .single();
    if (error) return jsonResponse({ error: error.message }, 400);

    const [{ data: settings }, { count: userCount }] = await Promise.all([
      admin.from("platform_settings").select("*").eq("id", 1).maybeSingle(),
      admin.from("profiles").select("id", { count: "exact", head: true }),
    ]);

    const strictModeration = Boolean(settings?.strict_moderation);
    const threshold = Number(settings?.auto_strict_user_threshold ?? 1000);
    const totalUsers = Number(userCount ?? 0);
    const isTrustedPublisher = ["admin", "moderator"].includes(profile.role);
    const intakeFlags = Array.isArray(cap.intake_flags) ? cap.intake_flags : [];
    const hasSafetyFlags = intakeFlags.length > 0;
    const earlyLaunchOpen = !strictModeration && totalUsers < threshold;

    const publishedImmediately =
      cap.status === "submitted" && !hasSafetyFlags && (isTrustedPublisher || earlyLaunchOpen);

    if (publishedImmediately) {
      const pubIso = new Date().toISOString();
      const reasonText = isTrustedPublisher
        ? `Trusted creator (${profile.role}) auto-published`
        : `Early-launch auto-published (<${threshold} users, clean intake check)`;
      await Promise.all([
        admin
          .from("capsules")
          .update({
            status: "published",
            moderation_status: "approved",
            published_at: pubIso,
          })
          .eq("id", capsuleId),
        admin
          .from("capsule_locations")
          .update({ safety_status: "verified_safe_public" })
          .eq("capsule_id", capsuleId),
        admin
          .from("capsule_hints")
          .update({ moderation_status: "approved" })
          .eq("capsule_id", capsuleId),
        admin.from("moderation_reviews").insert({
          capsule_id: capsuleId,
          moderator_id: profile.id,
          decision: "approved",
          reason: reasonText,
        }),
        admin.from("audit_logs").insert({
          actor_id: profile.id,
          action: isTrustedPublisher ? "moderation_trusted_auto_approved" : "moderation_early_launch_auto_approved",
          entity_type: "capsule",
          entity_id: capsuleId,
          metadata: { role: profile.role, totalUsers, threshold },
        }),
      ]);
    }

    return jsonResponse({
      ok: true,
      audioMeta: audioRow,
      publishedImmediately,
      heldByIntakeSafety: hasSafetyFlags,
    });
  }

  if (!body.rightsConsentConfirmed || !body.publicLocationConfirmed) {
    return jsonResponse({ error: "Audio consent and public location confirmations are mandatory." }, 400);
  }

  let maxListeners: number | null = null;
  if (body.maxListeners !== null && body.maxListeners !== undefined && body.maxListeners !== "") {
    const parsedMax = Math.floor(Number(body.maxListeners));
    if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 10000) {
      return jsonResponse({ error: "Listener limit must be between 1 and 10,000." }, 400);
    }
    maxListeners = parsedMax;
  }

  let activeDurationHours: number | null = null;
  if (body.activeDurationHours !== null && body.activeDurationHours !== undefined && body.activeDurationHours !== "") {
    const parsedHrs = Math.floor(Number(body.activeDurationHours));
    if (!Number.isFinite(parsedHrs) || parsedHrs < 1 || parsedHrs > 43800) {
      return jsonResponse({ error: "Active lifespan must be between 1 hour and 43,800 hours (5 years)." }, 400);
    }
    activeDurationHours = parsedHrs;
  }

  const now = new Date();
  let unlockAtUtc: string | null = null;
  const tz = body.timezone || "Asia/Kolkata";
  let resolvedWeatherCond: string | null = null;
  if (body.unlockType === "weather") {
    const ALLOWED_WX = ["rain", "drizzle", "fog", "thunderstorm", "clouds", "clear"];
    if (body.weatherCondition && ALLOWED_WX.includes(String(body.weatherCondition).toLowerCase())) {
      resolvedWeatherCond = String(body.weatherCondition).toLowerCase();
    } else {
      const lat = Number(body.latitude);
      const lon = Number(body.longitude);
      const ua = Deno.env.get("WEATHER_USER_AGENT") ?? "Vanrah/1.0 (https://ghost-street.pages.dev)";
      try {
        const resWx = await fetch(
          `https://aviationweather.gov/api/data/metar?bbox=${(lat - 0.65).toFixed(4)},${(lon - 0.65).toFixed(4)},${(lat + 0.65).toFixed(4)},${(lon + 0.65).toFixed(4)}&format=json`,
          { headers: { "User-Agent": ua } }
        );
        if (resWx.ok) {
          const list = await resWx.json();
          const wx = `${list?.[0]?.wxString ?? ""} ${list?.[0]?.rawOb ?? ""}`.toUpperCase();
          if (/(^|\s)[+-]?(TS)(\w*)(\s|$)/.test(wx)) resolvedWeatherCond = "thunderstorm";
          else if (/(^|\s)[+-]?(SH|FZ)?(RA|GR|GS)(\s|$)/.test(wx)) resolvedWeatherCond = "rain";
          else if (/(^|\s)[+-]?(FZ)?(DZ)(\s|$)/.test(wx)) resolvedWeatherCond = "drizzle";
          else if (/(^|\s)[+-]?(MI|BC|PR|FZ)?(FG|BR|HZ)(\s|$)/.test(wx)) resolvedWeatherCond = "fog";
          else if (/(^|\s)(BKN|OVC)\d{3}(\s|$)/.test(wx)) resolvedWeatherCond = "clouds";
          else resolvedWeatherCond = "clear";
        }
      } catch {
        // leave null
      }
    }
    if (!resolvedWeatherCond) {
      return jsonResponse({ error: "Could not imprint live regional weather right now." }, 503);
    }
  }
  if (body.unlockType === "one_year" || body.unlockType === "three_year") {
    const years = body.unlockType === "one_year" ? 1 : 3;
    const d = new Date(now);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    unlockAtUtc = d.toISOString();
  } else if (body.unlockType === "custom_date") {
    const custom = new Date(body.customUnlockIsoUtc || body.customUnlockWallClock);
    if (Number.isNaN(custom.getTime()) || custom.getTime() <= now.getTime() + 60_000) {
      return jsonResponse({ error: "Custom date must be in the future (server UTC)." }, 400);
    }
    unlockAtUtc = custom.toISOString();
  }

  const expiresAtUtc = computeExpiryIso(now.toISOString(), unlockAtUtc, activeDurationHours);

  const intakeFlags = runIntakeTextScreen(body.title, body.description, body.hintText);

  // Guard storage quota for standard accounts during early-launch auto-publish
  if (!["admin", "moderator"].includes(profile.role)) {
    const [{ data: settings }, { count: activeCount }] = await Promise.all([
      admin.from("platform_settings").select("max_active_capsules_per_user").eq("id", 1).maybeSingle(),
      admin
        .from("capsules")
        .select("id", { count: "exact", head: true })
        .eq("creator_id", profile.id)
        .eq("is_demo", false)
        .in("status", ["submitted", "published"]),
    ]);
    const capLimit = Number(settings?.max_active_capsules_per_user ?? 5);
    if (Number(activeCount ?? 0) >= capLimit) {
      return jsonResponse(
        {
          error: `You currently have ${capLimit} active voice drops. Delete one in My Voice Drops before creating another.`,
        },
        429
      );
    }
  }

  const { data: cap, error: capErr } = await admin
    .from("capsules")
    .insert({
      creator_id: profile.id,
      launch_zone_id: body.launchZoneId || null,
      title: body.title,
      description: body.description,
      category: body.category,
      status: body.submitForModeration === false ? "draft" : "submitted",
      moderation_status: body.submitForModeration === false ? "private_draft" : "pending_moderation",
      is_synthetic_audio: Boolean(body.isSyntheticAudio),
      synthetic_disclosure: body.isSyntheticAudio ? body.syntheticDisclosure : null,
      rights_consent_confirmed: true,
      public_location_confirmed: true,
      creator_seal_note: body.creatorSealNote || null,
      intake_flags: intakeFlags,
    })
    .select()
    .single();

  if (capErr || !cap) return jsonResponse({ error: capErr?.message ?? "Insert failed" }, 400);

  await admin.from("capsule_locations").insert({
    capsule_id: cap.id,
    latitude: Number(body.latitude),
    longitude: Number(body.longitude),
    radius_meters: 25,
    timezone: tz,
    location_label_coarse: body.locationLabelCoarse || "Public street",
    safety_status: "pending_safety_check",
  });

  await admin.from("capsule_unlock_rules").insert({
    capsule_id: cap.id,
    unlock_type: body.unlockType,
    start_time: body.startTime || "01:00",
    end_time: body.endTime || "03:00",
    timezone: tz,
    weather_condition: body.unlockType === "weather" ? resolvedWeatherCond : null,
    unlock_at_utc: unlockAtUtc,
    unlock_timezone: tz,
    max_listeners: maxListeners,
    listener_count: 0,
    active_duration_hours: activeDurationHours,
    expires_at_utc: expiresAtUtc,
    auto_delete_after_expiry: body.autoDeleteAfterExpiry !== false,
  });

  if (body.hintText && String(body.hintText).trim().length >= 4) {
    await admin.from("capsule_hints").insert({
      capsule_id: cap.id,
      creator_id: profile.id,
      hint_text: String(body.hintText).trim().slice(0, 180),
      moderation_status: "pending_moderation",
    });
  }

  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "capsule_created",
    entity_type: "capsule",
    entity_id: cap.id,
    metadata: { maxListeners, activeDurationHours, expiresAtUtc },
  });

  return jsonResponse({ capsule: cap }, 201);
});
