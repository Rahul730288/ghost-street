import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarClock,
  CheckCircle2,
  CloudRain,
  Clock,
  FileAudio,
  MapPin,
  Mic,
  ShieldCheck,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { CAPSULE_CATEGORIES } from "@shared/moderation";
import {
  ALLOWED_AUDIO_MIME_TYPES,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  validateAudioUpload,
} from "@shared/audioValidation";
import { computeAnniversaryUnlockUtc, type UnlockType, type WeatherCondition } from "@shared/unlock";
import { ghostApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useCapsuleComposer } from "@/context/CapsuleComposerContext";
import { AudioRecorderStudio } from "@/components/AudioRecorderStudio";
import { AudioWaveformPlayer } from "@/components/AudioWaveformPlayer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

function ComposerSubNav({ active }: { active: string }) {
  const tabs = [
    { key: "hub", to: "/create", label: "Overview & Submit" },
    { key: "record", to: "/create/record", label: "1. Record" },
    { key: "upload", to: "/create/upload", label: "2. Upload" },
    { key: "location", to: "/create/location", label: "3. Location" },
    { key: "unlock", to: "/create/unlock", label: "4. Unlock Rule" },
  ];
  return (
    <div className="flex flex-wrap gap-2 border-b border-[#262A27] pb-4">
      {tabs.map((t) => (
        <Link
          key={t.key}
          to={t.to}
          className={`rounded-md px-3 py-1.5 text-xs font-mono-tech transition-colors ${
            active === t.key
              ? "bg-[#C85A32] text-[#EDEAE0]"
              : "border border-[#262A27] bg-[#121413] text-[#8E9289] hover:text-[#EDEAE0]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function RecordAudioPage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <ComposerSubNav active="record" />
      <div className="space-y-1">
        <h1 className="font-editorial text-3xl">Record Voice Capsule</h1>
        <p className="text-sm text-[#8E9289]">
          Speak directly into your browser microphone (60 seconds maximum). Recordings remain stored
          privately until approved by a moderator.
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
        <Link to="/create/upload" className="text-xs text-[#E5A93B] hover:underline self-center">
          Prefer uploading an existing audio file? →
        </Link>
        <Button type="button" onClick={() => navigate("/create/location")}>
          Continue to Location →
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

    // Measure audio duration via HTMLAudioElement metadata
    const objUrl = URL.createObjectURL(file);
    let durationSec = 10;
    try {
      durationSec = await new Promise<number>((resolve, reject) => {
        const audio = document.createElement("audio");
        audio.preload = "metadata";
        audio.src = objUrl;
        audio.onloadedmetadata = () => resolve(Math.ceil(audio.duration || 1));
        audio.onerror = () => reject(new Error("Browser could not decode audio metadata."));
      });
    } catch {
      URL.revokeObjectURL(objUrl);
      setError("Could not verify audio duration. Choose a valid MP3, WAV, OGG, WebM, or M4A file.");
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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <ComposerSubNav active="upload" />
      <div className="space-y-1">
        <h1 className="font-editorial text-3xl">Upload Audio Recording</h1>
        <p className="text-sm text-[#8E9289]">
          Compatible fallback when microphone capture is unavailable. Max 5 MB, max 60 seconds.
          Allowed MIME types: {ALLOWED_AUDIO_MIME_TYPES.join(", ")}.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <label
            htmlFor="audio-file-input"
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A403B] bg-[#0A0B0A] p-8 text-center cursor-pointer hover:border-[#E5A93B]"
          >
            <Upload className="h-6 w-6 text-[#C85A32]" />
            <span className="text-sm text-[#EDEAE0]">Select an audio file from your device</span>
            <span className="text-xs text-[#8E9289]">
              Magic-byte signature &amp; duration verified before private upload
            </span>
            <input
              id="audio-file-input"
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {error && (
            <div role="alert" className="rounded border border-[#B3392B]/60 bg-[#B3392B]/15 p-3 text-xs text-[#F28C82]">
              {error}
            </div>
          )}

          {previewUrl && draft.audioBlob && (
            <AudioWaveformPlayer
              srcUrl={previewUrl}
              title="Uploaded File Preview"
              durationSeconds={draft.audioDurationSeconds}
              allowDownload
            />
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Link to="/create/record">
          <Button type="button" variant="outline">← Back to Record</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create/location")}>
          Continue to Location →
        </Button>
      </div>
    </div>
  );
}

export function SelectLocationPage() {
  const navigate = useNavigate();
  const { launchZones } = useAuth();
  const { draft, updateDraft } = useCapsuleComposer();
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  function useCurrentGps() {
    setGeoMsg(null);
    if (!navigator.geolocation) {
      setGeoMsg("Geolocation unavailable in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (pos.coords.accuracy > 65) {
          setGeoMsg(`Accuracy ±${Math.round(pos.coords.accuracy)}m is too coarse. Step outdoors and retry.`);
          return;
        }
        updateDraft({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        });
        setGeoMsg(`Captured safe placement coordinates (±${Math.round(pos.coords.accuracy)}m).`);
      },
      (err) => setGeoMsg(err.message || "Could not fetch location"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <ComposerSubNav active="location" />
      <div className="space-y-1">
        <h1 className="font-editorial text-3xl">Select Safe Public Location</h1>
        <p className="text-sm text-[#8E9289]">
          Coordinates are stored in a restricted server table and never returned on public API
          endpoints. Choose only safe pedestrian public spots.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={useCurrentGps}>
              <MapPin className="h-4 w-4 text-[#7FA650]" />
              Capture My Current Public Spot
            </Button>
            {launchZones
              .filter((z) => !z.isDemo)
              .map((z) => (
                <Button
                  key={z.id}
                  type="button"
                  size="sm"
                  variant={draft.launchZoneId === z.id ? "amber" : "outline"}
                  onClick={() =>
                    updateDraft({
                      launchZoneId: z.id,
                      latitude: z.centerLat,
                      longitude: z.centerLon,
                      locationLabelCoarse: z.name,
                    })
                  }
                >
                  Use Launch Zone: {z.city}
                </Button>
              ))}
          </div>

          {geoMsg && <p className="text-xs text-[#E5A93B]">{geoMsg}</p>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="cap-lat" className="text-xs font-mono-tech text-[#B5B8AF]">
                Latitude (Private)
              </label>
              <Input
                id="cap-lat"
                type="number"
                step="0.000001"
                value={draft.latitude ?? ""}
                onChange={(e) => updateDraft({ latitude: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cap-lon" className="text-xs font-mono-tech text-[#B5B8AF]">
                Longitude (Private)
              </label>
              <Input
                id="cap-lon"
                type="number"
                step="0.000001"
                value={draft.longitude ?? ""}
                onChange={(e) => updateDraft({ longitude: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="cap-label" className="text-xs font-mono-tech text-[#B5B8AF]">
                Coarse Public Landmark Label (Never exact home address)
              </label>
              <Input
                id="cap-label"
                value={draft.locationLabelCoarse}
                onChange={(e) => updateDraft({ locationLabelCoarse: e.target.value })}
                placeholder="e.g. Corner bench near 12th Main park gate"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cap-tz" className="text-xs font-mono-tech text-[#B5B8AF]">
                Local IANA Timezone
              </label>
              <Input
                id="cap-tz"
                value={draft.timezone}
                onChange={(e) => updateDraft({ timezone: e.target.value })}
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#B5B8AF] cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={draft.publicLocationConfirmed}
              onChange={(e) => updateDraft({ publicLocationConfirmed: e.target.checked })}
              className="mt-0.5 accent-[#7FA650]"
            />
            <span>
              I confirm this spot is a safe, publicly accessible street or park—not a private home,
              schoolyard, hospital, highway, or restricted area.
            </span>
          </label>
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Link to="/create/record">
          <Button type="button" variant="outline">← Back to Audio</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create/unlock")}>
          Continue to Unlock Rule →
        </Button>
      </div>
    </div>
  );
}

export function SelectUnlockPage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();

  const rules: Array<{ id: UnlockType; title: string; desc: string; route?: string }> = [
    { id: "always", title: "Open on Proximity Discovery", desc: "Unlocks immediately when an explorer enters 25 metres." },
    { id: "time_window", title: "Night Window (01:00–03:00)", desc: "Verified against location timezone on server; discover safely by day." },
    { id: "weather", title: "Weather Lock (Rain or Fog)", desc: "Opens only when live weather observations verify rain or fog." },
    { id: "one_year", title: "One-Year Time Capsule", desc: "Opens 1 calendar year from creation.", route: "/capsules/one-year" },
    { id: "three_year", title: "Three-Year Time Capsule", desc: "Opens 3 calendar years from creation.", route: "/capsules/three-year" },
    { id: "custom_date", title: "Custom Future Date", desc: "Choose an exact future date and timezone.", route: "/capsules/custom-date" },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <ComposerSubNav active="unlock" />
      <div className="space-y-1">
        <h1 className="font-editorial text-3xl">Select Unlock Condition</h1>
        <p className="text-sm text-[#8E9289]">
          All unlock rules are verified on the server. Browser clocks cannot unlock capsules early.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {rules.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => updateDraft({ unlockType: r.id })}
            className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              draft.unlockType === r.id
                ? "border-[#E5A93B] bg-[#181B19]"
                : "border-[#262A27] bg-[#121413] hover:border-[#3A403B]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-editorial text-lg text-[#EDEAE0]">{r.title}</span>
              {draft.unlockType === r.id && <CheckCircle2 className="h-4 w-4 text-[#7FA650]" />}
            </div>
            <p className="mt-1 text-xs text-[#8E9289]">{r.desc}</p>
            {r.route && (
              <Link
                to={r.route}
                onClick={(e) => e.stopPropagation()}
                className="mt-2 inline-block text-[11px] text-[#E5A93B] hover:underline"
              >
                Open dedicated {r.title} studio →
              </Link>
            )}
          </button>
        ))}
      </div>

      {draft.unlockType === "time_window" && (
        <Card>
          <CardContent className="pt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-mono-tech text-[#8E9289]">Start Window (HH:MM)</label>
              <Input value={draft.startTime} onChange={(e) => updateDraft({ startTime: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-mono-tech text-[#8E9289]">End Window (HH:MM)</label>
              <Input value={draft.endTime} onChange={(e) => updateDraft({ endTime: e.target.value })} />
            </div>
          </CardContent>
        </Card>
      )}

      {draft.unlockType === "weather" && (
        <Card>
          <CardContent className="pt-5 flex gap-3">
            {(["rain", "fog"] as WeatherCondition[]).map((cond) => (
              <Button
                key={cond}
                type="button"
                variant={draft.weatherCondition === cond ? "amber" : "outline"}
                onClick={() => updateDraft({ weatherCondition: cond })}
              >
                <CloudRain className="h-4 w-4" />
                Unlock in {cond === "rain" ? "Rain" : "Fog"}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      {draft.unlockType === "custom_date" && (
        <Card>
          <CardContent className="pt-5 space-y-2">
            <label htmlFor="custom-dt" className="text-xs font-mono-tech text-[#8E9289]">
              Future Date &amp; Time ({draft.timezone})
            </label>
            <Input
              id="custom-dt"
              type="datetime-local"
              value={draft.customUnlockWallClock}
              onChange={(e) => updateDraft({ customUnlockWallClock: e.target.value })}
            />
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between">
        <Link to="/create/location">
          <Button type="button" variant="outline">← Back to Location</Button>
        </Link>
        <Button type="button" onClick={() => navigate("/create")}>
          Review &amp; Submit Capsule →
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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <Badge variant="amber">One-Year Time Capsule</Badge>
      <h1 className="font-editorial text-4xl">Open After One Year</h1>
      <p className="text-sm text-[#8E9289] leading-relaxed">
        Speak to someone—or yourself—one year from today. Your capsule remains cryptographically
        time-sealed on our server until the calendar anniversary arrives.
      </p>

      <Card className="border-[#E5A93B]/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#E5A93B]" />
            Server Anniversary Schedule
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#B5B8AF]">
          <p>Opening timestamp: <span className="font-mono-tech text-[#EDEAE0]">{preview.localWallClockSummary}</span></p>
          <p className="text-xs text-[#8E9289]">
            Leap-year rule: capsules sealed on February 29 open deterministically on March 1 in
            non-leap years so they never unlock before a full year passes.
          </p>
          <p className="text-xs text-[#F08C67]">
            Storage &amp; backup rule: free-tier hosting cannot guarantee uninterrupted multi-year
            persistence. Always download your original recording backup after creation.
          </p>
        </CardContent>
      </Card>

      <Button
        type="button"
        size="lg"
        onClick={() => {
          updateDraft({ unlockType: "one_year" });
          navigate("/create");
        }}
      >
        Select 1-Year Seal &amp; Continue
      </Button>
    </div>
  );
}

export function ThreeYearCapsulePage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();
  const preview = computeAnniversaryUnlockUtc(new Date().toISOString(), 3, draft.timezone || "Asia/Kolkata");

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <Badge variant="rust">Three-Year Time Capsule</Badge>
      <h1 className="font-editorial text-4xl">Open After Three Years</h1>
      <p className="text-sm text-[#8E9289] leading-relaxed">
        Long-horizon urban storytelling. Even if the street changes over three monsoons, your
        timestamped voice waits silently until the third anniversary.
      </p>

      <Card className="border-[#C85A32]/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#C85A32]" />
            Three-Year Server Seal
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#B5B8AF]">
          <p>Opening timestamp: <span className="font-mono-tech text-[#EDEAE0]">{preview.localWallClockSummary}</span></p>
          <div className="rounded border border-[#C85A32]/40 bg-[#C85A32]/10 p-3 text-xs text-[#F4B49D] flex gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Honest free-tier guarantee: Supabase Free pauses after 7 inactive days and does not
              guarantee 3-year archival storage. Download and back up your audio copy in My Capsules.
            </span>
          </div>
        </CardContent>
      </Card>

      <Button
        type="button"
        size="lg"
        onClick={() => {
          updateDraft({ unlockType: "three_year" });
          navigate("/create");
        }}
      >
        Select 3-Year Seal &amp; Continue
      </Button>
    </div>
  );
}

export function CustomDateCapsulePage() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useCapsuleComposer();
  const [dateInput, setDateInput] = useState(draft.customUnlockWallClock || "");
  const [err, setErr] = useState<string | null>(null);

  function applyCustomDate() {
    if (!dateInput) {
      setErr("Choose a future date and time.");
      return;
    }
    const chosen = new Date(dateInput);
    if (Number.isNaN(chosen.getTime()) || chosen.getTime() <= Date.now() + 60_000) {
      setErr("Unlock date must be in the future.");
      return;
    }
    updateDraft({ unlockType: "custom_date", customUnlockWallClock: dateInput });
    navigate("/create");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <Badge variant="acid">Custom Future Seal</Badge>
      <h1 className="font-editorial text-4xl">Custom-Date Time Capsule</h1>
      <p className="text-sm text-[#8E9289]">
        Pick an exact future morning or midnight. Both frontend and backend reject past dates and
        timezone tampering.
      </p>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="custom-date-only" className="text-xs font-mono-tech text-[#B5B8AF]">
                Target Local Date &amp; Time
              </label>
              <Input
                id="custom-date-only"
                type="datetime-local"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="custom-tz" className="text-xs font-mono-tech text-[#B5B8AF]">
                IANA Timezone
              </label>
              <Input
                id="custom-tz"
                value={draft.timezone}
                onChange={(e) => updateDraft({ timezone: e.target.value })}
              />
            </div>
          </div>
          {err && <p className="text-xs text-[#F28C82]">{err}</p>}
          <Button type="button" onClick={applyCustomDate}>
            Lock Custom Future Date &amp; Continue
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export function CreateCapsulePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { draft, updateDraft, resetDraft } = useCapsuleComposer();
  const [submitting, setSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState<"pending" | "draft">("pending");
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!user) {
      navigate("/login");
      return;
    }
    if (!draft.audioBlob) {
      setError("Record or upload an audio clip before submitting.");
      return;
    }
    if (draft.latitude === null || draft.longitude === null) {
      setError("Select a safe public location on Step 3.");
      return;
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
        weatherCondition: draft.weatherCondition,
        customUnlockWallClock: draft.customUnlockWallClock,
        requireRevisitAfterUnlock: draft.requireRevisitAfterUnlock,
        isSyntheticAudio: draft.isSyntheticAudio,
        syntheticDisclosure: draft.syntheticDisclosure,
        rightsConsentConfirmed: draft.rightsConsentConfirmed,
        publicLocationConfirmed: draft.publicLocationConfirmed,
        submitForModeration: submitMode === "pending",
      });

      await ghostApi.uploadCapsuleAudio(
        created.capsule.id,
        draft.audioBlob,
        draft.audioDurationSeconds || 5
      );

      setCreatedId(created.capsule.id);
      resetDraft();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Capsule submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 space-y-5">
        <Card className="border-[#7FA650]">
          <CardHeader>
            <Badge variant="acid" className="w-fit mb-2">Stored Privately</Badge>
            <CardTitle className="text-3xl">Capsule Received</CardTitle>
            <CardDescription>
              Your recording was placed into private storage. It will NOT appear on any street radar
              until a human moderator approves both audio safety and public location compliance.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link to="/my-capsules">
              <Button>View My Capsules &amp; Download Backup</Button>
            </Link>
            <Link to="/radar">
              <Button variant="outline">Back to Ghost Radar</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <ComposerSubNav active="hub" />

      <div className="space-y-1">
        <h1 className="font-editorial text-4xl">Leave a Voice Capsule</h1>
        <p className="text-sm text-[#8E9289]">
          Assemble your audio, safe public street location, and unlock seal. Everything begins
          private pending moderation.
        </p>
      </div>

      {!user && (
        <div className="rounded-lg border border-[#E5A93B]/40 bg-[#E5A93B]/10 p-4 text-xs text-[#E5A93B] flex flex-wrap items-center justify-between gap-2">
          <span>Sign in to upload audio capsules into private moderation storage.</span>
          <Link to="/login" className="underline font-semibold">Sign in →</Link>
        </div>
      )}

      {/* Quick Studio Checklist */}
      <div className="grid gap-3 sm:grid-cols-4 text-xs">
        <Link to="/create/record" className="rounded-lg border border-[#262A27] bg-[#121413] p-3.5 hover:border-[#E5A93B]/60">
          <div className="flex items-center gap-2 font-mono-tech text-[#EDEAE0]">
            <Mic className="h-3.5 w-3.5 text-[#C85A32]" />
            Audio
          </div>
          <p className="mt-1 text-[#8E9289]">
            {draft.audioBlob
              ? `Ready (${draft.audioDurationSeconds}s ${draft.audioSource})`
              : "Record or upload"}
          </p>
        </Link>

        <Link to="/create/upload" className="rounded-lg border border-[#262A27] bg-[#121413] p-3.5 hover:border-[#E5A93B]/60">
          <div className="flex items-center gap-2 font-mono-tech text-[#EDEAE0]">
            <FileAudio className="h-3.5 w-3.5 text-[#E5A93B]" />
            File Fallback
          </div>
          <p className="mt-1 text-[#8E9289]">MP3, WAV, WebM, OGG, M4A ≤ 5MB</p>
        </Link>

        <Link to="/create/location" className="rounded-lg border border-[#262A27] bg-[#121413] p-3.5 hover:border-[#E5A93B]/60">
          <div className="flex items-center gap-2 font-mono-tech text-[#EDEAE0]">
            <MapPin className="h-3.5 w-3.5 text-[#7FA650]" />
            Location
          </div>
          <p className="mt-1 text-[#8E9289] truncate">{draft.locationLabelCoarse}</p>
        </Link>

        <Link to="/create/unlock" className="rounded-lg border border-[#262A27] bg-[#121413] p-3.5 hover:border-[#E5A93B]/60">
          <div className="flex items-center gap-2 font-mono-tech text-[#EDEAE0]">
            <Clock className="h-3.5 w-3.5 text-[#E5A93B]" />
            Unlock Rule
          </div>
          <p className="mt-1 text-[#8E9289]">{draft.unlockType.replace(/_/g, " ")}</p>
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Capsule Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="cap-title" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Capsule Title
                </label>
                <Input
                  id="cap-title"
                  required
                  minLength={2}
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  placeholder="e.g. Tea Stall Before the Monsoon"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cap-cat" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Category
                </label>
                <select
                  id="cap-cat"
                  value={draft.category}
                  onChange={(e) => updateDraft({ category: e.target.value as typeof draft.category })}
                  className="h-10 w-full rounded-md border border-[#2D322E] bg-[#0A0B0A] px-3 text-sm text-[#EDEAE0]"
                >
                  {CAPSULE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cap-desc" className="text-xs font-mono-tech text-[#B5B8AF]">
                Short Story / Context (5–600 characters)
              </label>
              <Textarea
                id="cap-desc"
                required
                minLength={5}
                maxLength={600}
                value={draft.description}
                onChange={(e) => updateDraft({ description: e.target.value })}
                placeholder="Describe what waits here without revealing private personal details..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="cap-hint" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Optional Street Clue (Moderated)
                </label>
                <Input
                  id="cap-hint"
                  maxLength={180}
                  value={draft.hintText}
                  onChange={(e) => updateDraft({ hintText: e.target.value })}
                  placeholder="e.g. Near the green postbox"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cap-seal" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Optional Seal Note for Discoverer
                </label>
                <Input
                  id="cap-seal"
                  maxLength={300}
                  value={draft.creatorSealNote}
                  onChange={(e) => updateDraft({ creatorSealNote: e.target.value })}
                  placeholder="Visible while countdown runs"
                />
              </div>
            </div>

            {/* Synthetic Audio Disclosure (India IT Amendment Rules 2026) */}
            <div className="rounded border border-[#262A27] bg-[#0A0B0A] p-4 space-y-2">
              <label className="flex items-start gap-2.5 text-xs text-[#EDEAE0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isSyntheticAudio}
                  onChange={(e) => updateDraft({ isSyntheticAudio: e.target.checked })}
                  className="mt-0.5 accent-[#E5A93B]"
                />
                <span>
                  This recording contains AI-generated or synthetically altered speech/sound
                  (Mandatory disclosure under India IT Rules 2026 SGI obligations).
                </span>
              </label>
              {draft.isSyntheticAudio && (
                <Input
                  value={draft.syntheticDisclosure}
                  onChange={(e) => updateDraft({ syntheticDisclosure: e.target.value })}
                  placeholder="Describe synthetic voice/audio tool used (no unauthorized impersonation)"
                  required
                />
              )}
            </div>

            {/* Mandatory Legal & Safety Attestations */}
            <div className="space-y-2 pt-2">
              <label className="flex items-start gap-2.5 text-xs text-[#B5B8AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.rightsConsentConfirmed}
                  onChange={(e) => updateDraft({ rightsConsentConfirmed: e.target.checked })}
                  className="mt-0.5 accent-[#7FA650]"
                  required
                />
                <span>
                  <strong className="text-[#EDEAE0]">Audio Rights &amp; Consent:</strong> I own this
                  recording or hold explicit consent from all audible speakers. It contains zero
                  doxxing, threats, harassment, or unauthorised voice cloning.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#B5B8AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.publicLocationConfirmed}
                  onChange={(e) => updateDraft({ publicLocationConfirmed: e.target.checked })}
                  className="mt-0.5 accent-[#7FA650]"
                  required
                />
                <span>
                  <strong className="text-[#EDEAE0]">Safe Public Place:</strong> This capsule is
                  placed at a safe, lawful public pedestrian location, never inside private property.
                </span>
              </label>
            </div>
          </CardContent>
        </Card>

        {error && (
          <div role="alert" className="rounded border border-[#B3392B]/60 bg-[#B3392B]/15 p-3 text-xs text-[#F28C82]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={submitMode === "pending" ? "amber" : "outline"}
              onClick={() => setSubmitMode("pending")}
            >
              Submit for Moderation
            </Button>
            <Button
              type="button"
              size="sm"
              variant={submitMode === "draft" ? "amber" : "outline"}
              onClick={() => setSubmitMode("draft")}
            >
              Save Private Draft
            </Button>
          </div>

          <Button type="submit" size="lg" disabled={submitting}>
            <ShieldCheck className="h-4 w-4" />
            {submitting
              ? "Encrypting & Uploading..."
              : submitMode === "pending"
                ? "Submit Capsule for Review"
                : "Save Private Draft"}
          </Button>
        </div>
      </form>
    </div>
  );
}
