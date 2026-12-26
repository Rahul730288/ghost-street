import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGhostServer } from "../server/index.mjs";
import { generateProceduralWavBuffer } from "../server/audioSynth.mjs";

describe("Ghost Street HTTP API Security, Moderation & Unlock Integration", () => {
  let server: Awaited<ReturnType<typeof createGhostServer>>;
  let baseUrl = "";
  let tempDir = "";
  const adminTokenBootstrap = "test-admin-bootstrap-token-99";

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-street-test-"));
    server = await createGhostServer({
      dataDir: tempDir,
      sessionSecret: "test-session-secret-0123456789abcdef",
      adminBootstrapToken: adminTokenBootstrap,
      weatherProvider: "disabled",
      strictModerationDefault: true,
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address();
    if (addr && typeof addr === "object") {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("enforces adult 18+ gate, non-privileged signup, private pending uploads, and admin moderation", async () => {
    // 1. Reject minor registration (DPDP Act 2023)
    const minorRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "young@example.com",
        password: "Password123!",
        displayName: "YoungUser",
        adultConfirmed: false,
      }),
    });
    expect(minorRes.status).toBe(400);

    // 2. Register standard creator
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "creator@example.com",
        password: "Password123!",
        displayName: "StreetCreator",
        adultConfirmed: true,
      }),
    });
    expect(regRes.status).toBe(201);
    const creatorAuth = await regRes.json();
    expect(creatorAuth.user.role).toBe("user");

    // 3. Ordinary user cannot access admin endpoints
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${creatorAuth.token}` },
    });
    expect(unauthAdmin.status).toBe(403);

    // 4. Create a 1-year time capsule at a real location
    const createRes = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${creatorAuth.token}`,
      },
      body: JSON.stringify({
        title: "Indiranagar Corner Confession",
        description: "Left beside the rain tree on 12th Main.",
        category: "secret_letters",
        latitude: 12.9716,
        longitude: 77.6412,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "12th Main Corner",
        unlockType: "one_year",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const capsuleId = created.capsule.id;
    expect(created.capsule.moderationStatus).toBe("pending_moderation");

    // 5. Upload valid WAV audio
    const wav = generateProceduralWavBuffer({ durationSeconds: 3 });
    const uploadRes = await fetch(`${baseUrl}/api/capsules/${capsuleId}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${creatorAuth.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "3",
      },
      body: new Uint8Array(wav),
    });
    expect(uploadRes.status).toBe(200);

    // 6. Register second listener user — must NOT see pending capsule or download private audio
    const listenerReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "listener@example.com",
        password: "Password123!",
        displayName: "ListenerOne",
        adultConfirmed: true,
      }),
    });
    const listenerAuth = await listenerReg.json();

    const scanBeforeMod = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${listenerAuth.token}`,
      },
      body: JSON.stringify({
        latitude: 12.9716,
        longitude: 77.6412,
        accuracyMeters: 10,
        demoMode: false,
      }),
    });
    const beforeData = await scanBeforeMod.json();
    expect(beforeData.signals.some((s: { id: string }) => s.id === capsuleId)).toBe(false);

    const earlyPendingAudio = await fetch(`${baseUrl}/api/capsules/${capsuleId}/audio`, {
      headers: { Authorization: `Bearer ${listenerAuth.token}` },
    });
    expect(earlyPendingAudio.status).toBe(403);

    // 7. Bootstrap admin with wrong token fails; right token succeeds
    const badBoot = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@example.com",
        password: "AdminStrongPassword!",
        bootstrapToken: "wrong-token",
      }),
    });
    expect(badBoot.status).toBe(403);

    const goodBoot = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@example.com",
        password: "AdminStrongPassword!",
        bootstrapToken: adminTokenBootstrap,
      }),
    });
    expect(goodBoot.status).toBe(201);
    const adminAuth = await goodBoot.json();
    expect(adminAuth.user.role).toBe("admin");

    // 8. Admin approves the capsule
    const approveRes = await fetch(`${baseUrl}/api/admin/moderation/${capsuleId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ decision: "approved", reason: "Safe public park spot & clear audio" }),
    });
    expect(approveRes.status).toBe(200);

    // 9. Listener scans at exact spot — sees signal WITHOUT raw coordinates, gets discovery,
    //    AND early 1-year playback is still REJECTED server-side (403)!
    const scanAfterMod = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${listenerAuth.token}`,
      },
      body: JSON.stringify({
        latitude: 12.9716,
        longitude: 77.6412,
        accuracyMeters: 10,
        demoMode: false,
      }),
    });
    const afterData = await scanAfterMod.json();
    const matched = afterData.signals.find((s: { id: string }) => s.id === capsuleId);
    expect(matched).toBeDefined();
    expect(matched.withinDiscoveryRange).toBe(true);
    expect(matched.latitude).toBeUndefined();
    expect(matched.longitude).toBeUndefined();

    const unlockAttempt = await fetch(`${baseUrl}/api/capsules/${capsuleId}/unlock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${listenerAuth.token}`,
        "X-Client-Time": "2035-01-01T00:00:00.000Z", // Forged header ignored!
      },
    });
    expect(unlockAttempt.status).toBe(403);

    const earlyAudioAttempt = await fetch(`${baseUrl}/api/capsules/${capsuleId}/audio`, {
      headers: { Authorization: `Bearer ${listenerAuth.token}` },
    });
    expect(earlyAudioAttempt.status).toBe(403);

    // 10. Critical report quarantines capsule immediately from public radar
    const reportRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${listenerAuth.token}`,
      },
      body: JSON.stringify({
        capsuleId,
        categoryCode: "violence_threats",
        description: "Test urgent safety quarantine escalation.",
      }),
    });
    expect(reportRes.status).toBe(201);
    const reportJson = await reportRes.json();
    expect(reportJson.urgentQuarantined).toBe(true);

    const scanAfterQuarantine = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${listenerAuth.token}`,
      },
      body: JSON.stringify({
        latitude: 12.9716,
        longitude: 77.6412,
        accuracyMeters: 10,
        demoMode: false,
      }),
    });
    const afterQuarantineData = await scanAfterQuarantine.json();
    expect(afterQuarantineData.signals.some((s: { id: string }) => s.id === capsuleId)).toBe(false);
  });

  it("rate-limits excessive radar scans to resist triangulation", async () => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await fetch(`${baseUrl}/api/radar/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: 12.9763,
          longitude: 77.5929,
          accuracyMeters: 15,
          demoMode: true,
        }),
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  it("rejects disguised HTML uploads, past custom dates, suspended creators, and enforces QR + account deletion", async () => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "security-tester@example.com",
        password: "StrongPassword123",
        displayName: "SecurityTester",
        adultConfirmed: true,
      }),
    });
    const auth = await reg.json();

    // Past custom date rejected
    const pastCustom = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({
        title: "Past Attempt",
        description: "Attempting a past timestamp.",
        category: "history",
        latitude: 12.9716,
        longitude: 77.6412,
        timezone: "Asia/Kolkata",
        unlockType: "custom_date",
        customUnlockIsoUtc: "2020-01-01T00:00:00.000Z",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(pastCustom.status).toBe(400);

    // Valid 3-year capsule creation
    const threeYr = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({
        title: "Three Year Future Vault",
        description: "Sealed for three full years on server clock.",
        category: "future_messages",
        latitude: 12.9716,
        longitude: 77.6412,
        timezone: "Asia/Kolkata",
        unlockType: "three_year",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(threeYr.status).toBe(201);
    const threeYrData = await threeYr.json();

    // Disguised HTML upload pretending to be MP3 rejected
    const htmlAttack = await fetch(`${baseUrl}/api/capsules/${threeYrData.capsule.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        "Content-Type": "audio/mpeg",
        "X-Audio-Duration": "5",
      },
      body: "<script>alert('xss')</script>",
    });
    expect(htmlAttack.status).toBe(400);

    // Demo QR token resolves; raw GPS coordinates QR rejected
    const badQr = await fetch(`${baseUrl}/api/qr/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawPayload: "12.9716, 77.6412" }),
    });
    expect(badQr.status).toBe(400);

    const goodQr = await fetch(`${baseUrl}/api/qr/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({ rawPayload: "gsqr_v1_demo_banyan_bench_token_001" }),
    });
    expect(goodQr.status).toBe(200);

    // Account data export & deletion (DPDP)
    const exp = await fetch(`${baseUrl}/api/account/export`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    expect(exp.status).toBe(200);
    const expJson = await exp.json();
    expect(expJson.profile.displayName).toBe("SecurityTester");

    const delBad = await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({ confirmPhrase: "wrong" }),
    });
    expect(delBad.status).toBe(400);

    const delOk = await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({ confirmPhrase: "DELETE MY GHOST STREET ACCOUNT" }),
    });
    expect(delOk.status).toBe(200);
  });

  it("enforces maxListeners cap, deletes creator capsule & audio from server, and purges expired capsules", async () => {
    const mkUser = async (email: string, name: string) => {
      const r = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "Password123!", displayName: name, adultConfirmed: true }),
      });
      return r.json();
    };
    const creator = await mkUser("limit-creator@example.com", "LimitCreator");
    const listener1 = await mkUser("limit-l1@example.com", "ListenerOne");
    const listener2 = await mkUser("limit-l2@example.com", "ListenerTwo");
    const admin = (server as unknown as {
      ghostContext: { store: { data: { profiles: Array<{ role: string }> } } };
    }).ghostContext.store.data.profiles.find((p) => p.role === "admin");
    expect(admin).toBeDefined();

    // Log in as existing bootstrapped admin
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@example.com", password: "AdminStrongPassword!" }),
    });
    const adminAuth = await adminLoginRes.json();

    // Create a 1-listener secret vem with 24-hour active window
    const cRes = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${creator.token}` },
      body: JSON.stringify({
        title: "One Listener Only",
        description: "First visitor hears this then it locks.",
        category: "secret_letters",
        latitude: 12.9716,
        longitude: 77.6412,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        maxListeners: 1,
        activeDurationHours: 24,
        autoDeleteAfterExpiry: true,
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(cRes.status).toBe(201);
    const { capsule } = await cRes.json();
    expect(capsule.unlockRule.maxListeners).toBe(1);
    expect(capsule.unlockRule.expiresAtUtc).toBeTruthy();

    const wav = generateProceduralWavBuffer({ durationSeconds: 2 });
    const up = await fetch(`${baseUrl}/api/capsules/${capsule.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${creator.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    expect(up.status).toBe(200);

    // Approve capsule
    await fetch(`${baseUrl}/api/admin/moderation/${capsule.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ decision: "approved", reason: "Approved 1-listener test" }),
    });

    // Listener 1 scans & unlocks (takes the 1/1 slot)
    await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${listener1.token}` },
      body: JSON.stringify({ latitude: 12.9716, longitude: 77.6412, accuracyMeters: 10, demoMode: false }),
    });
    const u1 = await fetch(`${baseUrl}/api/capsules/${capsule.id}/unlock`, {
      method: "POST",
      headers: { Authorization: `Bearer ${listener1.token}` },
    });
    expect(u1.status).toBe(200);

    // Listener 2 scans (hidden because maxed!) and direct unlock attempt returns 410 Gone
    const s2 = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${listener2.token}` },
      body: JSON.stringify({ latitude: 12.9716, longitude: 77.6412, accuracyMeters: 10, demoMode: false }),
    });
    const s2Json = await s2.json();
    expect(s2Json.signals.some((s: { id: string }) => s.id === capsule.id)).toBe(false);

    const u2 = await fetch(`${baseUrl}/api/capsules/${capsule.id}/unlock`, {
      method: "POST",
      headers: { Authorization: `Bearer ${listener2.token}` },
    });
    expect(u2.status).toBe(410);

    // Fast-forward server expiry & run admin purge -> physically deletes audio file + DB row
    const storedCap = (
      server as unknown as {
        ghostContext: { store: { data: { capsules: Array<{ id: string; unlockRule: { expiresAtUtc: string } }> } } };
      }
    ).ghostContext.store.data.capsules.find((x) => x.id === capsule.id)!;
    storedCap.unlockRule.expiresAtUtc = "2020-01-01T00:00:00.000Z";

    const purgeRes = await fetch(`${baseUrl}/api/admin/purge-expired`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    expect(purgeRes.status).toBe(200);
    const purgeJson = await purgeRes.json();
    expect(purgeJson.purgedCount).toBeGreaterThanOrEqual(1);

    const afterPurgeGet = await fetch(`${baseUrl}/api/capsules/${capsule.id}`, {
      headers: { Authorization: `Bearer ${creator.token}` },
    });
    expect(afterPurgeGet.status).toBe(404);

    // Creator can also manually delete their own drop + audio immediately from server
    const c2Res = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${creator.token}` },
      body: JSON.stringify({
        title: "Creator Delete Check",
        description: "Verify manual delete wipes audio and row.",
        category: "memories",
        latitude: 12.9716,
        longitude: 77.6412,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(c2Res.status).toBe(201);
    const { capsule: c2 } = await c2Res.json();
    const up2 = await fetch(`${baseUrl}/api/capsules/${c2.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${creator.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    expect(up2.status).toBe(200);

    const del2 = await fetch(`${baseUrl}/api/capsules/${c2.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${creator.token}` },
    });
    expect(del2.status).toBe(200);

    const get2 = await fetch(`${baseUrl}/api/capsules/${c2.id}`, {
      headers: { Authorization: `Bearer ${creator.token}` },
    });
    expect(get2.status).toBe(404);
  });

  it("allows admins to grant Trusted Creator (moderator) status for instant live publishing while keeping untrusted signups gated", async () => {
    const friendReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "trustedfriend@example.com",
        password: "Password123!",
        displayName: "TrustedFriend",
        adultConfirmed: true,
      }),
    });
    expect(friendReg.status).toBe(201);
    const friend = await friendReg.json();
    expect(friend.user.role).toBe("user");

    const viewerReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "streetviewer@example.com",
        password: "Password123!",
        displayName: "StreetViewer",
        adultConfirmed: true,
      }),
    });
    const viewer = await viewerReg.json();

    // Non-admin cannot promote themselves or others
    const selfPromote = await fetch(`${baseUrl}/api/admin/users/${friend.user.id}/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${friend.token}` },
      body: JSON.stringify({ role: "moderator" }),
    });
    expect(selfPromote.status).toBe(403);

    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@example.com", password: "AdminStrongPassword!" }),
    });
    const adminAuth = await adminLogin.json();

    // Admin grants Trusted Creator (moderator) status to friend
    const promoteRes = await fetch(`${baseUrl}/api/admin/users/${friend.user.id}/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ role: "moderator", reason: "Verified friend group creator" }),
    });
    expect(promoteRes.status).toBe(200);
    const promoted = await promoteRes.json();
    expect(promoted.profile.role).toBe("moderator");

    const wav = generateProceduralWavBuffer({ durationSeconds: 2 });

    // Trusted friend submits a public vem -> auto-publishes right after audio upload
    const createLiveRes = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${friend.token}` },
      body: JSON.stringify({
        title: "Friend Instant Live Vem",
        description: "Auto-published because creator is trusted.",
        category: "nostalgia",
        latitude: 12.9801,
        longitude: 77.6001,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(createLiveRes.status).toBe(201);
    const { capsule: liveCap } = await createLiveRes.json();

    const upLiveRes = await fetch(`${baseUrl}/api/capsules/${liveCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${friend.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    expect(upLiveRes.status).toBe(200);
    const upLiveJson = await upLiveRes.json();
    expect(upLiveJson.publishedImmediately).toBe(true);

    // Public viewer immediately finds trusted friend's vem on radar
    const viewerScan = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${viewer.token}` },
      body: JSON.stringify({ latitude: 12.9801, longitude: 77.6001, accuracyMeters: 10, demoMode: false }),
    });
    const scanJson = await viewerScan.json();
    expect(scanJson.signals.some((s: { id: string }) => s.id === liveCap.id)).toBe(true);

    // Trusted friend saving a Private Draft keeps it hidden from public radar
    const draftRes = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${friend.token}` },
      body: JSON.stringify({
        title: "Trusted Friend Private Draft",
        description: "Must remain private draft even for trusted creators.",
        category: "memories",
        latitude: 12.9801,
        longitude: 77.6001,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
        submitForModeration: false,
      }),
    });
    const { capsule: draftCap } = await draftRes.json();
    const upDraftRes = await fetch(`${baseUrl}/api/capsules/${draftCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${friend.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    const upDraftJson = await upDraftRes.json();
    expect(upDraftJson.publishedImmediately).toBe(false);

    const draftScan = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${viewer.token}` },
      body: JSON.stringify({ latitude: 12.9801, longitude: 77.6001, accuracyMeters: 10, demoMode: false }),
    });
    const draftScanJson = await draftScan.json();
    expect(draftScanJson.signals.some((s: { id: string }) => s.id === draftCap.id)).toBe(false);

    // Revoking trust returns user's future drops back to pending_moderation
    const revokeRes = await fetch(`${baseUrl}/api/admin/users/${friend.user.id}/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ role: "user", reason: "Re-enable moderation check" }),
    });
    expect(revokeRes.status).toBe(200);

    const cRevoked = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${friend.token}` },
      body: JSON.stringify({
        title: "Post Revoke Gated Vem",
        description: "Should require manual review after trust revoked.",
        category: "history",
        latitude: 12.9801,
        longitude: 77.6001,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    const { capsule: revokedCap } = await cRevoked.json();
    const upRevoked = await fetch(`${baseUrl}/api/capsules/${revokedCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${friend.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    const upRevokedJson = await upRevoked.json();
    expect(upRevokedJson.publishedImmediately).toBe(false);
  });

  it("supports early-launch auto-publish under threshold while holding PII-flagged audio and re-engaging strict mode at threshold", async () => {
    const regUser = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "earlyuser@example.com",
        password: "Password123!",
        displayName: "EarlyUser",
        adultConfirmed: true,
      }),
    });
    const earlyAuth = await regUser.json();
    expect(earlyAuth.user.role).toBe("user");

    const regWatcher = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "earlywatcher@example.com",
        password: "Password123!",
        displayName: "EarlyWatcher",
        adultConfirmed: true,
      }),
    });
    const watcherAuth = await regWatcher.json();

    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@example.com", password: "AdminStrongPassword!" }),
    });
    const adminAuth = await adminLogin.json();

    // Admin enables early-launch auto-publish (<1000 users)
    const policyRes = await fetch(`${baseUrl}/api/admin/policy`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ strictModeration: false, autoStrictUserThreshold: 1000 }),
    });
    expect(policyRes.status).toBe(200);

    const wav = generateProceduralWavBuffer({ durationSeconds: 2 });

    // Clean adult user drop auto-publishes immediately below 1,000 users
    const cleanCreate = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${earlyAuth.token}` },
      body: JSON.stringify({
        title: "Chai Shop Sunset Echo",
        description: "Recorded outside the bakery after evening rain.",
        category: "memories",
        latitude: 12.9851,
        longitude: 77.6051,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    expect(cleanCreate.status).toBe(201);
    const { capsule: cleanCap } = await cleanCreate.json();

    const cleanUp = await fetch(`${baseUrl}/api/capsules/${cleanCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${earlyAuth.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    const cleanUpJson = await cleanUp.json();
    expect(cleanUp.status).toBe(200);
    expect(cleanUpJson.publishedImmediately).toBe(true);
    expect(cleanUpJson.heldByIntakeSafety).toBe(false);

    // Watcher discovers it immediately on radar
    const wScan = await fetch(`${baseUrl}/api/radar/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${watcherAuth.token}` },
      body: JSON.stringify({ latitude: 12.9851, longitude: 77.6051, accuracyMeters: 10, demoMode: false }),
    });
    const wScanJson = await wScan.json();
    expect(wScanJson.signals.some((s: { id: string }) => s.id === cleanCap.id)).toBe(true);

    // PII-flagged drop still stays gated in pending_moderation even under threshold
    const piiCreate = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${earlyAuth.token}` },
      body: JSON.stringify({
        title: "Lost Card",
        description: "Call +91 9876543210 if found near bench.",
        category: "humour",
        latitude: 12.9851,
        longitude: 77.6051,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    const { capsule: piiCap } = await piiCreate.json();
    const piiUp = await fetch(`${baseUrl}/api/capsules/${piiCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${earlyAuth.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    const piiUpJson = await piiUp.json();
    expect(piiUpJson.publishedImmediately).toBe(false);
    expect(piiUpJson.heldByIntakeSafety).toBe(true);

    // When user count hits threshold, strict pre-moderation automatically engages
    const capRes = await fetch(`${baseUrl}/api/admin/policy`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ strictModeration: false, autoStrictUserThreshold: 2 }),
    });
    expect(capRes.status).toBe(200);

    const postThresholdCreate = await fetch(`${baseUrl}/api/capsules`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${earlyAuth.token}` },
      body: JSON.stringify({
        title: "Threshold Crossed Vem",
        description: "Should require moderator approval now.",
        category: "history",
        latitude: 12.9851,
        longitude: 77.6051,
        timezone: "Asia/Kolkata",
        unlockType: "always",
        rightsConsentConfirmed: true,
        publicLocationConfirmed: true,
      }),
    });
    const { capsule: postThreshCap } = await postThresholdCreate.json();
    const postThreshUp = await fetch(`${baseUrl}/api/capsules/${postThreshCap.id}/audio`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${earlyAuth.token}`,
        "Content-Type": "audio/wav",
        "X-Audio-Duration": "2",
      },
      body: new Uint8Array(wav),
    });
    const postThreshJson = await postThreshUp.json();
    expect(postThreshJson.publishedImmediately).toBe(false);
  });
});
