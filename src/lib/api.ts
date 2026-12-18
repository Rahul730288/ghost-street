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
    // ignore storage errors in private contexts
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof Uint8Array) && !(init.body instanceof Blob) && !headers.has("Content-Type") && init.body) {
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

export const ghostApi = {
  getMode(): "local" | "supabase" {
    return isSupabaseConfigured() ? "supabase" : "local";
  },

  async health() {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data: zones, error } = await sb.from("launch_zones").select("*").eq("active", true);
      if (error) {
        throw new Error(
          "Supabase database unavailable. Free-tier projects automatically pause after 7 days of inactivity — open Supabase Dashboard to unpause."
        );
      }
      return {
        ok: true,
        mode: "supabase",
        serverNowUtc: new Date().toISOString(),
        weatherProvider: "aviationweather",
        isProduction: true,
        hasAdminAccount: true,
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
      if (!p) return null;
      return {
        id: p.id,
        email: p.email_ref,
        displayName: p.display_name,
        role: p.role,
        accountStatus: p.account_status,
        adultConfirmed: p.adult_confirmed,
        audioConsentDefault: p.audio_consent_default,
        locationConsentGranted: p.location_consent_granted,
        weatherLookupConsent: p.weather_lookup_consent,
        createdAt: p.created_at,
      };
    }
    try {
      const res = await apiFetch<{ user: UserProfile }>("/auth/me");
      return res.user;
    } catch {
      return null;
    }
  },

  async updateProfile(patch: Partial<Pick<UserProfile, "displayName" | "audioConsentDefault" | "locationConsentGranted" | "weatherLookupConsent">>) {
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
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.functions.invoke("radar-scan", { body: params });
      if (error) throw new Error(error.message);
      return data as { serverNowUtc: string; demoMode: boolean; count: number; signals: RadarSignal[] };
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
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.functions.invoke("upload-capsule", { body: payload });
      if (error) throw new Error(error.message);
      return data as { capsule: CapsuleDetail; intakeScreen?: { automatedFlags: string[]; disclaimer: string } };
    }
    return apiFetch<{ capsule: CapsuleDetail; intakeScreen: { automatedFlags: string[]; disclaimer: string } }>(
      "/capsules",
      { method: "POST", body: JSON.stringify(payload) }
    );
  },

  async uploadCapsuleAudio(capsuleId: string, audioBlob: Blob, durationSeconds: number) {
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
    return data as { ok: boolean; audioMeta: { durationSeconds: number; mimeType: string; fileSizeBytes: number; checksumSha256: string } };
  },

  async getCapsule(capsuleId: string) {
    return apiFetch<{ serverNowUtc: string; capsule: CapsuleDetail }>(
      `/capsules/${encodeURIComponent(capsuleId)}`
    );
  },

  async unlockCapsule(capsuleId: string) {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.functions.invoke("unlock-capsule", { body: { capsuleId } });
      if (error) throw new Error(error.message);
      return data as { serverNowUtc: string; unlockEvaluation: UnlockEvaluationResult; audioAuthorized: boolean; signedAudioUrl?: string };
    }
    return apiFetch<{ serverNowUtc: string; unlockEvaluation: UnlockEvaluationResult; audioAuthorized: boolean; signedAudioUrl?: string }>(
      `/capsules/${encodeURIComponent(capsuleId)}/unlock`,
      { method: "POST" }
    );
  },

  async fetchProtectedAudioObjectUrl(capsuleId: string): Promise<string> {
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
    return apiFetch<{ serverNowUtc: string; capsules: CapsuleDetail[] }>("/capsules/mine");
  },

  async getMyDiscoveries() {
    return apiFetch<{
      serverNowUtc: string;
      items: Array<{
        discovery: { id: string; discoveredAt: string; unlockedAt: string | null; discoveryMethod: string };
        capsule: CapsuleDetail;
      }>;
    }>("/discoveries/mine");
  },

  async deleteCapsule(capsuleId: string) {
    return apiFetch<{ ok: boolean }>(`/capsules/${encodeURIComponent(capsuleId)}`, { method: "DELETE" });
  },

  async getHints() {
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
    return apiFetch<{ hint: unknown; message: string }>("/hints", {
      method: "POST",
      body: JSON.stringify({ capsuleId, hintText }),
    });
  },

  async generateQr(input: { capsuleId: string; publicLabel: string; authorityPermissionConfirmed: boolean }) {
    return apiFetch<{ qrId: string; token: string; payloadUrl: string; publicLabel: string }>("/qr/generate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async resolveQr(rawPayload: string) {
    return apiFetch<{ capsuleId: string; title: string; publicLabel: string; isDemo: boolean }>("/qr/resolve", {
      method: "POST",
      body: JSON.stringify({ rawPayload }),
    });
  },

  async fileReport(input: { capsuleId?: string; hintId?: string; reportedUserId?: string; categoryCode: string; description: string }) {
    return apiFetch<{ report: unknown; urgentQuarantined: boolean }>("/reports", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async fileAppeal(input: { capsuleId?: string; appealReason: string }) {
    return apiFetch<{ appeal: unknown }>("/appeals", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async submitGrievance(input: { contactEmail: string; subject: string; category: string; message: string }) {
    return apiFetch<{ grievance: { id: string; status: string; createdAt: string } }>("/grievances", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async exportAccountData() {
    return apiFetch<Record<string, unknown>>("/account/export");
  },

  async deleteAccount(confirmPhrase: string) {
    const res = await apiFetch<{ ok: boolean; message: string }>("/account", {
      method: "DELETE",
      body: JSON.stringify({ confirmPhrase }),
    });
    setAuthToken(null);
    return res;
  },

  async getAdminOverview() {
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
      recentReports: Array<{ id: string; reason: string; status: string; createdAt: string; capsuleId?: string }>;
      launchZones: LaunchZone[];
      profiles: UserProfile[];
    }>("/admin/overview");
  },

  async getModerationQueue() {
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

  async moderateCapsule(capsuleId: string, decision: "approved" | "rejected" | "changes_requested" | "removed", reason: string) {
    return apiFetch<{ capsule: unknown }>(`/admin/moderation/${encodeURIComponent(capsuleId)}`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    });
  },

  async moderateHint(hintId: string, decision: "approved" | "rejected" | "removed") {
    return apiFetch<{ hint: unknown }>(`/admin/hints/${encodeURIComponent(hintId)}`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },

  async setUserStatus(userId: string, action: "active" | "suspended" | "banned", reason: string) {
    return apiFetch<{ profile: UserProfile }>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    });
  },

  async createLaunchZone(input: { name: string; city: string; centerLat: number; centerLon: number; radiusMeters: number; safetyNotes: string }) {
    return apiFetch<{ zone: LaunchZone }>("/admin/launch-zones", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async exportAdminDatabase() {
    return apiFetch<Record<string, unknown>>("/admin/export-db");
  },

  async adminUpdateCapsule(capsuleId: string, patch: Record<string, unknown>) {
    return apiFetch<{ capsule: unknown }>(`/admin/capsules/${encodeURIComponent(capsuleId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },
};
