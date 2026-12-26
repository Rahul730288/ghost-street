import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import {
  createServiceClient,
  getAuthenticatedUser,
  purgeExpiredOrCompletedCapsules,
} from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const actor = await getAuthenticatedUser(req, admin);
  if (!actor || !["admin", "moderator"].includes(actor.role) || actor.account_status !== "active") {
    return jsonResponse({ error: "Moderator or administrator access required" }, 403);
  }

  const body = await req.json();

  if (body.action === "purge_expired") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const res = await purgeExpiredOrCompletedCapsules(admin, 200);
    return jsonResponse(res);
  }

  if (body.action === "overview") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const [{ data: capsules }, { data: discoveries }, { data: reports }, { data: hints }, { data: zones }, { data: profiles }, { data: audios }, { data: rules }, { data: settings }] =
      await Promise.all([
        admin.from("capsules").select("id, status, moderation_status, is_demo"),
        admin.from("capsule_discoveries").select("id", { count: "exact", head: true }),
        admin.from("reports").select("*").order("created_at", { ascending: false }).limit(15),
        admin.from("capsule_hints").select("id").eq("moderation_status", "pending_moderation"),
        admin.from("launch_zones").select("*"),
        admin.from("profiles").select("id, display_name, role, account_status, adult_confirmed, audio_consent_default, location_consent_granted, weather_lookup_consent, created_at"),
        admin.from("capsule_audio").select("file_size_bytes"),
        admin.from("capsule_unlock_rules").select("capsule_id, max_listeners, listener_count, expires_at_utc"),
        admin.from("platform_settings").select("*").eq("id", 1).maybeSingle(),
      ]);

    const nowMs = Date.now();
    const expiredOrMaxed = (rules ?? []).filter((r) => {
      const cap = (capsules ?? []).find((c) => c.id === r.capsule_id);
      if (!cap || cap.is_demo) return false;
      const exp = r.expires_at_utc && nowMs >= new Date(r.expires_at_utc).getTime();
      const maxed = r.max_listeners !== null && r.max_listeners !== undefined && (r.listener_count || 0) >= r.max_listeners;
      return Boolean(exp || maxed);
    }).length;

    const totalBytes = (audios ?? []).reduce((acc, row) => acc + (row.file_size_bytes || 0), 0);
    const freeLimitBytes = 1024 * 1024 * 1024;
    return jsonResponse({
      serverNowUtc: new Date().toISOString(),
      stats: {
        totalCapsules: (capsules ?? []).length,
        publishedCapsules: (capsules ?? []).filter((c) => c.status === "published" && c.moderation_status === "approved").length,
        pendingCapsules: (capsules ?? []).filter((c) => c.moderation_status === "pending_moderation").length,
        rejectedCapsules: (capsules ?? []).filter((c) => c.moderation_status === "rejected").length,
        totalDiscoveries: discoveries ?? 0,
        openReports: (reports ?? []).filter((r) => ["open", "urgent_quarantine"].includes(r.status)).length,
        pendingHints: (hints ?? []).length,
        expiredOrMaxed,
      },
      storage: {
        totalBytes,
        fileCount: (audios ?? []).length,
        freeLimitBytes,
        usagePercent: Number(((totalBytes / freeLimitBytes) * 100).toFixed(4)),
      },
      policyStatus: {
        strictModeration: Boolean(settings?.strict_moderation),
        autoStrictUserThreshold: Number(settings?.auto_strict_user_threshold ?? 1000),
        maxActiveCapsulesPerUser: Number(settings?.max_active_capsules_per_user ?? 5),
        totalUsers: (profiles ?? []).length,
        effectiveAutoPublish:
          !Boolean(settings?.strict_moderation) &&
          (profiles ?? []).length < Number(settings?.auto_strict_user_threshold ?? 1000),
      },
      recentReports: (reports ?? []).map((r) => ({
        id: r.id,
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
        capsuleId: r.capsule_id,
      })),
      launchZones: (zones ?? []).map((z) => ({
        id: z.id,
        slug: z.slug,
        name: z.name,
        city: z.city,
        country: z.country,
        centerLat: z.center_lat,
        centerLon: z.center_lon,
        radiusMeters: z.radius_meters,
        isDemo: z.is_demo,
        active: z.active,
        safetyNotes: z.safety_notes,
      })),
      profiles: (profiles ?? []).map((p) => ({
        id: p.id,
        displayName: p.display_name,
        role: p.role,
        accountStatus: p.account_status,
        adultConfirmed: p.adult_confirmed,
        audioConsentDefault: p.audio_consent_default,
        locationConsentGranted: p.location_consent_granted,
        weatherLookupConsent: p.weather_lookup_consent,
        createdAt: p.created_at,
      })),
    });
  }

  if (body.action === "queue") {
    const [{ data: allCaps }, { data: pendingHints }, { data: reports }, { data: appeals }, { data: logs }] =
      await Promise.all([
        admin.from("capsules").select("*").order("created_at", { ascending: false }),
        admin.from("capsule_hints").select("*").eq("moderation_status", "pending_moderation"),
        admin.from("reports").select("*").order("created_at", { ascending: false }),
        admin.from("moderation_appeals").select("*").order("created_at", { ascending: false }),
        admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
      ]);

    const mappedCaps = (allCaps ?? []).map((c) => ({
      ...c,
      moderationStatus: c.moderation_status,
      underUrgentReview: c.under_urgent_review,
      isDemo: c.is_demo,
    }));

    return jsonResponse({
      pendingCapsules: mappedCaps.filter(
        (c) => c.moderation_status === "pending_moderation" || c.under_urgent_review
      ),
      allCapsules: mappedCaps,
      pendingHints: (pendingHints ?? []).map((h) => ({
        id: h.id,
        capsuleId: h.capsule_id,
        hintText: h.hint_text,
        createdAt: h.created_at,
      })),
      reports: (reports ?? []).map((r) => ({
        id: r.id,
        capsuleId: r.capsule_id,
        categoryCode: r.category_code,
        reason: r.reason,
        description: r.description,
        status: r.status,
        createdAt: r.created_at,
      })),
      appeals: (appeals ?? []).map((a) => ({
        id: a.id,
        capsuleId: a.capsule_id,
        appealReason: a.appeal_reason,
        status: a.status,
        createdAt: a.created_at,
      })),
      auditLogs: (logs ?? []).map((l) => ({
        id: l.id,
        actorId: l.actor_id,
        action: l.action,
        entityType: l.entity_type,
        entityId: l.entity_id,
        createdAt: l.created_at,
      })),
      profiles: [],
    });
  }

  if (body.action === "moderate_capsule") {
    const { capsuleId, decision, reason } = body;
    if (!["approved", "rejected", "changes_requested", "removed"].includes(decision)) {
      return jsonResponse({ error: "Invalid decision" }, 400);
    }
    const statusMap: Record<string, string> = {
      approved: "published",
      removed: "unpublished",
      rejected: "draft",
      changes_requested: "draft",
    };
    const { data, error } = await admin
      .from("capsules")
      .update({
        moderation_status: decision,
        status: statusMap[decision],
        under_urgent_review: false,
        published_at: decision === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", capsuleId)
      .select()
      .single();

    if (error) return jsonResponse({ error: error.message }, 400);
    if (decision === "approved") {
      await admin
        .from("capsule_locations")
        .update({ safety_status: "verified_safe_public" })
        .eq("capsule_id", capsuleId);
    }
    await admin.from("moderation_reviews").insert({
      capsule_id: capsuleId,
      moderator_id: actor.id,
      decision,
      reason: reason || "Reviewed",
    });
    await admin.from("audit_logs").insert({
      actor_id: actor.id,
      action: `moderation_${decision}`,
      entity_type: "capsule",
      entity_id: capsuleId,
      metadata: { reason },
    });
    return jsonResponse({ capsule: data });
  }

  if (body.action === "moderate_hint") {
    const { hintId, decision } = body;
    const { data } = await admin
      .from("capsule_hints")
      .update({ moderation_status: decision })
      .eq("id", hintId)
      .select()
      .single();
    await admin.from("audit_logs").insert({
      actor_id: actor.id,
      action: `hint_${decision}`,
      entity_type: "hint",
      entity_id: hintId,
    });
    return jsonResponse({ hint: data });
  }

  if (body.action === "suspend_or_ban_user") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const { targetUserId, accountStatus, reason } = body;
    const { data } = await admin
      .from("profiles")
      .update({ account_status: accountStatus })
      .eq("id", targetUserId)
      .select()
      .single();
    await admin.from("moderation_actions").insert({
      target_user_id: targetUserId,
      action: accountStatus === "active" ? "reinstate" : accountStatus === "banned" ? "ban" : "suspend",
      reason,
      administrator_id: actor.id,
    });
    return jsonResponse({ profile: data });
  }

  if (body.action === "set_platform_settings") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const strictModeration = Boolean(body.strictModeration);
    const autoStrictUserThreshold = Math.max(
      1,
      Math.min(100000, Math.floor(Number(body.autoStrictUserThreshold ?? 1000)))
    );
    const { data, error } = await admin
      .from("platform_settings")
      .upsert({
        id: 1,
        strict_moderation: strictModeration,
        auto_strict_user_threshold: autoStrictUserThreshold,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return jsonResponse({ error: error.message }, 400);
    await admin.from("audit_logs").insert({
      actor_id: actor.id,
      action: strictModeration ? "policy_strict_moderation_enabled" : "policy_early_launch_auto_publish_enabled",
      entity_type: "platform_settings",
      entity_id: "1",
      metadata: { strictModeration, autoStrictUserThreshold },
    });
    return jsonResponse({ settings: data });
  }

  if (body.action === "set_user_role") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const { targetUserId, role, reason } = body;
    if (!["user", "moderator"].includes(role)) {
      return jsonResponse({ error: "Role must be 'user' or 'moderator'." }, 400);
    }
    const { data: existingTarget } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", targetUserId)
      .single();
    if (!existingTarget) return jsonResponse({ error: "User not found." }, 404);
    if (existingTarget.role === "admin") {
      return jsonResponse({ error: "Admin roles cannot be modified here." }, 409);
    }
    const { data, error } = await admin
      .from("profiles")
      .update({ role })
      .eq("id", targetUserId)
      .select()
      .single();
    if (error) return jsonResponse({ error: error.message }, 400);
    await admin.from("audit_logs").insert({
      actor_id: actor.id,
      action: `user_role_${role}`,
      entity_type: "profile",
      entity_id: targetUserId,
      metadata: { reason: reason || `Trusted status set to ${role}` },
    });
    return jsonResponse({ profile: data });
  }

  if (body.action === "create_launch_zone") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const slug = `${body.city}-${body.name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const { data, error } = await admin
      .from("launch_zones")
      .insert({
        slug,
        name: body.name,
        city: body.city,
        center_lat: Number(body.centerLat),
        center_lon: Number(body.centerLon),
        radius_meters: Number(body.radiusMeters || 1500),
        safety_notes: body.safetyNotes || "Public pedestrian spaces only.",
        is_demo: false,
        active: true,
      })
      .select()
      .single();
    if (error) return jsonResponse({ error: error.message }, 400);
    return jsonResponse({ zone: data }, 201);
  }

  if (body.action === "update_capsule") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const { capsuleId, patch } = body;
    const { data, error } = await admin
      .from("capsules")
      .update({ status: patch.status })
      .eq("id", capsuleId)
      .select()
      .single();
    if (error) return jsonResponse({ error: error.message }, 400);
    return jsonResponse({ capsule: data });
  }

  if (body.action === "export_db") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const [{ data: capsules }, { data: zones }, { data: reports }, { data: logs }] = await Promise.all([
      admin.from("capsules").select("*"),
      admin.from("launch_zones").select("*"),
      admin.from("reports").select("*"),
      admin.from("audit_logs").select("*"),
    ]);
    return jsonResponse({
      exportedAtUtc: new Date().toISOString(),
      capsules: capsules ?? [],
      launchZones: zones ?? [],
      reports: reports ?? [],
      auditLogs: logs ?? [],
    });
  }

  return jsonResponse({ error: "Unknown moderation action" }, 400);
});
