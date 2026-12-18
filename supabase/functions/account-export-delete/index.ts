import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient, getAuthenticatedUser } from "../_shared/domain.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createServiceClient();
  const profile = await getAuthenticatedUser(req, admin);
  if (!profile) return jsonResponse({ error: "Authentication required" }, 401);

  if (req.method === "GET") {
    const [{ data: capsules }, { data: discoveries }, { data: hints }] = await Promise.all([
      admin.from("capsules").select("*").eq("creator_id", profile.id),
      admin.from("capsule_discoveries").select("*").eq("user_id", profile.id),
      admin.from("capsule_hints").select("*").eq("creator_id", profile.id),
    ]);
    return jsonResponse({
      exportedAtUtc: new Date().toISOString(),
      profile,
      capsules: capsules ?? [],
      discoveries: discoveries ?? [],
      hints: hints ?? [],
    });
  }

  if (req.method === "DELETE") {
    const body = await req.json();
    if (body.confirmPhrase !== "DELETE MY GHOST STREET ACCOUNT") {
      return jsonResponse({ error: "Confirmation phrase mismatch" }, 400);
    }
    // Delete non-quarantined user audio files and redact profile
    const { data: userCaps } = await admin
      .from("capsules")
      .select("id, under_urgent_review, capsule_audio(storage_path)")
      .eq("creator_id", profile.id);

    for (const c of userCaps ?? []) {
      if (!c.under_urgent_review) {
        const path = (c.capsule_audio as { storage_path?: string } | null)?.storage_path;
        if (path) await admin.storage.from("capsule-audio-private").remove([path]);
        await admin.from("capsules").delete().eq("id", c.id);
      }
    }
    await admin.from("profiles").update({
      account_status: "deleted",
      display_name: "Deleted Account",
      email_ref: null,
    }).eq("id", profile.id);

    await admin.auth.admin.deleteUser(profile.id);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Method not allowed" }, 405);
});
