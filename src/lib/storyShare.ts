// Pure HTML5 Canvas 9:16 Vertical Story Share Card Generator (1080 x 1920)
// Tailored for Instagram Stories & WhatsApp Status — zero backend dependency, zero leaked coordinates.

export interface StoryCardInput {
  title: string;
  frequencyMhz: number;
  weatherTag: string;
  distanceLabel: string;
  lockTag: string;
  durationLabel?: string;
}

export async function generateDecryptedStoryCard(input: StoryCardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // 1. Deep Obsidian Rain-Streaked Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 1920);
  bgGrad.addColorStop(0, "#05070c");
  bgGrad.addColorStop(0.5, "#09101c");
  bgGrad.addColorStop(1, "#06080d");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Indigo-amber atmospheric glows
  const cyanGlow = ctx.createRadialGradient(540, 620, 20, 540, 620, 520);
  cyanGlow.addColorStop(0, "rgba(61, 232, 255, 0.20)");
  cyanGlow.addColorStop(1, "rgba(61, 232, 255, 0)");
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, 1080, 1920);

  const amberGlow = ctx.createRadialGradient(220, 1480, 10, 220, 1480, 480);
  amberGlow.addColorStop(0, "rgba(255, 154, 60, 0.16)");
  amberGlow.addColorStop(1, "rgba(255, 154, 60, 0)");
  ctx.fillStyle = amberGlow;
  ctx.fillRect(0, 0, 1080, 1920);

  // Diagonal rain streaks
  ctx.strokeStyle = "rgba(237, 242, 247, 0.10)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 140; i++) {
    const x = ((i * 197) % 1080);
    const y = ((i * 313) % 1920);
    const len = 35 + (i % 65);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.18, y + len);
    ctx.stroke();
  }

  // Concentric Sonar Rings around center-top
  for (const r of [110, 190, 280, 380]) {
    ctx.strokeStyle = r === 110 ? "rgba(61, 232, 255, 0.55)" : "rgba(237, 242, 247, 0.12)";
    ctx.lineWidth = r === 110 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(540, 620, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#3de8ff";
  ctx.beginPath();
  ctx.arc(540, 620, 10, 0, Math.PI * 2);
  ctx.fill();

  // Top Header Stamp
  ctx.fillStyle = "#3de8ff";
  ctx.font = "600 28px monospace";
  ctx.fillText("DECRYPTED SIGNAL // FIELD LOG", 92, 140);

  ctx.fillStyle = "#7a889b";
  ctx.font = "500 24px monospace";
  ctx.fillText(`${input.frequencyMhz.toFixed(1)} MHz  ·  ${input.weatherTag.toUpperCase()}  ·  ${input.distanceLabel.toUpperCase()}`, 92, 190);

  // Pulsing Waveform Strip
  const barCount = 42;
  const startX = 92;
  const barW = 14;
  const gap = 8;
  const baseY = 1040;
  for (let i = 0; i < barCount; i++) {
    const amp = 28 + Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.19)) * 165;
    ctx.fillStyle = i < 24 ? "#3de8ff" : "rgba(255, 154, 60, 0.85)";
    ctx.fillRect(startX + i * (barW + gap), baseY - amp / 2, barW, amp);
  }

  // Lock Condition Tag
  ctx.strokeStyle = "rgba(61, 232, 255, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 1210, 340, 56);
  ctx.fillStyle = "#3de8ff";
  ctx.font = "600 24px monospace";
  ctx.fillText(input.lockTag.toUpperCase().slice(0, 22), 116, 1247);

  // Title wrapping
  ctx.fillStyle = "#edf2f7";
  ctx.font = "700 62px sans-serif";
  const words = input.title.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 890) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  let ty = 1365;
  for (const l of lines.slice(0, 3)) {
    ctx.fillText(l, 92, ty);
    ty += 76;
  }

  // Footer Watermark
  ctx.strokeStyle = "rgba(237, 242, 247, 0.16)";
  ctx.beginPath();
  ctx.moveTo(92, 1690);
  ctx.lineTo(988, 1690);
  ctx.stroke();

  ctx.fillStyle = "#edf2f7";
  ctx.font = "700 40px sans-serif";
  ctx.fillText("VANRAH — THE WRONG COACH", 92, 1765);

  ctx.fillStyle = "#7a889b";
  ctx.font = "500 24px monospace";
  ctx.fillText("VOICES STAY WHERE YOU LEAVE THEM", 92, 1815);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not render PNG share card"));
    }, "image/png");
  });
}
