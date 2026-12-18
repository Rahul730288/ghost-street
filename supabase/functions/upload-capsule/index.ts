import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  if (!profile) return jsonResponse({ error: "Authentication required" }, 401);
  if (profile.account_status !== "active") {
    return jsonResponse({ error: "Suspended or banned accounts cannot submit capsules." }, 403);
  }

  const body = await req.json();
  if (!body.rightsConsentConfirmed || !body.publicLocationConfirmed) {
    return jsonResponse({ error: "Audio consent and public location confirmations are mandatory." }, 400);
  }

  const now = new Date();
  let unlockAtUtc: string | null = null;
  const tz = body.timezone || "Asia/Kolkata";
  if (body.unlockType === "one_year" || body.unlockType === "three_year") {
    const years = body.unlockType === "one_year" ? 1 : 3;
    const d = new Date(now);
    const origMonth = d.getUTCMonth();
    const origDay = d.getUTCDate();
    d.setUTCFullYear(d.getUTCFullYear() + years);
    // Feb 29 deterministic fallback -> March 1
    if (origMonth === 1 && origDay === 29 && d.getUTCMonth() === 2 && d.getUTCDate() === 1) {
      // Already shifted to March 1 cleanly
    }
    unlockAtUtc = d.toISOString();
  } else if (body.unlockType === "custom_date") {
    const custom = new Date(body.customUnlockIsoUtc);
    if (Number.isNaN(custom.getTime()) || custom.getTime() <= now.getTime() + 60_000) {
      return jsonResponse({ error: "Custom date must be in the future (server UTC)." }, 400);
    }
    unlockAtUtc = custom.toISOString();
  }

  const { data: cap, error: capErr } = await admin
    .from("capsules")
    .insert({
      creator_id: profile.id,
      title: body.title,
      description: body.description,
      category: body.category,
      status: body.submitForModeration === false ? "draft" : "submitted",
      moderation_status: body.submitForModeration === false ? "private_draft" : "pending_moderation",
      is_synthetic_audio: Boolean(body.isSyntheticAudio),
      synthetic_disclosure: body.isSyntheticAudio ? body.syntheticDisclosure : null,
      rights_consent_confirmed: true,
      public_location_confirmed: true,
      creator_seal_note: body.creatorSealNote ?? null,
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
    weather_condition: body.unlockType === "weather" ? body.weatherCondition : null,
    unlock_at_utc: unlockAtUtc,
    unlock_timezone: tz,
  });

  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "capsule_created",
    entity_type: "capsule",
    entity_id: cap.id,
  });

  return jsonResponse({ capsule: cap }, 201);
});
