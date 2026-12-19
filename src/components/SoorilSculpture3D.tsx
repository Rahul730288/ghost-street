import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { Play, CloudRain, Clock, Lock } from "lucide-react";
import { useWorld, type CameraPreset, type SignalWithFrequency } from "@/context/WorldContext";
import { unlockTypeLabel } from "@/lib/utils";

interface ProjectedOrb {
  id: string;
  title: string;
  meters: number;
  unlockType: string;
  weatherCondition?: string | null;
  within25m: boolean;
  xPx: number;
  yPx: number;
  isSelected: boolean;
}

function getCameraGoal(preset: CameraPreset) {
  switch (preset) {
    case "hero":
      return { radius: 13.5, polar: 0.96, azimuth: 0.25, targetY: 0.55 };
    case "radar":
      return { radius: 14.2, polar: 0.48, azimuth: 0.0, targetY: 0.2 };
    case "echoes":
      return { radius: 11.2, polar: 1.02, azimuth: -0.55, targetY: 0.75 };
    case "drop":
      return { radius: 10.6, polar: 0.92, azimuth: 0.75, targetY: 0.8 };
    default:
      return { radius: 14.8, polar: 0.88, azimuth: 0.4, targetY: 0.5 };
  }
}

function SculptureSvgFallback({
  isNight,
  onTap,
}: {
  isNight: boolean;
  onTap: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label="Interactive Sooril 3D acoustic monument fallback"
      className="fixed inset-0 z-0 flex items-center justify-center cursor-pointer"
      style={{
        background: isNight
          ? "radial-gradient(circle at 50% 42%, #242B48 0%, #121521 72%)"
          : "radial-gradient(circle at 50% 42%, #FFFFFF 0%, #F6F3EC 52%, #EAE5DA 100%)",
      }}
    >
      <svg viewBox="0 0 420 420" className="w-[min(86vw,520px)] h-auto opacity-95">
        {[178, 150, 122, 94, 68].map((r, i) => (
          <ellipse
            key={r}
            cx="210"
            cy={225 + i * 2}
            rx={r}
            ry={r * 0.42}
            fill="none"
            stroke={i === 4 ? "#F0502E" : isNight ? "rgba(247,245,240,0.22)" : "rgba(23,22,28,0.14)"}
            strokeWidth={i === 4 ? 2.5 : 1.5}
          />
        ))}
        <circle cx="210" cy="186" r="28" fill="#F0502E" />
        <circle cx="201" cy="177" r="8" fill="rgba(255,255,255,0.45)" />
      </svg>
    </button>
  );
}

export function SoorilSculpture3D() {
  const navigate = useNavigate();
  const {
    theme,
    liveWeather,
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
  const [orbs, setOrbs] = useState<ProjectedOrb[]>([]);

  const themeRef = useRef(theme);
  const weatherRef = useRef(liveWeather);
  const presetRef = useRef(cameraPreset);
  const signalsRef = useRef<SignalWithFrequency[]>(signals);
  const selectedRef = useRef(selectedSignalId);
  const pulseRef = useRef(sonarPulse);
  const liteRef = useRef(liteMode);
  const reducedRef = useRef(reducedMotion);
  const energyRef = useRef(audioEnergy);

  themeRef.current = theme;
  weatherRef.current = liveWeather;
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
        alpha: false,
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
    renderer.toneMappingExposure = 1.04;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(themeRef.current === "night" ? 0x121521 : 0xf6f3ec);
    scene.background = bgColor.clone();
    const fog = new THREE.FogExp2(bgColor.getHex(), 0.022);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 90);
    const disposables: Array<{ dispose: () => void }> = [];

    // Studio-quality soft lighting (warm daylight / twilight)
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8d1c2, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 1.85);
    keyLight.position.set(10, 16, 11);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffb899, 0.9);
    rimLight.position.set(-11, 7, -9);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xaad0ff, 0.65);
    fillLight.position.set(0, -6, 12);
    scene.add(fillLight);

    // Central Monument Group
    const monument = new THREE.Group();
    scene.add(monument);

    // ------------------------------------------------------------------
    // 1. ITERATIVE CONCENTRIC BEVELED ACOUSTIC RING TERRACES (8 Tiers)
    // ------------------------------------------------------------------
    const ringCount = 8;
    const ringMeshes: THREE.Mesh[] = [];
    const ringMats: THREE.MeshPhysicalMaterial[] = [];

    for (let i = 0; i < ringCount; i++) {
      const innerR = 0.85 + i * 0.56;
      const outerR = innerR + 0.44;
      const heightSeg = 0.36 - i * 0.024;
      const bevel = 0.045;

      // Smooth architectural stepped profile via LatheGeometry
      const pts = [
        new THREE.Vector2(innerR, 0),
        new THREE.Vector2(outerR, 0),
        new THREE.Vector2(outerR, heightSeg - bevel),
        new THREE.Vector2(outerR - bevel, heightSeg),
        new THREE.Vector2(innerR + bevel, heightSeg),
        new THREE.Vector2(innerR, heightSeg - bevel),
        new THREE.Vector2(innerR, 0),
      ];
      const geo = new THREE.LatheGeometry(pts, liteRef.current ? 40 : 72);
      const isAccentRing = i === 0 || i === 4;
      const mat = new THREE.MeshPhysicalMaterial({
        color: isAccentRing
          ? i === 0
            ? 0xf0502e
            : 0x2063f0
          : themeRef.current === "night"
            ? 0x262d44
            : 0xfbf9f4,
        roughness: isAccentRing ? 0.25 : 0.42,
        metalness: isAccentRing ? 0.08 : 0.02,
        clearcoat: 0.45,
        clearcoatRoughness: 0.28,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = -0.55 + (ringCount - 1 - i) * 0.06;
      monument.add(mesh);
      ringMeshes.push(mesh);
      ringMats.push(mat);
      disposables.push(geo, mat);
    }

    // ------------------------------------------------------------------
    // 2. ITERATIVE HARMONIC SOUND PILLARS (48 Ceramic EQ Columns)
    // ------------------------------------------------------------------
    const pillarCount = 48;
    const pillarGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 10);
    const pillarMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0502e,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.5,
    });
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
    monument.add(pillars);
    disposables.push(pillarGeo, pillarMat);

    // ------------------------------------------------------------------
    // 3. CENTRAL FLOATING RESONANCE CORE (Glass & Coral Heart)
    // ------------------------------------------------------------------
    const coreGroup = new THREE.Group();
    coreGroup.position.y = 1.65;
    monument.add(coreGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.68, 4);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0502e,
      emissive: 0xd93818,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreGroup.add(coreMesh);

    const outerHaloGeo = new THREE.TorusGeometry(1.18, 0.025, 16, 80);
    const outerHaloMat = new THREE.MeshStandardMaterial({
      color: 0xe89212,
      roughness: 0.28,
      metalness: 0.72,
    });
    const outerHalo = new THREE.Mesh(outerHaloGeo, outerHaloMat);
    outerHalo.rotation.x = Math.PI * 0.36;
    coreGroup.add(outerHalo);

    const innerHaloGeo = new THREE.TorusGeometry(0.95, 0.018, 12, 64);
    const innerHaloMat = new THREE.MeshStandardMaterial({
      color: 0x2063f0,
      roughness: 0.3,
      metalness: 0.45,
    });
    const innerHalo = new THREE.Mesh(innerHaloGeo, innerHaloMat);
    innerHalo.rotation.y = Math.PI * 0.25;
    coreGroup.add(innerHalo);
    disposables.push(coreGeo, coreMat, outerHaloGeo, outerHaloMat, innerHaloGeo, innerHaloMat);

    // Soft Architectural Contact Shadow Disc underneath Monument
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext("2d");
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 120);
      grad.addColorStop(0, "rgba(23, 22, 28, 0.22)");
      grad.addColorStop(0.65, "rgba(23, 22, 28, 0.07)");
      grad.addColorStop(1, "rgba(23, 22, 28, 0.0)");
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.PlaneGeometry(14, 14);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = -0.62;
    scene.add(shadowDisc);
    disposables.push(shadowTex, shadowGeo, shadowMat);

    // ------------------------------------------------------------------
    // 4. WEATHER-REACTIVE PARTICLES (Dust Motes vs Rain Drops)
    // ------------------------------------------------------------------
    const particleCount = liteRef.current ? 120 : 260;
    const pGeo = new THREE.BufferGeometry();
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 18;
      pPositions[i * 3 + 1] = Math.random() * 10 - 1;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe89212,
      size: 0.08,
      transparent: true,
      opacity: 0.42,
    });
    const weatherParticles = new THREE.Points(pGeo, pMat);
    scene.add(weatherParticles);
    disposables.push(pGeo, pMat);

    // ------------------------------------------------------------------
    // 5. FLOATING CAPSULE SIGNAL ORBS
    // ------------------------------------------------------------------
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);
    const orbGeo = new THREE.SphereGeometry(0.24, 24, 24);
    const orbStemGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 8);
    const orbStemMat = new THREE.MeshBasicMaterial({ color: 0x9998a3, transparent: true, opacity: 0.42 });
    disposables.push(orbGeo, orbStemGeo, orbStemMat);

    const orbNodes = new Map<
      string,
      {
        mesh: THREE.Mesh;
        stem: THREE.Mesh;
        mat: THREE.MeshPhysicalMaterial;
        worldPos: THREE.Vector3;
        signal: SignalWithFrequency;
      }
    >();

    // Pointer Orbit Inertia & Tap Raycasting
    let dragActive = false;
    let draggedPx = 0;
    let lastX = 0;
    let lastY = 0;
    let userAzimuth = 0;
    let userPolarOffset = 0;
    let velAzimuth = 0;
    let curAzimuth = 0.25;
    let curPolar = 0.96;
    let curRadius = 13.5;
    let curTargetY = 0.55;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function onPointerDown(e: PointerEvent) {
      dragActive = true;
      draggedPx = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    }

    function onPointerMove(e: PointerEvent) {
      if (!dragActive) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      draggedPx += Math.hypot(dx, dy);
      userAzimuth -= dx * 0.0065;
      velAzimuth = -dx * 0.0024;
      userPolarOffset = Math.max(-0.42, Math.min(0.32, userPolarOffset - dy * 0.004));
    }

    function onPointerUp(e: PointerEvent) {
      if (!dragActive) return;
      dragActive = false;
      if (draggedPx > 8) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const orbMeshes = Array.from(orbNodes.values()).map((n) => n.mesh);
      const orbHits = raycaster.intersectObjects(orbMeshes, false);
      if (orbHits.length > 0) {
        const hit = orbHits[0].object;
        for (const [id, entry] of orbNodes.entries()) {
          if (entry.mesh === hit) {
            setSelectedSignalId(id);
            triggerSonarPing(entry.worldPos.x, entry.worldPos.z, true);
            return;
          }
        }
      }

      // Tap monument / empty space -> trigger harmonic outward ring ripple!
      triggerSonarPing(0, 0, true);
    }

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let raf = 0;
    let lastProjMs = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();
      const isNight = themeRef.current === "night";
      const wx = weatherRef.current;

      // Smooth Day <-> Night palette interpolation
      const targetBg = new THREE.Color(isNight ? 0x121521 : 0xf6f3ec);
      bgColor.lerp(targetBg, 0.05);
      scene.background = bgColor;
      fog.color.copy(bgColor);
      fog.density = THREE.MathUtils.lerp(fog.density, wx?.isFoggy ? 0.056 : 0.019, 0.04);

      hemi.color.lerp(new THREE.Color(isNight ? 0x7b89c9 : 0xfffaf2), 0.05);
      hemi.groundColor.lerp(new THREE.Color(isNight ? 0x191d2e : 0xd8d1c2), 0.05);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, isNight ? 0.72 : 1.38, 0.05);
      keyLight.intensity = THREE.MathUtils.lerp(keyLight.intensity, isNight ? 0.95 : 1.85, 0.05);
      shadowMat.opacity = isNight ? 0.48 : 0.92;

      ringMats.forEach((m, i) => {
        if (i !== 0 && i !== 4) {
          m.color.lerp(new THREE.Color(isNight ? 0x283049 : 0xfbf9f4), 0.06);
        }
      });

      // Ripple wave age
      const sp = pulseRef.current;
      const rippleAge = sp ? (nowMs - sp.createdAtMs) / 1000 : 99;

      // Iterative Ring Terrace Wave Animation
      for (let i = 0; i < ringCount; i++) {
        const baseH = -0.55 + (ringCount - 1 - i) * 0.06;
        const gentleWave = reducedRef.current
          ? 0
          : Math.sin(elapsed * 1.15 - i * 0.55) * 0.045;
        let pulseBoost = 0;
        if (rippleAge < 3.2 && !reducedRef.current) {
          const waveFront = rippleAge * 4.8;
          const dist = Math.abs(i - waveFront);
          pulseBoost = Math.max(0, 1 - dist / 1.4) * Math.max(0, 1 - rippleAge / 3.0) * 0.44;
        }
        ringMeshes[i].position.y = baseH + gentleWave + pulseBoost;
      }

      // Iterative EQ Pillars around Ring 2
      const pillarR = 3.15;
      for (let i = 0; i < pillarCount; i++) {
        const angle = (i / pillarCount) * Math.PI * 2;
        const energyBoost = energyRef.current * 0.85;
        let h = 0.25 + Math.abs(Math.sin(elapsed * 1.8 + i * 0.38)) * (0.48 + energyBoost);
        if (rippleAge < 2.6 && !reducedRef.current) {
          h += Math.max(0, 1 - Math.abs(rippleAge - 0.65) * 1.4) * 0.55;
        }
        dummy.position.set(Math.cos(angle) * pillarR, h * 0.5 - 0.2, Math.sin(angle) * pillarR);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
      }
      pillars.instanceMatrix.needsUpdate = true;

      // Central Core breathing + subtle gimbal orbit
      coreGroup.position.y = 1.65 + (reducedRef.current ? 0 : Math.sin(elapsed * 1.4) * 0.14);
      if (!reducedRef.current) {
        coreMesh.rotation.y = elapsed * 0.35;
        outerHalo.rotation.z = elapsed * 0.45;
        innerHalo.rotation.x = -elapsed * 0.6;
      }
      const coreScale = 1 + energyRef.current * 0.18 + (rippleAge < 0.7 ? (1 - rippleAge / 0.7) * 0.12 : 0);
      coreMesh.scale.setScalar(coreScale);

      // Weather Particles (Rain vs Clear Dust Motes)
      const isRaining = Boolean(wx?.isRaining);
      pMat.color.setHex(isRaining ? 0x2063f0 : isNight ? 0xfbb03b : 0xe89212);
      pMat.size = isRaining ? 0.065 : 0.075;
      pMat.opacity = isRaining ? 0.55 : isNight ? 0.48 : 0.35;
      const pAttr = pGeo.attributes.position as THREE.BufferAttribute;
      if (!reducedRef.current) {
        for (let i = 0; i < particleCount; i++) {
          let py = pAttr.getY(i);
          if (isRaining) {
            py -= dt * 7.5;
            if (py < -1) py = 9;
          } else {
            py += dt * 0.18 * (i % 2 === 0 ? 1 : 0.5);
            if (py > 8.5) py = -0.8;
          }
          pAttr.setY(i, py);
        }
        pAttr.needsUpdate = true;
      }

      // Sync Floating Capsule Signal Orbs
      const sigList = signalsRef.current;
      const activeIds = new Set(sigList.map((s) => s.id));
      for (const [id, node] of orbNodes.entries()) {
        if (!activeIds.has(id)) {
          orbGroup.remove(node.mesh, node.stem);
          node.mat.dispose();
          orbNodes.delete(id);
        }
      }

      sigList.slice(0, 8).forEach((sig, idx) => {
        const angle = (sig.coarseSector.angleDeg * Math.PI) / 180 + idx * 0.12;
        const distTier = 2.0 + Math.min(3.4, (sig.approxMeters || 25) * 0.025);
        const bobY = reducedRef.current ? 1.25 : 1.15 + Math.sin(elapsed * 1.45 + idx * 1.3) * 0.18 + (idx % 3) * 0.32;
        const wxPos = Math.cos(angle) * distTier;
        const wzPos = Math.sin(angle) * distTier;
        const worldPos = new THREE.Vector3(wxPos, bobY, wzPos);
        const colHex = sig.withinDiscoveryRange
          ? 0x149e63
          : sig.unlockType === "weather"
            ? 0x2063f0
            : 0xf0502e;

        let node = orbNodes.get(sig.id);
        if (!node) {
          const mat = new THREE.MeshPhysicalMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: 0.18,
            roughness: 0.18,
            clearcoat: 1,
          });
          const mesh = new THREE.Mesh(orbGeo, mat);
          const stem = new THREE.Mesh(orbStemGeo, orbStemMat);
          orbGroup.add(mesh, stem);
          node = { mesh, stem, mat, worldPos, signal: sig };
          orbNodes.set(sig.id, node);
        } else {
          node.signal = sig;
          node.worldPos.copy(worldPos);
          node.mat.color.setHex(colHex);
          node.mat.emissive.setHex(colHex);
        }

        const isSel = sig.id === selectedRef.current;
        node.mesh.position.copy(worldPos);
        node.mesh.scale.setScalar(isSel ? 1.32 : 1.0);
        const stemHeight = Math.max(0.2, bobY + 0.3);
        node.stem.position.set(wxPos, -0.3 + stemHeight * 0.5, wzPos);
        node.stem.scale.set(1, stemHeight, 1);
      });

      // Smooth Damped Orbit Camera Choreography
      const goal = getCameraGoal(presetRef.current);
      if (!dragActive) {
        userAzimuth += velAzimuth;
        velAzimuth *= 0.92;
        if (!reducedRef.current && presetRef.current === "hero") {
          userAzimuth += dt * 0.08;
        }
      }
      curAzimuth = THREE.MathUtils.lerp(curAzimuth, goal.azimuth + userAzimuth, 0.07);
      curPolar = THREE.MathUtils.lerp(curPolar, Math.max(0.35, Math.min(1.28, goal.polar + userPolarOffset)), 0.07);
      curRadius = THREE.MathUtils.lerp(curRadius, goal.radius, 0.06);
      curTargetY = THREE.MathUtils.lerp(curTargetY, goal.targetY, 0.06);

      camera.position.set(
        curRadius * Math.sin(curPolar) * Math.sin(curAzimuth),
        curRadius * Math.cos(curPolar) + curTargetY,
        curRadius * Math.sin(curPolar) * Math.cos(curAzimuth)
      );
      camera.lookAt(0, curTargetY, 0);

      // Project crisp floating orb tags strictly on Hero / Radar (max 4 to keep screen super calm!)
      if (nowMs - lastProjMs > 90 && (presetRef.current === "hero" || presetRef.current === "radar")) {
        lastProjMs = nowMs;
        const rect = renderer.domElement.getBoundingClientRect();
        const next: ProjectedOrb[] = [];
        let shown = 0;
        orbNodes.forEach((entry, id) => {
          const isSel = id === selectedRef.current;
          if (!isSel && shown >= 3) return;
          projVec.copy(entry.worldPos);
          projVec.y += 0.45;
          projVec.project(camera);
          if (projVec.z >= 1 || projVec.z <= -1) return;
          const xPx = (projVec.x * 0.5 + 0.5) * rect.width;
          const yPx = (-projVec.y * 0.5 + 0.5) * rect.height;
          if (xPx < 48 || xPx > rect.width - 48 || yPx < 76 || yPx > rect.height - 130) return;
          shown += 1;
          next.push({
            id,
            title: entry.signal.title.replace(" [Demo]", ""),
            meters: entry.signal.approxMeters ?? 25,
            unlockType: entry.signal.unlockType,
            weatherCondition: entry.signal.weatherCondition,
            within25m: entry.signal.withinDiscoveryRange,
            xPx,
            yPx,
            isSelected: isSel,
          });
        });
        setOrbs(next);
      } else if (presetRef.current !== "hero" && presetRef.current !== "radar") {
        setOrbs((prev) => (prev.length ? [] : prev));
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      domEl.removeEventListener("webglcontextlost", onContextLost);
      orbNodes.forEach((n) => n.mat.dispose());
      orbNodes.clear();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [setSelectedSignalId, triggerSonarPing]);

  return (
    <>
      {webglLost ? (
        <SculptureSvgFallback
          isNight={theme === "night"}
          onTap={() => triggerSonarPing(0, 0, true)}
        />
      ) : (
        <div
          ref={containerRef}
          data-tour="world"
          aria-label="Interactive Sooril 3D acoustic monument — drag to orbit, tap to send ripples"
          className="fixed inset-0 z-0 h-[100dvh] w-full touch-none cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Minimal Floating Voice Labels on Hero / Explore */}
      {orbs.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {orbs.map((o) => {
            const Icon = o.within25m ? Play : o.unlockType === "weather" ? CloudRain : o.unlockType === "time_window" ? Clock : Lock;
            const accent = o.within25m ? "#149E63" : o.unlockType === "weather" ? "#2063F0" : "#F0502E";
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setSelectedSignalId(o.id);
                  navigate(`/discover/${o.id}`);
                }}
                style={{ left: `${o.xPx}px`, top: `${o.yPx}px` }}
                className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-transform hover:scale-105 cursor-pointer sooril-glass max-w-[175px] ${
                  o.isSelected ? "ring-2 ring-[#F0502E]/45 scale-105" : ""
                }`}
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: accent }}
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>
                <span className="truncate text-[var(--ink-primary)]">{o.meters}m</span>
                <span className="hidden sm:inline truncate text-[10px] font-medium text-[var(--ink-secondary)]">
                  · {unlockTypeLabel(o.unlockType, o.weatherCondition)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
