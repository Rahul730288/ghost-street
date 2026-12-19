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

  // 1. Warm Daylight / Editorial Solar Card Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 1920);
  bgGrad.addColorStop(0, "#FFFDF9");
  bgGrad.addColorStop(0.55, "#F6F3EC");
  bgGrad.addColorStop(1, "#EAE3D5");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1920);

  const coralGlow = ctx.createRadialGradient(540, 620, 20, 540, 620, 480);
  coralGlow.addColorStop(0, "rgba(240, 80, 46, 0.22)");
  coralGlow.addColorStop(1, "rgba(240, 80, 46, 0)");
  ctx.fillStyle = coralGlow;
  ctx.fillRect(0, 0, 1080, 1920);

  for (const r of [110, 190, 280, 380]) {
    ctx.strokeStyle = r === 110 ? "rgba(240, 80, 46, 0.65)" : "rgba(23, 22, 28, 0.12)";
    ctx.lineWidth = r === 110 ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(540, 620, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#F0502E";
  ctx.beginPath();
  ctx.arc(540, 620, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#F0502E";
  ctx.font = "700 32px sans-serif";
  ctx.fillText("SOORIL · VOICE MEMORY", 92, 140);

  ctx.fillStyle = "#5E5D68";
  ctx.font = "500 24px sans-serif";
  ctx.fillText(`${input.weatherTag}  ·  ${input.distanceLabel}`, 92, 190);

  const barCount = 42;
  const startX = 92;
  const barW = 14;
  const gap = 8;
  const baseY = 1040;
  for (let i = 0; i < barCount; i++) {
    const amp = 28 + Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.19)) * 165;
    ctx.fillStyle = i < 24 ? "#F0502E" : "rgba(32, 99, 240, 0.75)";
    ctx.fillRect(startX + i * (barW + gap), baseY - amp / 2, barW, amp);
  }

  ctx.strokeStyle = "rgba(240, 80, 46, 0.55)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(92, 1210, 380, 56);
  ctx.fillStyle = "#F0502E";
  ctx.font = "700 24px sans-serif";
  ctx.fillText(input.lockTag.toUpperCase().slice(0, 24), 116, 1247);

  ctx.fillStyle = "#17161C";
  ctx.font = "800 62px sans-serif";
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
  ctx.strokeStyle = "rgba(23, 22, 28, 0.14)";
  ctx.beginPath();
  ctx.moveTo(92, 1690);
  ctx.lineTo(988, 1690);
  ctx.stroke();

  ctx.fillStyle = "#17161C";
  ctx.font = "800 44px sans-serif";
  ctx.fillText("sooril", 92, 1765);

  ctx.fillStyle = "#5E5D68";
  ctx.font = "500 24px sans-serif";
  ctx.fillText("Leave a voice. Let the place keep it.", 92, 1815);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not render PNG share card"));
    }, "image/png");
  });
}
