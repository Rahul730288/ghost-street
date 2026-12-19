import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Share2, Volume2, VolumeX, Check, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWorld } from "@/context/WorldContext";
import { generateDecryptedStoryCard } from "@/lib/storyShare";
import { formatDurationSeconds } from "@/lib/utils";

interface AudioWaveformPlayerProps {
  srcUrl: string;
  title: string;
  durationSeconds?: number;
  isSyntheticAudio?: boolean;
  syntheticDisclosure?: string | null;
  allowDownload?: boolean;
  lockTag?: string;
  distanceLabel?: string;
  frequencyMhz?: number;
  timestampLabel?: string;
}

const BASE_BARS = Array.from({ length: 34 }, (_, i) =>
  22 + Math.round(Math.abs(Math.sin(i * 0.65) * 48 + Math.cos(i * 0.35) * 18))
);

export function AudioWaveformPlayer({
  srcUrl,
  title,
  durationSeconds = 0,
  isSyntheticAudio = false,
  syntheticDisclosure,
  allowDownload = false,
  lockTag = "Open Signal",
  distanceLabel = "≤ 25m range",
  frequencyMhz = 104.2,
  timestampLabel,
}: AudioWaveformPlayerProps) {
  const { weatherLabel, setAudioEnergy } = useWorld();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [bars, setBars] = useState<number[]>(BASE_BARS);

  // Clean native audio listener (never hijacks speaker output via createMediaElementSource)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    setPlaying(false);
    setCurrentTime(0);
    setAudioError(null);

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setAudioEnergy(0);
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(audio.duration || durationSeconds);
      setAudioEnergy(0);
    };
    const onErr = () => {
      setPlaying(false);
      setAudioEnergy(0);
      setAudioError("Could not load this audio format cleanly in this browser.");
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onErr);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onErr);
      setAudioEnergy(0);
    };
  }, [srcUrl, durationSeconds, setAudioEnergy]);

  // Smooth lightweight waveform animation during playback
  useEffect(() => {
    if (!playing) {
      setBars(BASE_BARS);
      return;
    }
    const id = window.setInterval(() => {
      const t = performance.now() * 0.006;
      setBars(
        BASE_BARS.map((base, idx) =>
          Math.max(16, Math.min(94, Math.round(base * (0.65 + 0.45 * Math.sin(t + idx * 0.55)))))
        )
      );
      setAudioEnergy(0.55 + 0.25 * Math.sin(t));
    }, 90);
    return () => clearInterval(id);
  }, [playing, setAudioEnergy]);

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    setAudioError(null);
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      if (audio.ended || (duration > 0 && audio.currentTime >= duration - 0.05)) {
        audio.currentTime = 0;
      }
      await audio.play();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tap play again or check browser audio permissions.";
      setAudioError(msg);
      toast.error("Playback blocked: " + msg);
    }
  }

  function toggleMute() {
    if (!audioRef.current) return;
    audioRef.current.muted = !muted;
    setMuted(!muted);
  }

  async function handleShareStoryCard() {
    setShareBusy(true);
    setShareStatus(null);
    try {
      const blob = await generateDecryptedStoryCard({
        title,
        frequencyMhz,
        weatherTag: weatherLabel,
        distanceLabel,
        lockTag,
        durationLabel: formatDurationSeconds(duration),
      });
      const file = new File([blob], "vanrah-story-card.png", { type: "image/png" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `Vanrah — ${title}`,
          text: `${distanceLabel} · ${lockTag}`,
          files: [file],
        });
        setShareStatus("Shared 9:16 Story Card");
        toast.success("Story card shared");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "vanrah-story-card.png";
        a.click();
        URL.revokeObjectURL(url);
        setShareStatus("Saved 9:16 Story Card PNG");
        toast.success("Saved 9:16 Story Card PNG");
      }
    } catch {
      setShareStatus("Share cancelled or unsupported");
    } finally {
      setShareBusy(false);
    }
  }

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-3xl vanrah-card p-5 space-y-4">
      <audio ref={audioRef} src={srcUrl} preload="auto" playsInline />

      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="text-[#16A357]">Vem</span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span className="text-[var(--accent-cobalt)]">{lockTag}</span>
          </div>
          <h4 className="font-display text-lg font-bold tracking-tight text-[var(--ink-primary)] truncate">
            {title}
          </h4>
        </div>

        <div className="text-right text-[11px] text-[var(--ink-secondary)] shrink-0">
          <div>{distanceLabel}</div>
          {timestampLabel && <div>{timestampLabel}</div>}
        </div>
      </div>

      {isSyntheticAudio && syntheticDisclosure && (
        <p className="rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber)]/10 px-3 py-2 text-xs text-[var(--accent-amber)]">
          AI Audio Disclosure (IT Rules 2026): {syntheticDisclosure}
        </p>
      )}

      {audioError && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{audioError}</span>
        </div>
      )}

      {/* Waveform Visualizer */}
      <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={playing ? "Pause voice" : "Play voice"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#16A357] text-white shadow-md hover:scale-105 transition-transform cursor-pointer"
          >
            {playing ? <Pause className="h-4.5 w-4.5" /> : <Play className="h-4.5 w-4.5 ml-0.5" />}
          </button>

          <div className="flex flex-1 h-12 items-end gap-0.5 px-1" aria-hidden="true">
            {bars.map((height, idx) => {
              const barPct = (idx / bars.length) * 100;
              const active = barPct <= progress;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-full transition-all duration-100"
                  style={{
                    height: `${height}%`,
                    backgroundColor: active ? "#16A357" : "rgba(118, 142, 128, 0.32)",
                  }}
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            aria-label="Audio playback position"
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTime(next);
              if (audioRef.current) audioRef.current.currentTime = next;
            }}
            className="w-full accent-[#16A357] cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
            <span>{formatDurationSeconds(currentTime)}</span>
            <span>{formatDurationSeconds(duration)}</span>
          </div>
        </div>
      </div>

      {/* Transport & Share */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Button type="button" variant="acid" onClick={() => void togglePlay()}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "Pause" : "Play Voice"}
          </Button>
          <Button
            type="button"
            onClick={toggleMute}
            variant="outline"
            size="icon"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleShareStoryCard} disabled={shareBusy}>
            {shareStatus ? <Check className="h-3.5 w-3.5 text-[#16A357]" /> : <Share2 className="h-3.5 w-3.5 text-[#D46B8B]" />}
            {shareBusy ? "Saving..." : "Share Card"}
          </Button>

          {allowDownload && (
            <a
              href={srcUrl}
              download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "vanrah-vem"}.audio`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </a>
          )}
        </div>
      </div>

      {shareStatus && <p className="text-xs font-medium text-[#16A357]">{shareStatus}</p>}
    </div>
  );
}
