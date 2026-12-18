import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Flag,
  Lock,
  PlayCircle,
  Radio,
  ShieldAlert,
  Unlock,
  MessageSquarePlus,
} from "lucide-react";
import { ghostApi, type CapsuleDetail, type RadarSignal } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AudioWaveformPlayer } from "@/components/AudioWaveformPlayer";
import { AudioOrb3D } from "@/components/AudioOrb3D";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { formatCountdownParts, unlockTypeLabel } from "@/lib/utils";

export function CapsuleDiscoveryPage() {
  const { id } = useParams<{ id: string }>();
  const { user, serverClockOffsetMs } = useAuth();
  const [capsule, setCapsule] = useState<CapsuleDetail | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clueText, setClueText] = useState("");
  const [clueMsg, setClueMsg] = useState<string | null>(null);
  const [cluesOpen, setCluesOpen] = useState(false);

  const loadCapsule = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ghostApi.getCapsule(id);
      setCapsule(res.capsule);
      if (res.capsule.unlockEvaluation?.unlocked) {
        const objUrl = await ghostApi.fetchProtectedAudioObjectUrl(id).catch(() => null);
        if (objUrl) setAudioUrl(objUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load capsule");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadCapsule();
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadCapsule]);

  async function handleUnlockAttempt() {
    if (!id) return;
    setUnlocking(true);
    setError(null);
    try {
      const res = await ghostApi.unlockCapsule(id);
      if (res.audioAuthorized) {
        const url = res.signedAudioUrl || (await ghostApi.fetchProtectedAudioObjectUrl(id));
        setAudioUrl(url);
        await loadCapsule();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unlock conditions not yet met");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleClueSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !clueText.trim()) return;
    setClueMsg(null);
    try {
      const res = await ghostApi.submitHint(id, clueText.trim());
      setClueText("");
      setClueMsg(res.message);
    } catch (err) {
      setClueMsg(err instanceof Error ? err.message : "Failed to submit clue");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-xs font-mono-tech text-[#8b9bb4]">
        Verifying discovery record and server seal status...
      </div>
    );
  }

  if (!capsule) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 space-y-4">
        <div role="alert" className="rounded-2xl border border-[#ff3366]/60 bg-[#ff3366]/12 p-4 text-sm text-[#ff8aa6]">
          {error || "Capsule could not be accessed."}
        </div>
        <Link to="/radar" className="text-xs font-mono-tech text-[#00f0ff] underline">
          Return to Radar
        </Link>
      </div>
    );
  }

  const evalRes = capsule.unlockEvaluation;

  return (
    <div className="mx-auto max-w-2xl px-3 py-5 sm:px-6 sm:py-8 space-y-5">
      {/* Slim Top Breadcrumb & Report Action */}
      <div className="flex items-center justify-between gap-2 text-xs font-mono-tech">
        <Link to="/radar" className="inline-flex items-center gap-1.5 text-[#8b9bb4] hover:text-[#00f0ff]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Radar
        </Link>

        <Link to={`/report/${capsule.id}`} className="inline-flex items-center gap-1 text-[#8b9bb4] hover:text-[#ff668c]">
          <Flag className="h-3.5 w-3.5" />
          Report
        </Link>
      </div>

      {/* Focused Header Card */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={capsule.isDemo ? "amber" : "acid"}>
            {capsule.isDemo ? "Demo Signal" : "Verified Echo"}
          </Badge>
          <Badge variant="muted">{capsule.category}</Badge>
          <Badge variant={evalRes?.unlocked ? "acid" : "rust"}>
            {evalRes?.unlocked ? "Unlocked" : "Sealed"}
          </Badge>
        </div>

        <h1 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight text-[#f4f7fb]">
          {capsule.title}
        </h1>

        <p className="text-sm text-[#8b9bb4] leading-relaxed">{capsule.description}</p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tech text-[#8b9bb4]">
          <span>{capsule.locationLabelCoarse}</span>
          <span>·</span>
          <span className="text-[#00f0ff]">
            {unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition)}
          </span>
        </div>

        {capsule.creatorSealNote && (
          <blockquote className="rounded-xl border-l-2 border-[#00f0ff] bg-[#070a12]/80 px-4 py-3 text-sm italic text-[#f4f7fb]/90 backdrop-blur-xl">
            “{capsule.creatorSealNote}”
          </blockquote>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#ff3366]/60 bg-[#ff3366]/14 p-3 text-xs text-[#ff8aa6]">
          {error}
        </div>
      )}

      {/* Primary Focus: Field Tape Player or Sealed Unlock Card */}
      {audioUrl && evalRes?.unlocked ? (
        <div className="space-y-3">
          <AudioWaveformPlayer
            srcUrl={audioUrl}
            title={capsule.title}
            durationSeconds={capsule.audioMeta?.durationSeconds || 0}
            isSyntheticAudio={capsule.isSyntheticAudio}
            syntheticDisclosure={capsule.syntheticDisclosure}
            allowDownload={Boolean(user && capsule.exactLocation)}
            lockTag={unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition)}
            distanceLabel={capsule.locationLabelCoarse}
            timestampLabel={new Date(capsule.createdAt).toLocaleDateString()}
          />
          <Link to={`/player/${capsule.id}`} className="inline-flex items-center gap-1.5 text-xs font-mono-tech text-[#00f0ff] hover:underline">
            <PlayCircle className="h-3.5 w-3.5" />
            OPEN FULL-SCREEN LISTENING ROOM
          </Link>
        </div>
      ) : (
        <Card className="border-[#ff3366]/45">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#ff668c]">
              {evalRes?.unlocked ? <Unlock className="h-5 w-5 text-[#00f0ff]" /> : <Lock className="h-5 w-5" />}
              <CardTitle>
                {evalRes?.unlocked ? "Echo Ready to Stream" : "Seal Condition Active"}
              </CardTitle>
            </div>
            <CardDescription>{evalRes?.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {capsule.unlockRule.unlockAtUtc && !evalRes?.unlocked && (
              <LiveCountdownStrip
                targetIso={capsule.unlockRule.unlockAtUtc}
                timeZone={capsule.unlockRule.unlockTimezone || capsule.timezone}
                serverOffsetMs={serverClockOffsetMs}
              />
            )}

            <div className="flex flex-wrap gap-2.5">
              <Button type="button" variant="acid" onClick={handleUnlockAttempt} disabled={unlocking}>
                <Radio className="h-4 w-4" />
                {unlocking ? "Checking Server..." : "Verify Unlock on Server"}
              </Button>
              <Link to={`/countdown/${capsule.id}`}>
                <Button type="button" variant="outline">
                  <Clock className="h-4 w-4" />
                  Countdown
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Compact Atmosphere Pill */}
      {evalRes?.weatherMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#070a12]/75 px-4 py-3 text-xs backdrop-blur-xl">
          <span className="inline-flex items-center gap-2 font-mono-tech text-[#00f0ff]">
            <CloudRain className="h-4 w-4" />
            {evalRes.weatherMeta.summary}
          </span>
          <span className="text-[10px] font-mono-tech text-[#8b9bb4]">
            {evalRes.weatherMeta.providerName}
          </span>
        </div>
      )}

      {/* Collapsible Community Clues Drawer (keeps discovery uncluttered!) */}
      <div className="rounded-2xl border border-white/10 bg-[#070a12]/78 backdrop-blur-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setCluesOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-xs font-mono-tech uppercase tracking-wider text-[#f4f7fb] hover:bg-white/[0.03] cursor-pointer"
        >
          <span>Community Clues ({capsule.hints.length})</span>
          {cluesOpen ? <ChevronUp className="h-4 w-4 text-[#8b9bb4]" /> : <ChevronDown className="h-4 w-4 text-[#8b9bb4]" />}
        </button>

        {cluesOpen && (
          <div className="border-t border-white/10 px-4 py-3 space-y-3">
            {capsule.hints.length === 0 ? (
              <p className="text-xs text-[#8b9bb4]">No approved clues yet for this echo.</p>
            ) : (
              <ul className="space-y-2">
                {capsule.hints.map((h) => (
                  <li key={h.id} className="rounded-xl border border-white/10 bg-[#04050a]/75 p-3 text-xs italic text-[#f4f7fb]/90">
                    “{h.hintText}”
                  </li>
                ))}
              </ul>
            )}

            {user && (
              <form onSubmit={handleClueSubmit} className="space-y-2 pt-2 border-t border-white/10">
                <label htmlFor="new-clue" className="text-[11px] font-mono-tech text-[#8b9bb4]">
                  Leave a street clue (moderated):
                </label>
                <Textarea
                  id="new-clue"
                  value={clueText}
                  onChange={(e) => setClueText(e.target.value)}
                  placeholder="e.g. Stand beside the painted pillar where evening pigeons gather."
                  maxLength={180}
                />
                <Button type="submit" size="sm" variant="outline">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Submit Clue for Review
                </Button>
                {clueMsg && <p className="text-xs text-[#00f0ff]">{clueMsg}</p>}
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AudioPlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [capsule, setCapsule] = useState<CapsuleDetail | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let activeUrl: string | null = null;
    async function load() {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const res = await ghostApi.getCapsule(id);
        setCapsule(res.capsule);
        const url = await ghostApi.fetchProtectedAudioObjectUrl(id);
        activeUrl = url;
        setAudioUrl(url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Audio playback is locked or unauthorized");
      } finally {
        setLoading(false);
      }
    }
    void load();
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [id]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 space-y-6">
      <div className="space-y-1">
        <p className="text-[11px] font-mono-tech uppercase tracking-widest text-[#00f0ff]">
          Listening Room
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight text-[#f4f7fb]">
          {capsule?.title || "Vanrah Audio Player"}
        </h1>
      </div>

      {loading && <p className="text-xs font-mono-tech text-[#8b9bb4]">Authenticating audio stream...</p>}

      {error && (
        <Card className="border-[#ff3366]/50">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#ff668c]">
              <ShieldAlert className="h-5 w-5" />
              <CardTitle>Playback Rejected by Server</CardTitle>
            </div>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {id && (
              <Link to={`/discover/${id}`}>
                <Button variant="outline">Check Discovery &amp; Unlock Status</Button>
              </Link>
            )}
            <Link to="/radar">
              <Button>Open Radar</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {audioUrl && capsule && (
        <AudioWaveformPlayer
          srcUrl={audioUrl}
          title={capsule.title}
          durationSeconds={capsule.audioMeta?.durationSeconds || 0}
          isSyntheticAudio={capsule.isSyntheticAudio}
          syntheticDisclosure={capsule.syntheticDisclosure}
          allowDownload={Boolean(user && capsule.exactLocation)}
          lockTag={unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition)}
          distanceLabel={capsule.locationLabelCoarse}
          timestampLabel={new Date(capsule.createdAt).toLocaleDateString()}
        />
      )}
    </div>
  );
}

function LiveCountdownStrip({
  targetIso,
  timeZone,
  serverOffsetMs,
}: {
  targetIso: string;
  timeZone: string;
  serverOffsetMs: number;
}) {
  const [parts, setParts] = useState(() => formatCountdownParts(targetIso, serverOffsetMs));

  useEffect(() => {
    const id = window.setInterval(() => {
      setParts(formatCountdownParts(targetIso, serverOffsetMs));
    }, 1000);
    return () => clearInterval(id);
  }, [targetIso, serverOffsetMs]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#04050a]/80 p-4 space-y-3">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: "DAYS", val: parts.days },
          { label: "HRS", val: parts.hours },
          { label: "MIN", val: parts.minutes },
          { label: "SEC", val: parts.seconds },
        ].map((box) => (
          <div key={box.label} className="rounded-lg border border-white/10 bg-[#070a12] py-2">
            <span className="block font-mono-tech text-xl sm:text-2xl text-[#00f0ff]">
              {String(box.val).padStart(2, "0")}
            </span>
            <span className="text-[10px] font-mono-tech text-[#8b9bb4]">{box.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] font-mono-tech text-[#8b9bb4]">
        Server unlock timestamp: {new Date(targetIso).toLocaleString("en-IN", { timeZone })} ({timeZone})
      </p>
    </div>
  );
}

export function CapsuleCountdownPage() {
  const { id } = useParams<{ id: string }>();
  const { serverClockOffsetMs } = useAuth();
  const [capsule, setCapsule] = useState<CapsuleDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void ghostApi
      .getCapsule(id)
      .then((res) => setCapsule(res.capsule))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load countdown"));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 space-y-3">
        <p className="text-sm text-[#ff8aa6]">{error}</p>
        <Link to="/radar" className="text-xs font-mono-tech text-[#00f0ff] underline">Return to Radar</Link>
      </div>
    );
  }

  if (!capsule) {
    return <div className="mx-auto max-w-2xl px-4 py-14 text-xs font-mono-tech text-[#8b9bb4]">Loading seal telemetry...</div>;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-2">
        <Badge variant={capsule.unlockEvaluation?.unlocked ? "acid" : "rust"}>
          {capsule.unlockEvaluation?.unlocked ? "Seal Open" : "Time-Sealed Vault"}
        </Badge>
        <h1 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight text-[#f4f7fb]">{capsule.title}</h1>
        <p className="text-sm text-[#8b9bb4]">{capsule.description}</p>
      </div>

      <Card className="border-[#00f0ff]/35">
        <CardHeader>
          <CardTitle className="text-xl">
            {unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition)}
          </CardTitle>
          <CardDescription>
            Created on {new Date(capsule.createdAt).toLocaleDateString()} · Controlled strictly by
            server UTC clock (cannot be bypassed by changing device time).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <AudioOrb3D active={false} sealed={!capsule.unlockEvaluation?.unlocked} />
          {capsule.unlockRule.unlockAtUtc ? (
            <LiveCountdownStrip
              targetIso={capsule.unlockRule.unlockAtUtc}
              timeZone={capsule.unlockRule.unlockTimezone || capsule.timezone}
              serverOffsetMs={serverClockOffsetMs}
            />
          ) : (
            <p className="text-sm text-[#f4f7fb]">{capsule.unlockEvaluation?.message}</p>
          )}

          {capsule.creatorSealNote && (
            <p className="rounded-xl border border-white/10 bg-[#04050a]/75 p-3 text-xs italic text-[#f4f7fb]">
              Creator note: “{capsule.creatorSealNote}”
            </p>
          )}

          <p className="text-[11px] text-[#8b9bb4]">
            Long-term notice: Free hosting tiers do not guarantee uninterrupted multi-year storage.
            Creators are advised to retain local audio backups. Capsules are never auto-deleted
            when their countdown ends.
          </p>

          <Link to={`/discover/${capsule.id}`}>
            <Button variant="acid">Go to Discovery &amp; Unlock Verification</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export function TimeCapsulesOverviewPage() {
  const [demoSignals, setDemoSignals] = useState<RadarSignal[]>([]);

  useEffect(() => {
    void ghostApi
      .radarScan({ latitude: 12.9763, longitude: 77.5929, accuracyMeters: 15, demoMode: true })
      .then((res) =>
        setDemoSignals(
          res.signals.filter((s) =>
            ["one_year", "three_year", "custom_date", "time_window"].includes(s.unlockType)
          )
        )
      )
      .catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-2">
        <Badge variant="acid">Future Vaults</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#f4f7fb]">
          Time-Locked Capsules
        </h1>
        <p className="text-sm text-[#8b9bb4] max-w-2xl">
          Leave voices for 1 year, 3 years, a chosen custom date, or a quiet night window. Unlock
          dates are frozen on the server at creation time.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link to="/capsules/one-year">
          <Card className="h-full hover:border-[#00f0ff]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create 1-Year Capsule</CardTitle>
              <CardDescription>Calendar anniversary with deterministic Feb 29 handling.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/three-year">
          <Card className="h-full hover:border-[#00f0ff]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create 3-Year Capsule</CardTitle>
              <CardDescription>Long-horizon seal with mandatory backup guidance.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/custom-date">
          <Card className="h-full hover:border-[#ff3366]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create Custom-Date Capsule</CardTitle>
              <CardDescription>Pick any future timestamp in an explicit IANA timezone.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-mono-tech uppercase tracking-wider text-[#8b9bb4]">
          Active Demo Time-Sealed Echoes
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {demoSignals.map((sig) => (
            <Card key={sig.id}>
              <CardHeader>
                <Badge variant="muted" className="w-fit">{unlockTypeLabel(sig.unlockType)}</Badge>
                <CardTitle className="text-xl pt-1">{sig.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-xs">
                <span className="font-mono-tech text-[#8b9bb4]">
                  {sig.unlockAtUtc ? new Date(sig.unlockAtUtc).toLocaleDateString() : "01:00–03:00 IST"}
                </span>
                <Link to={`/countdown/${sig.id}`} className="text-[#00f0ff] hover:underline font-mono-tech">
                  Inspect Countdown →
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
