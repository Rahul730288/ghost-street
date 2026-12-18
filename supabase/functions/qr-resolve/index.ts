import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser, sha256Hex } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  const body = await req.json();

  if (body.action === "generate") {
    if (!profile) return jsonResponse({ error: "Authentication required" }, 401);
    const { capsuleId, publicLabel, authorityPermissionConfirmed, origin } = body;
    if (!authorityPermissionConfirmed) {
      return jsonResponse({ error: "Authority permission confirmation required." }, 400);
    }
    const { data: cap } = await admin.from("capsules").select("creator_id").eq("id", capsuleId).single();
    if (!cap || (cap.creator_id !== profile.id && profile.role !== "admin")) {
      return jsonResponse({ error: "Forbidden." }, 403);
    }
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const rawToken =
      "gsqr_v1_" +
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=/g, "");
    const hash = await sha256Hex(rawToken);
    const { data: qr, error } = await admin
      .from("qr_codes")
      .insert({
        capsule_id: capsuleId,
        token_hash: hash,
        public_label: publicLabel,
        authority_permission_confirmed: true,
        status: "active",
        created_by: profile.id,
      })
      .select()
      .single();
    if (error || !qr) return jsonResponse({ error: error?.message ?? "Failed" }, 400);
    const cleanOrigin = String(origin || "").replace(/\/$/, "");
    return jsonResponse(
      {
        qrId: qr.id,
        token: rawToken,
        payloadUrl: `${cleanOrigin}/qr?token=${encodeURIComponent(rawToken)}`,
        publicLabel,
      },
      201
    );
  }

  let raw = String(body.rawPayload ?? "").trim();
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      raw = new URL(raw).searchParams.get("token") ?? "";
    } catch {
      raw = "";
    }
  }
  if (!raw.startsWith("gsqr_v1_")) {
    return jsonResponse({ error: "Invalid Ghost Street QR token" }, 400);
  }

  const hash = await sha256Hex(raw);
  const { data: qr } = await admin
    .from("qr_codes")
    .select("*, capsules(*)")
    .eq("token_hash", hash)
    .eq("status", "active")
    .maybeSingle();

  if (!qr || !qr.capsules) return jsonResponse({ error: "QR plaque not found" }, 404);
  const c = qr.capsules;
  if (c.status !== "published" || c.moderation_status !== "approved" || c.under_urgent_review) {
    return jsonResponse({ error: "Associated capsule is pending moderation or unavailable." }, 403);
  }

  if (profile) {
    await admin.from("capsule_discoveries").upsert(
      { capsule_id: c.id, user_id: profile.id, discovery_method: "qr_token" },
      { onConflict: "capsule_id,user_id", ignoreDuplicates: true }
    );
  }

  return jsonResponse({
    capsuleId: c.id,
    title: c.title,
    publicLabel: qr.public_label,
    isDemo: Boolean(c.is_demo),
  });
});
