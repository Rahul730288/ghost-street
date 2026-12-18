import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AudioOrb3D } from "@/components/AudioOrb3D";
import { formatDurationSeconds } from "@/lib/utils";

interface AudioWaveformPlayerProps {
  srcUrl: string;
  title: string;
  durationSeconds?: number;
  isSyntheticAudio?: boolean;
  syntheticDisclosure?: string | null;
  allowDownload?: boolean;
}

export function AudioWaveformPlayer({
  srcUrl,
  title,
  durationSeconds = 0,
  isSyntheticAudio = false,
  syntheticDisclosure,
  allowDownload = false,
}: AudioWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [energy, setEnergy] = useState(0.15);
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: 32 }, (_, i) => 18 + Math.round(Math.abs(Math.sin(i * 0.65)) * 55))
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
    const onEnded = () => setPlaying(false);

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("ended", onEnded);
      if (analyserRef.current) {
        cancelAnimationFrame(analyserRef.current.raf);
        void analyserRef.current.ctx.close().catch(() => {});
        analyserRef.current = null;
      }
    };
  }, [srcUrl]);

  function startAnalyser() {
    const audio = audioRef.current;
    if (!audio || analyserRef.current) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        const next = Array.from({ length: 32 }, (_, idx) => {
          const val = data[idx % data.length] || 0;
          sum += val;
          return Math.max(12, Math.round((val / 255) * 90));
        });
        setEnergy(Math.min(1, sum / (32 * 200)));
        setBars(next);
        if (analyserRef.current) {
          analyserRef.current.raf = requestAnimationFrame(tick);
        }
      };
      analyserRef.current = { ctx, analyser, raf: requestAnimationFrame(tick) };
    } catch {
      // Fallback safely to native audio playback if Web Audio node hookup fails
    }
  }

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      startAnalyser();
      if (analyserRef.current?.ctx.state === "suspended") {
        await analyserRef.current.ctx.resume();
      }
      await audio.play();
      setPlaying(true);
    }
  }

  function toggleMute() {
    if (!audioRef.current) return;
    audioRef.current.muted = !muted;
    setMuted(!muted);
  }

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-lg border border-[#2D322E] bg-[#0F1110] p-5 space-y-4">
      <audio ref={audioRef} src={srcUrl} preload="metadata" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-mono-tech uppercase tracking-widest text-[#8E9289]">
            Protected Audio Stream
          </p>
          <h4 className="font-editorial text-lg text-[#EDEAE0]">{title}</h4>
        </div>
        {isSyntheticAudio && (
          <Badge variant="amber">
            Synthetic / AI-Assisted Audio Disclosed
          </Badge>
        )}
      </div>

      {isSyntheticAudio && syntheticDisclosure && (
        <p className="rounded border border-[#E5A93B]/30 bg-[#E5A93B]/10 px-3 py-2 text-xs text-[#E5A93B]">
          Disclosure (IT Rules 2026): {syntheticDisclosure}
        </p>
      )}

      {/* 3D WebGL Reactive Acoustic Orb */}
      <AudioOrb3D active={playing} energy={energy} />

      {/* Visual Waveform Bars */}
      <div
        className="flex h-20 items-end gap-1 rounded border border-[#262A27] bg-[#0A0B0A] px-3 py-2"
        aria-hidden="true"
      >
        {bars.map((height, idx) => {
          const barPct = (idx / bars.length) * 100;
          const active = barPct <= progress;
          return (
            <div
              key={idx}
              className="flex-1 rounded-sm transition-all duration-150"
              style={{
                height: `${height}%`,
                backgroundColor: active ? "#C85A32" : "#2D322E",
              }}
            />
          );
        })}
      </div>

      {/* Scrubber */}
      <div className="space-y-1.5">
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
          className="w-full accent-[#C85A32] cursor-pointer"
        />
        <div className="flex justify-between text-xs font-mono-tech text-[#8E9289]">
          <span>{formatDurationSeconds(currentTime)}</span>
          <span>{formatDurationSeconds(duration)}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button type="button" onClick={togglePlay} variant="default">
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "Pause Echo" : "Play Echo"}
          </Button>
          <Button type="button" onClick={toggleMute} variant="outline" size="icon" aria-label={muted ? "Unmute" : "Mute"}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
        </div>

        {allowDownload && (
          <a
            href={srcUrl}
            download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "ghost-street-echo"}.audio`}
            className="inline-flex items-center gap-2 rounded-md border border-[#2D322E] px-3 py-2 text-xs text-[#EDEAE0] hover:border-[#E5A93B]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Backup Copy
          </a>
        )}
      </div>
    </div>
  );
}
