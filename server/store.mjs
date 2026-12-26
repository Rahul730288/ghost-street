import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { computeAnniversaryUnlockUtc } from "../shared/unlock.js";
import { generateProceduralWavBuffer } from "./audioSynth.mjs";

export function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function createInitialSeedData(nowIso) {
  const demoCuratorId = "00000000-0000-4000-8000-000000000010";
  const demoExplorerId = "00000000-0000-4000-8000-000000000011";

  const oneYearRule = computeAnniversaryUnlockUtc(nowIso, 1, "Asia/Kolkata");
  const threeYearRule = computeAnniversaryUnlockUtc(nowIso, 3, "Asia/Kolkata");
  const customFutureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const demoZones = [
    {
      id: "zone-indiranagar",
      slug: "bengaluru-indiranagar-heritage",
      name: "Indiranagar 12th Main Pedestrian Quarter",
      city: "Bengaluru",
      country: "IN",
      centerLat: 12.9716,
      centerLon: 77.6412,
      radiusMeters: 1800,
      isDemo: false,
      active: true,
      safetyNotes: "Public sidewalks, parks, and well-lit avenues only.",
      createdAt: nowIso,
    },
    {
      id: "zone-cubbon-demo",
      slug: "bengaluru-cubbon-demo-zone",
      name: "Cubbon Park & Church Street (Demo Signal Zone)",
      city: "Bengaluru",
      country: "IN",
      centerLat: 12.9763,
      centerLon: 77.5929,
      radiusMeters: 2000,
      isDemo: true,
      active: true,
      safetyNotes: "Demo Mode simulation zone containing clearly labelled fictional signals.",
      createdAt: nowIso,
    },
  ];

  // Fictional demo echoes placed around demo origin (12.9763, 77.5929) for interactive Demo Radar testing.
  // Clearly marked `isDemo: true` so fictional entries are never confused with real street recordings.
  const demoCapsules = [
    {
      id: "demo-cap-bench-memory",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "The Raincoat Under the Banyan Tree [Demo]",
      description:
        "Fictional demo echo: Two friends shelter from an October downpour near the old library steps and promise to return in five years.",
      category: "nostalgia",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "Listen closely near the stone bench.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.97641,
        longitude: 77.59294,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Origin · ~13m NE",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-bench-memory.wav",
        durationSeconds: 7,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "always",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: null,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "The old stone bench remembers October's first shower.",
      synthPreset: { durationSeconds: 7, baseFreq: 220, harmonicFreq: 277.18, pulseHz: 0.9 },
    },
    {
      id: "demo-cap-rain-tea",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Monsoon Kettle at Mile Marker Four [Demo]",
      description:
        "Fictional demo echo: A weather-locked note recorded during an evening drizzle. Opens only when rain is verified.",
      category: "memories",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "Wait for the sky to darken.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.97675,
        longitude: 77.59342,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~75m NE",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-rain-tea.wav",
        durationSeconds: 8,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "weather",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: "rain",
        unlockAtUtc: null,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Someone left a memory near the tea stall canopy.",
      synthPreset: { durationSeconds: 8, baseFreq: 196, harmonicFreq: 293.66, pulseHz: 1.4 },
    },
    {
      id: "demo-cap-night-shift",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Last Tram Before the Curfew Bell [Demo]",
      description:
        "Fictional demo echo: A quiet midnight confession unlocked only between 01:00 AM and 03:00 AM local time. Discover safely by day, listen at night.",
      category: "mystery",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "Discover in daylight; unlock from home after 1 AM.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.9752,
        longitude: 77.5919,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~160m SW",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-night-shift.wav",
        durationSeconds: 7,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "time_window",
        startTime: "01:00",
        endTime: "03:00",
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: null,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Listen where the avenue bends toward the iron gate.",
      synthPreset: { durationSeconds: 7, baseFreq: 146.83, harmonicFreq: 220, pulseHz: 0.6 },
    },
    {
      id: "demo-cap-fog-station",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Signalman's Lantern in January Mist [Demo]",
      description:
        "Fictional demo echo: A short urban folklore story sealed behind morning fog conditions.",
      category: "fiction",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "Opens when mist reduces street visibility.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.9776,
        longitude: 77.5921,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~170m NNW",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-fog-station.wav",
        durationSeconds: 6,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "weather",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: "fog",
        unlockAtUtc: null,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Count twelve flagstones past the postbox.",
      synthPreset: { durationSeconds: 6, baseFreq: 174.61, harmonicFreq: 261.63, pulseHz: 1.1 },
    },
    {
      id: "demo-cap-one-year",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Letter to Myself Next Winter [Demo]",
      description:
        "Fictional demo echo: Sealed for exactly one calendar year. Wait for the server countdown to reach zero.",
      category: "future_messages",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "If you found this early, bookmark the countdown.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.97625,
        longitude: 77.5941,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~130m E",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-one-year.wav",
        durationSeconds: 6,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "one_year",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: oneYearRule.unlockAtUtc,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Beneath the copper streetlamp beside the bookshop.",
      synthPreset: { durationSeconds: 6, baseFreq: 246.94, harmonicFreq: 369.99, pulseHz: 0.7 },
    },
    {
      id: "demo-cap-three-year",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Three Monsoons From Tonight [Demo]",
      description:
        "Fictional demo echo: Sealed for three full years at server time. Includes portable backup notice.",
      category: "secret_letters",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "For whoever remembers this corner in three years.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.9749,
        longitude: 77.5948,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~260m SE",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-three-year.wav",
        durationSeconds: 6,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "three_year",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: threeYearRule.unlockAtUtc,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Behind the faded painted milestone.",
      synthPreset: { durationSeconds: 6, baseFreq: 261.63, harmonicFreq: 392.0, pulseHz: 0.5 },
    },
    {
      id: "demo-cap-custom-date",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "Fourteen-Day Midnight Postcard [Demo]",
      description:
        "Fictional demo echo: Sealed until a custom future timestamp verified strictly on the server.",
      category: "history",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "Patience keeps the street alive.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.9781,
        longitude: 77.5944,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~255m NE",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-custom-date.wav",
        durationSeconds: 6,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "custom_date",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: customFutureDate,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Opposite the granite drinking fountain.",
      synthPreset: { durationSeconds: 6, baseFreq: 293.66, harmonicFreq: 440.0, pulseHz: 0.8 },
    },
    {
      id: "demo-cap-comedy-rickshaw",
      creatorId: demoCuratorId,
      launchZoneId: "zone-cubbon-demo",
      title: "The Philosopher Auto Driver on MG Road [Demo]",
      description:
        "Fictional demo echo: A light-hearted street comedy recording that opens immediately within 25 metres.",
      category: "humour",
      status: "published",
      moderationStatus: "approved",
      underUrgentReview: false,
      isDemo: true,
      isSyntheticAudio: false,
      syntheticDisclosure: null,
      rightsConsentConfirmed: true,
      publicLocationConfirmed: true,
      creatorSealNote: "No meter required.",
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
      location: {
        latitude: 12.97655,
        longitude: 77.59245,
        radiusMeters: 25,
        timezone: "Asia/Kolkata",
        locationLabelCoarse: "Demo Sector · ~55m WNW",
        safetyStatus: "verified_safe_public",
      },
      audio: {
        storagePath: "approved/demo/demo-cap-comedy-rickshaw.wav",
        durationSeconds: 6,
        mimeType: "audio/wav",
        fileSizeBytes: 0,
        checksumSha256: "",
      },
      unlockRule: {
        unlockType: "always",
        startTime: null,
        endTime: null,
        timezone: "Asia/Kolkata",
        weatherCondition: null,
        unlockAtUtc: null,
        unlockTimezone: "Asia/Kolkata",
      },
      hint: "Where three traffic cones guard a puddle.",
      synthPreset: { durationSeconds: 6, baseFreq: 329.63, harmonicFreq: 493.88, pulseHz: 1.8 },
    },
  ];

  const profiles = [
    {
      id: demoCuratorId,
      email: "curator@demo.ghoststreet.local",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")), // Locked non-login demo curator
      displayName: "Archivist (Demo Signal Curator)",
      role: "user",
      accountStatus: "active",
      adultConfirmed: true,
      audioConsentDefault: true,
      locationConsentGranted: false,
      weatherLookupConsent: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: demoExplorerId,
      email: "explorer@demo.ghoststreet.local",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      displayName: "Local Demo Explorer",
      role: "user",
      accountStatus: "active",
      adultConfirmed: true,
      audioConsentDefault: true,
      locationConsentGranted: false,
      weatherLookupConsent: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const hints = demoCapsules.map((c, idx) => ({
    id: `hint-demo-${idx + 1}`,
    capsuleId: c.id,
    creatorId: demoCuratorId,
    hintText: c.hint,
    moderationStatus: "approved",
    createdAt: nowIso,
  }));

  const qrCodes = [
    {
      id: "qr-demo-1",
      capsuleId: "demo-cap-bench-memory",
      tokenHash: sha256Hex("gsqr_v1_demo_banyan_bench_token_001"),
      publicLabel: "Demo Plaque #01 — Banyan Steps (Demo Only)",
      authorityPermissionConfirmed: true,
      status: "active",
      createdBy: demoCuratorId,
      createdAt: nowIso,
    },
  ];

  return {
    profiles,
    launchZones: demoZones,
    capsules: demoCapsules.map(({ hint: _h, synthPreset: _sp, ...rest }) => rest),
    _seedAudioSpecs: demoCapsules.map((c) => ({
      storagePath: c.audio.storagePath,
      capsuleId: c.id,
      preset: c.synthPreset,
    })),
    discoveries: [],
    hints,
    qrCodes,
    reports: [],
    moderationReviews: [],
    moderationActions: [],
    appeals: [],
    userBlocks: [],
    auditLogs: [],
    grievances: [],
    weatherCache: {},
    platformSettings: {
      strictModeration: false,
      autoStrictUserThreshold: 1000,
      maxActiveCapsulesPerUser: 5,
      updatedAt: nowIso,
    },
  };
}

export class LocalGhostStore {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.dbPath = path.join(this.dataDir, "db.json");
    this.storageDir = path.join(this.dataDir, "storage");
    this.data = null;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.mkdir(path.join(this.storageDir, "pending"), { recursive: true });
    await fs.mkdir(path.join(this.storageDir, "approved", "demo"), { recursive: true });

    let exists = false;
    try {
      await fs.access(this.dbPath);
      exists = true;
    } catch {
      exists = false;
    }

    if (!exists) {
      const nowIso = new Date().toISOString();
      const seeded = createInitialSeedData(nowIso);
      const specs = seeded._seedAudioSpecs;
      delete seeded._seedAudioSpecs;

      for (const spec of specs) {
        const wav = generateProceduralWavBuffer(spec.preset);
        const absPath = path.join(this.storageDir, spec.storagePath);
        await fs.mkdir(path.dirname(absPath), { recursive: true });
        await fs.writeFile(absPath, wav);
        const cap = seeded.capsules.find((c) => c.id === spec.capsuleId);
        if (cap) {
          cap.audio.fileSizeBytes = wav.length;
          cap.audio.checksumSha256 = sha256Hex(wav);
        }
      }

      this.data = seeded;
      await this.persist();
    } else {
      const raw = await fs.readFile(this.dbPath, "utf8");
      this.data = JSON.parse(raw);
      if (!this.data.platformSettings) {
        this.data.platformSettings = {
          strictModeration: false,
          autoStrictUserThreshold: 1000,
          maxActiveCapsulesPerUser: 5,
          updatedAt: new Date().toISOString(),
        };
      }
    }
  }

  async persist() {
    this.writeQueue = this.writeQueue.then(async () => {
      const tmp = `${this.dbPath}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.data, null, 2), "utf8");
      await fs.rename(tmp, this.dbPath);
    });
    return this.writeQueue;
  }

  getStorageAbsolutePath(relStoragePath) {
    const normalized = path.normalize(relStoragePath).replace(/^(\.\.(\/|\\|$))+/, "");
    const abs = path.resolve(this.storageDir, normalized);
    if (!abs.startsWith(this.storageDir)) {
      throw new Error("Invalid storage path traversal attempt");
    }
    return abs;
  }

  async writeAudioFile(relStoragePath, buffer) {
    const abs = this.getStorageAbsolutePath(relStoragePath);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buffer);
    return abs;
  }

  async readAudioFile(relStoragePath) {
    const abs = this.getStorageAbsolutePath(relStoragePath);
    return fs.readFile(abs);
  }

  async deleteAudioFile(relStoragePath) {
    try {
      const abs = this.getStorageAbsolutePath(relStoragePath);
      await fs.unlink(abs);
    } catch {
      // ignore missing file on cleanup
    }
  }

  async computeStorageStats() {
    let totalBytes = 0;
    let fileCount = 0;
    for (const c of this.data.capsules) {
      if (c.audio?.fileSizeBytes) {
        totalBytes += c.audio.fileSizeBytes;
        fileCount += 1;
      }
    }
    const freeLimitBytes = 1024 * 1024 * 1024; // 1 GB Supabase Free storage ceiling
    return {
      totalBytes,
      fileCount,
      freeLimitBytes,
      usagePercent: Number(((totalBytes / freeLimitBytes) * 100).toFixed(4)),
    };
  }
}
