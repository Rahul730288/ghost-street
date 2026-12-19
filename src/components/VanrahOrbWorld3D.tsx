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

const LIQUID_VERT = `
  uniform float uTime;
  uniform float uPulse;
  uniform float uEnergy;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisp;

  void main() {
    vec3 p = position;
    float w1 = sin(p.x * 2.4 + uTime * 1.2) * cos(p.y * 2.0 - uTime * 0.9);
    float w2 = sin(p.z * 2.5 + uTime * 1.35) * 0.45;
    float xyLen = length(p.xy);
    float ripple = sin(xyLen * 5.0 - uPulse * 14.0) * exp(-uPulse * 2.4) * 0.14;
    float disp = (w1 * 0.045 + w2 * 0.028 + ripple) * (1.0 + uEnergy * 0.65);
    vec3 displaced = p + normal * disp;
    vDisp = disp;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const LIQUID_FRAG = `
  uniform float uNight;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisp;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(0.0, dot(n, v)), 2.1);

    vec3 lDir = normalize(vec3(0.65, 0.85, 0.7));
    float diff = max(0.0, dot(n, lDir));
    vec3 h = normalize(lDir + v);
    float spec = pow(max(0.0, dot(n, h)), 38.0);

    vec3 pearl = mix(vec3(0.97, 1.0, 0.98), vec3(0.18, 0.36, 0.26), uNight);
    vec3 mint  = mix(vec3(0.66, 0.93, 0.78), vec3(0.28, 0.74, 0.49), uNight);
    vec3 blush = mix(vec3(0.97, 0.78, 0.84), vec3(0.86, 0.56, 0.67), uNight);

    // Subtle pastel mint body with a delicate sakura-blush edge whisper
    vec3 baseCol = mix(mint, pearl, diff * 0.58 + clamp(vDisp * 3.0, 0.0, 0.25));
    float pulseGlow = exp(-uPulse * 2.2) * 0.35;
    vec3 col = mix(baseCol, blush, fresnel * 0.48 + pulseGlow * 0.25);
    col += vec3(1.0) * spec * 0.68;

    gl_FragColor = vec4(col, 0.92);
  }
`;

function createSoftCircleTexture(rgbaInner: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, rgbaInner);
    g.addColorStop(0.55, rgbaInner.replace(/[\d.]+\)$/, "0.45)"));
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Builds an original, stylized, faceless porcelain-silhouette winter figure (100% copyright-safe) */
function createOriginalFigure({
  heightScale,
  coatColor,
  scarfColor,
  hairColor,
  hasBobHair,
  disposables,
}: {
  heightScale: number;
  coatColor: number;
  scarfColor: number;
  hairColor: number;
  hasBobHair: boolean;
  disposables: Array<{ dispose: () => void }>;
}) {
  const group = new THREE.Group();

  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72, metalness: 0.04 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf9ede6, roughness: 0.65, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78, metalness: 0.05 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.68, metalness: 0.02 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x16241c, roughness: 0.85 });
  disposables.push(coatMat, skinMat, hairMat, scarfMat, legMat);

  // Clean sculpted winter coat via LatheGeometry (timeless abstract silhouette)
  const coatPts = [
    new THREE.Vector2(0.0, 0.34),
    new THREE.Vector2(0.28, 0.34),
    new THREE.Vector2(0.25, 0.78),
    new THREE.Vector2(0.21, 1.18),
    new THREE.Vector2(0.14, 1.32),
    new THREE.Vector2(0.0, 1.32),
  ];
  const coatGeo = new THREE.LatheGeometry(coatPts, 28);
  const coat = new THREE.Mesh(coatGeo, coatMat);
  group.add(coat);

  // Subtle boots / legs
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.24, 6, 12);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.08, 0.19, 0);
  const legR = new THREE.Mesh(legGeo, legMat);
  legR.position.set(0.08, 0.19, 0);
  group.add(legL, legR);

  // Head (smooth abstract porcelain oval, zero copyrighted face details)
  const headGeo = new THREE.SphereGeometry(0.175, 24, 24);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.54, 0);
  group.add(head);

  // Stylized hair cap / soft bob silhouette
  const hairGeo = new THREE.SphereGeometry(0.188, 22, 18, 0, Math.PI * 2, 0, hasBobHair ? Math.PI * 0.68 : Math.PI * 0.56);
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.set(0, 1.56, -0.02);
  hair.rotation.x = -0.18;
  group.add(hair);

  if (hasBobHair) {
    const bobGeo = new THREE.CylinderGeometry(0.182, 0.195, 0.24, 18, 1, true, Math.PI * 0.55, Math.PI * 1.9);
    const bob = new THREE.Mesh(bobGeo, hairMat);
    bob.position.set(0, 1.44, -0.03);
    group.add(bob);
    disposables.push(bobGeo);
  }

  // Soft wrapped scarf ring + gently fluttering scarf tail
  const scarfRingGeo = new THREE.TorusGeometry(0.145, 0.048, 12, 28);
  const scarfRing = new THREE.Mesh(scarfRingGeo, scarfMat);
  scarfRing.position.set(0, 1.33, 0);
  scarfRing.rotation.x = Math.PI / 2;
  group.add(scarfRing);

  const tailGeo = new THREE.BoxGeometry(0.085, 0.34, 0.028);
  const tail = new THREE.Mesh(tailGeo, scarfMat);
  tail.position.set(0.09, 1.15, 0.15);
  tail.rotation.z = 0.24;
  tail.rotation.x = -0.18;
  group.add(tail);

  group.scale.setScalar(heightScale);
  disposables.push(coatGeo, legGeo, headGeo, hairGeo, scarfRingGeo, tailGeo);
  return { group, scarfTail: tail };
}

function getPresetCamera(preset: CameraPreset) {
  switch (preset) {
    case "hero":
      return { radius: 7.4, polar: 1.24, targetY: 1.05 };
    case "radar":
      return { radius: 9.2, polar: 0.92, targetY: 0.9 };
    default:
      return { radius: 8.6, polar: 1.15, targetY: 1.0 };
  }
}

function ConfessionSvgFallback({ onTap, isNight }: { onTap: () => void; isNight: boolean }) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label="Original 3D winter dusk confession promenade fallback"
      className="fixed inset-0 z-0 flex items-center justify-center cursor-pointer"
      style={{
        background: isNight
          ? "radial-gradient(circle at 75% 22%, rgba(242,156,181,0.16), #0D1712 68%)"
          : "radial-gradient(circle at 78% 18%, rgba(250,217,227,0.52) 0%, #EEF9F2 50%, #FFFFFF 100%)",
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
    audioEnergy,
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
  const energyRef = useRef(audioEnergy);

  themeRef.current = theme;
  presetRef.current = cameraPreset;
  signalsRef.current = signals;
  selectedRef.current = selectedSignalId;
  pulseRef.current = sonarPulse;
  liteRef.current = liteMode;
  reducedRef.current = reducedMotion;
  energyRef.current = audioEnergy;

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
    renderer.toneMappingExposure = 1.08;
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
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 70);
    const disposables: Array<{ dispose: () => void }> = [];

    // Soft bright white-mint lighting with gentle sakura-blush key warmth
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc9f2d8, 1.45);
    const key = new THREE.DirectionalLight(0xfff4f7, 1.55);
    key.position.set(5, 8, 6);
    const mintFill = new THREE.DirectionalLight(0xb4f0cb, 1.0);
    mintFill.position.set(-5, 3, -4);
    scene.add(hemi, key, mintFill);

    const stage = new THREE.Group();
    scene.add(stage);

    // 1. Snow-Dusted Minimalist Park Terrace Island
    const groundGeo = new THREE.CylinderGeometry(4.2, 4.4, 0.24, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xf7fcf9,
      roughness: 0.78,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.12;
    stage.add(ground);

    // Soft pastel green inset ring path
    const pathRingGeo = new THREE.RingGeometry(2.6, 2.85, 64);
    pathRingGeo.rotateX(-Math.PI / 2);
    const pathRingMat = new THREE.MeshBasicMaterial({ color: 0xb4f0cb, transparent: true, opacity: 0.65 });
    const pathRing = new THREE.Mesh(pathRingGeo, pathRingMat);
    pathRing.position.y = 0.015;
    stage.add(pathRing);
    disposables.push(groundGeo, groundMat, pathRingGeo, pathRingMat);

    // Curved delicate park balustrade / railing silhouette behind couple
    const railMat = new THREE.MeshStandardMaterial({ color: 0xdbece2, roughness: 0.55, metalness: 0.15 });
    const railArcGeo = new THREE.TorusGeometry(3.4, 0.035, 10, 48, Math.PI * 0.68);
    const topRail = new THREE.Mesh(railArcGeo, railMat);
    topRail.rotation.set(Math.PI / 2, 0, Math.PI * 0.66);
    topRail.position.set(0, 0.92, -0.35);
    stage.add(topRail);
    const postGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.92, 8);
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * 0.66 + (i / 6) * Math.PI * 0.68;
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(Math.cos(a) * 3.4, 0.46, Math.sin(a) * 3.4 - 0.35);
      stage.add(post);
    }
    disposables.push(railMat, railArcGeo, postGeo);

    // Minimalist Glowing Park Lamppost with Pastel Blush-Mint Halo
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.06, 3.65, 10);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x264234, roughness: 0.6, metalness: 0.25 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(-1.65, 1.82, -1.55);
    const armGeo = new THREE.BoxGeometry(0.75, 0.05, 0.05);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(-1.3, 3.55, -1.55);
    const bulbGeo = new THREE.SphereGeometry(0.18, 20, 20);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4ec });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(-0.98, 3.44, -1.55);
    const lampLight = new THREE.PointLight(0xffd2e0, 5.2, 9);
    lampLight.position.set(-0.98, 3.25, -1.55);
    const glowTex = createSoftCircleTexture("rgba(255, 210, 224, 0.85)");
    const lampGlowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.58, depthWrite: false });
    const lampGlow = new THREE.Sprite(lampGlowMat);
    lampGlow.position.copy(bulb.position);
    lampGlow.scale.set(2.3, 2.3, 1);
    stage.add(pole, arm, bulb, lampLight, lampGlow);
    disposables.push(poleGeo, poleMat, armGeo, bulbGeo, bulbMat, glowTex, lampGlowMat);

    // 2. Original Stylized Minimalist Winter Couple Figures (100% copyright-safe, faceless silhouettes)
    const figA = createOriginalFigure({
      heightScale: 1.04,
      coatColor: 0x162b20, // Deep pine-black winter coat
      scarfColor: 0xb4f0cb, // Pastel mint scarf
      hairColor: 0x0f1c15,
      hasBobHair: false,
      disposables,
    });
    figA.group.position.set(-0.62, 0, 0.15);
    figA.group.rotation.y = Math.PI * 0.44;
    stage.add(figA.group);

    const figB = createOriginalFigure({
      heightScale: 0.94,
      coatColor: 0xfffdfd, // Snow-white winter coat
      scarfColor: 0xf4b6c9, // Whisper sakura blush scarf
      hairColor: 0x2a1f24,
      hasBobHair: true,
      disposables,
    });
    figB.group.position.set(0.62, 0, 0.12);
    figB.group.rotation.y = -Math.PI * 0.44;
    stage.add(figB.group);

    // 3. Luminous Liquid Mint-Blush "Vem" Orb floating quietly between them!
    const orbCoreGeo = new THREE.SphereGeometry(0.36, 48, 48);
    const orbUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 10 },
      uEnergy: { value: 0 },
      uNight: { value: themeRef.current === "night" ? 1 : 0 },
    };
    const orbCoreMat = new THREE.ShaderMaterial({
      uniforms: orbUniforms,
      vertexShader: LIQUID_VERT,
      fragmentShader: LIQUID_FRAG,
      transparent: true,
    });
    const floatingVem = new THREE.Mesh(orbCoreGeo, orbCoreMat);
    floatingVem.position.set(0, 1.38, 0.25);
    stage.add(floatingVem);
    disposables.push(orbCoreGeo, orbCoreMat);

    // Soft blush-mint expanding ripple ring on snow deck
    const rippleGeo = new THREE.RingGeometry(0.42, 0.52, 64);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xf29cb5,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const rippleRing = new THREE.Mesh(rippleGeo, rippleMat);
    rippleRing.position.set(0, 0.03, 0.12);
    stage.add(rippleRing);
    disposables.push(rippleGeo, rippleMat);

    // 4. Soft Snowflakes + Tiny Blush Sakura Petals
    const snowTex = createSoftCircleTexture("rgba(255, 255, 255, 0.95)");
    const petalTex = createSoftCircleTexture("rgba(244, 174, 196, 0.95)");

    const makeParticles = (count: number, size: number, tex: THREE.CanvasTexture, opacity: number) => {
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = (Math.random() - 0.5) * 12;
        arr[i * 3 + 1] = Math.random() * 7.5;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 10;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      const m = new THREE.PointsMaterial({ map: tex, size, transparent: true, opacity, depthWrite: false });
      const pts = new THREE.Points(g, m);
      stage.add(pts);
      disposables.push(g, m);
      return { geo: g, pts };
    };

    const snowSys = makeParticles(liteRef.current ? 75 : 150, 0.11, snowTex, 0.85);
    const petalSys = makeParticles(liteRef.current ? 24 : 46, 0.14, petalTex, 0.72);
    disposables.push(snowTex, petalTex);

    // 5. Orbiting Nearby Vem Pearl Nodes
    const vemOrbGroup = new THREE.Group();
    stage.add(vemOrbGroup);
    const miniOrbGeo = new THREE.SphereGeometry(0.14, 20, 20);
    disposables.push(miniOrbGeo);
    const vemNodes = new Map<
      string,
      { mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; baseAngle: number; radius: number; height: number; worldPos: THREE.Vector3; signal: SignalWithFrequency }
    >();

    // Interaction (smooth damped orbit + tap ripple)
    let dragging = false;
    let dragged = 0;
    let lastX = 0;
    let lastY = 0;
    let userAzimuth = 0;
    let velAzimuth = 0;
    let userPolarOffset = 0;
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
      userAzimuth -= dx * 0.0065;
      velAzimuth = -dx * 0.0022;
      userPolarOffset = Math.max(-0.32, Math.min(0.24, userPolarOffset - dy * 0.0035));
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
    let curAz = 0.08;
    let curPolar = 1.24;
    let curRadius = 7.4;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();
      const isNight = themeRef.current === "night";

      orbUniforms.uNight.value = THREE.MathUtils.lerp(orbUniforms.uNight.value, isNight ? 1 : 0, 0.08);
      orbUniforms.uTime.value = reducedRef.current ? 0 : elapsed;
      orbUniforms.uEnergy.value = THREE.MathUtils.lerp(orbUniforms.uEnergy.value, energyRef.current, 0.14);
      groundMat.color.lerp(new THREE.Color(isNight ? 0x162920 : 0xf7fcf9), 0.06);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, isNight ? 0.68 : 1.48, 0.06);

      const sp = pulseRef.current;
      const pulseAge = sp ? (nowMs - sp.createdAtMs) / 1000 : 99;
      orbUniforms.uPulse.value = pulseAge;

      if (pulseAge < 1.5 && !reducedRef.current) {
        const p = pulseAge / 1.5;
        rippleRing.scale.setScalar(1 + p * 7.2);
        rippleMat.opacity = (1 - p) * 0.55;
      } else {
        rippleMat.opacity = 0;
      }

      if (!reducedRef.current) {
        floatingVem.position.y = 1.38 + Math.sin(elapsed * 1.4) * 0.09;
        figA.scarfTail.rotation.z = 0.24 + Math.sin(elapsed * 2.1) * 0.1;
        figB.scarfTail.rotation.z = 0.22 + Math.cos(elapsed * 2.3) * 0.12;

        // Drift snow & blush petals gently
        const driftSys = (sys: { geo: THREE.BufferGeometry }, fallSpd: number, sway: number) => {
          const attr = sys.geo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < attr.count; i++) {
            let y = attr.getY(i) - dt * fallSpd;
            let x = attr.getX(i) + Math.sin(elapsed * 0.7 + i) * dt * sway;
            if (y < 0.02) y = 7.4;
            if (x > 6) x = -6;
            if (x < -6) x = 6;
            attr.setY(i, y);
            attr.setX(i, x);
          }
          attr.needsUpdate = true;
        };
        driftSys(snowSys, 0.65, 0.14);
        driftSys(petalSys, 0.42, 0.28);
      }

      // Orbiting nearby vem bubbles
      const sigList = signalsRef.current.slice(0, 5);
      const seen = new Set(sigList.map((s) => s.id));
      for (const [id, entry] of vemNodes.entries()) {
        if (!seen.has(id)) {
          vemOrbGroup.remove(entry.mesh);
          entry.mat.dispose();
          vemNodes.delete(id);
        }
      }
      sigList.forEach((sig, idx) => {
        const colHex = sig.withinDiscoveryRange
          ? 0x16a357
          : sig.unlockType === "weather"
            ? 0x7fe3a7
            : 0xf4b6c9;
        let entry = vemNodes.get(sig.id);
        if (!entry) {
          const mat = new THREE.MeshPhysicalMaterial({ color: colHex, roughness: 0.15, clearcoat: 1.0 });
          const mesh = new THREE.Mesh(miniOrbGeo, mat);
          vemOrbGroup.add(mesh);
          entry = {
            mesh,
            mat,
            baseAngle: (idx / Math.max(1, sigList.length)) * Math.PI * 2 + 0.4,
            radius: 2.35 + (idx % 2) * 0.55,
            height: 1.05 + (idx % 3) * 0.55,
            worldPos: new THREE.Vector3(),
            signal: sig,
          };
          vemNodes.set(sig.id, entry);
        } else {
          entry.signal = sig;
          entry.mat.color.setHex(colHex);
        }
        const a = entry.baseAngle + (reducedRef.current ? 0 : elapsed * 0.18);
        entry.mesh.position.set(
          Math.cos(a) * entry.radius,
          entry.height + (reducedRef.current ? 0 : Math.sin(elapsed * 1.4 + idx) * 0.12),
          Math.sin(a) * entry.radius
        );
        entry.mesh.scale.setScalar(sig.id === selectedRef.current ? 1.3 : 1.0);
        entry.mesh.getWorldPosition(entry.worldPos);
      });

      // Gentle camera sway & orbit damping
      if (!dragging) {
        userAzimuth += velAzimuth;
        velAzimuth *= 0.92;
        if (!reducedRef.current && presetRef.current === "hero") {
          userAzimuth += dt * 0.045;
        }
      }
      const goal = getPresetCamera(presetRef.current);
      const isNarrow = (container.clientWidth || window.innerWidth) < 640;
      const targetRadius = isNarrow ? goal.radius + 1.5 : goal.radius;
      curAz = THREE.MathUtils.lerp(curAz, userAzimuth, 0.07);
      curPolar = THREE.MathUtils.lerp(curPolar, Math.max(0.75, Math.min(1.42, goal.polar + userPolarOffset)), 0.07);
      curRadius = THREE.MathUtils.lerp(curRadius, targetRadius, 0.06);

      camera.position.set(
        curRadius * Math.sin(curPolar) * Math.sin(curAz),
        curRadius * Math.cos(curPolar) + goal.targetY,
        curRadius * Math.sin(curPolar) * Math.cos(curAz)
      );
      camera.lookAt(0, goal.targetY, 0);

      if (nowMs - lastProjMs > 95 && presetRef.current === "hero") {
        lastProjMs = nowMs;
        const rect = renderer.domElement.getBoundingClientRect();
        const tags: ProjectedVemTag[] = [];
        let count = 0;
        vemNodes.forEach((entry, id) => {
          if (count >= 3 && id !== selectedRef.current) return;
          projVec.copy(entry.worldPos);
          projVec.y += 0.28;
          projVec.project(camera);
          if (projVec.z >= 1 || projVec.z <= -1) return;
          const xPx = (projVec.x * 0.5 + 0.5) * rect.width;
          const yPx = (-projVec.y * 0.5 + 0.5) * rect.height;
          if (xPx < 48 || xPx > rect.width - 48 || yPx < 86 || yPx > rect.height - 210) return;
          count += 1;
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
        <ConfessionSvgFallback isNight={theme === "night"} onTap={() => triggerSonarPing(0, 0, true)} />
      ) : (
        <div
          ref={containerRef}
          aria-label="Original 3D winter dusk park scene with floating pastel mint and blush vem orb"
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
