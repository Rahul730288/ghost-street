import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  const { capsuleId } = await req.json();
  if (!capsuleId) return jsonResponse({ error: "capsuleId required" }, 400);

  const { data: cap } = await admin
    .from("capsules")
    .select(`
      *,
      capsule_locations(latitude, longitude, radius_meters, timezone, location_label_coarse, safety_status),
      capsule_audio(duration_seconds, mime_type, file_size_bytes, storage_path),
      capsule_unlock_rules(*),
      capsule_hints(id, hint_text, moderation_status, created_at),
      profiles!inner(account_status)
    `)
    .eq("id", capsuleId)
    .single();

  if (!cap) return jsonResponse({ error: "Capsule not found" }, 404);

  const isOwnerOrMod = Boolean(
    profile && (profile.id === cap.creator_id || ["admin", "moderator"].includes(profile.role))
  );
  const isPublic =
    cap.status === "published" &&
    cap.moderation_status === "approved" &&
    !cap.under_urgent_review &&
    cap.profiles?.account_status === "active";

  if (!isOwnerOrMod && !isPublic) {
    return jsonResponse({ error: "This capsule is private or awaiting moderation approval." }, 403);
  }

  const { data: discovery } = profile
    ? await admin
        .from("capsule_discoveries")
        .select("*")
        .eq("capsule_id", capsuleId)
        .eq("user_id", profile.id)
        .maybeSingle()
    : { data: null };

  const rule = Array.isArray(cap.capsule_unlock_rules) ? cap.capsule_unlock_rules[0] : cap.capsule_unlock_rules;
  const now = new Date();
  let unlocked = Boolean(discovery?.unlocked_at);
  let reason = unlocked ? "previously_unlocked" : "locked";
  let message = "Locked.";
  let expired = false;
  let maxed = false;

  if (rule?.expires_at_utc && now.getTime() >= new Date(rule.expires_at_utc).getTime()) {
    unlocked = false;
    expired = true;
    reason = "vem_expired";
    message = "This vem's active lifespan has ended and its server audio is queued for deletion.";
  } else if (
    rule?.max_listeners !== null &&
    rule?.max_listeners !== undefined &&
    (rule?.listener_count || 0) >= rule.max_listeners &&
    !discovery?.unlocked_at
  ) {
    unlocked = false;
    maxed = true;
    reason = "listener_limit_reached";
    message = `All ${rule.max_listeners} listener spots have been claimed.`;
  } else if (!unlocked) {
    if (rule.unlock_type === "always") {
      unlocked = true;
      reason = "open_capsule";
      message = "Unlocked upon proximity discovery.";
    } else if (["one_year", "three_year", "custom_date"].includes(rule.unlock_type)) {
      const target = new Date(rule.unlock_at_utc);
      const diff = target.getTime() - now.getTime();
      unlocked = diff <= 0;
      reason = unlocked ? "seal_opened" : "sealed_until_date";
      message = unlocked
        ? "Time capsule seal date has passed."
        : `Time capsule sealed until ${target.toISOString()} (${Math.ceil(diff / 86400000)} days remaining).`;
    } else if (rule.unlock_type === "time_window") {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: rule.timezone || "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(now);
      const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
      const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
      const cur = h * 60 + m;
      const [sh, sm] = (rule.start_time || "01:00").split(":").map(Number);
      const [eh, em] = (rule.end_time || "03:00").split(":").map(Number);
      const sMin = sh * 60 + sm;
      const eMin = eh * 60 + em;
      unlocked = sMin <= eMin ? cur >= sMin && cur < eMin : cur >= sMin || cur < eMin;
      reason = unlocked ? "time_window_active" : "outside_time_window";
      message = unlocked
        ? `Custom hours active (${rule.start_time}–${rule.end_time}).`
        : `Sealed until ${rule.start_time} – ${rule.end_time} (${rule.timezone}).`;
    } else if (rule.unlock_type === "weather") {
      unlocked = false;
      reason = "weather_check_required";
      message = `Click "Check & Unlock" to check live ${rule.weather_condition} weather here.`;
    }
  } else {
    message = "Previously unlocked for your account.";
  }

  return jsonResponse({
    serverNowUtc: now.toISOString(),
    capsule: {
      id: cap.id,
      title: cap.title,
      description: cap.description,
      category: cap.category,
      status: cap.status,
      moderationStatus: cap.moderation_status,
      underUrgentReview: cap.under_urgent_review,
      isDemo: cap.is_demo,
      isSyntheticAudio: cap.is_synthetic_audio,
      syntheticDisclosure: cap.synthetic_disclosure,
      creatorSealNote: cap.creator_seal_note,
      createdAt: cap.created_at,
      publishedAt: cap.published_at,
      locationLabelCoarse: cap.capsule_locations?.location_label_coarse ?? "Public street zone",
      timezone: cap.capsule_locations?.timezone ?? "Asia/Kolkata",
      exactLocation: isOwnerOrMod
        ? {
            latitude: cap.capsule_locations.latitude,
            longitude: cap.capsule_locations.longitude,
            radiusMeters: cap.capsule_locations.radius_meters,
            safetyStatus: cap.capsule_locations.safety_status,
          }
        : null,
      audioMeta: cap.capsule_audio
        ? {
            durationSeconds: cap.capsule_audio.duration_seconds,
            mimeType: cap.capsule_audio.mime_type,
            fileSizeBytes: cap.capsule_audio.file_size_bytes,
          }
        : { durationSeconds: 5, mimeType: "audio/wav", fileSizeBytes: 80044 },
      unlockRule: {
        unlockType: rule.unlock_type,
        startTime: rule.start_time,
        endTime: rule.end_time,
        timezone: rule.timezone,
        weatherCondition: rule.weather_condition,
        unlockAtUtc: rule.unlock_at_utc,
        unlockTimezone: rule.unlock_timezone,
        maxListeners: rule.max_listeners ?? null,
        listenerCount: Number(rule.listener_count || 0),
        activeDurationHours: rule.active_duration_hours ?? null,
        expiresAtUtc: rule.expires_at_utc ?? null,
        autoDeleteAfterExpiry: rule.auto_delete_after_expiry !== false,
        lastUnlockedAt: rule.last_unlocked_at ?? null,
      },
      unlockEvaluation: {
        unlocked,
        reason,
        message,
        expired,
        maxed,
        unlockAtUtc: rule.unlock_at_utc,
        unlockTimezone: rule.unlock_timezone,
      },
      discovery: discovery
        ? {
            id: discovery.id,
            discoveredAt: discovery.discovered_at,
            unlockedAt: discovery.unlocked_at,
            discoveryMethod: discovery.discovery_method,
          }
        : null,
      hints: (cap.capsule_hints ?? [])
        .filter((h: { moderation_status: string }) => h.moderation_status === "approved" || isOwnerOrMod)
        .map((h: { id: string; hint_text: string; moderation_status: string; created_at: string }) => ({
          id: h.id,
          hintText: h.hint_text,
          moderationStatus: h.moderation_status,
          createdAt: h.created_at,
        })),
    },
  });
});
