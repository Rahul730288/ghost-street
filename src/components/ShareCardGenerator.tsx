import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import type { RadarSignal } from "@/lib/api";
import { Button } from "@/components/ui/button";

interface ShareCardGeneratorProps {
  signals: RadarSignal[];
  zoneLabel?: string;
}

export function ShareCardGenerator({ signals, zoneLabel = "Around This Street" }: ShareCardGeneratorProps) {
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const count = signals.length;
  const rainCount = signals.filter((s) => s.unlockType === "weather" && s.weatherCondition === "rain").length;
  const fogCount = signals.filter((s) => s.unlockType === "weather" && s.weatherCondition === "fog").length;
  const futureCount = signals.filter((s) =>
    ["one_year", "three_year", "custom_date"].includes(s.unlockType)
  ).length;
  const nightCount = signals.filter((s) => s.unlockType === "time_window").length;

  const lines: string[] = [];
  if (rainCount > 0) lines.push(`${rainCount} unlock${rainCount === 1 ? "s" : ""} in the rain.`);
  if (fogCount > 0) lines.push(`${fogCount} wait${fogCount === 1 ? "s" : ""} for morning fog.`);
  if (futureCount > 0) lines.push(`${futureCount} ${futureCount === 1 ? "is" : "are"} sealed for future dates.`);
  if (nightCount > 0) lines.push(`${nightCount} open${nightCount === 1 ? "s" : ""} between 1 AM and 3 AM.`);
  if (lines.length === 0) {
    lines.push("Voices hidden along ordinary corners, waiting for a passerby.");
  }

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/radar` : "https://ghoststreet.pages.dev/radar";
  const shareText = [
    `${count} HIDDEN ECHO${count === 1 ? "" : "ES"} NEAR YOU.`,
    "",
    ...lines,
    "",
    "THE CITY HAS A MEMORY.",
    shareUrl,
  ].join("\n");

  async function handleNativeShare() {
    setStatusMsg(null);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Vanrah — The Wrong Coach — Hidden Echoes Nearby",
          text: shareText,
          url: shareUrl,
        });
        setStatusMsg("Shared via device sheet.");
        return;
      } catch {
        // user cancelled or unavailable; fall through to copy
      }
    }
    await handleCopy();
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setStatusMsg("Share summary copied (no exact coordinates included).");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatusMsg("Clipboard permission blocked. Select and copy the text card manually.");
    }
  }

  function handleDownloadPng() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#0A0B0A";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle concentric radar arcs
    ctx.strokeStyle = "#262A27";
    ctx.lineWidth = 2;
    for (const r of [140, 240, 340, 440]) {
      ctx.beginPath();
      ctx.arc(820, 320, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#C85A32";
    ctx.beginPath();
    ctx.arc(820, 320, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#8E9289";
    ctx.font = "26px monospace";
    ctx.fillText("VANRAH — THE WRONG COACH", 80, 110);
    ctx.fillText(zoneLabel.toUpperCase(), 80, 155);

    ctx.fillStyle = "#EDEAE0";
    ctx.font = "bold 66px Georgia, serif";
    ctx.fillText(`${count} HIDDEN ECHO${count === 1 ? "" : "ES"}`, 80, 320);
    ctx.fillText("NEAR YOU.", 80, 405);

    ctx.fillStyle = "#E5A93B";
    ctx.font = "36px Georgia, serif";
    let y = 560;
    for (const line of lines.slice(0, 4)) {
      ctx.fillText(line, 80, y);
      y += 72;
    }

    ctx.strokeStyle = "#2D322E";
    ctx.beginPath();
    ctx.moveTo(80, 1080);
    ctx.lineTo(1000, 1080);
    ctx.stroke();

    ctx.fillStyle = "#EDEAE0";
    ctx.font = "bold 40px Georgia, serif";
    ctx.fillText("THE CITY HAS A MEMORY.", 80, 1165);

    ctx.fillStyle = "#8E9289";
    ctx.font = "26px monospace";
    ctx.fillText(shareUrl, 80, 1230);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ghost-street-radar-card.png";
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Downloaded PNG share card (zero private coordinates or personal data).");
    }, "image/png");
  }

  return (
    <div className="space-y-4">
      {/* Live Editorial SVG Preview Card */}
      <div className="relative overflow-hidden rounded-xl border border-[#2D322E] bg-[#0A0B0A] p-6 sm:p-8 shadow-2xl">
        <svg
          viewBox="0 0 240 240"
          className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 opacity-40"
          aria-hidden="true"
        >
          <circle cx="120" cy="120" r="40" fill="none" stroke="#C85A32" strokeWidth="1" />
          <circle cx="120" cy="120" r="72" fill="none" stroke="#2D322E" strokeDasharray="4 4" strokeWidth="1" />
          <circle cx="120" cy="120" r="105" fill="none" stroke="#2D322E" strokeWidth="1" />
          <circle cx="120" cy="120" r="4" fill="#E5A93B" />
        </svg>

        <p className="text-[11px] font-mono-tech uppercase tracking-[0.24em] text-[#8E9289]">
          VANRAH — THE WRONG COACH · {zoneLabel}
        </p>

        <h3 className="mt-4 font-editorial text-2xl sm:text-3xl tracking-tight text-[#EDEAE0]">
          {count} HIDDEN ECHO{count === 1 ? "" : "ES"} NEAR YOU.
        </h3>

        <ul className="mt-5 space-y-2 text-base font-editorial text-[#E5A93B]">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>

        <div className="mt-8 border-t border-[#262A27] pt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="font-editorial text-sm tracking-wide text-[#EDEAE0]">
            THE CITY HAS A MEMORY.
          </span>
          <span className="text-xs font-mono-tech text-[#8E9289]">
            Exact GPS hidden · Public summary only
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => void handleNativeShare()}>
          <Share2 className="h-4 w-4" />
          Share Card
        </Button>
        <Button type="button" variant="outline" onClick={() => void handleCopy()}>
          {copied ? <Check className="h-4 w-4 text-[#7FA650]" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy Text & Link"}
        </Button>
        <Button type="button" variant="outline" onClick={handleDownloadPng}>
          <Download className="h-4 w-4" />
          Download PNG Card
        </Button>
      </div>

      {statusMsg && <p className="text-xs text-[#7FA650]">{statusMsg}</p>}
    </div>
  );
}
