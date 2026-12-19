import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import confetti from "canvas-confetti";
import { toast } from "sonner";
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
      setError(err instanceof Error ? err.message : "Could not load voice");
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
        toast.success("Vem unlocked");
        if (
          typeof window !== "undefined" &&
          !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ) {
          void confetti({
            particleCount: 44,
            spread: 64,
            origin: { y: 0.65 },
            colors: ["#16A357", "#B4F0CB", "#FAD9E3", "#D46B8B"],
          });
        }
        await loadCapsule();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conditions not met yet");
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
      <div className="mx-auto max-w-2xl px-4 py-14 text-sm text-[var(--ink-secondary)]">
        Checking seal status...
      </div>
    );
  }

  if (!capsule) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 space-y-4">
        <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-red-600">
          {error || "Voice could not be accessed."}
        </div>
        <Link to="/radar" className="text-sm font-semibold text-[var(--accent-coral)] underline">
          Back to Explore
        </Link>
      </div>
    );
  }

  const evalRes = capsule.unlockEvaluation;
  const ruleLabel = unlockTypeLabel(
    capsule.unlockRule.unlockType,
    capsule.unlockRule.weatherCondition,
    capsule.unlockRule.startTime,
    capsule.unlockRule.endTime
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-5 sm:px-6 sm:py-8 space-y-5">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <Link to="/radar" className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Explore
        </Link>

        <Link to={`/report/${capsule.id}`} className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-red-600">
          <Flag className="h-3.5 w-3.5" />
          Report
        </Link>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={capsule.isDemo ? "amber" : "acid"}>
            {capsule.isDemo ? "Demo" : "Verified Spot"}
          </Badge>
          <Badge variant="muted">{capsule.category}</Badge>
          <Badge variant={evalRes?.unlocked ? "acid" : "rust"}>
            {evalRes?.unlocked ? "Unlocked" : "Sealed"}
          </Badge>
        </div>

        <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">
          {capsule.title}
        </h1>

        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{capsule.description}</p>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-secondary)]">
          <span>{capsule.locationLabelCoarse}</span>
          <span>·</span>
          <span className="font-semibold text-[var(--accent-cobalt)]">{ruleLabel}</span>
          {capsule.unlockRule.maxListeners && (
            <>
              <span>·</span>
              <span className="font-semibold text-[#16A357]">
                {Math.max(0, capsule.unlockRule.maxListeners - (capsule.unlockRule.listenerCount || 0))}/
                {capsule.unlockRule.maxListeners} spots left
              </span>
            </>
          )}
          {capsule.unlockRule.expiresAtUtc && (
            <>
              <span>·</span>
              <span>Active until {new Date(capsule.unlockRule.expiresAtUtc).toLocaleDateString()}</span>
            </>
          )}
        </div>

        {capsule.creatorSealNote && (
          <blockquote className="rounded-2xl border-l-4 border-[var(--accent-coral)] bg-[var(--bg-surface)] px-4 py-3 text-sm italic text-[var(--ink-primary)]">
            “{capsule.creatorSealNote}”
          </blockquote>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
          {error}
        </div>
      )}

      {audioUrl && evalRes?.unlocked ? (
        <div className="space-y-3">
          <AudioWaveformPlayer
            srcUrl={audioUrl}
            title={capsule.title}
            durationSeconds={capsule.audioMeta?.durationSeconds || 0}
            isSyntheticAudio={capsule.isSyntheticAudio}
            syntheticDisclosure={capsule.syntheticDisclosure}
            allowDownload={Boolean(user && capsule.exactLocation)}
            lockTag={ruleLabel}
            distanceLabel={capsule.locationLabelCoarse}
            timestampLabel={new Date(capsule.createdAt).toLocaleDateString()}
          />
          <Link to={`/player/${capsule.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-coral)] hover:underline">
            <PlayCircle className="h-3.5 w-3.5" />
            Open Full Listening Room
          </Link>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[var(--accent-coral)]">
              {evalRes?.unlocked ? <Unlock className="h-5 w-5 text-[var(--accent-emerald)]" /> : <Lock className="h-5 w-5" />}
              <CardTitle>
                {evalRes?.unlocked ? "Ready to Play" : "Sealed Right Now"}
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
              <Button type="button" onClick={handleUnlockAttempt} disabled={unlocking}>
                <Radio className="h-4 w-4" />
                {unlocking ? "Checking..." : "Check & Unlock"}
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

      {evalRes?.weatherMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl sooril-glass px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--accent-cobalt)]">
            <CloudRain className="h-4 w-4" />
            {evalRes.weatherMeta.summary}
          </span>
          <span className="text-[11px] text-[var(--ink-secondary)]">
            {evalRes.weatherMeta.providerName}
          </span>
        </div>
      )}

      <div className="rounded-3xl sooril-glass overflow-hidden">
        <button
          type="button"
          onClick={() => setCluesOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]/60 cursor-pointer"
        >
          <span>Community Clues ({capsule.hints.length})</span>
          {cluesOpen ? <ChevronUp className="h-4 w-4 text-[var(--ink-secondary)]" /> : <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" />}
        </button>

        {cluesOpen && (
          <div className="border-t border-[var(--border-soft)] px-5 py-4 space-y-3">
            {capsule.hints.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">No approved clues yet.</p>
            ) : (
              <ul className="space-y-2">
                {capsule.hints.map((h) => (
                  <li key={h.id} className="rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs italic text-[var(--ink-primary)]">
                    “{h.hintText}”
                  </li>
                ))}
              </ul>
            )}

            {user && (
              <form onSubmit={handleClueSubmit} className="space-y-2 pt-2 border-t border-[var(--border-soft)]">
                <label htmlFor="new-clue" className="text-xs text-[var(--ink-secondary)]">
                  Leave a clue (reviewed before publishing):
                </label>
                <Textarea
                  id="new-clue"
                  value={clueText}
                  onChange={(e) => setClueText(e.target.value)}
                  placeholder="e.g. Look near the bench by the north gate."
                  maxLength={180}
                />
                <Button type="submit" size="sm" variant="outline">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Submit Clue
                </Button>
                {clueMsg && <p className="text-xs font-medium text-[var(--accent-emerald)]">{clueMsg}</p>}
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
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-coral)]">
          Listening Room
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-primary)]">
          {capsule?.title || "Vanrah Player"}
        </h1>
      </div>

      {loading && <p className="text-sm text-[var(--ink-secondary)]">Loading audio...</p>}

      {error && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="h-5 w-5" />
              <CardTitle>Sealed by Server</CardTitle>
            </div>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {id && (
              <Link to={`/discover/${id}`}>
                <Button variant="outline">Check Status</Button>
              </Link>
            )}
            <Link to="/radar">
              <Button>Explore Nearby</Button>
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
          lockTag={unlockTypeLabel(capsule.unlockRule.unlockType, capsule.unlockRule.weatherCondition, capsule.unlockRule.startTime, capsule.unlockRule.endTime)}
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
    <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 space-y-3">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: "Days", val: parts.days },
          { label: "Hrs", val: parts.hours },
          { label: "Min", val: parts.minutes },
          { label: "Sec", val: parts.seconds },
        ].map((box) => (
          <div key={box.label} className="rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-soft)] py-2.5">
            <span className="block font-display text-2xl font-bold text-[var(--accent-coral)] tabular-nums">
              {String(box.val).padStart(2, "0")}
            </span>
            <span className="text-[10px] font-semibold text-[var(--ink-secondary)]">{box.label}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-[var(--ink-secondary)]">
        Opens {new Date(targetIso).toLocaleString("en-IN", { timeZone })} ({timeZone})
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
        <p className="text-sm text-red-600">{error}</p>
        <Link to="/radar" className="text-xs font-semibold text-[var(--accent-coral)] underline">Back to Explore</Link>
      </div>
    );
  }

  if (!capsule) {
    return <div className="mx-auto max-w-2xl px-4 py-14 text-sm text-[var(--ink-secondary)]">Loading countdown...</div>;
  }

  const ruleLabel = unlockTypeLabel(
    capsule.unlockRule.unlockType,
    capsule.unlockRule.weatherCondition,
    capsule.unlockRule.startTime,
    capsule.unlockRule.endTime
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-2">
        <Badge variant={capsule.unlockEvaluation?.unlocked ? "acid" : "rust"}>
          {capsule.unlockEvaluation?.unlocked ? "Unlocked" : "Time-Sealed"}
        </Badge>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{capsule.title}</h1>
        <p className="text-sm text-[var(--ink-secondary)]">{capsule.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{ruleLabel}</CardTitle>
          <CardDescription>
            Created {new Date(capsule.createdAt).toLocaleDateString()} · Verified by server clock.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {capsule.unlockRule.unlockAtUtc ? (
            <LiveCountdownStrip
              targetIso={capsule.unlockRule.unlockAtUtc}
              timeZone={capsule.unlockRule.unlockTimezone || capsule.timezone}
              serverOffsetMs={serverClockOffsetMs}
            />
          ) : (
            <p className="text-sm text-[var(--ink-primary)]">{capsule.unlockEvaluation?.message}</p>
          )}

          {capsule.creatorSealNote && (
            <p className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs italic">
              “{capsule.creatorSealNote}”
            </p>
          )}

          <p className="text-[11px] text-[var(--ink-secondary)]">
            Free hosting tiers don't guarantee multi-year storage. Keep a local backup copy.
          </p>

          <Link to={`/discover/${capsule.id}`}>
            <Button>Check &amp; Unlock</Button>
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
        <Badge variant="amber">Time Vaults</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold">Sealed for the right moment</h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-2xl">
          Set any wait duration (minutes, hours, days, months, or years), choose custom daily hours, or stamp today's live weather.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link to="/capsules/custom-date">
          <Card className="h-full hover:border-[var(--accent-coral)] transition-colors">
            <CardHeader>
              <CardTitle>Custom Timer / Date</CardTitle>
              <CardDescription>Choose exact minutes, days, months, or years.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/one-year">
          <Card className="h-full hover:border-[var(--accent-amber)] transition-colors">
            <CardHeader>
              <CardTitle>1-Year Vault</CardTitle>
              <CardDescription>Unlocks one calendar year from today.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link to="/capsules/three-year">
          <Card className="h-full hover:border-[var(--accent-cobalt)] transition-colors">
            <CardHeader>
              <CardTitle>3-Year Vault</CardTitle>
              <CardDescription>Long-term voice drop with backup reminder.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          Demo Sealed Vems
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {demoSignals.map((sig) => (
            <Card key={sig.id}>
              <CardHeader>
                <Badge variant="muted" className="w-fit">{unlockTypeLabel(sig.unlockType)}</Badge>
                <CardTitle className="text-lg pt-1">{sig.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">
                  {sig.unlockAtUtc ? new Date(sig.unlockAtUtc).toLocaleDateString() : "Daily window"}
                </span>
                <Link to={`/countdown/${sig.id}`} className="font-semibold text-[var(--accent-coral)] hover:underline">
                  Countdown →
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
