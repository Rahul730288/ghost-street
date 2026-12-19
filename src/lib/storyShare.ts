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

  // 1. Crisp White + Pastel Green Story Card Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 1920);
  bgGrad.addColorStop(0, "#FFFFFF");
  bgGrad.addColorStop(0.55, "#EAF8EF");
  bgGrad.addColorStop(1, "#C9F2D9");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1920);

  const mintGlow = ctx.createRadialGradient(540, 620, 20, 540, 620, 480);
  mintGlow.addColorStop(0, "rgba(22, 163, 87, 0.20)");
  mintGlow.addColorStop(0.65, "rgba(242, 156, 181, 0.14)");
  mintGlow.addColorStop(1, "rgba(180, 240, 203, 0)");
  ctx.fillStyle = mintGlow;
  ctx.fillRect(0, 0, 1080, 1920);

  for (const r of [110, 190, 280, 380]) {
    ctx.strokeStyle = r === 110 ? "rgba(22, 163, 87, 0.65)" : "rgba(12, 26, 18, 0.12)";
    ctx.lineWidth = r === 110 ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(540, 620, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#16A357";
  ctx.beginPath();
  ctx.arc(540, 620, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#16A357";
  ctx.font = "700 32px sans-serif";
  ctx.fillText("VANRAH · VEM", 92, 140);

  ctx.fillStyle = "#486053";
  ctx.font = "500 24px sans-serif";
  ctx.fillText(`${input.weatherTag}  ·  ${input.distanceLabel}`, 92, 190);

  const barCount = 42;
  const startX = 92;
  const barW = 14;
  const gap = 8;
  const baseY = 1040;
  for (let i = 0; i < barCount; i++) {
    const amp = 28 + Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.19)) * 165;
    ctx.fillStyle = i < 24 ? "#16A357" : "rgba(12, 26, 18, 0.25)";
    ctx.fillRect(startX + i * (barW + gap), baseY - amp / 2, barW, amp);
  }

  ctx.strokeStyle = "rgba(22, 163, 87, 0.5)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(92, 1210, 380, 56);
  ctx.fillStyle = "#0C1A12";
  ctx.font = "700 24px sans-serif";
  ctx.fillText(input.lockTag.toUpperCase().slice(0, 24), 116, 1247);

  ctx.fillStyle = "#0C1A12";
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

  ctx.fillStyle = "#0C1A12";
  ctx.font = "italic 600 58px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText("Vanrah", 92, 1768);
  ctx.fillStyle = "#D46B8B";
  ctx.beginPath();
  ctx.arc(266, 1756, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#486053";
  ctx.font = "500 24px sans-serif";
  ctx.fillText("hide a vem. let someone find it.", 92, 1815);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not render PNG share card"));
    }, "image/png");
  });
}
