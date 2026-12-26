import type { UnlockEvaluationResult, UnlockRuleRecord, WeatherStatus } from "@shared/unlock";
import type { CoarseSector, RadarSignalState } from "@shared/geo";
import { BACKEND_MODE, getSupabaseClient, isSupabaseConfigured } from "./supabaseClient";

export interface UserProfile {
  id: string;
  email?: string;
  displayName: string;
  role: "user" | "moderator" | "admin";
  accountStatus: "active" | "suspended" | "banned" | "deleted";
  adultConfirmed: boolean;
  audioConsentDefault: boolean;
  locationConsentGranted: boolean;
  weatherLookupConsent: boolean;
  createdAt: string;
}

export interface LaunchZone {
  id: string;
  slug: string;
  name: string;
  city: string;
  country: string;
  centerLat: number;
  centerLon: number;
  radiusMeters: number;
  isDemo: boolean;
  active: boolean;
  safetyNotes: string;
}

export interface RadarSignal {
  id: string;
  title: string;
  category: string;
  isDemo: boolean;
  coarseSector: CoarseSector;
  bandLabel: string;
  approxMeters: number | null;
  signalStrength: number;
  state: RadarSignalState;
  withinDiscoveryRange: boolean;
  discovered: boolean;
  unlocked: boolean;
  unlockType: string;
  unlockAtUtc?: string | null;
  weatherCondition?: string | null;
  maxListeners?: number | null;
  listenerCount?: number;
  remainingListeners?: number | null;
  expiresAtUtc?: string | null;
  hintPreview?: string | null;
}

export interface CapsuleDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  moderationStatus: string;
  underUrgentReview: boolean;
  isDemo: boolean;
  isSyntheticAudio: boolean;
  syntheticDisclosure?: string | null;
  creatorSealNote?: string | null;
  createdAt: string;
  publishedAt?: string | null;
  locationLabelCoarse: string;
  timezone: string;
  exactLocation?: {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    safetyStatus: string;
  } | null;
  audioMeta?: {
    durationSeconds: number;
    mimeType: string;
    fileSizeBytes: number;
  } | null;
  unlockRule: UnlockRuleRecord;
  unlockEvaluation: UnlockEvaluationResult | null;
  discovery?: {
    id: string;
    discoveredAt: string;
    unlockedAt: string | null;
    discoveryMethod: string;
  } | null;
  hints: Array<{
    id: string;
    hintText: string;
    moderationStatus: string;
    createdAt: string;
  }>;
  latestModerationReview?: {
    decision: string;
    reason: string;
    reviewedAt: string;
  } | null;
}

const TOKEN_STORAGE_KEY = "gs_local_token";
const LOCAL_API_BASE = (import.meta.env.VITE_LOCAL_API_URL as string) || "/api";

function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (
    !(init.body instanceof Uint8Array) &&
    !(init.body instanceof Blob) &&
    !headers.has("Content-Type") &&
    init.body
  ) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${LOCAL_API_BASE}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new Error(
      BACKEND_MODE === "supabase"
        ? "Backend unreachable. If using Supabase Free tier, verify your project is not paused due to 7-day inactivity."
        : "Local API server is unreachable. Run `npm run dev` to start both Vite and the local Ghost Street API."
    );
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

async function invokeEdge<T>(fnName: string, body?: Record<string, unknown>, method: "POST" | "GET" | "DELETE" = "POST"): Promise<T> {
  const sb = getSupabaseClient()!;
  const { data, error } = await sb.functions.invoke(fnName, { method, body });
  if (error) {
    let msg = error.message;
    const ctx = (error as unknown as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      const errJson = await ctx.json().catch(() => null);
      if (errJson?.error) msg = errJson.error;
    }
    throw new Error(msg);
  }
  return data as T;
}

function mapSupabaseProfile(p: Record<string, unknown>): UserProfile {
  return {
    id: String(p.id),
    email: p.email_ref ? String(p.email_ref) : undefined,
    displayName: String(p.display_name || "Street Explorer"),
    role: (p.role as UserProfile["role"]) || "user",
    accountStatus: (p.account_status as UserProfile["accountStatus"]) || "active",
    adultConfirmed: Boolean(p.adult_confirmed),
    audioConsentDefault: Boolean(p.audio_consent_default),
    locationConsentGranted: Boolean(p.location_consent_granted),
    weatherLookupConsent: Boolean(p.weather_lookup_consent),
    createdAt: String(p.created_at || new Date().toISOString()),
  };
}

export const ghostApi = {
  getMode(): "local" | "supabase" {
    return isSupabaseConfigured() ? "supabase" : "local";
  },

  async health() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const [{ data: zones, error }, settingsRes] = await Promise.all([
        sb.from("launch_zones").select("*").eq("active", true),
        sb.from("platform_settings").select("strict_moderation").eq("id", 1).maybeSingle(),
      ]);
      if (error) {
        throw new Error(
          "Supabase database unavailable. Free-tier projects pause automatically after 7 days of inactivity — open Supabase Dashboard to unpause."
        );
      }
      const strictMod = Boolean(settingsRes.data?.strict_moderation);
      return {
        ok: true,
        mode: "supabase",
        serverNowUtc: new Date().toISOString(),
        weatherProvider: "aviationweather",
        isProduction: true,
        hasAdminAccount: true,
        earlyLaunchAutoPublish: !strictMod,
        launchZones: (zones || []).map((z) => ({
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
        })) as LaunchZone[],
      };
    }
    return apiFetch<{
      ok: boolean;
      mode: string;
      serverNowUtc: string;
      weatherProvider: string;
      isProduction: boolean;
      hasAdminAccount: boolean;
      earlyLaunchAutoPublish?: boolean;
      launchZones: LaunchZone[];
    }>("/health");
  },

  async register(input: {
    email: string;
    password: string;
    displayName: string;
    adultConfirmed: boolean;
    audioConsentDefault?: boolean;
  }) {
    if (isSupabaseConfigured()) {
      if (!input.adultConfirmed) {
        throw new Error("Ghost Street is currently for users aged 18+ (DPDP Act 2023 compliance).");
      }
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            display_name: input.displayName,
            adult_confirmed: input.adultConfirmed,
          },
        },
      });
      if (error) throw new Error(error.message);
      if (data.session?.access_token) setAuthToken(data.session.access_token);
      return this.me();
    }
    const res = await apiFetch<{ user: UserProfile; token: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setAuthToken(res.token);
    return res.user;
  },

  async login(email: string, password: string) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      if (data.session?.access_token) setAuthToken(data.session.access_token);
      return this.me();
    }
    const res = await apiFetch<{ user: UserProfile; token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    return res.user;
  },

  async loginDevExplorer() {
    const res = await apiFetch<{ user: UserProfile; token: string }>("/auth/dev-explorer", {
      method: "POST",
    });
    setAuthToken(res.token);
    return res.user;
  },

  async bootstrapAdmin(input: {
    email: string;
    password: string;
    displayName: string;
    bootstrapToken: string;
  }) {
    const res = await apiFetch<{ user: UserProfile; token: string }>("/auth/bootstrap-admin", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setAuthToken(res.token);
    return res.user;
  },

  async logout() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      await sb.auth.signOut();
      setAuthToken(null);
      return;
    }
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } finally {
      setAuthToken(null);
    }
  },

  async me(): Promise<UserProfile | null> {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) return null;
      if (sessionData.session?.access_token) setAuthToken(sessionData.session.access_token);
      const { data: p } = await sb.from("profiles").select("*").eq("id", uid).single();
      return p ? mapSupabaseProfile(p) : null;
    }
    try {
      const res = await apiFetch<{ user: UserProfile }>("/auth/me");
      return res.user;
    } catch {
      return null;
    }
  },

  async updateProfile(
    patch: Partial<
      Pick<
        UserProfile,
        "displayName" | "audioConsentDefault" | "locationConsentGranted" | "weatherLookupConsent"
      >
    >
  ) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Authentication required.");
      const dbPatch: Record<string, unknown> = {};
      if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
      if (patch.audioConsentDefault !== undefined) dbPatch.audio_consent_default = patch.audioConsentDefault;
      if (patch.locationConsentGranted !== undefined) dbPatch.location_consent_granted = patch.locationConsentGranted;
      if (patch.weatherLookupConsent !== undefined) dbPatch.weather_lookup_consent = patch.weatherLookupConsent;
      const { data, error } = await sb.from("profiles").update(dbPatch).eq("id", uid).select().single();
      if (error || !data) throw new Error(error?.message || "Profile update failed");
      return mapSupabaseProfile(data);
    }
    const res = await apiFetch<{ user: UserProfile }>("/profile", {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return res.user;
  },

  async radarScan(params: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    demoMode: boolean;
  }) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ serverNowUtc: string; demoMode: boolean; count: number; signals: RadarSignal[] }>(
        "radar-scan",
        params
      );
    }
    return apiFetch<{ serverNowUtc: string; demoMode: boolean; count: number; signals: RadarSignal[] }>(
      "/radar/scan",
      {
        method: "POST",
        body: JSON.stringify(params),
      }
    );
  },

  async getWeatherStatus(lat: number, lon: number) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ serverNowUtc: string; weather: WeatherStatus }>("weather-status", { lat, lon });
    }
    return apiFetch<{ serverNowUtc: string; weather: WeatherStatus }>(
      `/weather/status?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
    );
  },

  async simulateLocalWeather(input: { isRaining: boolean; isFoggy: boolean; severeWeatherWarning?: boolean }) {
    return apiFetch<{ weather: WeatherStatus }>("/dev/simulate-weather", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async createCapsule(payload: Record<string, unknown>) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ capsule: CapsuleDetail; intakeScreen?: { automatedFlags: string[]; disclaimer: string } }>(
        "upload-capsule",
        payload
      );
    }
    return apiFetch<{ capsule: CapsuleDetail; intakeScreen: { automatedFlags: string[]; disclaimer: string } }>(
      "/capsules",
      { method: "POST", body: JSON.stringify(payload) }
    );
  },

  async uploadCapsuleAudio(capsuleId: string, audioBlob: Blob, durationSeconds: number) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Login required.");
      const ext = audioBlob.type.includes("wav")
        ? "wav"
        : audioBlob.type.includes("ogg")
          ? "ogg"
          : audioBlob.type.includes("mp4")
            ? "m4a"
            : audioBlob.type.includes("mpeg")
              ? "mp3"
              : "webm";
      const storagePath = `pending/${uid}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await sb.storage
        .from("capsule-audio-private")
        .upload(storagePath, audioBlob, { contentType: audioBlob.type || "audio/webm", upsert: false });
      if (upErr) throw new Error(upErr.message);

      const buf = await audioBlob.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      const checksumSha256 = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      return invokeEdge<{
        ok: boolean;
        publishedImmediately?: boolean;
        heldByIntakeSafety?: boolean;
        audioMeta: { durationSeconds: number; mimeType: string; fileSizeBytes: number; checksumSha256: string };
      }>("upload-capsule", {
        action: "register_audio",
        capsuleId,
        storagePath,
        durationSeconds,
        mimeType: audioBlob.type || "audio/webm",
        fileSizeBytes: audioBlob.size,
        checksumSha256,
      });
    }

    const token = getToken();
    const res = await fetch(`${LOCAL_API_BASE}/capsules/${encodeURIComponent(capsuleId)}/audio`, {
      method: "PUT",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": audioBlob.type || "audio/webm",
        "X-Audio-Duration": String(Math.max(1, Math.round(durationSeconds))),
      },
      credentials: "include",
      body: audioBlob,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Audio upload failed");
    return data as {
      ok: boolean;
      publishedImmediately?: boolean;
      heldByIntakeSafety?: boolean;
      audioMeta: { durationSeconds: number; mimeType: string; fileSizeBytes: number; checksumSha256: string };
    };
  },

  async getCapsule(capsuleId: string) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ serverNowUtc: string; capsule: CapsuleDetail }>("capsule-detail", { capsuleId });
    }
    return apiFetch<{ serverNowUtc: string; capsule: CapsuleDetail }>(
      `/capsules/${encodeURIComponent(capsuleId)}`
    );
  },

  async unlockCapsule(capsuleId: string) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{
        serverNowUtc: string;
        unlockEvaluation: UnlockEvaluationResult;
        audioAuthorized: boolean;
        signedAudioUrl?: string;
      }>("unlock-capsule", { capsuleId });
    }
    return apiFetch<{
      serverNowUtc: string;
      unlockEvaluation: UnlockEvaluationResult;
      audioAuthorized: boolean;
      signedAudioUrl?: string;
    }>(`/capsules/${encodeURIComponent(capsuleId)}/unlock`, { method: "POST" });
  },

  async fetchProtectedAudioObjectUrl(capsuleId: string): Promise<string> {
    if (isSupabaseConfigured()) {
      const unlockRes = await this.unlockCapsule(capsuleId);
      if (!unlockRes.signedAudioUrl) {
        throw new Error("Audio file is unavailable for this capsule.");
      }
      if (unlockRes.signedAudioUrl.startsWith("data:")) {
        return unlockRes.signedAudioUrl;
      }
      const res = await fetch(unlockRes.signedAudioUrl);
      if (!res.ok) throw new Error("Could not download signed audio stream.");
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    }

    const token = getToken();
    const res = await fetch(`${LOCAL_API_BASE}/capsules/${encodeURIComponent(capsuleId)}/audio`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || `Audio access denied (${res.status})`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async getMyCapsules() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Authentication required.");
      const { data, error } = await sb
        .from("capsules")
        .select("*, capsule_unlock_rules(*), capsule_audio(*), capsule_hints(*), moderation_reviews(*)")
        .eq("creator_id", uid)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);

      const capsules: CapsuleDetail[] = (data || []).map((c) => {
        const rule = c.capsule_unlock_rules || {};
        const audio = c.capsule_audio;
        const reviews = c.moderation_reviews || [];
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          category: c.category,
          status: c.status,
          moderationStatus: c.moderation_status,
          underUrgentReview: c.under_urgent_review,
          isDemo: c.is_demo,
          isSyntheticAudio: c.is_synthetic_audio,
          syntheticDisclosure: c.synthetic_disclosure,
          creatorSealNote: c.creator_seal_note,
          createdAt: c.created_at,
          publishedAt: c.published_at,
          locationLabelCoarse: "Your selected public spot",
          timezone: rule.timezone || "Asia/Kolkata",
          audioMeta: audio
            ? {
                durationSeconds: audio.duration_seconds,
                mimeType: audio.mime_type,
                fileSizeBytes: audio.file_size_bytes,
              }
            : null,
          unlockRule: {
            unlockType: rule.unlock_type || "always",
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
          },
          unlockEvaluation: null,
          hints: (c.capsule_hints || []).map((h: Record<string, unknown>) => ({
            id: String(h.id),
            hintText: String(h.hint_text),
            moderationStatus: String(h.moderation_status),
            createdAt: String(h.created_at),
          })),
          latestModerationReview: reviews.length
            ? {
                decision: reviews[reviews.length - 1].decision,
                reason: reviews[reviews.length - 1].reason,
                reviewedAt: reviews[reviews.length - 1].reviewed_at,
              }
            : null,
        };
      });
      return { serverNowUtc: new Date().toISOString(), capsules };
    }
    return apiFetch<{ serverNowUtc: string; capsules: CapsuleDetail[] }>("/capsules/mine");
  },

  async getMyDiscoveries() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Authentication required.");
      const { data, error } = await sb
        .from("capsule_discoveries")
        .select("*, capsules(*, capsule_unlock_rules(*))")
        .eq("user_id", uid)
        .order("discovered_at", { ascending: false });
      if (error) throw new Error(error.message);
      const items = (data || [])
        .filter((d) => Boolean(d.capsules))
        .map((d) => {
          const c = d.capsules;
          const rule = c.capsule_unlock_rules || {};
          return {
            discovery: {
              id: d.id,
              discoveredAt: d.discovered_at,
              unlockedAt: d.unlocked_at,
              discoveryMethod: d.discovery_method,
            },
            capsule: {
              id: c.id,
              title: c.title,
              description: c.description,
              category: c.category,
              status: c.status,
              moderationStatus: c.moderation_status,
              underUrgentReview: c.under_urgent_review,
              isDemo: c.is_demo,
              isSyntheticAudio: c.is_synthetic_audio,
              syntheticDisclosure: c.synthetic_disclosure,
              creatorSealNote: c.creator_seal_note,
              createdAt: c.created_at,
              publishedAt: c.published_at,
              locationLabelCoarse: "Discovered Street Zone",
              timezone: rule.timezone || "Asia/Kolkata",
              unlockRule: {
                unlockType: rule.unlock_type || "always",
                startTime: rule.start_time,
                endTime: rule.end_time,
                timezone: rule.timezone,
                weatherCondition: rule.weather_condition,
                unlockAtUtc: rule.unlock_at_utc,
                unlockTimezone: rule.unlock_timezone,
              },
              unlockEvaluation: null,
              hints: [],
            } as CapsuleDetail,
          };
        });
      return { serverNowUtc: new Date().toISOString(), items };
    }
    return apiFetch<{
      serverNowUtc: string;
      items: Array<{
        discovery: { id: string; discoveredAt: string; unlockedAt: string | null; discoveryMethod: string };
        capsule: CapsuleDetail;
      }>;
    }>("/discoveries/mine");
  },

  async deleteCapsule(capsuleId: string) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ ok: boolean }>("upload-capsule", {
        action: "delete_capsule",
        capsuleId,
      });
    }
    return apiFetch<{ ok: boolean }>(`/capsules/${encodeURIComponent(capsuleId)}`, { method: "DELETE" });
  },

  async purgeExpiredCapsules() {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ purgedCount: number; freedBytes: number }>("admin-moderation", {
        action: "purge_expired",
      });
    }
    return apiFetch<{ purgedCount: number; freedBytes: number }>("/admin/purge-expired", {
      method: "POST",
    });
  },

  async getHints() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data, error } = await sb
        .from("capsule_hints")
        .select("*, capsules(title, category, is_demo)")
        .eq("moderation_status", "approved")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return {
        hints: (data || []).map((h) => ({
          id: h.id,
          capsuleId: h.capsule_id,
          hintText: h.hint_text,
          capsuleTitle: h.capsules?.title || "Echo",
          capsuleCategory: h.capsules?.category || "mystery",
          locationLabelCoarse: "Public street zone",
          isDemo: Boolean(h.capsules?.is_demo),
          createdAt: h.created_at,
        })),
      };
    }
    return apiFetch<{
      hints: Array<{
        id: string;
        capsuleId: string;
        hintText: string;
        capsuleTitle: string;
        capsuleCategory: string;
        locationLabelCoarse: string;
        isDemo: boolean;
        createdAt: string;
      }>;
    }>("/hints");
  },

  async submitHint(capsuleId: string, hintText: string) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Login required.");
      const { data, error } = await sb
        .from("capsule_hints")
        .insert({ capsule_id: capsuleId, creator_id: uid, hint_text: hintText, moderation_status: "pending_moderation" })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { hint: data, message: "Hint submitted for moderation review before public listing." };
    }
    return apiFetch<{ hint: unknown; message: string }>("/hints", {
      method: "POST",
      body: JSON.stringify({ capsuleId, hintText }),
    });
  },

  async generateQr(input: { capsuleId: string; publicLabel: string; authorityPermissionConfirmed: boolean }) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ qrId: string; token: string; payloadUrl: string; publicLabel: string }>("qr-resolve", {
        action: "generate",
        ...input,
        origin: window.location.origin,
      });
    }
    return apiFetch<{ qrId: string; token: string; payloadUrl: string; publicLabel: string }>("/qr/generate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async resolveQr(rawPayload: string) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ capsuleId: string; title: string; publicLabel: string; isDemo: boolean }>("qr-resolve", {
        rawPayload,
      });
    }
    return apiFetch<{ capsuleId: string; title: string; publicLabel: string; isDemo: boolean }>("/qr/resolve", {
      method: "POST",
      body: JSON.stringify({ rawPayload }),
    });
  },

  async fileReport(input: {
    capsuleId?: string;
    hintId?: string;
    reportedUserId?: string;
    categoryCode: string;
    description: string;
  }) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Sign in to file a report, or use Contact & Grievance for anonymous takedown requests.");
      const critical = ["csam_csae", "minor_sexual_material", "violence_threats", "suicide_self_harm", "terrorism_extremism"].includes(
        input.categoryCode
      );
      const { data, error } = await sb
        .from("reports")
        .insert({
          reporter_id: uid,
          capsule_id: input.capsuleId || null,
          hint_id: input.hintId || null,
          reported_user_id: input.reportedUserId || null,
          category_code: input.categoryCode,
          reason: input.categoryCode,
          description: input.description,
          status: critical ? "urgent_quarantine" : "open",
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { report: data, urgentQuarantined: critical };
    }
    return apiFetch<{ report: unknown; urgentQuarantined: boolean }>("/reports", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async fileAppeal(input: { capsuleId?: string; appealReason: string }) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) throw new Error("Login required.");
      const { data, error } = await sb
        .from("moderation_appeals")
        .insert({ capsule_id: input.capsuleId || null, appellant_id: uid, appeal_reason: input.appealReason })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { appeal: data };
    }
    return apiFetch<{ appeal: unknown }>("/appeals", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async submitGrievance(input: { contactEmail: string; subject: string; category: string; message: string }) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: sessionData } = await sb.auth.getSession();
      const uid = sessionData.session?.user?.id || null;
      const { data, error } = await sb
        .from("grievances")
        .insert({
          user_id: uid,
          contact_email: input.contactEmail,
          subject: input.subject,
          category: input.category,
          message: input.message,
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || "Failed to record grievance");
      return { grievance: { id: data.id, status: data.status, createdAt: data.created_at } };
    }
    return apiFetch<{ grievance: { id: string; status: string; createdAt: string } }>("/grievances", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async exportAccountData() {
    if (isSupabaseConfigured()) {
      return invokeEdge<Record<string, unknown>>("account-export-delete", undefined, "GET");
    }
    return apiFetch<Record<string, unknown>>("/account/export");
  },

  async deleteAccount(confirmPhrase: string) {
    if (isSupabaseConfigured()) {
      const res = await invokeEdge<{ ok: boolean }>("account-export-delete", { confirmPhrase }, "DELETE");
      await this.logout();
      return { ok: res.ok, message: "Your personal data and eligible capsules have been deleted." };
    }
    const res = await apiFetch<{ ok: boolean; message: string }>("/account", {
      method: "DELETE",
      body: JSON.stringify({ confirmPhrase }),
    });
    setAuthToken(null);
    return res;
  },

  async getAdminOverview() {
    if (isSupabaseConfigured()) {
      return invokeEdge<{
        serverNowUtc: string;
        stats: {
          totalCapsules: number;
          publishedCapsules: number;
          pendingCapsules: number;
          rejectedCapsules: number;
          totalDiscoveries: number;
          openReports: number;
          pendingHints: number;
          expiredOrMaxed?: number;
        };
        storage: { totalBytes: number; fileCount: number; freeLimitBytes: number; usagePercent: number };
        policyStatus?: {
          strictModeration: boolean;
          autoStrictUserThreshold: number;
          maxActiveCapsulesPerUser: number;
          totalUsers: number;
          effectiveAutoPublish: boolean;
        };
        recentReports: Array<{ id: string; reason: string; status: string; createdAt: string; capsuleId?: string }>;
        launchZones: LaunchZone[];
        profiles: UserProfile[];
      }>("admin-moderation", { action: "overview" });
    }
    return apiFetch<{
      serverNowUtc: string;
      stats: {
        totalCapsules: number;
        publishedCapsules: number;
        pendingCapsules: number;
        rejectedCapsules: number;
        totalDiscoveries: number;
        openReports: number;
        pendingHints: number;
      };
      storage: {
        totalBytes: number;
        fileCount: number;
        freeLimitBytes: number;
        usagePercent: number;
      };
      policyStatus?: {
        strictModeration: boolean;
        autoStrictUserThreshold: number;
        maxActiveCapsulesPerUser: number;
        totalUsers: number;
        effectiveAutoPublish: boolean;
      };
      recentReports: Array<{ id: string; reason: string; status: string; createdAt: string; capsuleId?: string }>;
      launchZones: LaunchZone[];
      profiles: UserProfile[];
    }>("/admin/overview");
  },

  async setPlatformSettings(input: { strictModeration: boolean; autoStrictUserThreshold?: number }) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ settings: Record<string, unknown> }>("admin-moderation", {
        action: "set_platform_settings",
        ...input,
      });
    }
    return apiFetch<{ settings: Record<string, unknown> }>("/admin/policy", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async getModerationQueue() {
    if (isSupabaseConfigured()) {
      return invokeEdge<{
        pendingCapsules: Array<Record<string, unknown>>;
        allCapsules: Array<Record<string, unknown>>;
        pendingHints: Array<{ id: string; capsuleId: string; hintText: string; createdAt: string }>;
        reports: Array<{ id: string; capsuleId?: string; categoryCode: string; reason: string; description: string; status: string; createdAt: string }>;
        appeals: Array<{ id: string; capsuleId?: string; appealReason: string; status: string; createdAt: string }>;
        auditLogs: Array<{ id: string; actorId: string | null; action: string; entityType: string; entityId: string; createdAt: string }>;
        profiles: UserProfile[];
      }>("admin-moderation", { action: "queue" });
    }
    return apiFetch<{
      pendingCapsules: Array<Record<string, unknown>>;
      allCapsules: Array<Record<string, unknown>>;
      pendingHints: Array<{ id: string; capsuleId: string; hintText: string; createdAt: string }>;
      reports: Array<{ id: string; capsuleId?: string; categoryCode: string; reason: string; description: string; status: string; createdAt: string }>;
      appeals: Array<{ id: string; capsuleId?: string; appealReason: string; status: string; createdAt: string }>;
      auditLogs: Array<{ id: string; actorId: string | null; action: string; entityType: string; entityId: string; createdAt: string }>;
      profiles: UserProfile[];
    }>("/admin/queue");
  },

  async moderateCapsule(
    capsuleId: string,
    decision: "approved" | "rejected" | "changes_requested" | "removed",
    reason: string
  ) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ capsule: unknown }>("admin-moderation", {
        action: "moderate_capsule",
        capsuleId,
        decision,
        reason,
      });
    }
    return apiFetch<{ capsule: unknown }>(`/admin/moderation/${encodeURIComponent(capsuleId)}`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    });
  },

  async moderateHint(hintId: string, decision: "approved" | "rejected" | "removed") {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ hint: unknown }>("admin-moderation", {
        action: "moderate_hint",
        hintId,
        decision,
      });
    }
    return apiFetch<{ hint: unknown }>(`/admin/hints/${encodeURIComponent(hintId)}`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },

  async setUserStatus(userId: string, action: "active" | "suspended" | "banned", reason: string) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ profile: UserProfile }>("admin-moderation", {
        action: "suspend_or_ban_user",
        targetUserId: userId,
        accountStatus: action,
        reason,
      });
    }
    return apiFetch<{ profile: UserProfile }>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    });
  },

  async setUserRole(userId: string, role: "user" | "moderator", reason = "Trusted creator role update") {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ profile: UserProfile }>("admin-moderation", {
        action: "set_user_role",
        targetUserId: userId,
        role,
        reason,
      });
    }
    return apiFetch<{ profile: UserProfile }>(`/admin/users/${encodeURIComponent(userId)}/role`, {
      method: "POST",
      body: JSON.stringify({ role, reason }),
    });
  },

  async createLaunchZone(input: {
    name: string;
    city: string;
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
    safetyNotes: string;
  }) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ zone: LaunchZone }>("admin-moderation", {
        action: "create_launch_zone",
        ...input,
      });
    }
    return apiFetch<{ zone: LaunchZone }>("/admin/launch-zones", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async exportAdminDatabase() {
    if (isSupabaseConfigured()) {
      return invokeEdge<Record<string, unknown>>("admin-moderation", { action: "export_db" });
    }
    return apiFetch<Record<string, unknown>>("/admin/export-db");
  },

  async adminUpdateCapsule(capsuleId: string, patch: Record<string, unknown>) {
    if (isSupabaseConfigured()) {
      return invokeEdge<{ capsule: unknown }>("admin-moderation", {
        action: "update_capsule",
        capsuleId,
        patch,
      });
    }
    return apiFetch<{ capsule: unknown }>(`/admin/capsules/${encodeURIComponent(capsuleId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },
};
