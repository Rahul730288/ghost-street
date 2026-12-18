import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Share2, Volume2, VolumeX, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorld } from "@/context/WorldContext";
import { soundEngine } from "@/lib/soundEngine";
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

export function AudioWaveformPlayer({
  srcUrl,
  title,
  durationSeconds = 0,
  isSyntheticAudio = false,
  syntheticDisclosure,
  allowDownload = false,
  lockTag = "OPEN SIGNAL",
  distanceLabel = "≤ 25m LOCK",
  frequencyMhz = 104.2,
  timestampLabel,
}: AudioWaveformPlayerProps) {
  const { weatherLabel, setAudioEnergy } = useWorld();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: 34 }, (_, i) => 18 + Math.round(Math.abs(Math.sin(i * 0.65)) * 55))
  );

  const analyserRef = useRef<{ ctx: AudioContext; analyser: AnalyserNode; raf: number } | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setPlaying(false);
      setAudioEnergy(0);
      soundEngine.setTapeHiss(false);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("ended", onEnded);
      soundEngine.setTapeHiss(false);
      setAudioEnergy(0);
      if (analyserRef.current) {
        cancelAnimationFrame(analyserRef.current.raf);
        void analyserRef.current.ctx.close().catch(() => {});
        analyserRef.current = null;
      }
    };
  }, [srcUrl, setAudioEnergy]);

  function startAnalyser() {
    const audio = audioRef.current;
    if (!audio || analyserRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        const next = Array.from({ length: 34 }, (_, idx) => {
          const val = data[idx % data.length] || 0;
          sum += val;
          return Math.max(12, Math.round((val / 255) * 94));
        });
        setAudioEnergy(Math.min(1, sum / (34 * 190)));
        setBars(next);
        if (analyserRef.current) {
          analyserRef.current.raf = requestAnimationFrame(tick);
        }
      };
      analyserRef.current = { ctx, analyser, raf: requestAnimationFrame(tick) };
    } catch {
      // Fallback cleanly if media source hookup is unavailable
    }
  }

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      soundEngine.setTapeHiss(false);
      setAudioEnergy(0);
    } else {
      startAnalyser();
      if (analyserRef.current?.ctx.state === "suspended") {
        await analyserRef.current.ctx.resume();
      }
      await audio.play();
      setPlaying(true);
      soundEngine.setTapeHiss(true);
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
      const file = new File([blob], "ghost-street-signal.png", { type: "image/png" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `Vanrah — The Wrong Coach — ${title}`,
          text: `${frequencyMhz.toFixed(1)} MHz · ${distanceLabel}`,
          files: [file],
        });
        setShareStatus("Shared 9:16 Story Card");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "ghost-street-story-card.png";
        a.click();
        URL.revokeObjectURL(url);
        setShareStatus("Saved 9:16 Story Card PNG");
      }
    } catch {
      setShareStatus("Share cancelled or unsupported");
    } finally {
      setShareBusy(false);
    }
  }

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-2xl border border-white/12 bg-[#04050a]/88 backdrop-blur-2xl p-5 space-y-4 shadow-[0_14px_45px_rgba(0,0,0,0.75),0_0_24px_rgba(0,240,255,0.08)]">
      <audio ref={audioRef} src={srcUrl} preload="metadata" />

      {/* Field Tape Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-tech uppercase tracking-widest">
            <span className="text-[#00f0ff]">FIELD TAPE // {frequencyMhz.toFixed(1)} MHz</span>
            <span className="text-[#8b9bb4]">·</span>
            <span className="text-[#ff3366]">{lockTag}</span>
          </div>
          <h4 className="font-display text-lg font-bold uppercase tracking-tight text-[#f4f7fb] truncate">
            {title}
          </h4>
        </div>

        <div className="text-right text-[10px] font-mono-tech text-[#8b9bb4] shrink-0">
          <div>{distanceLabel}</div>
          {timestampLabel && <div>{timestampLabel}</div>}
        </div>
      </div>

      {isSyntheticAudio && syntheticDisclosure && (
        <p className="rounded-lg border border-[#ffb347]/40 bg-[#ffb347]/10 px-3 py-2 text-xs text-[#ffb347]">
          SGI Notice (IT Rules 2026): {syntheticDisclosure}
        </p>
      )}

      {/* Cassette Dual Mini-Reels + Live Waveform Strip */}
      <div className="rounded-xl border border-white/10 bg-[#080c16]/95 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          {/* Left Tape Reel */}
          <svg
            viewBox="0 0 40 40"
            className={`h-9 w-9 shrink-0 ${playing ? "tape-reel-spinning" : ""}`}
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(244,247,251,0.22)" strokeWidth="1.5" />
            <circle cx="20" cy="20" r="6" fill="none" stroke="#00f0ff" strokeWidth="1.5" />
            <path d="M20 5 V12 M20 28 V35 M5 20 H12 M28 20 H35" stroke="#f4f7fb" strokeWidth="1.5" />
          </svg>

          {/* Animated Frequency Bars */}
          <div className="flex flex-1 h-12 items-end gap-0.5 px-2" aria-hidden="true">
            {bars.map((height, idx) => {
              const barPct = (idx / bars.length) * 100;
              const active = barPct <= progress;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-xs transition-all duration-100"
                  style={{
                    height: `${height}%`,
                    backgroundColor: active ? "#00f0ff" : "rgba(139, 155, 180, 0.32)",
                  }}
                />
              );
            })}
          </div>

          {/* Right Tape Reel */}
          <svg
            viewBox="0 0 40 40"
            className={`h-9 w-9 shrink-0 ${playing ? "tape-reel-spinning" : ""}`}
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(244,247,251,0.22)" strokeWidth="1.5" />
            <circle cx="20" cy="20" r="6" fill="none" stroke="#ff3366" strokeWidth="1.5" />
            <path d="M20 5 V12 M20 28 V35 M5 20 H12 M28 20 H35" stroke="#f4f7fb" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Scrubber */}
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
            className="w-full accent-[#00f0ff] cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono-tech text-[#8b9bb4]">
            <span>{formatDurationSeconds(currentTime)}</span>
            <span>{formatDurationSeconds(duration)}</span>
          </div>
        </div>
      </div>

      {/* Tactile Transport & Story Share Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Button type="button" onClick={togglePlay}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "PAUSE TAPE" : "PLAY TAPE"}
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
            {shareStatus ? <Check className="h-3.5 w-3.5 text-[#00f0ff]" /> : <Share2 className="h-3.5 w-3.5 text-[#00f0ff]" />}
            {shareBusy ? "RENDERING 9:16..." : "Share Card"}
          </Button>

          {allowDownload && (
            <a
              href={srcUrl}
              download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "ghost-street-echo"}.audio`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-mono-tech text-[#f4f7fb] hover:border-[#00f0ff]"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </a>
          )}
        </div>
      </div>

      {shareStatus && <p className="text-[11px] font-mono-tech text-[#00f0ff]">{shareStatus}</p>}
    </div>
  );
}
