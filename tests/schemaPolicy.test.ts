import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Supabase SQL Schema & RLS Security Verification", () => {
  const schemaSql = fs.readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/0001_initial_schema.sql"),
    "utf8"
  );
  const rlsSql = fs.readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/0002_rls_and_storage.sql"),
    "utf8"
  );

  it("enables RLS on all sensitive tables and keeps capsule_locations restricted", () => {
    const requiredTables = [
      "profiles",
      "capsules",
      "capsule_locations",
      "capsule_audio",
      "capsule_unlock_rules",
      "capsule_discoveries",
      "capsule_hints",
      "qr_codes",
      "reports",
      "moderation_reviews",
      "audit_logs",
    ];
    for (const table of requiredTables) {
      expect(rlsSql).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(rlsSql).toContain('create policy "capsule_locations_owner_or_mod_only"');
    expect(rlsSql).not.toContain('capsule_locations" on public.capsule_locations for select using (true)');
  });

  it("creates private storage bucket and privilege escalation protection triggers", () => {
    expect(rlsSql).toContain("'capsule-audio-private'");
    expect(rlsSql).toContain("false,");
    expect(schemaSql).toContain("trg_protect_profile_columns");
    expect(schemaSql).toContain("trg_enforce_capsule_moderation_gate");
    expect(schemaSql).toContain("trg_protect_unlock_rule");
  });
});
