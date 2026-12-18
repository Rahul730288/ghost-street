import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser, sha256Hex } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  const { rawPayload } = await req.json();
  const token = String(rawPayload ?? "").trim();

  if (!token.startsWith("gsqr_v1_")) {
    return jsonResponse({ error: "Invalid Ghost Street QR token" }, 400);
  }

  const hash = await sha256Hex(token);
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

  return jsonResponse({ capsuleId: c.id, title: c.title, publicLabel: qr.public_label });
});
