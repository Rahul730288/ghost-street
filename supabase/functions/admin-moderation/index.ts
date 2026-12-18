import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const actor = await getAuthenticatedUser(req, admin);
  if (!actor || !["admin", "moderator"].includes(actor.role) || actor.account_status !== "active") {
    return jsonResponse({ error: "Moderator or administrator access required" }, 403);
  }

  const body = await req.json();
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

  if (body.action === "suspend_or_ban_user") {
    if (actor.role !== "admin") return jsonResponse({ error: "Admin role required" }, 403);
    const { targetUserId, accountStatus, reason } = body;
    await admin.from("profiles").update({ account_status: accountStatus }).eq("id", targetUserId);
    await admin.from("moderation_actions").insert({
      target_user_id: targetUserId,
      action: accountStatus === "active" ? "reinstate" : accountStatus === "banned" ? "ban" : "suspend",
      reason,
      administrator_id: actor.id,
    });
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Unknown moderation action" }, 400);
});
