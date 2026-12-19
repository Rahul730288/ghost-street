import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { Play, CloudRain, Clock, Lock } from "lucide-react";
import { useWorld, type CameraPreset, type SignalWithFrequency } from "@/context/WorldContext";
import { unlockTypeLabel } from "@/lib/utils";

interface ProjectedVemTag {
  id: string;
  meters: number;
  unlockType: string;
  within25m: boolean;
  xPx: number;
  yPx: number;
  isSelected: boolean;
}

function createSoftCircleTexture(rgbaInner: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, rgbaInner);
    g.addColorStop(0.55, rgbaInner.replace(/[\d.]+\)$/, "0.42)"));
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Paints expressive original anime-style eyes, brows, blush cheeks & soft smile onto a CanvasTexture */
function createAnimeFaceTexture(irisHex: string, blushAlpha = 0.55) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#FCEEE7";
    ctx.fillRect(0, 0, w, h);

    // Subtle soft blush cheeks
    const drawBlush = (cx: number, cy: number) => {
      const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
      bg.addColorStop(0, `rgba(245, 150, 178, ${blushAlpha})`);
      bg.addColorStop(1, "rgba(245, 150, 178, 0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 40, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawBlush(168, 304);
    drawBlush(344, 304);

    // Expressive large glossy anime eyes centered on front UV (256, 260)
    const drawEye = (cx: number, cy: number) => {
      // Eye sclera
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(cx, cy, 36, 40, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris gradient
      const ig = ctx.createLinearGradient(cx, cy - 30, cx, cy + 32);
      ig.addColorStop(0, "#12211A");
      ig.addColorStop(0.55, irisHex);
      ig.addColorStop(1, "#B8F2D1");
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 27, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = "#0B1610";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Upper eyelash arc
      ctx.strokeStyle = "#161B18";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 37, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // Twin anime catchlight sparkles
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(cx - 11, cy - 11, 9, 11, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 12, cy + 12, 4.5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(192, 256);
    drawEye(320, 256);

    // Gentle eyebrows
    ctx.strokeStyle = "#243028";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(162, 200);
    ctx.quadraticCurveTo(192, 188, 222, 198);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(290, 198);
    ctx.quadraticCurveTo(320, 188, 350, 200);
    ctx.stroke();

    // Soft happy anime smile
    ctx.strokeStyle = "#8C5D5E";
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(234, 336);
    ctx.quadraticCurveTo(256, 352, 278, 336);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Builds an original, cute, copyright-safe anime-proportioned clay 3D character */
function createOriginalAnimeCharacter({
  irisHex,
  hairHex,
  coatHex,
  accentHex,
  scarfHex,
  isBobGirl,
  holdingOrb,
  disposables,
}: {
  irisHex: string;
  hairHex: number;
  coatHex: number;
  accentHex: number;
  scarfHex: number;
  isBobGirl: boolean;
  holdingOrb?: boolean;
  disposables: Array<{ dispose: () => void }>;
}) {
  const g = new THREE.Group();

  const clay = (hex: number, rough = 0.56, clearcoat = 0.25) => {
    const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: rough, clearcoat, clearcoatRoughness: 0.35 });
    disposables.push(m);
    return m;
  };

  const coatMat = clay(coatHex, 0.52, 0.22);
  const accentMat = clay(accentHex, 0.55, 0.2);
  const hairMat = clay(hairHex, 0.48, 0.32);
  const scarfMat = clay(scarfHex, 0.62, 0.16);
  const legMat = clay(0x1e2c24, 0.65, 0.15);
  const shoeMat = clay(0xffffff, 0.42, 0.45);
  const skinMat = clay(0xfceee7, 0.6, 0.15);

  // Cute boots + legs
  const legGeo = new THREE.CapsuleGeometry(0.08, 0.22, 8, 16);
  const shoeGeo = new THREE.SphereGeometry(0.11, 18, 16);
  shoeGeo.scale(1, 0.62, 1.32);
  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(sx, 0.22, 0);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(sx, 0.06, 0.035);
    g.add(leg, shoe);
  }
  disposables.push(legGeo, shoeGeo);

  // Puffy clay torso / winter coat or varsity jacket
  const bodyGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0.30),
      new THREE.Vector2(isBobGirl ? 0.34 : 0.28, 0.30),
      new THREE.Vector2(0.28, 0.62),
      new THREE.Vector2(0.22, 0.90),
      new THREE.Vector2(0, 0.90),
    ],
    28
  );
  const body = new THREE.Mesh(bodyGeo, coatMat);
  g.add(body);
  disposables.push(bodyGeo);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.072, 0.28, 8, 14);
  const armL = new THREE.Mesh(armGeo, isBobGirl ? coatMat : accentMat);
  armL.position.set(-0.27, 0.66, 0.05);
  armL.rotation.z = 0.42;
  const armR = new THREE.Mesh(armGeo, isBobGirl ? coatMat : accentMat);
  armR.position.set(0.27, 0.68, holdingOrb ? 0.18 : 0.05);
  armR.rotation.set(holdingOrb ? -0.85 : 0, 0, -0.38);
  const handGeo = new THREE.SphereGeometry(0.068, 14, 14);
  const handL = new THREE.Mesh(handGeo, skinMat);
  handL.position.set(-0.34, 0.52, 0.06);
  const handR = new THREE.Mesh(handGeo, skinMat);
  handR.position.set(holdingOrb ? 0.22 : 0.34, holdingOrb ? 0.80 : 0.52, holdingOrb ? 0.34 : 0.06);
  g.add(armL, armR, handL, handR);
  disposables.push(armGeo, handGeo);

  // Cozy knitted scarf ring + animated fluttering tail
  const scarfGeo = new THREE.TorusGeometry(0.185, 0.062, 16, 32);
  const scarf = new THREE.Mesh(scarfGeo, scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.89, 0);
  const tailGeo = new THREE.CapsuleGeometry(0.052, 0.22, 8, 14);
  const tail = new THREE.Mesh(tailGeo, scarfMat);
  tail.position.set(0.12, 0.72, 0.17);
  tail.rotation.set(-0.25, 0, 0.32);
  g.add(scarf, tail);
  disposables.push(scarfGeo, tailGeo);

  // Expressive Rounded Chibi-Anime Head (rotated cleanly so UV front faces +Z!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0);
  g.add(headGroup);

  const faceTex = createAnimeFaceTexture(irisHex, isBobGirl ? 0.65 : 0.42);
  const faceMat = new THREE.MeshPhysicalMaterial({ map: faceTex, roughness: 0.54, clearcoat: 0.18 });
  const headGeo = new THREE.SphereGeometry(0.325, 36, 32);
  const head = new THREE.Mesh(headGeo, faceMat);
  // Three.js SphereGeometry centers UV u=0.5 at +X; rotate -PI/2 around Y so face looks directly toward +Z!
  head.rotation.y = -Math.PI / 2;
  headGroup.add(head);
  disposables.push(faceTex, faceMat, headGeo);

  // Full rounded seamless hair dome (no gap!)
  const crownGeo = new THREE.SphereGeometry(0.348, 32, 26, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.rotation.x = -0.22;
  crown.position.set(0, 0.03, -0.04);
  headGroup.add(crown);
  disposables.push(crownGeo);

  // Softly layered anime side-locks / bob back wrap (100% seamless!)
  const backGeo = new THREE.SphereGeometry(0.345, 28, 22);
  backGeo.scale(1.02, isBobGirl ? 1.12 : 0.92, 0.88);
  const backHair = new THREE.Mesh(backGeo, hairMat);
  backHair.position.set(0, isBobGirl ? -0.04 : 0.02, -0.09);
  headGroup.add(backHair);
  disposables.push(backGeo);

  // Cute sculpted front fringe bangs sweeping across forehead
  const bangGeo = new THREE.CapsuleGeometry(0.058, 0.14, 8, 12);
  [-0.17, -0.06, 0.06, 0.17].forEach((bx, idx) => {
    const bang = new THREE.Mesh(bangGeo, hairMat);
    bang.position.set(bx, 0.21, 0.26 - Math.abs(bx) * 0.22);
    bang.rotation.set(0.55, bx * 0.8, (idx < 2 ? -0.25 : 0.22));
    headGroup.add(bang);
  });
  disposables.push(bangGeo);

  if (isBobGirl) {
    // Full rounded side bob locks + cute blush ribbon clip
    const sideGeo = new THREE.CapsuleGeometry(0.09, 0.24, 10, 14);
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(sideGeo, hairMat);
      lock.position.set(s * 0.285, -0.06, 0.08);
      lock.rotation.z = s * -0.14;
      headGroup.add(lock);
    }
    const clipGeo = new THREE.BoxGeometry(0.11, 0.045, 0.04);
    const clip = new THREE.Mesh(clipGeo, scarfMat);
    clip.position.set(0.24, 0.18, 0.21);
    clip.rotation.z = -0.35;
    headGroup.add(clip);
    disposables.push(sideGeo, clipGeo);
  } else {
    // Subtle playful anime tuft at crown
    const tuftGeo = new THREE.ConeGeometry(0.06, 0.16, 12);
    const tuft = new THREE.Mesh(tuftGeo, hairMat);
    tuft.position.set(0.04, 0.36, 0.04);
    tuft.rotation.z = -0.45;
    headGroup.add(tuft);
    disposables.push(tuftGeo);
  }

  return { group: g, scarfTail: tail, headGroup };
}

/** Builds a Dribbble-style puffy glossy clay tree */
function createClayTree(colorHex: number, trunkHex: number, scale: number, disposables: Array<{ dispose: () => void }>) {
  const tg = new THREE.Group();
  const trunkMat = new THREE.MeshPhysicalMaterial({ color: trunkHex, roughness: 0.72, clearcoat: 0.15 });
  const leafMat = new THREE.MeshPhysicalMaterial({ color: colorHex, roughness: 0.42, clearcoat: 0.32 });
  const trunkGeo = new THREE.CylinderGeometry(0.065, 0.10, 0.72, 14);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.36;
  tg.add(trunk);

  const puffGeo = new THREE.SphereGeometry(0.36, 22, 18);
  const puffs = [
    [0, 0.88, 0, 1.15],
    [-0.24, 0.72, 0.12, 0.75],
    [0.24, 0.74, -0.1, 0.78],
    [0.02, 1.16, -0.05, 0.72],
  ];
  puffs.forEach(([x, y, z, s]) => {
    const p = new THREE.Mesh(puffGeo, leafMat);
    p.position.set(x, y, z);
    p.scale.setScalar(s);
    tg.add(p);
  });
  tg.scale.setScalar(scale);
  disposables.push(trunkMat, leafMat, trunkGeo, puffGeo);
  return tg;
}

function getPresetCamera(preset: CameraPreset) {
  switch (preset) {
    case "hero":
      return { radius: 8.6, polar: 1.18, targetY: 0.82 };
    case "radar":
      return { radius: 9.8, polar: 0.88, targetY: 0.65 };
    default:
      return { radius: 9.4, polar: 1.1, targetY: 0.75 };
  }
}

function IslandFallback({ onTap, isNight }: { onTap: () => void; isNight: boolean }) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label="Interactive Vanrah 3D clay island fallback"
      className="fixed inset-0 z-0 flex items-center justify-center cursor-pointer"
      style={{
        background: isNight
          ? "radial-gradient(circle at 75% 22%, rgba(242,156,181,0.16), #0D1712 68%)"
          : "radial-gradient(circle at 78% 18%, rgba(250,217,227,0.52) 0%, #EDF9F2 50%, #FFFFFF 100%)",
      }}
    >
      <div className="h-56 w-56 rounded-full bg-gradient-to-br from-[#F7FFF9] via-[#B4F0CB] to-[#FAD9E3] shadow-[0_24px_80px_-10px_rgba(22,163,87,0.28)]" />
    </button>
  );
}

export function VanrahOrbWorld3D() {
  const navigate = useNavigate();
  const {
    theme,
    cameraPreset,
    signals,
    selectedSignalId,
    setSelectedSignalId,
    sonarPulse,
    triggerSonarPing,
    liteMode,
    reducedMotion,
  } = useWorld();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [vemTags, setVemTags] = useState<ProjectedVemTag[]>([]);

  const themeRef = useRef(theme);
  const presetRef = useRef(cameraPreset);
  const signalsRef = useRef<SignalWithFrequency[]>(signals);
  const selectedRef = useRef(selectedSignalId);
  const pulseRef = useRef(sonarPulse);
  const liteRef = useRef(liteMode);
  const reducedRef = useRef(reducedMotion);

  themeRef.current = theme;
  presetRef.current = cameraPreset;
  signalsRef.current = signals;
  selectedRef.current = selectedSignalId;
  pulseRef.current = sonarPulse;
  liteRef.current = liteMode;
  reducedRef.current = reducedMotion;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const testCanvas = document.createElement("canvas");
    const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
    if (!gl) {
      setWebglLost(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !liteRef.current,
        powerPreference: "high-performance",
        alpha: true,
      });
    } catch {
      setWebglLost(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, liteRef.current ? 1 : 1.75));
    const width = container.clientWidth || window.innerWidth || 1280;
    const height = container.clientHeight || window.innerHeight || 720;
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 70);
    const disposables: Array<{ dispose: () => void }> = [];

    // Bright Dribbble Studio Clay Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc3efd4, 1.55);
    const key = new THREE.DirectionalLight(0xfff8fa, 1.5);
    key.position.set(5, 9, 7);
    const rim = new THREE.DirectionalLight(0xb4f0cb, 1.15);
    rim.position.set(-6, 4, -5);
    scene.add(hemi, key, rim);

    const island = new THREE.Group();
    scene.add(island);

    // 1. Floating Puffy Clay Island (White Tapered Underside + Pastel Mint Meadow Top!)
    const meadowGeo = new THREE.CylinderGeometry(2.85, 2.95, 0.42, 64);
    const meadowMat = new THREE.MeshPhysicalMaterial({ color: 0xc2f2d4, roughness: 0.56, clearcoat: 0.28 });
    const meadow = new THREE.Mesh(meadowGeo, meadowMat);
    meadow.position.y = -0.21;
    island.add(meadow);

    const rimBevelGeo = new THREE.TorusGeometry(2.86, 0.14, 16, 64);
    rimBevelGeo.rotateX(Math.PI / 2);
    const rimBevel = new THREE.Mesh(rimBevelGeo, meadowMat);
    rimBevel.position.y = -0.10;
    island.add(rimBevel);

    const earthPts = [
      new THREE.Vector2(0.0, -1.62),
      new THREE.Vector2(1.15, -1.35),
      new THREE.Vector2(2.35, -0.78),
      new THREE.Vector2(2.85, -0.34),
      new THREE.Vector2(0.0, -0.34),
    ];
    const earthGeo = new THREE.LatheGeometry(earthPts, 48);
    const earthMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.62, clearcoat: 0.22 });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    island.add(earth);

    // Stepping stone path
    const stoneGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.06, 20);
    const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0xf4faf6, roughness: 0.65 });
    [[-0.95, 1.0], [-0.25, 1.12], [0.45, 1.02], [1.1, 0.72]].forEach(([sx, sz]) => {
      const s = new THREE.Mesh(stoneGeo, stoneMat);
      s.position.set(sx, 0.02, sz);
      island.add(s);
    });

    // Soft floating drop-shadow below island
    const shTex = createSoftCircleTexture("rgba(22, 163, 87, 0.26)");
    const shGeo = new THREE.PlaneGeometry(7.2, 7.2);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.55, depthWrite: false });
    const shadow = new THREE.Mesh(shGeo, shMat);
    shadow.position.y = -2.15;
    scene.add(shadow);
    disposables.push(meadowGeo, meadowMat, rimBevelGeo, earthGeo, earthMat, stoneGeo, stoneMat, shTex, shGeo, shMat);

    // 2. Cute Miniature Sakura & Mint Clay Trees + Bench + Compact Warm Lantern (never hits top bar!)
    const sakuraTree = createClayTree(0xf8c8d8, 0xc9a99d, 1.05, disposables);
    sakuraTree.position.set(1.65, 0, -1.05);
    island.add(sakuraTree);

    const mintTree = createClayTree(0x88e2ac, 0xa89286, 0.85, disposables);
    mintTree.position.set(-1.75, 0, -1.15);
    island.add(mintTree);

    // Compact rounded park lantern (height 2.15 so it stays beautifully framed!)
    const poleGeo = new THREE.CylinderGeometry(0.036, 0.048, 2.08, 12);
    const poleMat = new THREE.MeshPhysicalMaterial({ color: 0x1b3426, roughness: 0.5 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(-1.18, 1.04, -0.58);
    const lampBallGeo = new THREE.SphereGeometry(0.16, 20, 20);
    const lampBallMat = new THREE.MeshBasicMaterial({ color: 0xffeef3 });
    const lampBall = new THREE.Mesh(lampBallGeo, lampBallMat);
    lampBall.position.set(-1.18, 2.15, -0.58);
    const lampGlowTex = createSoftCircleTexture("rgba(255, 224, 234, 0.9)");
    const lampHaloMat = new THREE.SpriteMaterial({ map: lampGlowTex, transparent: true, opacity: 0.65, depthWrite: false });
    const lampHalo = new THREE.Sprite(lampHaloMat);
    lampHalo.position.copy(lampBall.position);
    lampHalo.scale.set(1.6, 1.6, 1);
    island.add(pole, lampBall, lampHalo);
    disposables.push(poleGeo, poleMat, lampBallGeo, lampBallMat, lampGlowTex, lampHaloMat);

    // 3. Two Original, Expressive, Copyright-Safe Anime-Clay Characters!
    const charA = createOriginalAnimeCharacter({
      irisHex: "#16A357",
      hairHex: 0x12211a,
      coatHex: 0x142b1f, // Deep pine varsity coat
      accentHex: 0xffffff, // Crisp white sleeves
      scarfHex: 0xb4f0cb, // Pastel mint scarf
      isBobGirl: false,
      holdingOrb: true,
      disposables,
    });
    charA.group.position.set(-0.62, 0, 0.16);
    charA.group.rotation.y = Math.PI * 0.28;
    island.add(charA.group);

    const charB = createOriginalAnimeCharacter({
      irisHex: "#8C5D6E",
      hairHex: 0x3b2a2f, // Warm dark chestnut rounded bob
      coatHex: 0xfffdfd, // Snow-white winter coat
      accentHex: 0xfce8ee,
      scarfHex: 0xf4b6c9, // Sakura blush scarf
      isBobGirl: true,
      disposables,
    });
    charB.group.position.set(0.64, 0, 0.14);
    charB.group.rotation.y = -Math.PI * 0.28;
    island.add(charB.group);

    // 4. Floating Glossy Pastel-Mint & Blush "Vem" Orb hovering gently between them!
    const vemCenterGeo = new THREE.SphereGeometry(0.24, 32, 32);
    const vemCenterMat = new THREE.MeshPhysicalMaterial({
      color: 0xdffbef,
      emissive: 0xb4f0cb,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const vemCenter = new THREE.Mesh(vemCenterGeo, vemCenterMat);
    vemCenter.position.set(0, 1.08, 0.36);
    island.add(vemCenter);
    disposables.push(vemCenterGeo, vemCenterMat);

    // Expanding tap ripple ring on island meadow
    const rippleGeo = new THREE.RingGeometry(0.55, 0.66, 64);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({ color: 0xf29cb5, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const rippleRing = new THREE.Mesh(rippleGeo, rippleMat);
    rippleRing.position.set(0, 0.04, 0.15);
    island.add(rippleRing);
    disposables.push(rippleGeo, rippleMat);

    // 5. Soft Glossy Floating Clouds behind the island (classic Dribbble 3D touch!)
    const cloudMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, clearcoat: 0.25 });
    const cloudGeo = new THREE.SphereGeometry(0.45, 20, 16);
    const cloudGroup = new THREE.Group();
    const makeCloud = (x: number, y: number, z: number, s: number) => {
      const c = new THREE.Group();
      [[0, 0, 0, 1.0], [-0.42, -0.08, 0, 0.72], [0.42, -0.06, 0, 0.78]].forEach(([px, py, pz, ps]) => {
        const b = new THREE.Mesh(cloudGeo, cloudMat);
        b.position.set(px, py, pz);
        b.scale.setScalar(ps);
        c.add(b);
      });
      c.position.set(x, y, z);
      c.scale.setScalar(s);
      cloudGroup.add(c);
    };
    makeCloud(-3.2, 1.85, -3.4, 0.85);
    makeCloud(3.3, 2.25, -3.8, 0.92);
    scene.add(cloudGroup);
    disposables.push(cloudMat, cloudGeo);

    // 6. Gentle Falling Blush Sakura Petals + Mint Sparkles
    const petalTex = createSoftCircleTexture("rgba(244, 174, 196, 0.92)");
    const sparkleTex = createSoftCircleTexture("rgba(180, 240, 203, 0.92)");
    const makeDots = (count: number, size: number, tex: THREE.CanvasTexture) => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 9.5;
        pos[i * 3 + 1] = Math.random() * 6.0;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 7.5;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ map: tex, size, transparent: true, opacity: 0.75, depthWrite: false });
      const pts = new THREE.Points(g, m);
      scene.add(pts);
      disposables.push(g, m);
      return g;
    };
    const petalGeo = makeDots(liteRef.current ? 26 : 52, 0.14, petalTex);
    const sparkleGeo = makeDots(liteRef.current ? 24 : 48, 0.11, sparkleTex);
    disposables.push(petalTex, sparkleTex);

    // 7. Orbiting Glossy Nearby Vem Capsules
    const vemGroup = new THREE.Group();
    island.add(vemGroup);
    const orbGeo = new THREE.SphereGeometry(0.16, 20, 20);
    disposables.push(orbGeo);
    const vemNodes = new Map<
      string,
      { mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; baseAngle: number; radius: number; y: number; worldPos: THREE.Vector3; signal: SignalWithFrequency }
    >();

    // Pointer Orbit Controls
    let dragging = false;
    let dragged = 0;
    let lastX = 0;
    let lastY = 0;
    let userAz = 0;
    let velAz = 0;
    let userPolar = 0;
    const pointerNdc = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();

    function onDown(e: PointerEvent) {
      dragging = true;
      dragged = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    }
    function onMove(e: PointerEvent) {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragged += Math.hypot(dx, dy);
      userAz -= dx * 0.0065;
      velAz = -dx * 0.0022;
      userPolar = Math.max(-0.28, Math.min(0.24, userPolar - dy * 0.0032));
    }
    function onUp(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      if (dragged > 9) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(Array.from(vemNodes.values()).map((n) => n.mesh), false);
      if (hits.length > 0) {
        for (const [id, entry] of vemNodes.entries()) {
          if (entry.mesh === hits[0].object) {
            setSelectedSignalId(id);
            triggerSonarPing(0, 0, true);
            return;
          }
        }
      }
      triggerSonarPing(0, 0, true);
    }

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let raf = 0;
    let lastProjMs = 0;
    let curAz = 0;
    let curPolar = 1.18;
    let curRadius = 8.6;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();
      const isNight = themeRef.current === "night";

      meadowMat.color.lerp(new THREE.Color(isNight ? 0x1e3f2f : 0xc2f2d4), 0.06);
      earthMat.color.lerp(new THREE.Color(isNight ? 0x14241c : 0xffffff), 0.06);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, isNight ? 0.78 : 1.55, 0.06);

      const sp = pulseRef.current;
      const pulseAge = sp ? (nowMs - sp.createdAtMs) / 1000 : 99;
      if (pulseAge < 1.5 && !reducedRef.current) {
        const p = pulseAge / 1.5;
        rippleRing.scale.setScalar(1 + p * 4.5);
        rippleMat.opacity = (1 - p) * 0.55;
      } else {
        rippleMat.opacity = 0;
      }

      if (!reducedRef.current) {
        island.position.y = Math.sin(elapsed * 0.9) * 0.08;
        vemCenter.position.y = 1.08 + Math.sin(elapsed * 1.8) * 0.09;
        vemCenter.scale.setScalar(1 + (pulseAge < 0.7 ? (1 - pulseAge / 0.7) * 0.25 : 0));
        charA.scarfTail.rotation.z = 0.32 + Math.sin(elapsed * 2.1) * 0.1;
        charB.scarfTail.rotation.z = 0.32 + Math.cos(elapsed * 2.3) * 0.12;
        charA.headGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.035;
        charB.headGroup.rotation.z = Math.cos(elapsed * 1.0) * 0.04;
        cloudGroup.position.x = Math.sin(elapsed * 0.22) * 0.25;

        const drift = (geo: THREE.BufferGeometry, spd: number) => {
          const a = geo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < a.count; i++) {
            let y = a.getY(i) - dt * spd;
            if (y < -1.5) y = 4.6;
            a.setY(i, y);
          }
          a.needsUpdate = true;
        };
        drift(petalGeo, 0.42);
        drift(sparkleGeo, 0.22);
      }

      // Sync nearby floating Vem orbs
      const sigList = signalsRef.current.slice(0, 4);
      const seen = new Set(sigList.map((s) => s.id));
      for (const [id, entry] of vemNodes.entries()) {
        if (!seen.has(id)) {
          vemGroup.remove(entry.mesh);
          entry.mat.dispose();
          vemNodes.delete(id);
        }
      }
      sigList.forEach((sig, idx) => {
        const colHex = sig.withinDiscoveryRange ? 0x16a357 : sig.unlockType === "weather" ? 0x7fe3a7 : 0xf4b6c9;
        let entry = vemNodes.get(sig.id);
        if (!entry) {
          const mat = new THREE.MeshPhysicalMaterial({ color: colHex, roughness: 0.14, clearcoat: 1.0 });
          const mesh = new THREE.Mesh(orbGeo, mat);
          vemGroup.add(mesh);
          entry = {
            mesh,
            mat,
            baseAngle: (idx / Math.max(1, sigList.length)) * Math.PI * 2 + 0.55,
            radius: 2.25 + (idx % 2) * 0.5,
            y: 1.15 + (idx % 2) * 0.45,
            worldPos: new THREE.Vector3(),
            signal: sig,
          };
          vemNodes.set(sig.id, entry);
        } else {
          entry.signal = sig;
          entry.mat.color.setHex(colHex);
        }
        const a = entry.baseAngle + (reducedRef.current ? 0 : elapsed * 0.16);
        entry.mesh.position.set(
          Math.cos(a) * entry.radius,
          entry.y + (reducedRef.current ? 0 : Math.sin(elapsed * 1.4 + idx) * 0.11),
          Math.sin(a) * entry.radius
        );
        entry.mesh.scale.setScalar(sig.id === selectedRef.current ? 1.25 : 1.0);
        entry.mesh.getWorldPosition(entry.worldPos);
      });

      if (!dragging) {
        userAz += velAz;
        velAz *= 0.92;
        if (!reducedRef.current && presetRef.current === "hero") {
          userAz += Math.sin(elapsed * 0.25) * 0.0007;
        }
      }
      const goal = getPresetCamera(presetRef.current);
      const isNarrow = (container.clientWidth || window.innerWidth) < 640;
      const targetRadius = isNarrow ? goal.radius + 1.8 : goal.radius;
      curAz = THREE.MathUtils.lerp(curAz, userAz, 0.08);
      curPolar = THREE.MathUtils.lerp(curPolar, Math.max(0.75, Math.min(1.4, goal.polar + userPolar)), 0.08);
      curRadius = THREE.MathUtils.lerp(curRadius, targetRadius, 0.06);

      camera.position.set(
        curRadius * Math.sin(curPolar) * Math.sin(curAz),
        curRadius * Math.cos(curPolar) + goal.targetY,
        curRadius * Math.sin(curPolar) * Math.cos(curAz)
      );
      camera.lookAt(0, goal.targetY * 0.72, 0);

      if (nowMs - lastProjMs > 95 && presetRef.current === "hero") {
        lastProjMs = nowMs;
        const rect = renderer.domElement.getBoundingClientRect();
        const tags: ProjectedVemTag[] = [];
        let shown = 0;
        vemNodes.forEach((entry, id) => {
          if (shown >= 3 && id !== selectedRef.current) return;
          projVec.copy(entry.worldPos);
          projVec.y += 0.28;
          projVec.project(camera);
          if (projVec.z >= 1 || projVec.z <= -1) return;
          const xPx = (projVec.x * 0.5 + 0.5) * rect.width;
          const yPx = (-projVec.y * 0.5 + 0.5) * rect.height;
          if (xPx < 48 || xPx > rect.width - 48 || yPx < 86 || yPx > rect.height - 200) return;
          shown += 1;
          tags.push({
            id,
            meters: entry.signal.approxMeters ?? 25,
            unlockType: entry.signal.unlockType,
            within25m: entry.signal.withinDiscoveryRange,
            xPx,
            yPx,
            isSelected: id === selectedRef.current,
          });
        });
        setVemTags(tags);
      } else if (presetRef.current !== "hero") {
        setVemTags((prev) => (prev.length ? [] : prev));
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      domEl.removeEventListener("webglcontextlost", onLost);
      vemNodes.forEach((n) => n.mat.dispose());
      vemNodes.clear();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [setSelectedSignalId, triggerSonarPing]);

  return (
    <>
      {webglLost ? (
        <IslandFallback isNight={theme === "night"} onTap={() => triggerSonarPing(0, 0, true)} />
      ) : (
        <div
          ref={containerRef}
          aria-label="Original Dribbble-style 3D clay island with original anime-styled characters and floating vem orb"
          className="fixed inset-0 z-0 h-[100dvh] w-full touch-none cursor-grab active:cursor-grabbing"
          style={{
            background:
              theme === "night"
                ? "radial-gradient(circle at 76% 20%, rgba(242,156,181,0.16) 0%, #0D1712 65%)"
                : "radial-gradient(circle at 80% 18%, rgba(250,217,227,0.52) 0%, #EDF9F2 48%, #FFFFFF 100%)",
          }}
        />
      )}

      {vemTags.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {vemTags.map((t) => {
            const Icon = t.within25m ? Play : t.unlockType === "weather" ? CloudRain : t.unlockType === "time_window" ? Clock : Lock;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedSignalId(t.id);
                  navigate(`/discover/${t.id}`);
                }}
                style={{ left: `${t.xPx}px`, top: `${t.yPx}px` }}
                className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold vanrah-card hover:scale-105 transition-transform cursor-pointer whitespace-nowrap ${
                  t.isSelected ? "ring-2 ring-[#F29CB5]" : ""
                }`}
              >
                <span className={`flex h-4 w-4 items-center justify-center rounded-full ${t.within25m ? "bg-[#16A357] text-white" : "bg-[#FCE8EE] text-[#0C1A12]"}`}>
                  <Icon className="h-2.5 w-2.5" />
                </span>
                <span className="text-[var(--ink-primary)]">{t.meters}m vem</span>
                <span className="hidden sm:inline text-[10px] font-medium text-[var(--ink-secondary)]">
                  · {unlockTypeLabel(t.unlockType)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
