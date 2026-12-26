import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeBearingDegrees,
  DEFAULT_DISCOVERY_RADIUS_METERS,
  haversineDistanceMeters,
  isValidCoordinate,
  toCoarseDirectionSector,
  toDistanceBand,
  validateGpsAccuracy,
} from "../shared/geo.js";
import {
  CAPSULE_CATEGORIES,
  isCapsulePubliclyDiscoverable,
  PROHIBITED_CATEGORIES,
  runIntakeTextScreen,
} from "../shared/moderation.js";
import { buildQrPayloadUrl, extractQrTokenFromScan, QR_PREFIX } from "../shared/qr.js";
import {
  computeAnniversaryUnlockUtc,
  computeExpiryUtc,
  evaluateCapacityAndExpiry,
  evaluateUnlockRule,
  isEligibleForAutoPurge,
  isValidTimeZone,
  validateCustomUnlockInput,
} from "../shared/unlock.js";
import { validateAudioUpload } from "../shared/audioValidation.js";
import {
  buildUnavailableWeatherStatus,
  fetchMetarObservation,
  fetchMetNoForecast,
  WEATHER_CACHE_TTL_MS,
} from "../shared/weather.js";
import { hashPassword, LocalGhostStore, sha256Hex, verifyPassword } from "./store.mjs";

const MAX_JSON_BODY_BYTES = 192 * 1024;
const MAX_UPLOAD_BODY_BYTES = 5 * 1024 * 1024 + 4096;

function signToken(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function readRawBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error("Payload too large");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const buf = await readRawBody(req, MAX_JSON_BODY_BYTES);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    const err = new Error("Invalid JSON request body");
    err.statusCode = 400;
    throw err;
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(cookieHeader = "") {
  const out = {};
  for (const part of String(cookieHeader).split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export async function createGhostServer(options = {}) {
  const dataDir = options.dataDir || process.env.LOCAL_DATA_DIR || path.resolve(process.cwd(), "local-data");
  const sessionSecret =
    options.sessionSecret ||
    process.env.GHOST_LOCAL_SESSION_SECRET ||
    crypto.randomBytes(32).toString("hex");
  const isProd = process.env.NODE_ENV === "production";
  const weatherProvider =
    options.weatherProvider || process.env.WEATHER_PROVIDER || (isProd ? "aviationweather" : "aviationweather");
  const weatherUserAgent =
    options.weatherUserAgent ||
    process.env.WEATHER_USER_AGENT ||
    "GhostStreet/1.0 (local-dev)";
  const adminBootstrapToken =
    options.adminBootstrapToken ||
    process.env.GHOST_ADMIN_BOOTSTRAP_TOKEN ||
    crypto.randomBytes(18).toString("hex");

  const store = new LocalGhostStore(dataDir);
  await store.init();
  if (typeof options.strictModerationDefault === "boolean") {
    store.data.platformSettings.strictModeration = options.strictModerationDefault;
  }
  if (typeof options.autoStrictUserThreshold === "number") {
    store.data.platformSettings.autoStrictUserThreshold = options.autoStrictUserThreshold;
  }

  // Optional simulated weather override ONLY for local non-production testing
  let simulatedWeatherState = options.initialSimulatedWeather || null;

  // In-memory sliding-window rate limiter
  const rateBuckets = new Map();
  function checkRateLimit(key, maxRequests, windowMs) {
    const now = Date.now();
    const bucket = rateBuckets.get(key) || [];
    const recent = bucket.filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      return false;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    return true;
  }

  function sanitizeProfile(profile) {
    if (!profile) return null;
    const { passwordHash: _pw, ...safe } = profile;
    return safe;
  }

  function authenticateRequest(req) {
    const authHeader = req.headers.authorization || "";
    const cookies = parseCookies(req.headers.cookie || "");
    const rawToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : cookies.gs_session;
    if (!rawToken) return null;
    const payload = verifyToken(rawToken, sessionSecret);
    if (!payload?.sub) return null;
    const profile = store.data.profiles.find((p) => p.id === payload.sub);
    if (!profile || profile.accountStatus === "deleted") return null;
    return profile;
  }

  function isAdmin(profile) {
    return Boolean(profile && profile.role === "admin" && profile.accountStatus === "active");
  }

  function isModOrAdmin(profile) {
    return Boolean(
      profile &&
        (profile.role === "admin" || profile.role === "moderator") &&
        profile.accountStatus === "active"
    );
  }

  async function appendAuditLog(actorId, action, entityType, entityId, metadata = {}) {
    store.data.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: actorId || null,
      action,
      entityType,
      entityId,
      metadata,
      createdAt: new Date().toISOString(),
    });
    if (store.data.auditLogs.length > 500) {
      store.data.auditLogs.length = 500;
    }
    await store.persist();
  }

  async function getWeatherForCoordinates(lat, lon) {
    if (!isProd && simulatedWeatherState && weatherProvider === "simulated_local_only") {
      return simulatedWeatherState;
    }
    if (weatherProvider === "disabled") {
      return buildUnavailableWeatherStatus("Weather verification is disabled in server configuration.");
    }

    const key = `${lat.toFixed(2)}:${lon.toFixed(2)}:${weatherProvider}`;
    const cached = store.data.weatherCache[key];
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached.status;
    }

    let status = null;
    try {
      if (weatherProvider === "aviationweather") {
        status = await fetchMetarObservation(lat, lon, weatherUserAgent, options.fetchImpl);
      }
      if (!status && (weatherProvider === "metno" || weatherProvider === "aviationweather")) {
        // Only fall back to MET Norway forecast if METAR had no nearby reporting station,
        // and keep `sourceKind: 'forecast'` visibly labelled!
        status = await fetchMetNoForecast(lat, lon, weatherUserAgent, options.fetchImpl);
      }
    } catch {
      status = null;
    }

    if (!status) {
      return buildUnavailableWeatherStatus(
        "Weather verification is temporarily unavailable from free providers. Please try again later."
      );
    }

    store.data.weatherCache[key] = {
      status,
      expiresAtMs: Date.now() + WEATHER_CACHE_TTL_MS,
    };
    await store.persist();
    return status;
  }

  async function purgeExpiredOrCompletedCapsules(nowUtc = new Date()) {
    const surviving = [];
    let purgedCount = 0;
    let freedBytes = 0;
    for (const c of store.data.capsules) {
      const reason = isEligibleForAutoPurge(c.unlockRule, c, nowUtc);
      if (reason) {
        if (c.audio?.storagePath) {
          freedBytes += Number(c.audio.fileSizeBytes || 0);
          await store.deleteAudioFile(c.audio.storagePath);
        }
        store.data.discoveries = store.data.discoveries.filter((d) => d.capsuleId !== c.id);
        store.data.hints = store.data.hints.filter((h) => h.capsuleId !== c.id);
        purgedCount += 1;
        store.data.auditLogs.unshift({
          id: crypto.randomUUID(),
          actorId: null,
          action: "capsule_auto_purged",
          entityType: "capsule",
          entityId: c.id,
          metadata: { reason, freedBytes: c.audio?.fileSizeBytes || 0 },
          createdAt: nowUtc.toISOString(),
        });
      } else {
        surviving.push(c);
      }
    }
    if (purgedCount > 0) {
      store.data.capsules = surviving;
      await store.persist();
    }
    return { purgedCount, freedBytes };
  }

  function sanitizeCapsulePublic(capsule, { viewerProfile, discovery, unlockEvaluation, approvedHints }) {
    const isOwnerOrMod =
      viewerProfile &&
      (viewerProfile.id === capsule.creatorId || isModOrAdmin(viewerProfile));

    return {
      id: capsule.id,
      title: capsule.title,
      description: capsule.description,
      category: capsule.category,
      status: capsule.status,
      moderationStatus: capsule.moderationStatus,
      underUrgentReview: capsule.underUrgentReview,
      isDemo: capsule.isDemo,
      isSyntheticAudio: capsule.isSyntheticAudio,
      syntheticDisclosure: capsule.syntheticDisclosure,
      creatorSealNote: capsule.creatorSealNote,
      createdAt: capsule.createdAt,
      publishedAt: capsule.publishedAt,
      locationLabelCoarse: capsule.location?.locationLabelCoarse || "Public zone",
      timezone: capsule.location?.timezone || "Asia/Kolkata",
      // SECURITY: Exact coordinates NEVER returned to public callers
      exactLocation: isOwnerOrMod
        ? {
            latitude: capsule.location.latitude,
            longitude: capsule.location.longitude,
            radiusMeters: capsule.location.radiusMeters,
            safetyStatus: capsule.location.safetyStatus,
          }
        : null,
      audioMeta: capsule.audio
        ? {
            durationSeconds: capsule.audio.durationSeconds,
            mimeType: capsule.audio.mimeType,
            fileSizeBytes: capsule.audio.fileSizeBytes,
          }
        : null,
      unlockRule: capsule.unlockRule,
      unlockEvaluation,
      discovery: discovery || null,
      hints: approvedHints || [],
    };
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const method = (req.method || "GET").toUpperCase();
      const pathname = url.pathname;
      const clientIp = req.socket.remoteAddress || "unknown";
      const user = authenticateRequest(req);

      // ------------------------------------------------------------------
      // HEALTH & BOOTSTRAP STATUS
      // ------------------------------------------------------------------
      if (method === "GET" && pathname === "/api/health") {
        const hasAdmin = store.data.profiles.some((p) => p.role === "admin");
        const settings = store.data.platformSettings || { strictModeration: false, autoStrictUserThreshold: 1000 };
        const totalUsers = store.data.profiles.length;
        return sendJson(res, 200, {
          ok: true,
          mode: "local",
          serverNowUtc: new Date().toISOString(),
          weatherProvider,
          isProduction: isProd,
          hasAdminAccount: hasAdmin,
          earlyLaunchAutoPublish: !settings.strictModeration && totalUsers < settings.autoStrictUserThreshold,
          launchZones: store.data.launchZones.filter((z) => z.active),
        });
      }

      // ------------------------------------------------------------------
      // AUTHENTICATION
      // ------------------------------------------------------------------
      if (method === "POST" && pathname === "/api/auth/register") {
        if (!checkRateLimit(`reg:${clientIp}`, 20, 60_000)) {
          return sendJson(res, 429, { error: "Too many registration attempts. Please wait a minute." });
        }
        const body = await readJsonBody(req);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const displayName = String(body.displayName || "").trim();
        const adultConfirmed = Boolean(body.adultConfirmed);

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: "Enter a valid email address." });
        }
        if (password.length < 8) {
          return sendJson(res, 400, { error: "Password must be at least 8 characters." });
        }
        if (displayName.length < 2 || displayName.length > 60) {
          return sendJson(res, 400, { error: "Display name must be 2 to 60 characters." });
        }
        if (!adultConfirmed) {
          return sendJson(res, 400, {
            error: "Ghost Street is currently for users aged 18+ (DPDP Act 2023 compliance). Please confirm eligibility.",
          });
        }
        if (store.data.profiles.some((p) => p.email === email && p.accountStatus !== "deleted")) {
          return sendJson(res, 409, { error: "An account with this email already exists." });
        }

        const nowIso = new Date().toISOString();
        const profile = {
          id: crypto.randomUUID(),
          email,
          passwordHash: hashPassword(password),
          displayName,
          role: "user", // Always non-privileged on public registration
          accountStatus: "active",
          adultConfirmed: true,
          audioConsentDefault: Boolean(body.audioConsentDefault),
          locationConsentGranted: false,
          weatherLookupConsent: Boolean(body.weatherLookupConsent ?? true),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.data.profiles.push(profile);
        await store.persist();

        const token = signToken(
          { sub: profile.id, role: profile.role, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          sessionSecret
        );
        return sendJson(
          res,
          201,
          { user: sanitizeProfile(profile), token },
          {
            "Set-Cookie": `gs_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`,
          }
        );
      }

      if (method === "POST" && pathname === "/api/auth/login") {
        if (!checkRateLimit(`login:${clientIp}`, 20, 60_000)) {
          return sendJson(res, 429, { error: "Too many login attempts. Please wait a minute." });
        }
        const body = await readJsonBody(req);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const profile = store.data.profiles.find(
          (p) => p.email === email && p.accountStatus !== "deleted"
        );
        if (!profile || !verifyPassword(password, profile.passwordHash)) {
          return sendJson(res, 401, { error: "Invalid email or password." });
        }
        if (profile.accountStatus === "banned") {
          return sendJson(res, 403, { error: "This account has been banned for safety violations." });
        }
        const token = signToken(
          { sub: profile.id, role: profile.role, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          sessionSecret
        );
        return sendJson(
          res,
          200,
          { user: sanitizeProfile(profile), token },
          {
            "Set-Cookie": `gs_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`,
          }
        );
      }

      if (method === "POST" && pathname === "/api/auth/dev-explorer") {
        if (isProd) {
          return sendJson(res, 403, { error: "Dev explorer shortcut is disabled in production." });
        }
        const profile = store.data.profiles.find((p) => p.id === "00000000-0000-4000-8000-000000000011");
        if (!profile) return sendJson(res, 404, { error: "Demo explorer profile missing." });
        const token = signToken(
          { sub: profile.id, role: "user", exp: Date.now() + 24 * 60 * 60 * 1000 },
          sessionSecret
        );
        return sendJson(
          res,
          200,
          { user: sanitizeProfile(profile), token },
          {
            "Set-Cookie": `gs_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`,
          }
        );
      }

      if (method === "POST" && pathname === "/api/auth/bootstrap-admin") {
        const hasAdmin = store.data.profiles.some((p) => p.role === "admin");
        if (hasAdmin) {
          return sendJson(res, 409, {
            error: "An administrator account already exists. Public admin bootstrap is locked.",
          });
        }
        const body = await readJsonBody(req);
        const suppliedToken = String(body.bootstrapToken || "");
        const a = Buffer.from(suppliedToken);
        const b = Buffer.from(adminBootstrapToken);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return sendJson(res, 403, { error: "Invalid administrator bootstrap token." });
        }
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const displayName = String(body.displayName || "Lead Archivist").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
          return sendJson(res, 400, {
            error: "Provide a valid email and an admin password of at least 10 characters.",
          });
        }

        const nowIso = new Date().toISOString();
        let profile = store.data.profiles.find((p) => p.email === email && p.accountStatus !== "deleted");
        if (profile) {
          profile.role = "admin";
          profile.passwordHash = hashPassword(password);
          profile.updatedAt = nowIso;
        } else {
          profile = {
            id: crypto.randomUUID(),
            email,
            passwordHash: hashPassword(password),
            displayName,
            role: "admin",
            accountStatus: "active",
            adultConfirmed: true,
            audioConsentDefault: true,
            locationConsentGranted: false,
            weatherLookupConsent: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          store.data.profiles.push(profile);
        }
        await appendAuditLog(profile.id, "bootstrap_first_admin", "profile", profile.id, { email });
        const token = signToken(
          { sub: profile.id, role: "admin", exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          sessionSecret
        );
        return sendJson(res, 201, { user: sanitizeProfile(profile), token });
      }

      if (method === "POST" && pathname === "/api/auth/logout") {
        return sendJson(
          res,
          200,
          { ok: true },
          { "Set-Cookie": "gs_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" }
        );
      }

      if (method === "GET" && pathname === "/api/auth/me") {
        if (!user) return sendJson(res, 401, { error: "Not authenticated." });
        return sendJson(res, 200, { user: sanitizeProfile(user) });
      }

      if (method === "PATCH" && pathname === "/api/profile") {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const body = await readJsonBody(req);
        // SECURITY: Ignore any attempt to modify role or accountStatus via profile endpoint
        if (typeof body.displayName === "string" && body.displayName.trim().length >= 2) {
          user.displayName = body.displayName.trim().slice(0, 60);
        }
        if (typeof body.audioConsentDefault === "boolean") {
          user.audioConsentDefault = body.audioConsentDefault;
        }
        if (typeof body.locationConsentGranted === "boolean") {
          user.locationConsentGranted = body.locationConsentGranted;
        }
        if (typeof body.weatherLookupConsent === "boolean") {
          user.weatherLookupConsent = body.weatherLookupConsent;
        }
        user.updatedAt = new Date().toISOString();
        await store.persist();
        return sendJson(res, 200, { user: sanitizeProfile(user) });
      }

      // ------------------------------------------------------------------
      // RADAR SCAN (SERVER-SIDE HAVERSINE, ANTI-TRIANGULATION, RATE-LIMITED)
      // ------------------------------------------------------------------
      if (method === "POST" && pathname === "/api/radar/scan") {
        const subjectKey = user ? `radar:u:${user.id}` : `radar:ip:${clientIp}`;
        if (!checkRateLimit(subjectKey, 24, 60_000)) {
          return sendJson(res, 429, {
            error: "Radar scan rate limit exceeded. Wait briefly before scanning again.",
          });
        }

        const body = await readJsonBody(req);
        const lat = Number(body.latitude);
        const lon = Number(body.longitude);
        const accuracy = Number(body.accuracyMeters ?? 15);
        const demoMode = Boolean(body.demoMode);

        if (!isValidCoordinate(lat, lon)) {
          return sendJson(res, 400, { error: "Valid latitude and longitude are required." });
        }

        if (!demoMode) {
          const accCheck = validateGpsAccuracy(accuracy);
          if (!accCheck.ok) {
            return sendJson(res, 422, { error: accCheck.message, code: accCheck.code });
          }
        }

        const nowUtc = new Date();
        await purgeExpiredOrCompletedCapsules(nowUtc);
        const blockedCreatorIds = new Set(
          user
            ? store.data.userBlocks
                .filter((b) => b.blockerId === user.id)
                .map((b) => b.blockedUserId)
            : []
        );

        const signals = [];
        for (const capsule of store.data.capsules) {
          if (Boolean(capsule.isDemo) !== demoMode) continue;
          if (blockedCreatorIds.has(capsule.creatorId)) continue;
          const creator = store.data.profiles.find((p) => p.id === capsule.creatorId);
          if (!isCapsulePubliclyDiscoverable(capsule, creator)) continue;
          if (!capsule.location) continue;

          const existingDiscovery = user
            ? store.data.discoveries.find(
                (d) => d.capsuleId === capsule.id && d.userId === user.id
              )
            : null;
          const capCheck = evaluateCapacityAndExpiry(capsule.unlockRule, nowUtc, existingDiscovery);
          if (!capCheck.available) continue;

          const distance = haversineDistanceMeters(
            lat,
            lon,
            capsule.location.latitude,
            capsule.location.longitude
          );
          const radius = capsule.location.radiusMeters || DEFAULT_DISCOVERY_RADIUS_METERS;
          const band = toDistanceBand(distance, radius);
          if (band.state === "out_of_range") continue;

          const bearing = computeBearingDegrees(
            lat,
            lon,
            capsule.location.latitude,
            capsule.location.longitude
          );
          const sector = toCoarseDirectionSector(bearing);

          let discovery = existingDiscovery;

          // Record proximity discovery server-side ONLY if genuinely within discovery range
          if (band.withinDiscoveryRange && user && !discovery) {
            discovery = {
              id: crypto.randomUUID(),
              capsuleId: capsule.id,
              userId: user.id,
              discoveredAt: nowUtc.toISOString(),
              unlockedAt: null,
              discoveryMethod: demoMode ? "demo_simulation" : "radar_proximity",
            };
            store.data.discoveries.push(discovery);
            await store.persist();
          }

          const approvedHints = store.data.hints
            .filter((h) => h.capsuleId === capsule.id && h.moderationStatus === "approved")
            .map((h) => h.hintText);

          signals.push({
            id: capsule.id,
            title: capsule.title,
            category: capsule.category,
            isDemo: capsule.isDemo,
            coarseSector: sector,
            bandLabel: band.bandLabel,
            approxMeters: band.approxMeters,
            signalStrength: band.signalStrength,
            state: band.state,
            withinDiscoveryRange: band.withinDiscoveryRange,
            discovered: Boolean(discovery),
            unlocked: Boolean(discovery?.unlockedAt),
            unlockType: capsule.unlockRule.unlockType,
            unlockAtUtc: capsule.unlockRule.unlockAtUtc,
            weatherCondition: capsule.unlockRule.weatherCondition,
            maxListeners: capsule.unlockRule.maxListeners ?? null,
            listenerCount: Number(capsule.unlockRule.listenerCount || 0),
            remainingListeners: capCheck.remainingListeners,
            expiresAtUtc: capsule.unlockRule.expiresAtUtc ?? null,
            hintPreview: approvedHints[0] || null,
          });
        }

        signals.sort((a, b) => b.signalStrength - a.signalStrength);

        return sendJson(res, 200, {
          serverNowUtc: nowUtc.toISOString(),
          demoMode,
          count: signals.length,
          signals,
        });
      }

      // ------------------------------------------------------------------
      // WEATHER STATUS
      // ------------------------------------------------------------------
      if (method === "GET" && pathname === "/api/weather/status") {
        const lat = Number(url.searchParams.get("lat") || "12.9763");
        const lon = Number(url.searchParams.get("lon") || "77.5929");
        if (!isValidCoordinate(lat, lon)) {
          return sendJson(res, 400, { error: "Invalid coordinates for weather check." });
        }
        const status = await getWeatherForCoordinates(lat, lon);
        return sendJson(res, 200, { serverNowUtc: new Date().toISOString(), weather: status });
      }

      if (method === "POST" && pathname === "/api/dev/simulate-weather") {
        if (isProd || weatherProvider !== "simulated_local_only") {
          return sendJson(res, 403, {
            error: "Simulated weather is strictly restricted to non-production local testing when WEATHER_PROVIDER=simulated_local_only.",
          });
        }
        const body = await readJsonBody(req);
        simulatedWeatherState = {
          available: true,
          sourceKind: "simulated_local_only",
          providerName: "Local Development Simulator (Not Real Weather)",
          observedAtUtc: new Date().toISOString(),
          stationId: "SIM-DEV",
          isRaining: Boolean(body.isRaining),
          isFoggy: Boolean(body.isFoggy),
          severeWeatherWarning: Boolean(body.severeWeatherWarning),
          summary: body.isRaining
            ? "SIMULATED (LOCAL DEV ONLY): Rain active"
            : body.isFoggy
              ? "SIMULATED (LOCAL DEV ONLY): Fog active"
              : "SIMULATED (LOCAL DEV ONLY): Clear sky",
        };
        return sendJson(res, 200, { weather: simulatedWeatherState });
      }

      // ------------------------------------------------------------------
      // CAPSULE CREATION & AUDIO UPLOAD (PRIVATE PENDING STORAGE)
      // ------------------------------------------------------------------
      if (method === "POST" && pathname === "/api/capsules") {
        if (!user) return sendJson(res, 401, { error: "Login required to create a capsule." });
        if (user.accountStatus !== "active") {
          return sendJson(res, 403, { error: "Suspended or banned accounts cannot submit capsules." });
        }

        if (!["admin", "moderator"].includes(user.role)) {
          const capLimit = Number(store.data.platformSettings?.maxActiveCapsulesPerUser ?? 5);
          const activeCount = store.data.capsules.filter(
            (c) => c.creatorId === user.id && !c.isDemo && ["submitted", "published"].includes(c.status)
          ).length;
          if (activeCount >= capLimit) {
            return sendJson(res, 429, {
              error: `You currently have ${capLimit} active voice drops. Delete one in My Voice Drops before creating another.`,
            });
          }
        }

        const body = await readJsonBody(req);
        const title = String(body.title || "").trim();
        const description = String(body.description || "").trim();
        const category = String(body.category || "");
        const hintText = String(body.hintText || "").trim();
        const unlockType = String(body.unlockType || "always");
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        const timezone = String(body.timezone || "Asia/Kolkata");
        const locationLabelCoarse = String(body.locationLabelCoarse || "Public street area").trim().slice(0, 120);
        const rightsConsentConfirmed = Boolean(body.rightsConsentConfirmed);
        const publicLocationConfirmed = Boolean(body.publicLocationConfirmed);
        const isSyntheticAudio = Boolean(body.isSyntheticAudio);
        const syntheticDisclosure = isSyntheticAudio
          ? String(body.syntheticDisclosure || "Contains disclosed synthetic or AI-assisted audio.").slice(0, 240)
          : null;
        const submitForModeration = body.submitForModeration !== false;

        if (title.length < 2 || title.length > 120) {
          return sendJson(res, 400, { error: "Title must be 2 to 120 characters." });
        }
        if (description.length < 5 || description.length > 600) {
          return sendJson(res, 400, { error: "Description must be 5 to 600 characters." });
        }
        if (!CAPSULE_CATEGORIES.some((c) => c.id === category)) {
          return sendJson(res, 400, { error: "Invalid capsule category." });
        }
        if (!isValidCoordinate(latitude, longitude)) {
          return sendJson(res, 400, { error: "Valid public latitude and longitude are required." });
        }
        if (!isValidTimeZone(timezone)) {
          return sendJson(res, 400, { error: "Invalid IANA timezone." });
        }
        if (!rightsConsentConfirmed || !publicLocationConfirmed) {
          return sendJson(res, 400, {
            error: "You must confirm audio rights/consent and that the location is safe and publicly accessible.",
          });
        }

        const nowUtc = new Date();
        await purgeExpiredOrCompletedCapsules(nowUtc);
        const nowIso = nowUtc.toISOString();

        let maxListeners = null;
        if (body.maxListeners !== null && body.maxListeners !== undefined && body.maxListeners !== "") {
          const parsedMax = Math.floor(Number(body.maxListeners));
          if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 10000) {
            return sendJson(res, 400, { error: "Listener limit must be between 1 and 10,000." });
          }
          maxListeners = parsedMax;
        }

        let activeDurationHours = null;
        if (body.activeDurationHours !== null && body.activeDurationHours !== undefined && body.activeDurationHours !== "") {
          const parsedHrs = Math.floor(Number(body.activeDurationHours));
          if (!Number.isFinite(parsedHrs) || parsedHrs < 1 || parsedHrs > 43800) {
            return sendJson(res, 400, { error: "Active lifespan must be between 1 hour and 43,800 hours (5 years)." });
          }
          activeDurationHours = parsedHrs;
        }

        let unlockRule = {
          unlockType,
          startTime: null,
          endTime: null,
          timezone,
          weatherCondition: null,
          unlockAtUtc: null,
          unlockTimezone: timezone,
          requireRevisitAfterUnlock: Boolean(body.requireRevisitAfterUnlock),
          maxListeners,
          listenerCount: 0,
          activeDurationHours,
          expiresAtUtc: null,
          autoDeleteAfterExpiry: body.autoDeleteAfterExpiry !== false,
          lastUnlockedAt: null,
        };

        if (unlockType === "time_window") {
          unlockRule.startTime = String(body.startTime || "01:00");
          unlockRule.endTime = String(body.endTime || "03:00");
        } else if (unlockType === "weather") {
          const ALLOWED_WX = ["rain", "drizzle", "fog", "thunderstorm", "clouds", "clear"];
          let recordedCond = body.weatherCondition ? String(body.weatherCondition).toLowerCase() : "";
          if (!recordedCond || body.imprintLiveWeather) {
            const liveWx = await getWeatherForCoordinates(latitude, longitude);
            if (liveWx.available && liveWx.condition) {
              recordedCond = liveWx.condition;
            } else if (!recordedCond) {
              return sendJson(res, 503, {
                error: "Live regional weather could not be detected right now. Try again shortly or pick another unlock rule.",
              });
            }
          }
          if (!ALLOWED_WX.includes(recordedCond)) {
            return sendJson(res, 400, { error: "Unsupported weather seal condition." });
          }
          unlockRule.weatherCondition = recordedCond;
        } else if (unlockType === "one_year") {
          const anniv = computeAnniversaryUnlockUtc(nowIso, 1, timezone);
          unlockRule.unlockAtUtc = anniv.unlockAtUtc;
        } else if (unlockType === "three_year") {
          const anniv = computeAnniversaryUnlockUtc(nowIso, 3, timezone);
          unlockRule.unlockAtUtc = anniv.unlockAtUtc;
        } else if (unlockType === "custom_date") {
          const customCheck = validateCustomUnlockInput(
            { isoUtc: body.customUnlockIsoUtc, wallClock: body.customUnlockWallClock, timeZone: timezone },
            nowUtc
          );
          if (!customCheck.ok) {
            return sendJson(res, 400, { error: customCheck.error });
          }
          unlockRule.unlockAtUtc = customCheck.unlockAtUtc;
        } else if (unlockType !== "always") {
          return sendJson(res, 400, { error: "Unsupported unlock type." });
        }

        unlockRule.expiresAtUtc = computeExpiryUtc(nowIso, unlockRule.unlockAtUtc, activeDurationHours);

        const textScreen = runIntakeTextScreen(title, description, hintText);
        const capsuleId = crypto.randomUUID();
        const capsule = {
          id: capsuleId,
          creatorId: user.id,
          launchZoneId: body.launchZoneId || null,
          title,
          description,
          category,
          // SECURITY: New user capsules NEVER start approved or published
          status: submitForModeration ? "submitted" : "draft",
          moderationStatus: submitForModeration ? "pending_moderation" : "private_draft",
          underUrgentReview: false,
          isDemo: false,
          isSyntheticAudio,
          syntheticDisclosure,
          rightsConsentConfirmed,
          publicLocationConfirmed,
          creatorSealNote: body.creatorSealNote ? String(body.creatorSealNote).trim().slice(0, 300) : null,
          intakeFlags: textScreen.automatedFlags,
          createdAt: nowIso,
          updatedAt: nowIso,
          publishedAt: null,
          location: {
            latitude,
            longitude,
            radiusMeters: 25,
            timezone,
            locationLabelCoarse,
            safetyStatus: "pending_safety_check",
          },
          audio: null,
          unlockRule,
        };

        store.data.capsules.push(capsule);
        if (hintText.length >= 4) {
          store.data.hints.push({
            id: crypto.randomUUID(),
            capsuleId,
            creatorId: user.id,
            hintText: hintText.slice(0, 180),
            moderationStatus: "pending_moderation",
            createdAt: nowIso,
          });
        }
        await appendAuditLog(user.id, "capsule_created", "capsule", capsuleId, {
          moderationStatus: capsule.moderationStatus,
          unlockType,
        });

        return sendJson(res, 201, {
          capsule: sanitizeCapsulePublic(capsule, {
            viewerProfile: user,
            discovery: null,
            unlockEvaluation: null,
            approvedHints: [],
          }),
          intakeScreen: textScreen,
        });
      }

      // UPLOAD PRIVATE AUDIO FOR CAPSULE
      const audioUploadMatch = /^\/api\/capsules\/([^/]+)\/audio$/.exec(pathname);
      if (method === "PUT" && audioUploadMatch) {
        if (!user) return sendJson(res, 401, { error: "Login required." });
        if (user.accountStatus !== "active") {
          return sendJson(res, 403, { error: "Suspended accounts cannot upload audio." });
        }
        const capsuleId = audioUploadMatch[1];
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });
        if (capsule.creatorId !== user.id && !isAdmin(user)) {
          return sendJson(res, 403, { error: "Forbidden." });
        }

        const rawBuf = await readRawBody(req, MAX_UPLOAD_BODY_BYTES);
        const mimeType = String(req.headers["content-type"] || "application/octet-stream");
        const durationSeconds = Number(req.headers["x-audio-duration"] || "0");

        const validation = validateAudioUpload({
          mimeType,
          sizeBytes: rawBuf.length,
          durationSeconds,
          bytes: new Uint8Array(rawBuf),
        });
        if (!validation.ok) {
          return sendJson(res, 400, { error: validation.errors.join(" "), errors: validation.errors });
        }

        const extMap = {
          ogg: "ogg",
          wav: "wav",
          webm: "webm",
          mp3_or_aac: "mp3",
          mp4: "m4a",
        };
        const ext = extMap[validation.detectedFormat] || "bin";
        const randomFileName = `${crypto.randomUUID()}.${ext}`;
        const relPath = `pending/${user.id}/${randomFileName}`;

        if (capsule.audio?.storagePath) {
          await store.deleteAudioFile(capsule.audio.storagePath);
        }
        await store.writeAudioFile(relPath, rawBuf);

        capsule.audio = {
          storagePath: relPath,
          durationSeconds: Math.round(durationSeconds),
          mimeType: validation.normalizedMime,
          fileSizeBytes: rawBuf.length,
          checksumSha256: sha256Hex(rawBuf),
          metadataStripped: true,
        };
        capsule.updatedAt = new Date().toISOString();

        const settings = store.data.platformSettings || { strictModeration: false, autoStrictUserThreshold: 1000 };
        const totalUsers = store.data.profiles.length;
        const isTrustedPublisher = ["admin", "moderator"].includes(user.role);
        const hasSafetyFlags = Array.isArray(capsule.intakeFlags) && capsule.intakeFlags.length > 0;
        const earlyLaunchOpen = !settings.strictModeration && totalUsers < settings.autoStrictUserThreshold;
        const publishedImmediately =
          capsule.status === "submitted" && !hasSafetyFlags && (isTrustedPublisher || earlyLaunchOpen);
        if (publishedImmediately) {
          const pubIso = capsule.updatedAt;
          capsule.status = "published";
          capsule.moderationStatus = "approved";
          capsule.publishedAt = pubIso;
          capsule.location.safetyStatus = "verified_safe_public";
          for (const h of store.data.hints) {
            if (h.capsuleId === capsule.id) h.moderationStatus = "approved";
          }
          store.data.moderationReviews.push({
            id: crypto.randomUUID(),
            capsuleId: capsule.id,
            moderatorId: user.id,
            decision: "approved",
            reason: isTrustedPublisher
              ? `Trusted creator (${user.role}) auto-published`
              : `Early-launch auto-published (<${settings.autoStrictUserThreshold} users, clean intake check)`,
            reviewedAt: pubIso,
          });
          await appendAuditLog(
            user.id,
            isTrustedPublisher ? "moderation_trusted_auto_approved" : "moderation_early_launch_auto_approved",
            "capsule",
            capsule.id,
            { role: user.role, totalUsers, threshold: settings.autoStrictUserThreshold }
          );
        }

        await store.persist();

        return sendJson(res, 200, {
          ok: true,
          publishedImmediately,
          heldByIntakeSafety: hasSafetyFlags,
          audioMeta: {
            durationSeconds: capsule.audio.durationSeconds,
            mimeType: capsule.audio.mimeType,
            fileSizeBytes: capsule.audio.fileSizeBytes,
            checksumSha256: capsule.audio.checksumSha256,
          },
        });
      }

      // ------------------------------------------------------------------
      // LIST MY CAPSULES / MY DISCOVERIES / NEARBY / DETAIL / UNLOCK / AUDIO
      // ------------------------------------------------------------------
      if (method === "GET" && pathname === "/api/capsules/mine") {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const nowUtc = new Date();
        const mine = store.data.capsules
          .filter((c) => c.creatorId === user.id)
          .map((c) => {
            const reviews = store.data.moderationReviews.filter((r) => r.capsuleId === c.id);
            return {
              ...sanitizeCapsulePublic(c, {
                viewerProfile: user,
                discovery: null,
                unlockEvaluation: evaluateUnlockRule(c.unlockRule, { nowUtc }),
                approvedHints: store.data.hints.filter((h) => h.capsuleId === c.id),
              }),
              latestModerationReview: reviews[reviews.length - 1] || null,
            };
          });
        return sendJson(res, 200, { serverNowUtc: nowUtc.toISOString(), capsules: mine });
      }

      if (method === "GET" && pathname === "/api/discoveries/mine") {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const nowUtc = new Date();
        const myDiscs = store.data.discoveries
          .filter((d) => d.userId === user.id)
          .map((d) => {
            const c = store.data.capsules.find((cap) => cap.id === d.capsuleId);
            if (!c) return null;
            const creator = store.data.profiles.find((p) => p.id === c.creatorId);
            if (!isCapsulePubliclyDiscoverable(c, creator)) return null;
            return {
              discovery: d,
              capsule: sanitizeCapsulePublic(c, {
                viewerProfile: user,
                discovery: d,
                unlockEvaluation: evaluateUnlockRule(c.unlockRule, { nowUtc, existingDiscovery: d }),
                approvedHints: store.data.hints.filter(
                  (h) => h.capsuleId === c.id && h.moderationStatus === "approved"
                ),
              }),
            };
          })
          .filter(Boolean);
        return sendJson(res, 200, { serverNowUtc: nowUtc.toISOString(), items: myDiscs });
      }

      // CAPSULE DETAIL
      const capDetailMatch = /^\/api\/capsules\/([^/]+)$/.exec(pathname);
      if (method === "GET" && capDetailMatch && capDetailMatch[1] !== "mine") {
        const capsuleId = capDetailMatch[1];
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });

        const creator = store.data.profiles.find((p) => p.id === capsule.creatorId);
        const isOwnerOrMod = user && (user.id === capsule.creatorId || isModOrAdmin(user));
        if (!isOwnerOrMod && !isCapsulePubliclyDiscoverable(capsule, creator)) {
          return sendJson(res, 403, { error: "This capsule is private or awaiting moderation approval." });
        }

        const discovery = user
          ? store.data.discoveries.find((d) => d.capsuleId === capsule.id && d.userId === user.id)
          : null;

        let weatherStatus = null;
        if (capsule.unlockRule.unlockType === "weather" && capsule.location) {
          weatherStatus = await getWeatherForCoordinates(
            capsule.location.latitude,
            capsule.location.longitude
          );
        }

        const unlockEvaluation = evaluateUnlockRule(capsule.unlockRule, {
          nowUtc: new Date(),
          weatherStatus,
          existingDiscovery: discovery,
        });

        const approvedHints = store.data.hints.filter(
          (h) => h.capsuleId === capsule.id && (h.moderationStatus === "approved" || isOwnerOrMod)
        );

        return sendJson(res, 200, {
          serverNowUtc: new Date().toISOString(),
          capsule: sanitizeCapsulePublic(capsule, {
            viewerProfile: user,
            discovery,
            unlockEvaluation,
            approvedHints,
          }),
        });
      }

      // CAPSULE DELETE
      if (method === "DELETE" && capDetailMatch) {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const capsuleId = capDetailMatch[1];
        const idx = store.data.capsules.findIndex((c) => c.id === capsuleId);
        if (idx === -1) return sendJson(res, 404, { error: "Capsule not found." });
        const capsule = store.data.capsules[idx];
        if (capsule.creatorId !== user.id && !isAdmin(user)) {
          return sendJson(res, 403, { error: "Forbidden." });
        }
        if (capsule.underUrgentReview && !isAdmin(user)) {
          return sendJson(res, 409, {
            error: "Cannot delete capsule while it is locked under urgent legal/safety retention.",
          });
        }
        if (capsule.audio?.storagePath) {
          await store.deleteAudioFile(capsule.audio.storagePath);
        }
        store.data.capsules.splice(idx, 1);
        await appendAuditLog(user.id, "capsule_deleted", "capsule", capsuleId);
        return sendJson(res, 200, { ok: true });
      }

      // UNLOCK CHECK (SERVER-AUTHORITATIVE)
      const unlockMatch = /^\/api\/capsules\/([^/]+)\/unlock$/.exec(pathname);
      if (method === "POST" && unlockMatch) {
        const capsuleId = unlockMatch[1];
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });
        const creator = store.data.profiles.find((p) => p.id === capsule.creatorId);
        const isOwnerOrMod = user && (user.id === capsule.creatorId || isModOrAdmin(user));

        if (!isOwnerOrMod && !isCapsulePubliclyDiscoverable(capsule, creator)) {
          return sendJson(res, 403, { error: "Capsule is not approved for public playback." });
        }

        const nowUtc = new Date();
        const discovery = user
          ? store.data.discoveries.find((d) => d.capsuleId === capsule.id && d.userId === user.id)
          : null;

        const capCheck = evaluateCapacityAndExpiry(capsule.unlockRule, nowUtc, discovery);
        if (!isOwnerOrMod && !capCheck.available) {
          return sendJson(res, 410, {
            serverNowUtc: nowUtc.toISOString(),
            unlocked: false,
            reason: capCheck.reason,
            error: capCheck.message,
          });
        }

        // Public non-owner must have discovered the capsule via proximity or QR (unless creator/mod)
        if (!isOwnerOrMod && !discovery && !capsule.isDemo) {
          return sendJson(res, 403, {
            error: "Proximity discovery required within 25 metres before unlocking this capsule.",
            code: "discovery_required",
          });
        }

        let weatherStatus = null;
        if (capsule.unlockRule.unlockType === "weather" && capsule.location) {
          weatherStatus = await getWeatherForCoordinates(
            capsule.location.latitude,
            capsule.location.longitude
          );
        }

        const evaluation = evaluateUnlockRule(capsule.unlockRule, {
          nowUtc,
          weatherStatus,
          existingDiscovery: discovery,
        });

        if (evaluation.unlocked && discovery && !discovery.unlockedAt) {
          discovery.unlockedAt = nowUtc.toISOString();
          if (!isOwnerOrMod) {
            capsule.unlockRule.listenerCount = Number(capsule.unlockRule.listenerCount || 0) + 1;
            capsule.unlockRule.lastUnlockedAt = nowUtc.toISOString();
          }
          await store.persist();
        }

        return sendJson(res, evaluation.unlocked ? 200 : evaluation.expired || evaluation.maxed ? 410 : 403, {
          serverNowUtc: nowUtc.toISOString(),
          unlockEvaluation: evaluation,
          audioAuthorized: evaluation.unlocked,
        });
      }

      // STREAM PRIVATE AUDIO (PROTECTED BY MODERATION + SERVER UNLOCK CHECK)
      if (method === "GET" && audioUploadMatch) {
        const capsuleId = audioUploadMatch[1];
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule || !capsule.audio?.storagePath) {
          return sendJson(res, 404, { error: "Audio recording not found." });
        }

        const creator = store.data.profiles.find((p) => p.id === capsule.creatorId);
        const isOwner = Boolean(user && user.id === capsule.creatorId);
        const isMod = isModOrAdmin(user);

        if (!isOwner && !isMod) {
          if (!isCapsulePubliclyDiscoverable(capsule, creator)) {
            return sendJson(res, 403, { error: "Audio is private or unapproved." });
          }

          const discovery = user
            ? store.data.discoveries.find((d) => d.capsuleId === capsule.id && d.userId === user.id)
            : null;

          if (!discovery && !capsule.isDemo) {
            return sendJson(res, 403, { error: "Discover this capsule on the radar before playback." });
          }

          const streamCapCheck = evaluateCapacityAndExpiry(capsule.unlockRule, new Date(), discovery);
          if (!streamCapCheck.available) {
            return sendJson(res, 410, {
              error: streamCapCheck.message,
              reason: streamCapCheck.reason,
            });
          }

          let weatherStatus = null;
          if (capsule.unlockRule.unlockType === "weather" && capsule.location) {
            weatherStatus = await getWeatherForCoordinates(
              capsule.location.latitude,
              capsule.location.longitude
            );
          }

          const evaluation = evaluateUnlockRule(capsule.unlockRule, {
            nowUtc: new Date(),
            weatherStatus,
            existingDiscovery: discovery,
          });
          if (!evaluation.unlocked) {
            return sendJson(res, 403, {
              error: evaluation.message,
              reason: evaluation.reason,
              unlockEvaluation: evaluation,
            });
          }
        }

        const bytes = await store.readAudioFile(capsule.audio.storagePath);
        res.writeHead(200, {
          "Content-Type": capsule.audio.mimeType || "audio/wav",
          "Content-Length": bytes.length,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return res.end(bytes);
      }

      // ------------------------------------------------------------------
      // COMMUNITY HINTS
      // ------------------------------------------------------------------
      if (method === "GET" && pathname === "/api/hints") {
        const hints = store.data.hints
          .filter((h) => h.moderationStatus === "approved")
          .map((h) => {
            const cap = store.data.capsules.find((c) => c.id === h.capsuleId);
            return {
              ...h,
              capsuleTitle: cap?.title || "Echo",
              capsuleCategory: cap?.category || "mystery",
              locationLabelCoarse: cap?.location?.locationLabelCoarse || "Public street",
              isDemo: Boolean(cap?.isDemo),
            };
          });
        return sendJson(res, 200, { hints });
      }

      if (method === "POST" && pathname === "/api/hints") {
        if (!user) return sendJson(res, 401, { error: "Login required to leave a clue." });
        if (user.accountStatus !== "active") {
          return sendJson(res, 403, { error: "Account not permitted to post clues." });
        }
        if (!checkRateLimit(`hint:${user.id}`, 10, 60_000)) {
          return sendJson(res, 429, { error: "Too many hints submitted. Slow down." });
        }
        const body = await readJsonBody(req);
        const capsuleId = String(body.capsuleId || "");
        const hintText = String(body.hintText || "").trim();
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });
        if (hintText.length < 4 || hintText.length > 180) {
          return sendJson(res, 400, { error: "Hint must be 4 to 180 characters." });
        }
        const hint = {
          id: crypto.randomUUID(),
          capsuleId,
          creatorId: user.id,
          hintText,
          moderationStatus: "pending_moderation",
          createdAt: new Date().toISOString(),
        };
        store.data.hints.push(hint);
        await store.persist();
        return sendJson(res, 201, {
          hint,
          message: "Hint submitted for moderation review before public listing.",
        });
      }

      // ------------------------------------------------------------------
      // QR GENERATION & RESOLUTION (NO COORDINATES IN QR CODES)
      // ------------------------------------------------------------------
      if (method === "POST" && pathname === "/api/qr/generate") {
        if (!user) return sendJson(res, 401, { error: "Login required." });
        const body = await readJsonBody(req);
        const capsuleId = String(body.capsuleId || "");
        const publicLabel = String(body.publicLabel || "").trim();
        const authorityPermissionConfirmed = Boolean(body.authorityPermissionConfirmed);
        const capsule = store.data.capsules.find((c) => c.id === capsuleId);
        if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });
        if (capsule.creatorId !== user.id && !isAdmin(user)) {
          return sendJson(res, 403, { error: "Only the creator or admin can generate QR identifiers." });
        }
        if (!authorityPermissionConfirmed) {
          return sendJson(res, 400, {
            error: "Confirm property owner or municipal authority permission before generating a physical QR code.",
          });
        }
        if (publicLabel.length < 2 || publicLabel.length > 120) {
          return sendJson(res, 400, { error: "Public location plaque label must be 2–120 characters." });
        }

        const rawToken = `${QR_PREFIX}${crypto.randomBytes(16).toString("base64url")}`;
        const qrRecord = {
          id: crypto.randomUUID(),
          capsuleId,
          tokenHash: sha256Hex(rawToken),
          publicLabel,
          authorityPermissionConfirmed: true,
          status: "active",
          createdBy: user.id,
          createdAt: new Date().toISOString(),
        };
        store.data.qrCodes.push(qrRecord);
        await appendAuditLog(user.id, "qr_generated", "qr_code", qrRecord.id, { capsuleId });

        return sendJson(res, 201, {
          qrId: qrRecord.id,
          token: rawToken,
          payloadUrl: buildQrPayloadUrl(process.env.VITE_APP_ORIGIN || "http://localhost:5173", rawToken),
          publicLabel,
        });
      }

      if (method === "POST" && pathname === "/api/qr/resolve") {
        const body = await readJsonBody(req);
        const token = extractQrTokenFromScan(body.rawPayload || body.token || "");
        if (!token) {
          return sendJson(res, 400, {
            error: "Invalid or unsafe QR code payload. Only Ghost Street opaque tokens are accepted.",
          });
        }
        const hash = sha256Hex(token);
        const qr = store.data.qrCodes.find((q) => q.tokenHash === hash && q.status === "active");
        if (!qr) return sendJson(res, 404, { error: "QR plaque token not recognized or revoked." });

        const capsule = store.data.capsules.find((c) => c.id === qr.capsuleId);
        const creator = capsule ? store.data.profiles.find((p) => p.id === capsule.creatorId) : null;
        if (!capsule || !isCapsulePubliclyDiscoverable(capsule, creator)) {
          return sendJson(res, 403, { error: "Associated capsule is unavailable or pending moderation." });
        }

        let discovery = user
          ? store.data.discoveries.find((d) => d.capsuleId === capsule.id && d.userId === user.id)
          : null;
        if (user && !discovery) {
          discovery = {
            id: crypto.randomUUID(),
            capsuleId: capsule.id,
            userId: user.id,
            discoveredAt: new Date().toISOString(),
            unlockedAt: null,
            discoveryMethod: "qr_token",
          };
          store.data.discoveries.push(discovery);
          await store.persist();
        }

        return sendJson(res, 200, {
          capsuleId: capsule.id,
          title: capsule.title,
          publicLabel: qr.publicLabel,
          isDemo: capsule.isDemo,
        });
      }

      // ------------------------------------------------------------------
      // REPORTS, APPEALS, BLOCKS, GRIEVANCES
      // ------------------------------------------------------------------
      if (method === "POST" && pathname === "/api/reports") {
        const body = await readJsonBody(req);
        const categoryCode = String(body.categoryCode || "");
        const description = String(body.description || "").trim();
        const cat = PROHIBITED_CATEGORIES.find((c) => c.code === categoryCode);
        if (!cat) return sendJson(res, 400, { error: "Select a valid prohibited content category." });
        if (description.length < 5 || description.length > 1000) {
          return sendJson(res, 400, { error: "Description must be 5 to 1000 characters." });
        }

        const isCritical = cat.severity === "critical_legal_escalation";
        const report = {
          id: crypto.randomUUID(),
          reporterId: user?.id || null,
          capsuleId: body.capsuleId || null,
          hintId: body.hintId || null,
          reportedUserId: body.reportedUserId || null,
          categoryCode,
          reason: cat.label,
          description,
          status: isCritical ? "urgent_quarantine" : "open",
          createdAt: new Date().toISOString(),
        };
        store.data.reports.push(report);

        // Immediately hide content under urgent review
        if (isCritical && report.capsuleId) {
          const cap = store.data.capsules.find((c) => c.id === report.capsuleId);
          if (cap) cap.underUrgentReview = true;
        }
        await appendAuditLog(user?.id || null, "report_filed", "report", report.id, {
          categoryCode,
          urgentQuarantine: isCritical,
        });

        return sendJson(res, 201, {
          report,
          urgentQuarantined: isCritical,
        });
      }

      if (method === "POST" && pathname === "/api/appeals") {
        if (!user) return sendJson(res, 401, { error: "Login required." });
        const body = await readJsonBody(req);
        const appealReason = String(body.appealReason || "").trim();
        if (appealReason.length < 10) {
          return sendJson(res, 400, { error: "Provide at least 10 characters explaining your appeal." });
        }
        const appeal = {
          id: crypto.randomUUID(),
          capsuleId: body.capsuleId || null,
          appellantId: user.id,
          appealReason,
          status: "pending",
          createdAt: new Date().toISOString(),
        };
        store.data.appeals.push(appeal);
        await store.persist();
        return sendJson(res, 201, { appeal });
      }

      if (method === "POST" && pathname === "/api/blocks") {
        if (!user) return sendJson(res, 401, { error: "Login required." });
        const body = await readJsonBody(req);
        const blockedUserId = String(body.blockedUserId || "");
        if (!blockedUserId || blockedUserId === user.id) {
          return sendJson(res, 400, { error: "Invalid user to block." });
        }
        if (!store.data.userBlocks.some((b) => b.blockerId === user.id && b.blockedUserId === blockedUserId)) {
          store.data.userBlocks.push({
            blockerId: user.id,
            blockedUserId,
            createdAt: new Date().toISOString(),
          });
          await store.persist();
        }
        return sendJson(res, 201, { ok: true });
      }

      if (method === "POST" && pathname === "/api/grievances") {
        const body = await readJsonBody(req);
        const contactEmail = String(body.contactEmail || "").trim();
        const subject = String(body.subject || "").trim();
        const category = String(body.category || "dpdp_data_rights");
        const message = String(body.message || "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
          return sendJson(res, 400, { error: "Valid contact email required." });
        }
        if (subject.length < 4 || message.length < 10) {
          return sendJson(res, 400, { error: "Subject and detailed grievance message are required." });
        }
        const grievance = {
          id: crypto.randomUUID(),
          userId: user?.id || null,
          contactEmail,
          subject,
          category,
          message,
          status: "received",
          createdAt: new Date().toISOString(),
        };
        store.data.grievances.push(grievance);
        await store.persist();
        return sendJson(res, 201, { grievance });
      }

      // ------------------------------------------------------------------
      // ACCOUNT EXPORT & DELETION (DPDP ACT 2023)
      // ------------------------------------------------------------------
      if (method === "GET" && pathname === "/api/account/export") {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const exportBundle = {
          exportedAtUtc: new Date().toISOString(),
          profile: sanitizeProfile(user),
          createdCapsules: store.data.capsules.filter((c) => c.creatorId === user.id),
          discoveries: store.data.discoveries.filter((d) => d.userId === user.id),
          hints: store.data.hints.filter((h) => h.creatorId === user.id),
          grievances: store.data.grievances.filter((g) => g.userId === user.id),
        };
        return sendJson(res, 200, exportBundle);
      }

      if (method === "DELETE" && pathname === "/api/account") {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const body = await readJsonBody(req);
        if (body.confirmPhrase !== "DELETE MY GHOST STREET ACCOUNT") {
          return sendJson(res, 400, {
            error: 'Confirmation phrase must match "DELETE MY GHOST STREET ACCOUNT".',
          });
        }

        // Preserve capsules held under urgent legal escalation; delete all others
        const keptCapsules = [];
        for (const c of store.data.capsules) {
          if (c.creatorId === user.id && !c.underUrgentReview) {
            if (c.audio?.storagePath) await store.deleteAudioFile(c.audio.storagePath);
          } else {
            keptCapsules.push(c);
          }
        }
        store.data.capsules = keptCapsules;
        store.data.discoveries = store.data.discoveries.filter((d) => d.userId !== user.id);
        store.data.hints = store.data.hints.filter((h) => h.creatorId !== user.id);
        user.accountStatus = "deleted";
        user.displayName = "Deleted Account";
        user.email = `deleted-${user.id}@redacted.local`;
        user.passwordHash = hashPassword(crypto.randomBytes(32).toString("hex"));
        user.updatedAt = new Date().toISOString();
        await appendAuditLog(user.id, "account_deleted", "profile", user.id);

        return sendJson(
          res,
          200,
          { ok: true, message: "Your personal data and eligible capsules have been removed." },
          { "Set-Cookie": "gs_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" }
        );
      }

      // ------------------------------------------------------------------
      // ADMIN & MODERATION ENDPOINTS (STRICTLY ROLE-GATED)
      // ------------------------------------------------------------------
      if (pathname.startsWith("/api/admin/")) {
        if (!user) return sendJson(res, 401, { error: "Authentication required." });
        const adminOnlyRoutes = [
          "/api/admin/export-db",
          "/api/admin/launch-zones",
          "/api/admin/overview",
          "/api/admin/purge-expired",
        ];
        if (adminOnlyRoutes.includes(pathname) || pathname.startsWith("/api/admin/users/")) {
          if (!isAdmin(user)) {
            return sendJson(res, 403, { error: "Administrator privileges required." });
          }
        } else if (!isModOrAdmin(user)) {
          return sendJson(res, 403, { error: "Moderator or administrator privileges required." });
        }

        if (method === "POST" && pathname === "/api/admin/purge-expired") {
          const purged = await purgeExpiredOrCompletedCapsules(new Date());
          return sendJson(res, 200, purged);
        }

        if (method === "GET" && pathname === "/api/admin/overview") {
          const storage = await store.computeStorageStats();
          const capsules = store.data.capsules;
          const nowMs = Date.now();
          const settings = store.data.platformSettings || {
            strictModeration: false,
            autoStrictUserThreshold: 1000,
            maxActiveCapsulesPerUser: 5,
          };
          const totalUsers = store.data.profiles.length;
          const expiredOrMaxed = capsules.filter((c) => {
            if (c.isDemo) return false;
            const exp = c.unlockRule?.expiresAtUtc && nowMs >= new Date(c.unlockRule.expiresAtUtc).getTime();
            const maxed =
              c.unlockRule?.maxListeners !== null &&
              c.unlockRule?.maxListeners !== undefined &&
              Number(c.unlockRule?.listenerCount || 0) >= c.unlockRule.maxListeners;
            return Boolean(exp || maxed);
          }).length;
          return sendJson(res, 200, {
            serverNowUtc: new Date().toISOString(),
            stats: {
              totalCapsules: capsules.length,
              publishedCapsules: capsules.filter((c) => c.status === "published" && c.moderationStatus === "approved").length,
              pendingCapsules: capsules.filter((c) => c.moderationStatus === "pending_moderation").length,
              rejectedCapsules: capsules.filter((c) => c.moderationStatus === "rejected").length,
              totalDiscoveries: store.data.discoveries.length,
              openReports: store.data.reports.filter((r) => r.status === "open" || r.status === "urgent_quarantine").length,
              pendingHints: store.data.hints.filter((h) => h.moderationStatus === "pending_moderation").length,
              expiredOrMaxed,
            },
            storage,
            policyStatus: {
              strictModeration: Boolean(settings.strictModeration),
              autoStrictUserThreshold: Number(settings.autoStrictUserThreshold || 1000),
              maxActiveCapsulesPerUser: Number(settings.maxActiveCapsulesPerUser || 5),
              totalUsers,
              effectiveAutoPublish: !settings.strictModeration && totalUsers < Number(settings.autoStrictUserThreshold || 1000),
            },
            recentReports: store.data.reports.slice(-10).reverse(),
            launchZones: store.data.launchZones,
            profiles: store.data.profiles.map(sanitizeProfile),
          });
        }

        if (method === "GET" && pathname === "/api/admin/queue") {
          const pendingCapsules = store.data.capsules.filter(
            (c) => c.moderationStatus === "pending_moderation" || c.underUrgentReview
          );
          const allCapsules = store.data.capsules;
          const pendingHints = store.data.hints.filter((h) => h.moderationStatus === "pending_moderation");
          const reports = store.data.reports;
          const appeals = store.data.appeals;
          const auditLogs = store.data.auditLogs.slice(0, 100);
          return sendJson(res, 200, {
            pendingCapsules,
            allCapsules,
            pendingHints,
            reports,
            appeals,
            auditLogs,
            profiles: store.data.profiles.map(sanitizeProfile),
          });
        }

        const adminCapPatchMatch = /^\/api\/admin\/capsules\/([^/]+)$/.exec(pathname);
        if (method === "PATCH" && adminCapPatchMatch) {
          if (!isAdmin(user)) return sendJson(res, 403, { error: "Administrator role required." });
          const capsuleId = adminCapPatchMatch[1];
          const capsule = store.data.capsules.find((c) => c.id === capsuleId);
          if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });
          const body = await readJsonBody(req);
          const nowIso = new Date().toISOString();

          if (typeof body.title === "string" && body.title.trim().length >= 2) {
            capsule.title = body.title.trim().slice(0, 120);
          }
          if (typeof body.status === "string" && ["published", "unpublished", "draft", "archived"].includes(body.status)) {
            capsule.status = body.status;
            if (body.status === "published" && capsule.moderationStatus === "approved") {
              capsule.publishedAt = capsule.publishedAt || nowIso;
            }
          }
          if (typeof body.launchZoneId === "string" && body.launchZoneId) {
            capsule.launchZoneId = body.launchZoneId;
          }
          if (body.latitude !== undefined && body.longitude !== undefined) {
            const lat = Number(body.latitude);
            const lon = Number(body.longitude);
            if (!isValidCoordinate(lat, lon)) {
              return sendJson(res, 400, { error: "Invalid coordinates" });
            }
            capsule.location.latitude = lat;
            capsule.location.longitude = lon;
            capsule.location.safetyStatus = "verified_safe_public";
          }
          if (typeof body.unlockType === "string") {
            if (body.unlockType === "one_year") {
              capsule.unlockRule = {
                ...capsule.unlockRule,
                unlockType: "one_year",
                unlockAtUtc: computeAnniversaryUnlockUtc(capsule.createdAt, 1, capsule.location?.timezone || "Asia/Kolkata").unlockAtUtc,
              };
            } else if (body.unlockType === "three_year") {
              capsule.unlockRule = {
                ...capsule.unlockRule,
                unlockType: "three_year",
                unlockAtUtc: computeAnniversaryUnlockUtc(capsule.createdAt, 3, capsule.location?.timezone || "Asia/Kolkata").unlockAtUtc,
              };
            } else if (body.unlockType === "time_window") {
              capsule.unlockRule = {
                ...capsule.unlockRule,
                unlockType: "time_window",
                startTime: body.startTime || "01:00",
                endTime: body.endTime || "03:00",
              };
            } else if (body.unlockType === "weather") {
              capsule.unlockRule = {
                ...capsule.unlockRule,
                unlockType: "weather",
                weatherCondition: body.weatherCondition === "fog" ? "fog" : "rain",
              };
            } else if (body.unlockType === "always") {
              capsule.unlockRule = {
                ...capsule.unlockRule,
                unlockType: "always",
                unlockAtUtc: null,
              };
            }
          }
          capsule.updatedAt = nowIso;
          await appendAuditLog(user.id, "admin_capsule_updated", "capsule", capsuleId);
          return sendJson(res, 200, { capsule });
        }

        const modCapMatch = /^\/api\/admin\/moderation\/([^/]+)$/.exec(pathname);
        if (method === "POST" && modCapMatch) {
          const capsuleId = modCapMatch[1];
          const capsule = store.data.capsules.find((c) => c.id === capsuleId);
          if (!capsule) return sendJson(res, 404, { error: "Capsule not found." });

          const body = await readJsonBody(req);
          const decision = String(body.decision || "");
          const reason = String(body.reason || "").trim();
          if (!["approved", "rejected", "changes_requested", "removed"].includes(decision)) {
            return sendJson(res, 400, { error: "Invalid moderation decision." });
          }
          if (reason.length < 3) {
            return sendJson(res, 400, { error: "Moderation decision requires a recorded reason." });
          }

          const nowIso = new Date().toISOString();
          capsule.moderationStatus = decision;
          capsule.underUrgentReview = false;
          if (decision === "approved") {
            capsule.status = "published";
            capsule.publishedAt = capsule.publishedAt || nowIso;
            if (capsule.location) capsule.location.safetyStatus = "verified_safe_public";
            // Move pending audio to approved directory locally
            if (capsule.audio?.storagePath?.startsWith("pending/")) {
              const bytes = await store.readAudioFile(capsule.audio.storagePath);
              const newRelPath = capsule.audio.storagePath.replace(/^pending\//, "approved/");
              await store.writeAudioFile(newRelPath, bytes);
              await store.deleteAudioFile(capsule.audio.storagePath);
              capsule.audio.storagePath = newRelPath;
            }
          } else if (decision === "removed") {
            capsule.status = "unpublished";
          } else {
            capsule.status = "draft";
          }
          capsule.updatedAt = nowIso;

          store.data.moderationReviews.push({
            id: crypto.randomUUID(),
            capsuleId,
            moderatorId: user.id,
            decision,
            reason,
            reviewedAt: nowIso,
          });
          await appendAuditLog(user.id, `moderation_${decision}`, "capsule", capsuleId, { reason });
          return sendJson(res, 200, { capsule });
        }

        const modHintMatch = /^\/api\/admin\/hints\/([^/]+)$/.exec(pathname);
        if (method === "POST" && modHintMatch) {
          const hintId = modHintMatch[1];
          const hint = store.data.hints.find((h) => h.id === hintId);
          if (!hint) return sendJson(res, 404, { error: "Hint not found." });
          const body = await readJsonBody(req);
          if (!["approved", "rejected", "removed"].includes(body.decision)) {
            return sendJson(res, 400, { error: "Invalid hint decision." });
          }
          hint.moderationStatus = body.decision;
          await appendAuditLog(user.id, `hint_${body.decision}`, "hint", hintId);
          return sendJson(res, 200, { hint });
        }

        const userStatusMatch = /^\/api\/admin\/users\/([^/]+)\/status$/.exec(pathname);
        if (method === "POST" && userStatusMatch) {
          const targetId = userStatusMatch[1];
          const target = store.data.profiles.find((p) => p.id === targetId);
          if (!target) return sendJson(res, 404, { error: "User not found." });
          const body = await readJsonBody(req);
          const action = String(body.action || "");
          const reason = String(body.reason || "").trim();
          if (!["active", "suspended", "banned"].includes(action) || reason.length < 3) {
            return sendJson(res, 400, { error: "Valid status action and reason are required." });
          }
          target.accountStatus = action;
          target.updatedAt = new Date().toISOString();
          store.data.moderationActions.push({
            id: crypto.randomUUID(),
            targetUserId: targetId,
            action,
            reason,
            administratorId: user.id,
            createdAt: target.updatedAt,
          });
          await appendAuditLog(user.id, `user_status_${action}`, "profile", targetId, { reason });
          return sendJson(res, 200, { profile: sanitizeProfile(target) });
        }

        const userRoleMatch = /^\/api\/admin\/users\/([^/]+)\/role$/.exec(pathname);
        if (method === "POST" && userRoleMatch) {
          const targetId = userRoleMatch[1];
          const target = store.data.profiles.find((p) => p.id === targetId);
          if (!target) return sendJson(res, 404, { error: "User not found." });
          if (target.role === "admin") {
            return sendJson(res, 409, { error: "Admin roles cannot be modified here." });
          }
          const body = await readJsonBody(req);
          const role = String(body.role || "");
          const reason = String(body.reason || `Trusted status set to ${role}`).trim();
          if (!["user", "moderator"].includes(role)) {
            return sendJson(res, 400, { error: "Role must be 'user' or 'moderator'." });
          }
          target.role = role;
          target.updatedAt = new Date().toISOString();
          await appendAuditLog(user.id, `user_role_${role}`, "profile", targetId, { reason });
          await store.persist();
          return sendJson(res, 200, { profile: sanitizeProfile(target) });
        }

        if (method === "POST" && pathname === "/api/admin/policy") {
          const body = await readJsonBody(req);
          const strictModeration = Boolean(body.strictModeration);
          const autoStrictUserThreshold = Math.max(
            1,
            Math.min(100000, Math.floor(Number(body.autoStrictUserThreshold ?? 1000)))
          );
          store.data.platformSettings = {
            ...store.data.platformSettings,
            strictModeration,
            autoStrictUserThreshold,
            updatedAt: new Date().toISOString(),
          };
          await appendAuditLog(
            user.id,
            strictModeration ? "policy_strict_moderation_enabled" : "policy_early_launch_auto_publish_enabled",
            "platform_settings",
            "1",
            { strictModeration, autoStrictUserThreshold }
          );
          await store.persist();
          return sendJson(res, 200, { settings: store.data.platformSettings });
        }

        if (method === "POST" && pathname === "/api/admin/launch-zones") {
          const body = await readJsonBody(req);
          const name = String(body.name || "").trim();
          const city = String(body.city || "").trim();
          const centerLat = Number(body.centerLat);
          const centerLon = Number(body.centerLon);
          const radiusMeters = Number(body.radiusMeters || 1500);
          if (!name || !city || !isValidCoordinate(centerLat, centerLon)) {
            return sendJson(res, 400, { error: "Valid zone name, city, and coordinates are required." });
          }
          const zone = {
            id: crypto.randomUUID(),
            slug: `${city}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            name,
            city,
            country: "IN",
            centerLat,
            centerLon,
            radiusMeters: Math.max(100, Math.min(15000, radiusMeters)),
            isDemo: false,
            active: true,
            safetyNotes: String(body.safetyNotes || "Public pedestrian spaces only."),
            createdAt: new Date().toISOString(),
          };
          store.data.launchZones.push(zone);
          await appendAuditLog(user.id, "launch_zone_created", "launch_zone", zone.id, { name });
          return sendJson(res, 201, { zone });
        }

        if (method === "GET" && pathname === "/api/admin/export-db") {
          const exportPayload = {
            exportedAtUtc: new Date().toISOString(),
            profiles: store.data.profiles.map(sanitizeProfile),
            launchZones: store.data.launchZones,
            capsules: store.data.capsules,
            discoveries: store.data.discoveries,
            hints: store.data.hints,
            reports: store.data.reports,
            moderationReviews: store.data.moderationReviews,
            auditLogs: store.data.auditLogs,
          };
          await appendAuditLog(user.id, "admin_db_export", "system", "all");
          return sendJson(res, 200, exportPayload);
        }
      }

      return sendJson(res, 404, { error: "API route not found." });
    } catch (err) {
      const code = err?.statusCode || 500;
      return sendJson(res, code, { error: err?.message || "Internal server error" });
    }
  });

  server.ghostContext = {
    store,
    adminBootstrapToken,
    setSimulatedWeather(nextState) {
      simulatedWeatherState = nextState;
    },
  };

  return server;
}

// Run standalone when executed directly (`node server/index.mjs`)
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const port = Number(process.env.LOCAL_SERVER_PORT || 8787);
  const server = await createGhostServer();
  server.listen(port, "127.0.0.1", () => {
    const hasAdmin = server.ghostContext.store.data.profiles.some((p) => p.role === "admin");
    console.log(`[Ghost Street Local API] Listening on http://127.0.0.1:${port}`);
    if (!hasAdmin) {
      console.log(
        `[Ghost Street Setup] No admin account exists yet. To create the first admin locally, run:\n` +
          `  node scripts/bootstrap-admin.mjs --email admin@example.com --token ${server.ghostContext.adminBootstrapToken}`
      );
      if (!process.env.GHOST_ADMIN_BOOTSTRAP_TOKEN) {
        console.log(
          `[Ghost Street Setup] Or set GHOST_ADMIN_BOOTSTRAP_TOKEN in .env for deterministic bootstrap.`
        );
      }
    }
  });
}
