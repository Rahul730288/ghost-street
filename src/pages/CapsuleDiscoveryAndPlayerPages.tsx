import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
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
      <div className="mx-auto max-w-3xl px-4 py-14 text-sm font-mono-tech text-[#8E9289]">
        Verifying discovery record and server seal status...
      </div>
    );
  }

  if (!capsule) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 space-y-4">
        <div role="alert" className="rounded border border-[#B3392B]/60 bg-[#B3392B]/15 p-4 text-sm text-[#F28C82]">
          {error || "Capsule could not be accessed."}
        </div>
        <Link to="/radar" className="text-sm text-[#E5A93B] underline">Return to Ghost Radar</Link>
      </div>
    );
  }

  const evalRes = capsule.unlockEvaluation;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge variant={capsule.isDemo ? "amber" : "acid"}>
            {capsule.isDemo ? "Demo Signal" : "Verified Street Echo"}
          </Badge>
          <Badge variant="muted">{capsule.category}</Badge>
          <Badge variant={evalRes?.unlocked ? "acid" : "rust"}>
            {evalRes?.unlocked ? "Unlocked" : "Sealed"}
          </Badge>
        </div>

        <Link to={`/report/${capsule.id}`} className="inline-flex items-center gap-1 text-xs text-[#8E9289] hover:text-[#F28C82]">
          <Flag className="h-3.5 w-3.5" />
          Report Content
        </Link>
      </div>

      <div className="space-y-2">
        <h1 className="font-editorial text-3xl sm:text-5xl text-[#EDEAE0]">{capsule.title}</h1>
        <p className="text-sm text-[#B5B8AF] leading-relaxed">{capsule.description}</p>
        <p className="text-xs font-mono-tech text-[#8E9289]">
          Zone: {capsule.locationLabelCoarse} · Rule:{" "}
          {unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition)}
        </p>
      </div>

      {capsule.creatorSealNote && (
        <blockquote className="rounded-lg border-l-2 border-[#E5A93B] bg-[#121413] p-4 font-editorial italic text-base text-[#EDEAE0]">
          “{capsule.creatorSealNote}”
        </blockquote>
      )}

      {error && (
        <div role="alert" className="rounded border border-[#C85A32]/60 bg-[#C85A32]/15 p-3 text-xs text-[#F4B49D]">
          {error}
        </div>
      )}

      {evalRes?.weatherMeta && (
        <Card className="border-[#262A27]">
          <CardContent className="pt-5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[#E5A93B]">
                <CloudRain className="h-3.5 w-3.5" />
                Weather Status ({evalRes.weatherMeta.sourceKind.replace(/_/g, " ")})
              </span>
              <span className="font-mono-tech text-[#8E9289]">
                {evalRes.weatherMeta.observedAtUtc
                  ? new Date(evalRes.weatherMeta.observedAtUtc).toLocaleString()
                  : "No timestamp"}
              </span>
            </div>
            <p className="text-[#EDEAE0]">{evalRes.weatherMeta.summary}</p>
            <p className="text-[#666A63]">Provider: {evalRes.weatherMeta.providerName}</p>
          </CardContent>
        </Card>
      )}

      {/* Playback or Unlock Action */}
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
          <Link to={`/player/${capsule.id}`} className="inline-flex items-center gap-1.5 text-xs font-mono-tech text-[#3de8ff] hover:underline">
            <PlayCircle className="h-3.5 w-3.5" />
            OPEN FULL-SCREEN LISTENING ROOM
          </Link>
        </div>
      ) : (
        <Card className="border-[#C85A32]/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#E5A93B]">
              {evalRes?.unlocked ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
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

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={handleUnlockAttempt} disabled={unlocking}>
                <Radio className="h-4 w-4" />
                {unlocking ? "Checking Server Time & Weather..." : "Verify Unlock on Server"}
              </Button>
              <Link to={`/countdown/${capsule.id}`}>
                <Button type="button" variant="outline">
                  <Clock className="h-4 w-4" />
                  View Seal Countdown
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Community Hints */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Community Clues</CardTitle>
          <CardDescription>
            Moderated hints left by passersby. Never includes exact addresses or coordinates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {capsule.hints.length === 0 ? (
            <p className="text-xs text-[#8E9289]">No approved clues yet for this echo.</p>
          ) : (
            <ul className="space-y-2">
              {capsule.hints.map((h) => (
                <li key={h.id} className="rounded border border-[#262A27] bg-[#0A0B0A] p-3 text-sm font-editorial italic">
                  “{h.hintText}”
                </li>
              ))}
            </ul>
          )}

          {user && (
            <form onSubmit={handleClueSubmit} className="space-y-2 pt-2 border-t border-[#262A27]">
              <label htmlFor="new-clue" className="text-xs font-mono-tech text-[#8E9289]">
                Leave a poetic street clue (enters moderation queue):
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
              {clueMsg && <p className="text-xs text-[#7FA650]">{clueMsg}</p>}
            </form>
          )}
        </CardContent>
      </Card>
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
    <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="space-y-1">
        <p className="text-xs font-mono-tech uppercase tracking-widest text-[#E5A93B]">
          Listening Room
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl">
          {capsule?.title || "Vanrah Audio Player"}
        </h1>
      </div>

      {loading && <p className="text-sm font-mono-tech text-[#8E9289]">Authenticating audio stream...</p>}

      {error && (
        <Card className="border-[#C85A32]/50">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#F08C67]">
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
              <Button>Open Ghost Radar</Button>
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
    <div className="rounded-lg border border-[#2D322E] bg-[#0A0B0A] p-4 space-y-3">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: "DAYS", val: parts.days },
          { label: "HRS", val: parts.hours },
          { label: "MIN", val: parts.minutes },
          { label: "SEC", val: parts.seconds },
        ].map((box) => (
          <div key={box.label} className="rounded border border-[#262A27] bg-[#121413] py-2">
            <span className="block font-mono-tech text-xl sm:text-2xl text-[#E5A93B]">
              {String(box.val).padStart(2, "0")}
            </span>
            <span className="text-[10px] font-mono-tech text-[#8E9289]">{box.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] font-mono-tech text-[#8E9289]">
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
        <p className="text-sm text-[#F28C82]">{error}</p>
        <Link to="/radar" className="text-xs text-[#E5A93B] underline">Return to Radar</Link>
      </div>
    );
  }

  if (!capsule) {
    return <div className="mx-auto max-w-2xl px-4 py-14 text-sm font-mono-tech text-[#8E9289]">Loading seal telemetry...</div>;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 space-y-6">
      <div className="space-y-2">
        <Badge variant={capsule.unlockEvaluation?.unlocked ? "acid" : "amber"}>
          {capsule.unlockEvaluation?.unlocked ? "Seal Open" : "Time-Sealed Vault"}
        </Badge>
        <h1 className="font-editorial text-3xl sm:text-4xl">{capsule.title}</h1>
        <p className="text-sm text-[#8E9289]">{capsule.description}</p>
      </div>

      <Card className="border-[#E5A93B]/35">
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
            <p className="text-sm text-[#EDEAE0]">{capsule.unlockEvaluation?.message}</p>
          )}

          {capsule.creatorSealNote && (
            <p className="rounded border border-[#262A27] bg-[#0A0B0A] p-3 font-editorial italic text-sm">
              Creator note: “{capsule.creatorSealNote}”
            </p>
          )}

          <p className="text-[11px] text-[#8E9289]">
            Long-term notice: Free hosting tiers do not guarantee uninterrupted multi-year storage.
            Creators are advised to retain local audio backups. Capsules are never auto-deleted
            when their countdown ends.
          </p>

          <Link to={`/discover/${capsule.id}`}>
            <Button>Go to Discovery &amp; Unlock Verification</Button>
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
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div className="space-y-2">
        <Badge variant="amber">Future Vaults</Badge>
        <h1 className="font-editorial text-4xl">Time-Locked Capsules</h1>
        <p className="text-sm text-[#8E9289] max-w-2xl">
          Leave voices for 1 year, 3 years, a chosen custom date, or a quiet night window. Unlock
          dates are frozen on the server at creation time.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link to="/capsules/one-year">
          <Card className="h-full hover:border-[#E5A93B]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create 1-Year Capsule</CardTitle>
              <CardDescription>Calendar anniversary with deterministic Feb 29 handling.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/three-year">
          <Card className="h-full hover:border-[#E5A93B]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create 3-Year Capsule</CardTitle>
              <CardDescription>Long-horizon seal with mandatory backup guidance.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/custom-date">
          <Card className="h-full hover:border-[#E5A93B]/60 transition-colors">
            <CardHeader>
              <CardTitle>Create Custom-Date Capsule</CardTitle>
              <CardDescription>Pick any future timestamp in an explicit IANA timezone.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-mono-tech uppercase tracking-wider text-[#8E9289]">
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
                <span className="font-mono-tech text-[#8E9289]">
                  {sig.unlockAtUtc ? new Date(sig.unlockAtUtc).toLocaleDateString() : "01:00–03:00 IST"}
                </span>
                <Link to={`/countdown/${sig.id}`} className="text-[#E5A93B] hover:underline">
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
