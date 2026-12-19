import { useEffect, useRef, useState } from "react";
import { Mic, RotateCcw, Square, Trash2, AlertCircle } from "lucide-react";
import { MAX_AUDIO_DURATION_SECONDS } from "@shared/audioValidation";
import { Button } from "@/components/ui/button";
import { AudioWaveformPlayer } from "./AudioWaveformPlayer";
import { formatDurationSeconds } from "@/lib/utils";

interface AudioRecorderStudioProps {
  existingBlob: Blob | null;
  existingDuration: number;
  onCapture: (blob: Blob | null, durationSeconds: number) => void;
}

function pickSupportedRecorderMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg",
    "audio/mp4",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export function AudioRecorderStudio({
  existingBlob,
  existingDuration,
  onCapture,
}: AudioRecorderStudioProps) {
  const [supportedMime] = useState<string | null>(() => pickSupportedRecorderMime());
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [meterLevel, setMeterLevel] = useState(8);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (existingBlob) {
      const url = URL.createObjectURL(existingBlob);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [existingBlob]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || supportedMime === null) {
      setError("Browser microphone recording is not supported here. Use the Audio File Upload tab instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalDuration = Math.max(1, Math.min(MAX_AUDIO_DURATION_SECONDS, Math.round((Date.now() - startTimeRef.current) / 1000)));
        const mime = recorder.mimeType || supportedMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);
        onCapture(blob, finalDuration);
      };

      startTimeRef.current = Date.now();
      setElapsed(0);
      setRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsed(secs);
        setMeterLevel(25 + Math.round(Math.random() * 55));
        if (secs >= MAX_AUDIO_DURATION_SECONDS) {
          recorder.stop();
        }
      }, 250);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone permission denied or unavailable: ${err.message}`
          : "Microphone access could not be initialized."
      );
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  function clearRecording() {
    onCapture(null, 0);
    setElapsed(0);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-subtle)]/75 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              Microphone · Up to {MAX_AUDIO_DURATION_SECONDS}s (5 MB max)
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
              Format: {supportedMime === null ? "Upload an audio file instead" : supportedMime || "Browser audio"}
            </p>
          </div>
          <div className="font-display text-xl font-bold text-[var(--accent-coral)] tabular-nums">
            {formatDurationSeconds(recording ? elapsed : existingDuration)} / 01:00
          </div>
        </div>

        {/* Recording Level Indicator */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-soft)]">
          <div
            className="h-full rounded-full transition-all duration-150"
            style={{
              width: `${recording ? meterLevel : existingBlob ? 100 : 0}%`,
              backgroundColor: recording ? "var(--accent-coral)" : "var(--accent-emerald)",
            }}
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {!recording && !existingBlob && (
            <Button type="button" onClick={startRecording} disabled={supportedMime === null}>
              <Mic className="h-4 w-4" />
              Tap to Record
            </Button>
          )}
          {recording && (
            <Button type="button" variant="destructive" onClick={stopRecording}>
              <Square className="h-4 w-4" />
              Stop Recording
            </Button>
          )}
          {!recording && existingBlob && (
            <>
              <Button type="button" variant="outline" onClick={() => { clearRecording(); void startRecording(); }}>
                <RotateCcw className="h-4 w-4" />
                Re-record
              </Button>
              <Button type="button" variant="ghost" onClick={clearRecording}>
                <Trash2 className="h-4 w-4" />
                Discard
              </Button>
            </>
          )}
        </div>
      </div>

      {previewUrl && existingBlob && (
        <AudioWaveformPlayer
          srcUrl={previewUrl}
          title="Your Recording Preview"
          durationSeconds={existingDuration}
          allowDownload
        />
      )}
    </div>
  );
}
