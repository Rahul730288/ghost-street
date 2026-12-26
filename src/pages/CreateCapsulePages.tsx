import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarClock,
  CheckCircle2,
  CloudRain,
  Cloud,
  CloudFog,
  Clock,
  MapPin,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sun,
  Timer,
  Trash2,
  Upload,
  Users,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { CAPSULE_CATEGORIES } from "@shared/moderation";
import {
  ALLOWED_AUDIO_MIME_TYPES,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  validateAudioUpload,
} from "@shared/audioValidation";
import {
  computeAnniversaryUnlockUtc,
  computeDurationUnlockUtc,
  computeExpiryUtc,
  type UnlockType,
} from "@shared/unlock";
import { weatherConditionLabel } from "@shared/weather";
import { useAuth } from "@/context/AuthContext";
import { useCapsuleComposer } from "@/context/CapsuleComposerContext";
import { useWorld } from "@/context/WorldContext";
import { ghostApi } from "@/lib/api";
import { AudioRecorderStudio } from "@/components/AudioRecorderStudio";
import { AudioWaveformPlayer } from "@/components/AudioWaveformPlayer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

function ComposerSubNav({ active }: { active: string }) {
  const tabs = [
    { key: "hub", to: "/create", label: "Studio" },
    { key: "record", to: "/create/record", label: "Voice" },
    { key: "upload", to: "/create/upload", label: "Upload" },
    { key: "location", to: "/create/location", label: "Place" },
    { key: "unlock", to: "/create/unlock", label: "When It Opens" },
  ];
  return (
    <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-soft)] pb-3">
      {tabs.map((t) => (
        <Link
          key={t.key}
          to={t.to}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            active === t.key
              ? "bg-[var(--accent-coral)] text-white"
              : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

/** Shared Live Weather Imprint Card (reads actual regional weather — user never fakes rain!) */
function LiveWeatherImprintPanel() {
  const { draft, updateDraft } = useCapsuleComposer();
  const { refreshLiveWeather } = useWorld();
  const [checking, setChecking] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(draft.detectedWeatherSummary);

  async function detectNow() {
    if (draft.latitude === null || draft.longitude === null) return;
    setChecking(true);
    setStatusNote(null);
    const wx = await refreshLiveWeather(draft.latitude, draft.longitude);
    setChecking(false);
    if (wx?.available && wx.condition) {
      updateDraft({
        weatherCondition: wx.condition,
        imprintLiveWeather: true,
        detectedWeatherSummary: wx.summary,
      });
      setStatusNote(wx.summary);
    } else {
      setStatusNote("Live weather service is temporarily unreachable. Try again in a moment.");
    }
  }

  useEffect(() => {
    if (!draft.detectedWeatherSummary && draft.latitude !== null && draft.longitude !== null) {
      void detectNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.latitude, draft.longitude]);

  const Icon =
    draft.weatherCondition === "rain" || draft.weatherCondition === "drizzle" || draft.weatherCondition === "thunderstorm"
      ? CloudRain
      : draft.weatherCondition === "fog"
        ? CloudFog
        : draft.weatherCondition === "clouds"
          ? Cloud
          : Sun;

  return (
    <div className="rounded-2xl border border-[var(--accent-cobalt)]/25 bg-[var(--accent-cobalt)]/8 p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-cobalt)]">
          <Icon className="h-4.5 w-4.5" />
          <span>Stamped with Live Sky: {weatherConditionLabel(draft.weatherCondition)}</span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void detectNow()} disabled={checking}>
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Reading..." : "Refresh Sky"}
        </Button>
      </div>
      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
        Instead of picking a fake weather toggle, Vanrah automatically reads the real weather at
        your spot right now. Go outside in rain and record to lock your vem to rain; someone later must
        match that exact weather to listen.
      </p>
      {statusNote && (
        <p className="text-xs font-medium text-[var(--ink-primary)]">
          Latest check: {statusNote}
        </p>
      )}
    </div>
  );
}

/** Shared Flexible Unlock Rule Builder (Open Now, Custom Duration, ANY Daily Time, Live Weather, Exact Date) */
function UnlockRuleStudio() {
  const { draft, updateDraft } = useCapsuleComposer();
  const [timerMode, setTimerMode] = useState<"duration" | "exact">("duration");

  const durationResult = computeDurationUnlockUtc(
    new Date().toISOString(),
    {
      years: draft.timerYears,
      months: draft.timerMonths,
      days: draft.timerDays,
      hours: draft.timerHours,
      minutes: draft.timerMinutes,
    },
    draft.timezone || "Asia/Kolkata"
  );

  function applyTimerPreset(patch: {
    timerYears?: number;
    timerMonths?: number;
    timerDays?: number;
    timerHours?: number;
    timerMinutes?: number;
  }) {
    const next = {
      timerYears: patch.timerYears ?? 0,
      timerMonths: patch.timerMonths ?? 0,
      timerDays: patch.timerDays ?? 0,
      timerHours: patch.timerHours ?? 0,
      timerMinutes: patch.timerMinutes ?? 0,
    };
    const res = computeDurationUnlockUtc(
      new Date().toISOString(),
      {
        years: next.timerYears,
        months: next.timerMonths,
        days: next.timerDays,
        hours: next.timerHours,
        minutes: next.timerMinutes,
      },
      draft.timezone || "Asia/Kolkata"
    );
    updateDraft({
      ...next,
      unlockType: "custom_date",
      customUnlockWallClock: res.ok ? res.unlockAtUtc : draft.customUnlockWallClock,
    });
  }

  function setTimePreset(startTime: string, endTime: string) {
    updateDraft({ unlockType: "time_window", startTime, endTime });
  }

  const modes: Array<{ id: UnlockType; title: string; subtitle: string; icon: React.ElementType; color: string }> = [
    {
      id: "always",
      title: "Open on arrival",
      subtitle: "Play instantly within 25m",
      icon: CheckCircle2,
      color: "var(--accent-emerald)",
    },
    {
      id: "custom_date",
      title: "Wait timer / date",
      subtitle: "Minutes, days, years — anything",
      icon: Timer,
      color: "var(--accent-coral)",
    },
    {
      id: "time_window",
      title: "Daily custom hours",
      subtitle: "Pick ANY start & end time",
      icon: Clock,
      color: "var(--accent-amber)",
    },
    {
      id: "weather",
      title: "Live weather seal",
      subtitle: "Stamps today's real sky here",
      icon: CloudRain,
      color: "var(--accent-cobalt)",
    },
  ];

  const activeMode: UnlockType =
    draft.unlockType === "one_year" || draft.unlockType === "three_year"
      ? "custom_date"
      : draft.unlockType;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {modes.map((m) => {
          const Icon = m.icon;
          const selected = activeMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => updateDraft({ unlockType: m.id })}
              className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                selected
                  ? "border-[var(--accent-coral)] bg-[var(--bg-surface-solid)] shadow-sm ring-2 ring-[var(--accent-coral)]/20"
                  : "border-[var(--border-soft)] bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-surface-solid)]"
              }`}
            >
              <Icon className="h-5 w-5 mb-2" style={{ color: m.color }} />
              <div className="text-xs sm:text-sm font-bold text-[var(--ink-primary)] leading-tight">
                {m.title}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)] leading-snug">
                {m.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* 1. Custom Wait Timer OR Exact Calendar Date */}
      {activeMode === "custom_date" && (
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] p-4 space-y-4">
          <div className="inline-flex rounded-full bg-[var(--bg-subtle)] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTimerMode("duration")}
              className={`rounded-full px-3.5 py-1 cursor-pointer transition-colors ${
                timerMode === "duration" ? "bg-[var(--accent-coral)] text-white" : "text-[var(--ink-secondary)]"
              }`}
            >
              Wait duration
            </button>
            <button
              type="button"
              onClick={() => setTimerMode("exact")}
              className={`rounded-full px-3.5 py-1 cursor-pointer transition-colors ${
                timerMode === "exact" ? "bg-[var(--accent-coral)] text-white" : "text-[var(--ink-secondary)]"
              }`}
            >
              Exact date &amp; time
            </button>
          </div>

          {timerMode === "duration" ? (
            <div className="space-y-4">
              {/* Quick 1-tap presets from minutes to 5 years */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "5 min", patch: { timerMinutes: 5 } },
                  { label: "30 min", patch: { timerMinutes: 30 } },
                  { label: "6 hrs", patch: { timerHours: 6 } },
                  { label: "1 day", patch: { timerDays: 1 } },
                  { label: "1 week", patch: { timerDays: 7 } },
                  { label: "1 mo", patch: { timerMonths: 1 } },
                  { label: "6 mo", patch: { timerMonths: 6 } },
                  { label: "1 yr", patch: { timerYears: 1 } },
                  { label: "2 yrs", patch: { timerYears: 2 } },
                  { label: "3 yrs", patch: { timerYears: 3 } },
                  { label: "5 yrs", patch: { timerYears: 5 } },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyTimerPreset(p.patch)}
                    className="rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-coral)] hover:text-[var(--accent-coral)] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Exact numeric inputs for Years, Months, Days, Hours, Minutes */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {(
                  [
                    { key: "timerYears", label: "Years", max: 10 },
                    { key: "timerMonths", label: "Months", max: 11 },
                    { key: "timerDays", label: "Days", max: 365 },
                    { key: "timerHours", label: "Hours", max: 23 },
                    { key: "timerMinutes", label: "Minutes", max: 59 },
                  ] as const
                ).map((field) => (
                  <label key={field.key} className="space-y-1">
                    <span className="block text-[11px] font-semibold text-[var(--ink-secondary)]">
                      {field.label}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      max={field.max}
                      value={draft[field.key]}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(field.max, Math.floor(Number(e.target.value) || 0)));
                        updateDraft({
                          [field.key]: val,
                          unlockType: "custom_date",
                          customUnlockWallClock: "",
                        });
                      }}
                      className="h-10 text-center font-semibold"
                    />
                  </label>
                ))}
              </div>

              <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
                {durationResult.ok ? (
                  <span className="text-[var(--ink-primary)] font-medium">
                    Opens on <strong>{durationResult.localWallClockSummary}</strong> ({durationResult.unlockTimezone})
                  </span>
                ) : (
                  <span className="text-red-600 font-medium">{durationResult.error}</span>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Target date &amp; time
                </span>
                <Input
                  id="custom-dt"
                  type="datetime-local"
                  value={draft.customUnlockWallClock}
                  onChange={(e) => updateDraft({ customUnlockWallClock: e.target.value, unlockType: "custom_date" })}
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Timezone
                </span>
                <Input
                  value={draft.timezone}
                  onChange={(e) => updateDraft({ timezone: e.target.value })}
                />
              </label>
            </div>
          )}

          <p className="text-[11px] text-[var(--ink-secondary)]">
            Locked on the server clock — changing your phone's date cannot open it early. Note: free hosting
            doesn't guarantee multi-year storage, so download a backup copy after uploading.
          </p>
        </div>
      )}

      {/* 2. ANY Custom Daily Time Window (NOT restricted to 2 AM / 6 AM!) */}
      {activeMode === "time_window" && (
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] p-4 space-y-3.5">
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Morning 07–10", s: "07:00", e: "10:00" },
              { label: "Afternoon 13–16", s: "13:00", e: "16:00" },
              { label: "Golden Hr 17–19", s: "17:00", e: "19:00" },
              { label: "Evening 20–23", s: "20:00", e: "23:00" },
              { label: "Late Night 00–03", s: "00:00", e: "03:00" },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setTimePreset(p.s, p.e)}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                  draft.startTime === p.s && draft.endTime === p.e
                    ? "bg-[var(--accent-amber)] text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:opacity-80"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--ink-secondary)]">Opens at</span>
              <Input
                type="time"
                value={draft.startTime}
                onChange={(e) => updateDraft({ startTime: e.target.value, unlockType: "time_window" })}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--ink-secondary)]">Closes at</span>
              <Input
                type="time"
                value={draft.endTime}
                onChange={(e) => updateDraft({ endTime: e.target.value, unlockType: "time_window" })}
              />
            </label>
          </div>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Checked daily in <strong>{draft.timezone}</strong>. Overnight ranges (like 22:00 → 04:00) work automatically.
          </p>
        </div>
      )}

      {/* 3. Automatic Live Weather Imprint */}
      {activeMode === "weather" && <LiveWeatherImprintPanel />}

      {/* 4. Audience Limit, Active Lifespan & Auto-Delete Server Hygiene */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] p-4 space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Users className="h-4 w-4 text-[#16A357]" />
              How many people can listen?
            </span>
            <span className="text-[11px] font-semibold text-[#16A357]">
              {draft.maxListeners ? `${draft.maxListeners} listener${draft.maxListeners === 1 ? "" : "s"} max` : "Unlimited"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "1 person (Secret)", val: 1 },
              { label: "5 people", val: 5 },
              { label: "25 people", val: 25 },
              { label: "100 people", val: 100 },
              { label: "Unlimited", val: null },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => updateDraft({ maxListeners: opt.val })}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  draft.maxListeners === opt.val
                    ? "bg-[#16A357] text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[#D5F5E1]"
                }`}
              >
                {opt.label}
              </button>
            ))}
            <Input
              type="number"
              min={1}
              max={10000}
              placeholder="Custom"
              aria-label="Custom max listeners"
              value={draft.maxListeners ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) updateDraft({ maxListeners: null });
                else updateDraft({ maxListeners: Math.max(1, Math.min(10000, Math.floor(Number(raw) || 1))) });
              }}
              className="h-8 w-22 rounded-full text-center text-xs"
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-soft)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Clock className="h-4 w-4 text-[#D46B8B]" />
              How long should this stay active?
            </span>
            <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
              {draft.activeDurationHours
                ? `Active ${draft.activeDurationHours >= 24 ? `${Math.round(draft.activeDurationHours / 24)}d` : `${draft.activeDurationHours}h`}`
                : "Manual delete only"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "24 hours", hrs: 24 },
              { label: "3 days", hrs: 72 },
              { label: "7 days", hrs: 168 },
              { label: "30 days", hrs: 720 },
              { label: "1 year", hrs: 8760 },
              { label: "No expiry", hrs: null },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => updateDraft({ activeDurationHours: opt.hrs })}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  draft.activeDurationHours === opt.hrs
                    ? "bg-[#0C1A12] text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[#D5F5E1]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-start gap-2 pt-1 text-xs text-[var(--ink-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoDeleteAfterExpiry}
              onChange={(e) => updateDraft({ autoDeleteAfterExpiry: e.target.checked })}
              className="mt-0.5 accent-[#16A357]"
            />
            <span>
              <strong className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                <Trash2 className="h-3 w-3 text-[#16A357]" />
                Auto-delete audio &amp; data from server
              </strong>{" "}
              once this time ends or all listener spots are filled (keeps server storage fast &amp; clean).
              {draft.activeDurationHours && (
                <span className="block text-[11px] text-[#16A357] mt-0.5">
                  Est. auto-purge:{" "}
                  {new Date(
                    computeExpiryUtc(
                      new Date().toISOString(),
                      activeMode === "custom_date" && durationResult.ok ? durationResult.unlockAtUtc : null,
                      draft.activeDurationHours
                    ) || Date.now()
                  ).toLocaleString()}
                </span>
              )}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}

export function RecordAudioPage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <ComposerSubNav active="record" />
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold">Record your voice</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Up to 60 seconds. Stored privately until approved for public discovery.
        </p>
      </div>

      <AudioRecorderStudio
        existingBlob={draft.audioSource === "recorded" ? draft.audioBlob : null}
        existingDuration={draft.audioDurationSeconds}
        onCapture={(blob, duration) =>
          updateDraft({
            audioBlob: blob,
            audioDurationSeconds: duration,
            audioSource: blob ? "recorded" : null,
          })
        }
      />

      <div className="flex justify-between">
        <Link to="/create/upload" className="text-xs font-semibold text-[var(--accent-coral)] hover:underline self-center">
          Or upload an audio file →
        </Link>
        <Button type="button" onClick={() => navigate("/create/location")}>
          Next: Place →
        </Button>
      </div>
    </div>
  );
}

export function UploadAudioPage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (draft.audioBlob && draft.audioSource === "uploaded") {
      const url = URL.createObjectURL(draft.audioBlob);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [draft.audioBlob, draft.audioSource]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_AUDIO_BYTES) {
      setError(`File exceeds 5 MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`);
      return;
    }

    const arrayBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const objUrl = URL.createObjectURL(file);
    let durationSec = 10;
    try {
      durationSec = await new Promise<number>((resolve, reject) => {
        const audio = document.createElement("audio");
        audio.preload = "metadata";
        audio.src = objUrl;
        audio.onloadedmetadata = () => resolve(Math.ceil(audio.duration || 1));
        audio.onerror = () => reject(new Error("Could not decode audio."));
      });
    } catch {
      URL.revokeObjectURL(objUrl);
      setError("Choose a valid MP3, WAV, OGG, WebM, or M4A audio file.");
      return;
    }
    URL.revokeObjectURL(objUrl);

    const validation = validateAudioUpload({
      mimeType: file.type || "audio/mpeg",
      sizeBytes: file.size,
      durationSeconds: durationSec,
      bytes,
    });

    if (!validation.ok) {
      setError(validation.errors.join(" "));
      return;
    }

    updateDraft({
      audioBlob: file,
      audioDurationSeconds: Math.min(MAX_AUDIO_DURATION_SECONDS, Math.max(1, durationSec)),
      audioSource: "uploaded",
    });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <ComposerSubNav active="upload" />
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold">Upload an audio clip</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Max 5 MB · Max 60 seconds ({ALLOWED_AUDIO_MIME_TYPES.join(", ")}).
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <label
            htmlFor="audio-file-input"
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/60 p-8 text-center cursor-pointer hover:border-[var(--accent-coral)] transition-colors"
          >
            <Upload className="h-6 w-6 text-[var(--accent-coral)]" />
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              Tap to choose an audio file
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">Verified privately before upload</span>
            <input id="audio-file-input" type="file" accept="audio/*" onChange={handleFileChange} className="sr-only" />
          </label>

          {error && (
            <div role="alert" className="rounded-xl bg-red-500/12 border border-red-500/30 p-3 text-xs text-red-600">
              {error}
            </div>
          )}

          {previewUrl && draft.audioBlob && (
            <AudioWaveformPlayer
              srcUrl={previewUrl}
              title="Uploaded Clip Preview"
              durationSeconds={draft.audioDurationSeconds}
              allowDownload
            />
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Link to="/create/record">
          <Button type="button" variant="outline">← Record</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create/location")}>
          Next: Place →
        </Button>
      </div>
    </div>
  );
}

export function SelectLocationPage() {
  const navigate = useNavigate();
  const { launchZones } = useAuth();
  const { draft, updateDraft } = useCapsuleComposer();
  const { refreshLiveWeather } = useWorld();
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  function useCurrentGps() {
    setGeoMsg(null);
    if (!navigator.geolocation) {
      setGeoMsg("Location is unavailable in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (pos.coords.accuracy > 65) {
          setGeoMsg(`GPS accuracy (±${Math.round(pos.coords.accuracy)}m) is too wide. Step outdoors and try again.`);
          return;
        }
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        updateDraft({ latitude: lat, longitude: lon });
        setGeoMsg(`Spot captured (±${Math.round(pos.coords.accuracy)}m). Reading live weather...`);
        const wx = await refreshLiveWeather(lat, lon);
        if (wx?.available && wx.condition) {
          updateDraft({ weatherCondition: wx.condition, detectedWeatherSummary: wx.summary });
          setGeoMsg(`Spot captured (±${Math.round(pos.coords.accuracy)}m) · Live sky: ${wx.summary}`);
        }
      },
      (err) => setGeoMsg(err.message || "Could not get location."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <ComposerSubNav active="location" />
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold">Choose a safe public spot</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Exact coordinates stay strictly private on our server and are never shown publicly.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={useCurrentGps}>
              <MapPin className="h-4 w-4" />
              Use My Current Spot
            </Button>
            {launchZones
              .filter((z) => !z.isDemo)
              .map((z) => (
                <Button
                  key={z.id}
                  type="button"
                  size="sm"
                  variant={draft.launchZoneId === z.id ? "default" : "outline"}
                  onClick={() =>
                    updateDraft({
                      launchZoneId: z.id,
                      latitude: z.centerLat,
                      longitude: z.centerLon,
                      locationLabelCoarse: z.name,
                    })
                  }
                >
                  {z.city}
                </Button>
              ))}
          </div>

          {geoMsg && <p className="text-xs font-medium text-[var(--accent-cobalt)]">{geoMsg}</p>}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Latitude (Private)</span>
              <Input
                type="number"
                step="0.000001"
                value={draft.latitude ?? ""}
                onChange={(e) => updateDraft({ latitude: Number(e.target.value) })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Longitude (Private)</span>
              <Input
                type="number"
                step="0.000001"
                value={draft.longitude ?? ""}
                onChange={(e) => updateDraft({ longitude: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Public Landmark Label</span>
              <Input
                value={draft.locationLabelCoarse}
                onChange={(e) => updateDraft({ locationLabelCoarse: e.target.value })}
                placeholder="e.g. Corner bench near park gate"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Timezone</span>
              <Input
                value={draft.timezone}
                onChange={(e) => updateDraft({ timezone: e.target.value })}
              />
            </label>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={draft.publicLocationConfirmed}
              onChange={(e) => updateDraft({ publicLocationConfirmed: e.target.checked })}
              className="mt-0.5 accent-[var(--accent-emerald)]"
            />
            <span>I confirm this is a safe, public pedestrian spot — not private property or a restricted area.</span>
          </label>
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Link to="/create/record">
          <Button type="button" variant="outline">← Back</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create/unlock")}>
          Next: When It Opens →
        </Button>
      </div>
    </div>
  );
}

export function SelectUnlockPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <ComposerSubNav active="unlock" />
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold">When should it open?</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Choose open access, any countdown timer (minutes to years), custom daily hours, or seal it to today's real weather.
        </p>
      </div>

      <UnlockRuleStudio />

      <div className="flex justify-between">
        <Link to="/create/location">
          <Button type="button" variant="outline">← Place</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create")}>
          Review &amp; Drop →
        </Button>
      </div>
    </div>
  );
}

export function OneYearCapsulePage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();
  const preview = computeAnniversaryUnlockUtc(new Date().toISOString(), 1, draft.timezone || "Asia/Kolkata");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <Badge variant="amber">1-Year Time Vault</Badge>
      <h1 className="font-display text-3xl sm:text-4xl font-bold">Open After One Year</h1>
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
        Seal a voice to yourself or someone else for a full year. Want 2 years, 6 months, or 45 minutes instead? Use our flexible timer in the Studio!
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[var(--accent-amber)]" />
            Opens on {preview.localWallClockSummary}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--ink-secondary)]">
          <p>Leap-year rule: Feb 29 unlocks deterministically on Mar 1 in non-leap years.</p>
          <p className="text-[var(--accent-coral)]">Always download your backup copy after uploading.</p>
        </CardContent>
      </Card>

      <Button
        type="button"
        size="lg"
        onClick={() => {
          updateDraft({ unlockType: "one_year", timerYears: 1, timerMonths: 0, timerDays: 0, timerHours: 0, timerMinutes: 0 });
          navigate("/create");
        }}
      >
        Use 1-Year Seal in Studio
      </Button>
    </div>
  );
}

export function ThreeYearCapsulePage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();
  const preview = computeAnniversaryUnlockUtc(new Date().toISOString(), 3, draft.timezone || "Asia/Kolkata");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <Badge variant="rust">3-Year Time Vault</Badge>
      <h1 className="font-display text-3xl sm:text-4xl font-bold">Open After Three Years</h1>
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
        Save a message for three years from today — controlled strictly by our server clock.
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[var(--accent-coral)]" />
            Opens on {preview.localWallClockSummary}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--ink-secondary)]">
          <div className="rounded-xl bg-[var(--accent-amber)]/12 p-3 flex gap-2 text-[var(--ink-primary)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent-amber)] mt-0.5" />
            <span>Free hosting tiers may pause after inactivity and don't guarantee 3-year archival storage. Keep a local backup copy.</span>
          </div>
        </CardContent>
      </Card>

      <Button
        type="button"
        size="lg"
        onClick={() => {
          updateDraft({ unlockType: "three_year", timerYears: 3, timerMonths: 0, timerDays: 0, timerHours: 0, timerMinutes: 0 });
          navigate("/create");
        }}
      >
        Use 3-Year Seal in Studio
      </Button>
    </div>
  );
}

export function CustomDateCapsulePage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <Badge variant="acid">Flexible Timer</Badge>
      <h1 className="font-display text-3xl sm:text-4xl font-bold">Custom Timer &amp; Date</h1>
      <p className="text-sm text-[var(--ink-secondary)]">
        Pick exact minutes, hours, days, months, years — or a calendar date and time.
      </p>
      <UnlockRuleStudio />
      <Button type="button" size="lg" onClick={() => navigate("/create")}>
        Continue to Studio →
      </Button>
    </div>
  );
}

/** Effortless One-Page Creation Studio (Instagram / Voice Memos simplicity!) */
export function CreateCapsulePage() {
  const navigate = useNavigate();
  const { user, earlyLaunchAutoPublish } = useAuth();
  const { draft, updateDraft, resetDraft } = useCapsuleComposer();
  const [submitting, setSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState<"pending" | "draft">("pending");
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [publishedLive, setPublishedLive] = useState(false);
  const [heldBySafety, setHeldBySafety] = useState(false);
  const isTrustedCreator = Boolean(user && (user.role === "admin" || user.role === "moderator"));
  const canAutoPublish = isTrustedCreator || (Boolean(user) && earlyLaunchAutoPublish);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!user) {
      navigate("/login");
      return;
    }
    if (!draft.audioBlob) {
      setError("Record or upload a voice clip in Step 1 before dropping.");
      return;
    }
    if (draft.latitude === null || draft.longitude === null) {
      setError("Choose a safe public location in Step 2.");
      return;
    }

    let customUnlockIsoUtc: string | undefined;
    if (draft.unlockType === "custom_date") {
      if (draft.customUnlockWallClock && draft.customUnlockWallClock.includes("T") && !draft.customUnlockWallClock.endsWith("Z")) {
        customUnlockIsoUtc = new Date(draft.customUnlockWallClock).toISOString();
      } else {
        const res = computeDurationUnlockUtc(
          new Date().toISOString(),
          {
            years: draft.timerYears,
            months: draft.timerMonths,
            days: draft.timerDays,
            hours: draft.timerHours,
            minutes: draft.timerMinutes,
          },
          draft.timezone || "Asia/Kolkata"
        );
        if (!res.ok) {
          setError(res.error);
          return;
        }
        customUnlockIsoUtc = res.unlockAtUtc;
      }
    }

    setSubmitting(true);
    try {
      const created = await ghostApi.createCapsule({
        title: draft.title,
        description: draft.description,
        category: draft.category,
        hintText: draft.hintText,
        creatorSealNote: draft.creatorSealNote,
        latitude: draft.latitude,
        longitude: draft.longitude,
        timezone: draft.timezone,
        locationLabelCoarse: draft.locationLabelCoarse,
        launchZoneId: draft.launchZoneId,
        unlockType: draft.unlockType,
        startTime: draft.startTime,
        endTime: draft.endTime,
        weatherCondition: draft.unlockType === "weather" ? draft.weatherCondition : undefined,
        imprintLiveWeather: draft.unlockType === "weather" ? true : false,
        customUnlockIsoUtc,
        customUnlockWallClock: draft.customUnlockWallClock || customUnlockIsoUtc,
        requireRevisitAfterUnlock: draft.requireRevisitAfterUnlock,
        maxListeners: draft.maxListeners,
        activeDurationHours: draft.activeDurationHours,
        autoDeleteAfterExpiry: draft.autoDeleteAfterExpiry,
        isSyntheticAudio: draft.isSyntheticAudio,
        syntheticDisclosure: draft.syntheticDisclosure,
        rightsConsentConfirmed: draft.rightsConsentConfirmed,
        publicLocationConfirmed: draft.publicLocationConfirmed,
        submitForModeration: submitMode === "pending",
      });

      const audioRes = await ghostApi.uploadCapsuleAudio(
        created.capsule.id,
        draft.audioBlob,
        draft.audioDurationSeconds || 5
      );

      const liveNow = Boolean(audioRes.publishedImmediately);
      setPublishedLive(liveNow);
      setHeldBySafety(Boolean(audioRes.heldByIntakeSafety));
      setCreatedId(created.capsule.id);
      toast.success(
        liveNow
          ? "Live on Vanrah! Your drop is discoverable now."
          : audioRes.heldByIntakeSafety
            ? "Held for safety review before going public."
            : "Vem uploaded to private review storage"
      );
      resetDraft();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 space-y-5">
        <Card>
          <CardHeader>
            <Badge variant={heldBySafety ? "amber" : "acid"} className="w-fit mb-2">
              {publishedLive ? "Live Immediately" : heldBySafety ? "Safety Review Queue" : "Saved Privately"}
            </Badge>
            <CardTitle className="text-3xl">
              {publishedLive ? "Vem Published Live!" : heldBySafety ? "Held for Safety Review" : "Voice Drop Received"}
            </CardTitle>
            <CardDescription>
              {publishedLive
                ? "Your voice drop passed automatic safety checks and is live and discoverable at the spot right now."
                : heldBySafety
                  ? "Automated privacy/safety screening noticed phone numbers, emails, or flagged words in your title/description, so a moderator will double-check it before publishing."
                  : "Your audio is safely stored in private review storage. Once a moderator checks safety and public placement, your vem goes live on Vanrah."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {publishedLive && (
              <Link to="/radar">
                <Button variant="acid">Open Radar Now</Button>
              </Link>
            )}
            <Link to="/my-capsules">
              <Button variant={publishedLive ? "outline" : "default"}>View My Drops &amp; Backup</Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCreatedId(null);
                setPublishedLive(false);
                setHeldBySafety(false);
              }}
            >
              Drop Another Vem
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      <ComposerSubNav active="hub" />

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
            Drop a Vem
          </h1>
          {isTrustedCreator ? (
            <Badge variant="acid">Trusted Creator · Publishes Live</Badge>
          ) : (
            canAutoPublish && <Badge variant="acid">Early Launch · Publishes Live</Badge>
          )}
        </div>
        <p className="text-sm text-[var(--ink-secondary)]">
          Record in one minute, stamp today's real weather or any custom timer, and leave it for someone to find.
        </p>
      </div>

      {!user && (
        <div className="rounded-2xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber)]/10 p-4 text-sm text-[var(--ink-primary)] flex flex-wrap items-center justify-between gap-2">
          <span>Sign in to save &amp; upload your voice drop.</span>
          <Link to="/login" className="font-bold text-[var(--accent-coral)] hover:underline">
            Sign in →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Card 1: Audio Quick Capture */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Mic className="h-5 w-5 text-[var(--accent-coral)]" />
                1. Your voice
              </CardTitle>
              <Link to="/create/upload" className="text-xs font-semibold text-[var(--accent-cobalt)] hover:underline">
                Upload file instead
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <AudioRecorderStudio
              existingBlob={draft.audioSource === "recorded" ? draft.audioBlob : null}
              existingDuration={draft.audioDurationSeconds}
              onCapture={(blob, duration) =>
                updateDraft({
                  audioBlob: blob,
                  audioDurationSeconds: duration,
                  audioSource: blob ? "recorded" : null,
                })
              }
            />
          </CardContent>
        </Card>

        {/* Card 2: Unlock Rules (Open / Wait Timer / Custom Daily Time / Live Weather) */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-5 w-5 text-[var(--accent-coral)]" />
              2. When it opens
            </CardTitle>
            <CardDescription>
              Full control — minutes, days, years, any daily hours, or today's real weather right here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UnlockRuleStudio />
          </CardContent>
        </Card>

        {/* Card 3: Place & Story Details */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-[var(--accent-emerald)]" />
                3. Place &amp; details
              </CardTitle>
              <Link to="/create/location" className="text-xs font-semibold text-[var(--accent-coral)] hover:underline">
                Edit GPS spot ({draft.locationLabelCoarse})
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">Title</span>
                <Input
                  id="cap-title"
                  required
                  minLength={2}
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  placeholder="e.g. Rain under the bookshop awning"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">Category</span>
                <select
                  id="cap-cat"
                  value={draft.category}
                  onChange={(e) => updateDraft({ category: e.target.value as typeof draft.category })}
                  className="h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 text-sm text-[var(--ink-primary)]"
                >
                  {CAPSULE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Short story or note</span>
              <Textarea
                id="cap-desc"
                required
                minLength={5}
                maxLength={600}
                value={draft.description}
                onChange={(e) => updateDraft({ description: e.target.value })}
                placeholder="Tell listeners what makes this moment special..."
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">Hint (optional)</span>
                <Input
                  id="cap-hint"
                  maxLength={180}
                  value={draft.hintText}
                  onChange={(e) => updateDraft({ hintText: e.target.value })}
                  placeholder="e.g. Beside the green bench"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">Seal note (optional)</span>
                <Input
                  id="cap-seal"
                  maxLength={300}
                  value={draft.creatorSealNote}
                  onChange={(e) => updateDraft({ creatorSealNote: e.target.value })}
                  placeholder="Shown while countdown runs"
                />
              </label>
            </div>

            {/* Synthetic disclosure & safety confirmations */}
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={draft.isSyntheticAudio}
                  onChange={(e) => updateDraft({ isSyntheticAudio: e.target.checked })}
                  className="mt-0.5 accent-[var(--accent-coral)]"
                />
                <span>Contains AI-generated or synthetically altered voice/audio (IT Rules 2026 disclosure).</span>
              </label>
              {draft.isSyntheticAudio && (
                <Input
                  value={draft.syntheticDisclosure}
                  onChange={(e) => updateDraft({ syntheticDisclosure: e.target.value })}
                  placeholder="Describe tool used (no unauthorized impersonation)"
                  required
                />
              )}

              <label className="flex items-start gap-2.5 cursor-pointer text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={draft.rightsConsentConfirmed}
                  onChange={(e) => updateDraft({ rightsConsentConfirmed: e.target.checked })}
                  className="mt-0.5 accent-[var(--accent-emerald)]"
                  required
                />
                <span>
                  <strong className="text-[var(--ink-primary)]">Audio consent:</strong> I own this voice or have permission from everyone heard.
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={draft.publicLocationConfirmed}
                  onChange={(e) => updateDraft({ publicLocationConfirmed: e.target.checked })}
                  className="mt-0.5 accent-[var(--accent-emerald)]"
                  required
                />
                <span>
                  <strong className="text-[var(--ink-primary)]">Safe public place:</strong> Located at a lawful pedestrian spot, not private property.
                </span>
              </label>
            </div>
          </CardContent>
        </Card>

        {error && (
          <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs font-medium text-red-600">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={submitMode === "pending" ? "default" : "outline"}
              onClick={() => setSubmitMode("pending")}
            >
              {canAutoPublish ? "Publish Live Now" : "Publish (Moderated)"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={submitMode === "draft" ? "default" : "outline"}
              onClick={() => setSubmitMode("draft")}
            >
              Private Draft
            </Button>
          </div>

          <Button type="submit" size="lg" disabled={submitting}>
            <ShieldCheck className="h-4 w-4" />
            {submitting
              ? "Uploading..."
              : submitMode === "pending"
                ? canAutoPublish
                  ? "Drop Vem Live"
                  : "Submit Vem"
                : "Save Private Draft"}
          </Button>
        </div>
      </form>
    </div>
  );
}
