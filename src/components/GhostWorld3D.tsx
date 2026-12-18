import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useWorld, type CameraPreset, type SignalWithFrequency } from "@/context/WorldContext";

interface ProjectedEchoBadge {
  id: string;
  title: string;
  meters: number;
  freq: number;
  xPx: number;
  yPx: number;
  within25m: boolean;
  isSelected: boolean;
  visible: boolean;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCameraTargetForPreset(preset: CameraPreset) {
  switch (preset) {
    case "hero":
      return { pos: new THREE.Vector3(0.15, 1.85, 11.4), look: new THREE.Vector3(0, 1.45, -10.5) };
    case "radar":
      return { pos: new THREE.Vector3(0, 10.6, 13.5), look: new THREE.Vector3(0, 0.2, -9.5) };
    case "echoes":
      return { pos: new THREE.Vector3(2.8, 2.35, 3.8), look: new THREE.Vector3(-0.3, 1.35, -9.5) };
    case "drop":
      return { pos: new THREE.Vector3(-2.5, 1.85, 5.2), look: new THREE.Vector3(-4.2, 1.6, -12.0) };
    default:
      return { pos: new THREE.Vector3(0.8, 2.4, 12.2), look: new THREE.Vector3(0, 1.5, -10.0) };
  }
}

const CAMERA_POST_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0 },
    uGlitch: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uGlitch;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;

      // Crisp 100ms micro-glitch slice strictly during route transitions or lamp easter egg
      if (uGlitch > 0.01) {
        float slice = step(0.82, rand(vec2(floor(uv.y * 28.0), floor(uTime * 60.0))));
        uv.x += slice * (rand(vec2(uTime, floor(uv.y * 20.0))) - 0.5) * 0.055 * uGlitch;
      }

      // Momentary radial chromatic aberration wave during sonar pings
      vec2 dir = uv - 0.5;
      float dist = length(dir);
      float shift = uChromatic * 0.0085 * dist;

      float r = texture2D(tDiffuse, uv + dir * shift).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir * shift).b;
      vec3 col = vec3(r, g, b);

      // Ultra-subtle film grain
      float grain = (rand(uv * 320.0 + fract(uTime)) - 0.5) * 0.03;
      col += grain;

      // Soft cinematic vignette
      float vig = smoothstep(0.95, 0.28, dist);
      col *= mix(0.68, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function RainyCanvasFallback({
  onTapWorld,
}: {
  onTapWorld: (clientX: number, clientY: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const drops = Array.from({ length: 90 }, (_, i) => ({
      x: (i * 47) % 1000,
      y: (i * 83) % 1000,
      len: 14 + (i % 22),
      spd: 5 + (i % 7),
    }));

    const draw = () => {
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#05070c");
      g.addColorStop(0.55, "#0b1220");
      g.addColorStop(1, "#06080d");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Perspective corridor lines + amber street glow
      ctx.strokeStyle = "rgba(61, 232, 255, 0.14)";
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 24, h * 0.44);
        ctx.lineTo(w * 0.5 + i * 260, h);
        ctx.stroke();
      }

      const amber = ctx.createRadialGradient(w * 0.25, h * 0.45, 5, w * 0.25, h * 0.45, 220);
      amber.addColorStop(0, "rgba(255, 154, 60, 0.22)");
      amber.addColorStop(1, "rgba(255, 154, 60, 0)");
      ctx.fillStyle = amber;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(237, 242, 247, 0.18)";
      ctx.beginPath();
      for (const d of drops) {
        d.y = (d.y + d.spd) % h;
        const x = (d.x / 1000) * w;
        ctx.moveTo(x, d.y);
        ctx.lineTo(x - 2, d.y + d.len);
      }
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onClick={(e) => onTapWorld(e.clientX, e.clientY)}
      aria-label="Ghost Street atmospheric rainy street canvas"
      className="fixed inset-0 z-0 h-[100dvh] w-full"
    />
  );
}

export function GhostWorld3D() {
  const navigate = useNavigate();
  const {
    resolvedMood,
    cameraPreset,
    signals,
    selectedSignalId,
    setSelectedSignalId,
    tunedFreqMhz,
    sonarPulse,
    triggerSonarPing,
    routeGlitchActive,
    glitchTintUntilMs,
    triggerLampTap,
    liteMode,
    reducedMotion,
    audioEnergy,
  } = useWorld();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [projectedBadges, setProjectedBadges] = useState<ProjectedEchoBadge[]>([]);

  // Reactive refs for animation loop without recreating WebGL context
  const moodRef = useRef(resolvedMood);
  const presetRef = useRef(cameraPreset);
  const signalsRef = useRef<SignalWithFrequency[]>(signals);
  const selectedIdRef = useRef(selectedSignalId);
  const tunedMhzRef = useRef(tunedFreqMhz);
  const sonarRef = useRef(sonarPulse);
  const routeGlitchRef = useRef(routeGlitchActive);
  const glitchTintRef = useRef(glitchTintUntilMs);
  const liteRef = useRef(liteMode);
  const reducedRef = useRef(reducedMotion);
  const energyRef = useRef(audioEnergy);

  moodRef.current = resolvedMood;
  presetRef.current = cameraPreset;
  signalsRef.current = signals;
  selectedIdRef.current = selectedSignalId;
  tunedMhzRef.current = tunedFreqMhz;
  sonarRef.current = sonarPulse;
  routeGlitchRef.current = routeGlitchActive;
  glitchTintRef.current = glitchTintUntilMs;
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

    const dprCap = liteRef.current ? 1.0 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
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

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x05070c);
    scene.background = fogColor.clone();
    const expFog = new THREE.FogExp2(0x05070c, 0.036);
    scene.fog = expFog;

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.2, 110);
    const camPos = new THREE.Vector3(0.15, 1.85, 11.4);
    const camLook = new THREE.Vector3(0, 1.45, -10.5);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // Post-processing pipeline
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.62, 0.42, 0.82);
    composer.addPass(bloomPass);

    const postPass = new ShaderPass(CAMERA_POST_SHADER);
    composer.addPass(postPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Shared Sonar Uniforms for asphalt + building contours
    const sharedSonarUniforms = {
      uTime: { value: 0 },
      uWetness: { value: 0.78 },
      uSonarOrigin: { value: new THREE.Vector3(0, 0, -7.5) },
      uSonarAge: { value: 99 },
      uLampFlicker: { value: 1 },
      uGlitchTint: { value: 0 },
      uBeaconPos: { value: new THREE.Vector3(0, 1.5, -10.5) },
    };

    // Lights
    const hemiLight = new THREE.HemisphereLight(0x2a3b5c, 0x090b10, 0.55);
    scene.add(hemiLight);

    const rand = mulberry32(20261218);
    const disposables: Array<{ dispose: () => void }> = [];

    // ------------------------------------------------------------------------
    // 1. WET ASPHALT & PUDDLE RIPPLE GLSL SHADER
    // ------------------------------------------------------------------------
    const groundGeo = new THREE.PlaneGeometry(24, 96, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.ShaderMaterial({
      uniforms: sharedSonarUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWetness;
        uniform vec3 uSonarOrigin;
        uniform float uSonarAge;
        uniform float uLampFlicker;
        uniform float uGlitchTint;
        uniform vec3 uBeaconPos;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float asphaltGrain = noise(p * 14.0) * 0.5 + noise(p * 36.0) * 0.5;
          float puddleField = noise(p * 0.28 + vec2(1.7, 3.2));
          float puddle = smoothstep(0.56 - uWetness * 0.2, 0.68 - uWetness * 0.15, puddleField);

          // Concentric raindrop ripples inside puddles
          float rippleSum = 0.0;
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            vec2 cell = floor(p * 1.45 + fi * 3.1);
            vec2 center = cell + vec2(hash21(cell + fi), hash21(cell * 1.9 - fi)) - 0.5;
            float phase = fract(uTime * 0.85 + hash21(cell * 2.3 + fi));
            float d = length((p * 1.45 + fi * 3.1) - center);
            float ring = smoothstep(0.06, 0.0, abs(d - phase * 0.58)) * (1.0 - phase);
            rippleSum += ring * puddle * 0.45;
          }

          vec3 col = mix(vec3(0.018, 0.022, 0.032), vec3(0.008, 0.012, 0.020), puddle);
          col += asphaltGrain * 0.016 * (1.0 - puddle * 0.7);

          // Stretched sodium-vapor streetlight specular puddles along x = +-4.5, z = -2,-14,-26,-38
          for (int i = 0; i < 4; i++) {
            float lz = -2.0 - float(i) * 12.0;
            float side = mod(float(i), 2.0) == 0.0 ? -4.5 : 4.5;
            float flicker = (i == 1) ? uLampFlicker : 1.0;
            vec2 lp = vec2(side, lz);
            vec2 delta = p - lp;
            float spec = exp(-abs(delta.x) * 1.45) * exp(-abs(delta.y) * 0.22);
            float poolSpec = spec * (0.35 + 1.25 * puddle + rippleSum * 0.8) * flicker;
            col += vec3(1.0, 0.56, 0.20) * poolSpec * 0.58;
          }

          // Chai stall warm reflection near (-5.4, -14.5)
          vec2 chaiDelta = p - vec2(-5.4, -14.5);
          col += vec3(1.0, 0.58, 0.22) * exp(-abs(chaiDelta.x) * 0.9) * exp(-abs(chaiDelta.y) * 0.35) * (0.3 + puddle * 0.9) * 0.65;

          // Acoustic anomaly cyan puddle reflection
          vec2 bDelta = p - uBeaconPos.xz;
          float bSpec = exp(-abs(bDelta.x) * 1.6) * exp(-abs(bDelta.y) * 0.24) * (0.35 + puddle * 1.15);
          col += vec3(0.24, 0.91, 1.0) * bSpec * 0.75;

          // Expanding Sonar Wavefront Ring
          if (uSonarAge < 3.6) {
            float radius = uSonarAge * 15.0;
            float distToWave = abs(length(p - uSonarOrigin.xz) - radius);
            float wave = smoothstep(0.65, 0.0, distToWave) * max(0.0, 1.0 - uSonarAge / 3.4);
            vec3 waveCol = mix(vec3(0.24, 0.91, 1.0), vec3(1.0, 0.60, 0.24), smoothstep(8.0, 34.0, radius));
            col += waveCol * wave * 1.65;
          }

          // Faint rain ripple glints
          col += vec3(0.45, 0.85, 1.0) * rippleSum * 0.22;

          // Easter egg glitch tint shift
          col = mix(col, col * vec3(0.55, 1.25, 1.55) + vec3(0.02, 0.08, 0.12), uGlitchTint * 0.55);

          // Exponential distance horizon blend
          float distFog = exp(-pow(max(0.0, -vWorldPos.z + 10.0) * 0.022, 2.0));
          col = mix(vec3(0.02, 0.03, 0.05), col, clamp(distFog, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, 0, -24);
    scene.add(groundMesh);
    disposables.push(groundGeo, groundMat);

    // ------------------------------------------------------------------------
    // 2. SONAR-REACTIVE CONCRETE BUILDING MATERIAL (with onBeforeCompile)
    // ------------------------------------------------------------------------
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x10151f,
      roughness: 0.88,
      metalness: 0.15,
    });
    buildingMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSonarOrigin = sharedSonarUniforms.uSonarOrigin;
      shader.uniforms.uSonarAge = sharedSonarUniforms.uSonarAge;
      shader.uniforms.uGlitchTint = sharedSonarUniforms.uGlitchTint;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vGhostWorldPos;"
        )
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvGhostWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uSonarOrigin;\nuniform float uSonarAge;\nuniform float uGlitchTint;\nvarying vec3 vGhostWorldPos;"
        )
        .replace(
          "#include <dithering_fragment>",
          `
          if (uSonarAge < 3.6) {
            float r = uSonarAge * 15.0;
            float d = abs(length(vGhostWorldPos.xz - uSonarOrigin.xz) - r);
            float band = smoothstep(0.85, 0.0, d) * max(0.0, 1.0 - uSonarAge / 3.4);
            float contourY = step(0.92, fract(vGhostWorldPos.y * 1.35));
            float contourX = step(0.94, fract((vGhostWorldPos.x + vGhostWorldPos.z) * 0.75));
            float wire = max(contourY, contourX);
            vec3 scanCol = mix(vec3(0.24, 0.91, 1.0), vec3(1.0, 0.6, 0.24), smoothstep(8.0, 34.0, r));
            gl_FragColor.rgb += scanCol * band * (0.28 + wire * 1.15);
          }
          if (uGlitchTint > 0.01) {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb + vec3(0.03, 0.14, 0.20), uGlitchTint * 0.6);
          }
          #include <dithering_fragment>
          `
        );
    };
    disposables.push(buildingMat);

    const awningMat = new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      roughness: 0.75,
      metalness: 0.35,
    });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x0d121b, roughness: 0.8 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x171d28, roughness: 0.9 });
    const winWarmMat = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
    const winCyanMat = new THREE.MeshBasicMaterial({ color: 0x3de8ff });
    const winDarkMat = new THREE.MeshBasicMaterial({ color: 0x0a0d14 });
    disposables.push(awningMat, tankMat, curbMat, winWarmMat, winCyanMat, winDarkMat);

    // Sidewalks, Curb Divider, Bollards
    const sidewalkGeo = new THREE.BoxGeometry(5.5, 0.22, 86);
    const leftWalk = new THREE.Mesh(sidewalkGeo, curbMat);
    leftWalk.position.set(-7.6, 0.11, -24);
    const rightWalk = new THREE.Mesh(sidewalkGeo, curbMat);
    rightWalk.position.set(7.6, 0.11, -24);
    scene.add(leftWalk, rightWalk);
    disposables.push(sidewalkGeo);

    // Center median curb & bollards
    const dividerGeo = new THREE.BoxGeometry(0.28, 0.18, 12);
    const bollardGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.68, 8);
    for (let z = 6; z >= -46; z -= 16) {
      const div = new THREE.Mesh(dividerGeo, curbMat);
      div.position.set(0, 0.09, z);
      scene.add(div);
      for (const side of [-4.6, 4.6]) {
        const bol = new THREE.Mesh(bollardGeo, curbMat);
        bol.position.set(side, 0.35, z - 2);
        scene.add(bol);
      }
    }
    disposables.push(dividerGeo, bollardGeo);

    // Distant Elevated Flyover Silhouette
    const flyoverGroup = new THREE.Group();
    const deckGeo = new THREE.BoxGeometry(36, 1.4, 5.5);
    const pillarGeo = new THREE.CylinderGeometry(0.95, 1.15, 11, 10);
    const deck = new THREE.Mesh(deckGeo, buildingMat);
    deck.position.set(0, 10.2, -48);
    flyoverGroup.add(deck);
    for (const px of [-9, 9]) {
      const pil = new THREE.Mesh(pillarGeo, buildingMat);
      pil.position.set(px, 5.0, -48);
      flyoverGroup.add(pil);
    }
    scene.add(flyoverGroup);
    disposables.push(deckGeo, pillarGeo);

    // Procedural Indian Building Blocks (Balconies, Rooftop Water Tanks, Dishes, Awnings, Windows)
    const winPaneGeo = new THREE.PlaneGeometry(0.52, 0.72);
    const balconyGeo = new THREE.BoxGeometry(3.8, 0.25, 0.6);
    const tankGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.15, 12);
    const dishGeo = new THREE.ConeGeometry(0.45, 0.24, 12, 1, true);
    const awningGeo = new THREE.BoxGeometry(0.18, 0.08, 4.6);
    disposables.push(winPaneGeo, balconyGeo, tankGeo, dishGeo, awningGeo);

    const tvFlickerWindows: THREE.Mesh[] = [];

    for (const side of [-1, 1]) {
      for (let z = 9; z >= -46; z -= 8.5) {
        const bWidth = 4.5 + rand() * 2.5;
        const bDepth = 7.4;
        const bHeight = 7.2 + rand() * 7.8;
        const bx = side * (7.2 + bWidth * 0.45);

        const bGeo = new THREE.BoxGeometry(bWidth, bHeight, bDepth);
        const bMesh = new THREE.Mesh(bGeo, buildingMat);
        bMesh.position.set(bx, bHeight * 0.5, z);
        scene.add(bMesh);
        disposables.push(bGeo);

        const streetFaceX = bx - side * (bWidth * 0.5 + 0.03);

        // Recessed balcony slabs
        const floors = Math.floor(bHeight / 2.8);
        for (let f = 1; f < floors; f++) {
          if (rand() > 0.32) {
            const bal = new THREE.Mesh(balconyGeo, buildingMat);
            bal.rotation.y = Math.PI / 2;
            bal.position.set(streetFaceX - side * 0.2, f * 2.75, z);
            scene.add(bal);
          }

          // Windows on street-facing facade
          for (let wz = -2.1; wz <= 2.1; wz += 1.4) {
            const roll = rand();
            const mat = roll < 0.24 ? winWarmMat : roll < 0.33 ? winCyanMat : winDarkMat;
            const win = new THREE.Mesh(winPaneGeo, mat);
            win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            win.position.set(streetFaceX, f * 2.75 + 0.85, z + wz);
            scene.add(win);
            if (mat === winCyanMat) tvFlickerWindows.push(win);
          }
        }

        // Slanted corrugated shop awnings along ground floor
        if (rand() > 0.2 && !(side === -1 && Math.abs(z + 14.5) < 5)) {
          const aw = new THREE.Mesh(awningGeo, awningMat);
          aw.scale.x = 7.5;
          aw.position.set(streetFaceX - side * 0.58, 2.75, z);
          aw.rotation.z = side * 0.38;
          scene.add(aw);
        }

        // Rooftop cylindrical water tank + satellite dish silhouette
        if (rand() > 0.35) {
          const tank = new THREE.Mesh(tankGeo, tankMat);
          tank.position.set(bx - side * 0.8, bHeight + 0.58, z - 1.2);
          scene.add(tank);
        }
        if (rand() > 0.45) {
          const dish = new THREE.Mesh(dishGeo, tankMat);
          dish.position.set(bx - side * 1.4, bHeight + 0.35, z + 1.5);
          dish.rotation.x = Math.PI * 0.35;
          dish.rotation.z = side * 0.4;
          scene.add(dish);
        }
      }
    }

    // Glowing Warm Amber Corner Chai/Shop Alcove (left sidewalk z = -14.5)
    const chaiAlcoveGroup = new THREE.Group();
    const chaiBackGeo = new THREE.PlaneGeometry(3.2, 2.4);
    const chaiBackMat = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.72 });
    const chaiBack = new THREE.Mesh(chaiBackGeo, chaiBackMat);
    chaiBack.rotation.y = Math.PI / 2;
    chaiBack.position.set(-5.35, 1.35, -14.5);
    const chaiLight = new THREE.PointLight(0xff9a3c, 9.5, 12);
    chaiLight.position.set(-4.7, 2.1, -14.5);
    chaiAlcoveGroup.add(chaiBack, chaiLight);
    scene.add(chaiAlcoveGroup);
    disposables.push(chaiBackGeo, chaiBackMat);

    // Rising Chai Steam Particles
    const steamCount = 45;
    const steamPos = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      steamPos[i * 3] = -5.0 + (rand() - 0.5) * 0.9;
      steamPos[i * 3 + 1] = 0.9 + rand() * 2.1;
      steamPos[i * 3 + 2] = -14.5 + (rand() - 0.5) * 1.2;
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
    const steamMat = new THREE.PointsMaterial({ color: 0xffcca3, size: 0.08, transparent: true, opacity: 0.38 });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    scene.add(steamPoints);
    disposables.push(steamGeo, steamMat);

    // ------------------------------------------------------------------------
    // 3. UTILITY POLES, SAGGING CATENARY POWER CABLES & SODIUM STREETLAMPS
    // ------------------------------------------------------------------------
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 6.4, 8);
    const armGeo = new THREE.BoxGeometry(1.15, 0.08, 0.08);
    const bulbGeo = new THREE.SphereGeometry(0.16, 10, 10);
    const coneGeo = new THREE.ConeGeometry(3.2, 6.5, 22, 1, true);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c222d, roughness: 0.8 });
    const cableMat = new THREE.LineBasicMaterial({ color: 0x181f2c, transparent: true, opacity: 0.82 });
    disposables.push(poleGeo, armGeo, bulbGeo, coneGeo, poleMat, cableMat);

    let flickerLampBulbMat: THREE.MeshBasicMaterial | null = null;
    let flickerLampLight: THREE.PointLight | null = null;
    let flickerConeMat: THREE.ShaderMaterial | null = null;
    let flickerHitbox: THREE.Mesh | null = null;

    const lampPositions: Array<{ side: number; z: number; isFlicker: boolean }> = [
      { side: -1, z: -2, isFlicker: false },
      { side: 1, z: -14, isFlicker: true }, // Mid-street flickering lamp Easter egg!
      { side: -1, z: -26, isFlicker: false },
      { side: 1, z: -38, isFlicker: false },
    ];

    lampPositions.forEach((lp) => {
      const px = lp.side * 4.85;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, 3.2, lp.z);
      scene.add(pole);

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(px - lp.side * 0.45, 6.1, lp.z);
      scene.add(arm);

      const bMat = new THREE.MeshBasicMaterial({ color: 0xffa852 });
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(px - lp.side * 0.9, 5.95, lp.z);
      scene.add(bulb);
      disposables.push(bMat);

      const light = new THREE.PointLight(0xff9a3c, 9.0, 15, 1.5);
      light.position.set(px - lp.side * 0.9, 5.6, lp.z);
      scene.add(light);

      // Additive volumetric light-cone fog beam
      const cMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uOpacity: { value: 0.14 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            float fresnel = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.6);
            float verticalFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
            gl_FragColor = vec4(1.0, 0.60, 0.24, fresnel * verticalFade * uOpacity);
          }
        `,
      });
      const cone = new THREE.Mesh(coneGeo, cMat);
      cone.position.set(px - lp.side * 0.9, 2.75, lp.z);
      scene.add(cone);
      disposables.push(cMat);

      if (lp.isFlicker) {
        flickerLampBulbMat = bMat;
        flickerLampLight = light;
        flickerConeMat = cMat;

        const hitGeo = new THREE.CylinderGeometry(1.1, 1.4, 6.2, 8);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        flickerHitbox = new THREE.Mesh(hitGeo, hitMat);
        flickerHitbox.position.set(px - lp.side * 0.5, 3.1, lp.z);
        flickerHitbox.userData = { isFlickerLamp: true };
        scene.add(flickerHitbox);
        disposables.push(hitGeo, hitMat);
      }

      // Cross-street sagging catenary power cables
      for (const hOff of [5.3, 5.75]) {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 18; s++) {
          const t = s / 18;
          const x = THREE.MathUtils.lerp(-4.85, 4.85, t);
          const sag = 0.72 * 4 * t * (1 - t);
          pts.push(new THREE.Vector3(x, hOff - sag, lp.z));
        }
        const cGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const cLine = new THREE.Line(cGeo, cableMat);
        scene.add(cLine);
        disposables.push(cGeo);
      }
    });

    // Longitudinal power lines along both sidewalks
    for (const side of [-4.85, 4.85]) {
      for (let z = -2; z > -38; z -= 12) {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 14; s++) {
          const t = s / 14;
          const cz = THREE.MathUtils.lerp(z, z - 12, t);
          const sag = 0.55 * 4 * t * (1 - t);
          pts.push(new THREE.Vector3(side, 5.45 - sag, cz));
        }
        const cGeo = new THREE.BufferGeometry().setFromPoints(pts);
        scene.add(new THREE.Line(cGeo, cableMat));
        disposables.push(cGeo);
      }
    }

    // ------------------------------------------------------------------------
    // 4. ACOUSTIC ANOMALY (HERO FOCAL POINT) & GHOST FOOTPRINT ECHO MOTES
    // ------------------------------------------------------------------------
    const anomalyGroup = new THREE.Group();
    anomalyGroup.position.set(0, 1.45, -10.5);
    scene.add(anomalyGroup);

    const fRingGeo1 = new THREE.TorusGeometry(0.95, 0.025, 12, 64);
    const fRingGeo2 = new THREE.TorusGeometry(1.42, 0.018, 12, 72);
    const fRingMat1 = new THREE.MeshBasicMaterial({ color: 0x3de8ff, transparent: true, opacity: 0.85 });
    const fRingMat2 = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.58 });
    const fRing1 = new THREE.Mesh(fRingGeo1, fRingMat1);
    const fRing2 = new THREE.Mesh(fRingGeo2, fRingMat2);
    anomalyGroup.add(fRing1, fRing2);

    const coreGeo = new THREE.OctahedronGeometry(0.38, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x3de8ff,
      emissive: 0x3de8ff,
      emissiveIntensity: 1.35,
      wireframe: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    anomalyGroup.add(coreMesh);

    const beamGeo = new THREE.CylinderGeometry(0.06, 0.35, 9, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x3de8ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 3.2;
    anomalyGroup.add(beamMesh);

    // Oscillating audio-reactive dust halo
    const haloCount = 110;
    const haloPos = new Float32Array(haloCount * 3);
    for (let i = 0; i < haloCount; i++) {
      const a = (i / haloCount) * Math.PI * 2;
      const r = 1.15 + (rand() - 0.5) * 0.65;
      haloPos[i * 3] = Math.cos(a) * r;
      haloPos[i * 3 + 1] = (rand() - 0.5) * 0.9;
      haloPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    const haloMat = new THREE.PointsMaterial({ color: 0x3de8ff, size: 0.06, transparent: true, opacity: 0.78 });
    const haloPoints = new THREE.Points(haloGeo, haloMat);
    anomalyGroup.add(haloPoints);

    // Translucent drifting ghost footprint / echo motes along left sidewalk
    const moteCount = 36;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = -5.2 + (i % 2) * 0.38;
      motePos[i * 3 + 1] = 0.28 + (rand() * 0.35);
      motePos[i * 3 + 2] = -2 - i * 0.85;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({ color: 0x9cf0ff, size: 0.11, transparent: true, opacity: 0.42 });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    disposables.push(fRingGeo1, fRingGeo2, fRingMat1, fRingMat2, coreGeo, coreMat, beamGeo, beamMat, haloGeo, haloMat, moteGeo, moteMat);

    // ------------------------------------------------------------------------
    // 5. INSTANCED RAIN STREAKS + GROUND SPLASH RINGS + FLOATING ECHO BEACONS
    // ------------------------------------------------------------------------
    const maxRain = liteRef.current ? 360 : 1050;
    const rainGeo = new THREE.BoxGeometry(0.015, 0.58, 0.015);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xaed4ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, maxRain);
    const rainData = Array.from({ length: maxRain }, () => ({
      x: (rand() - 0.5) * 14,
      y: rand() * 14,
      z: 10 - rand() * 52,
      speed: 14 + rand() * 10,
    }));
    scene.add(rainInstanced);

    const splashCount = liteRef.current ? 24 : 52;
    const splashGeo = new THREE.RingGeometry(0.06, 0.095, 14);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0x7fdfff,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const splashInstanced = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    const splashData = Array.from({ length: splashCount }, () => ({
      x: (rand() - 0.5) * 9,
      z: 6 - rand() * 40,
      phase: rand(),
    }));
    scene.add(splashInstanced);
    disposables.push(rainGeo, rainMat, splashGeo, splashMat);

    // Dynamic Echo Beacon Group (synced from WorldContext.signals)
    const echoGroup = new THREE.Group();
    scene.add(echoGroup);
    const echoBeaconGeo = new THREE.OctahedronGeometry(0.28, 0);
    disposables.push(echoBeaconGeo);
    const echoNodes = new Map<
      string,
      { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; worldPos: THREE.Vector3; signal: SignalWithFrequency }
    >();

    // Pointer Look Parallax & Tap Raycaster (Sonar Pulse / Lamp Easter Egg)
    let lookParallaxX = 0;
    let lookParallaxY = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragging = false;
    let draggedDist = 0;
    let manualYaw = 0;
    let manualPitch = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function onPointerDown(e: PointerEvent) {
      dragging = true;
      draggedDist = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    }

    function onPointerMove(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      lookParallaxX = nx * 0.65;
      lookParallaxY = ny * 0.35;

      if (dragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        draggedDist += Math.hypot(dx, dy);
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        manualYaw = Math.max(-0.55, Math.min(0.55, manualYaw - dx * 0.0025));
        manualPitch = Math.max(-0.22, Math.min(0.28, manualPitch - dy * 0.002));
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      if (draggedDist > 10) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      // 1. Check flickering mid-street lamp Easter egg first
      if (flickerHitbox) {
        const lampHits = raycaster.intersectObject(flickerHitbox, false);
        if (lampHits.length > 0) {
          triggerLampTap();
          return;
        }
      }

      // 2. Check echo beacons
      const echoMeshes = Array.from(echoNodes.values()).map((n) => n.mesh);
      const echoHits = raycaster.intersectObjects(echoMeshes, false);
      if (echoHits.length > 0) {
        const hitMesh = echoHits[0].object;
        for (const [id, entry] of echoNodes.entries()) {
          if (entry.mesh === hitMesh) {
            setSelectedSignalId(id);
            triggerSonarPing(entry.worldPos.x, entry.worldPos.z, true);
            return;
          }
        }
      }

      // 3. Raycast onto wet asphalt plane to emit terrain-hugging Sonar Wavefront!
      const groundHit = raycaster.intersectObject(groundMesh, false);
      if (groundHit.length > 0) {
        const pt = groundHit[0].point;
        triggerSonarPing(pt.x, pt.z, true);
      } else {
        triggerSonarPing(0, -10.5, true);
      }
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
      composer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let raf = 0;
    let lastProjectionMs = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();

      // Mood & Glitch atmosphere lerps
      const m = moodRef.current;
      const glitchOn = Date.now() < glitchTintRef.current ? 1 : 0;
      sharedSonarUniforms.uGlitchTint.value = THREE.MathUtils.lerp(sharedSonarUniforms.uGlitchTint.value, glitchOn, 0.25);

      const targetFogHex = m === "MONSOON" ? 0x04070e : m === "TWO_AM" ? 0x03050a : 0x0a0912;
      const targetFogDensity = m === "MONSOON" ? 0.044 : m === "TWO_AM" ? 0.033 : 0.029;
      const targetWetness = m === "MONSOON" ? 0.95 : m === "TWO_AM" ? 0.62 : 0.75;
      const rainAlpha = m === "MONSOON" ? 0.45 : m === "TWO_AM" ? 0.14 : 0.24;

      fogColor.lerp(new THREE.Color(targetFogHex), 0.04);
      scene.background = fogColor;
      expFog.color.copy(fogColor);
      expFog.density = THREE.MathUtils.lerp(expFog.density, targetFogDensity, 0.04);
      sharedSonarUniforms.uWetness.value = THREE.MathUtils.lerp(sharedSonarUniforms.uWetness.value, targetWetness, 0.04);
      rainMat.opacity = THREE.MathUtils.lerp(rainMat.opacity, rainAlpha, 0.05);

      // Mid-street lamp irregular electrical flicker
      const flickWave =
        Math.sin(elapsed * 23.0) * Math.sin(elapsed * 7.3) > 0.72
          ? 0.15
          : Math.sin(elapsed * 3.8) > 0.92
            ? 0.45
            : 1.0;
      sharedSonarUniforms.uLampFlicker.value = reducedRef.current ? 1.0 : flickWave;
      if (flickerLampLight && flickerLampBulbMat && flickerConeMat) {
        flickerLampLight.intensity = 9.0 * sharedSonarUniforms.uLampFlicker.value;
        flickerLampBulbMat.color.setHex(sharedSonarUniforms.uLampFlicker.value > 0.5 ? 0xffa852 : 0x5c3614);
        flickerConeMat.uniforms.uOpacity.value = 0.14 * sharedSonarUniforms.uLampFlicker.value;
      }

      // Faint cyan TV window flicker
      if (!reducedRef.current) {
        tvFlickerWindows.forEach((wMesh, i) => {
          const s = 0.5 + 0.5 * Math.sin(elapsed * (3.1 + (i % 5)) + i * 2.1);
          wMesh.visible = s > 0.18;
        });
      }

      // Sync Echo Beacons inside corridor
      const sigList = signalsRef.current;
      const seenIds = new Set(sigList.map((s) => s.id));
      for (const [id, entry] of echoNodes.entries()) {
        if (!seenIds.has(id)) {
          echoGroup.remove(entry.mesh);
          entry.mat.dispose();
          echoNodes.delete(id);
        }
      }

      sigList.forEach((sig, idx) => {
        const angle = (sig.coarseSector.angleDeg * Math.PI) / 180;
        const spreadX = Math.sin(angle) * (1.8 + (idx % 3) * 1.15);
        const depthZ = -4.5 - Math.min(34, (sig.approxMeters || 25) * 0.24);
        const worldPos = new THREE.Vector3(spreadX, 1.35 + (idx % 2) * 0.35, depthZ);
        const isMatchedFreq = Math.abs(sig.frequencyMhz - tunedMhzRef.current) < 0.8;
        const isSelected = sig.id === selectedIdRef.current;
        const colHex = sig.withinDiscoveryRange || isMatchedFreq ? 0x3de8ff : 0xff9a3c;

        let node = echoNodes.get(sig.id);
        if (!node) {
          const mat = new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: 1.1,
            wireframe: true,
          });
          const mesh = new THREE.Mesh(echoBeaconGeo, mat);
          mesh.position.copy(worldPos);
          echoGroup.add(mesh);
          node = { mesh, mat, worldPos, signal: sig };
          echoNodes.set(sig.id, node);
        } else {
          node.signal = sig;
          node.worldPos.copy(worldPos);
          node.mesh.position.copy(worldPos);
          node.mat.color.setHex(colHex);
          node.mat.emissive.setHex(colHex);
        }

        const pulseScale = isMatchedFreq || isSelected ? 1.45 + Math.sin(elapsed * 5) * 0.2 : 1.0;
        node.mesh.scale.setScalar(pulseScale);
        if (!reducedRef.current) {
          node.mesh.rotation.y = elapsed * 1.3 + idx;
        }
      });

      // Sonar Pulse Wavefront timing
      const sp = sonarRef.current;
      let sonarAge = 99;
      if (sp) {
        sonarAge = (nowMs - sp.createdAtMs) / 1000;
        sharedSonarUniforms.uSonarOrigin.value.set(sp.x, 0, sp.z);
        sharedSonarUniforms.uSonarAge.value = sonarAge;
      }

      // Update uniforms
      sharedSonarUniforms.uTime.value = elapsed;
      postPass.uniforms.uTime.value = elapsed;
      postPass.uniforms.uChromatic.value =
        !reducedRef.current && sonarAge < 1.1 ? (1.0 - sonarAge / 1.1) * 1.0 : glitchOn ? 1.4 : 0;
      postPass.uniforms.uGlitch.value =
        !reducedRef.current && (routeGlitchRef.current || glitchOn > 0) ? 1.0 : 0.0;

      // Camera Choreography + Subtle Breathing + Pointer Look
      const target = getCameraTargetForPreset(presetRef.current);
      const breathX = reducedRef.current ? 0 : Math.sin(elapsed * 0.45) * 0.14;
      const breathY = reducedRef.current ? 0 : Math.cos(elapsed * 0.65) * 0.07;

      const desiredPos = target.pos
        .clone()
        .add(new THREE.Vector3(breathX + lookParallaxX * 0.9 + manualYaw * 4.5, breathY - lookParallaxY * 0.4 + manualPitch * 2.2, 0));
      const desiredLook = target.look
        .clone()
        .add(new THREE.Vector3(lookParallaxX * 1.8 - manualYaw * 3.5, -lookParallaxY * 1.1 - manualPitch * 2.5, 0));

      camPos.lerp(desiredPos, 0.045);
      camLook.lerp(desiredLook, 0.055);
      camera.position.copy(camPos);
      camera.lookAt(camLook);

      // Acoustic Anomaly Animation
      if (!reducedRef.current) {
        fRing1.rotation.y = elapsed * 0.65;
        fRing1.rotation.x = Math.sin(elapsed * 0.4) * 0.35;
        fRing2.rotation.z = -elapsed * 0.48;
        fRing2.rotation.y = Math.cos(elapsed * 0.35) * 0.4;
        coreMesh.rotation.y = elapsed * 0.9;
        const boost = 1 + energyRef.current * 0.45;
        haloPoints.scale.setScalar(boost);
        haloPoints.rotation.y = elapsed * 0.35;

        // Drift ghost footprint motes
        const mAttr = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          let z = mAttr.getZ(i) + dt * 0.95;
          if (z > 4) z = -30;
          mAttr.setZ(i, z);
        }
        mAttr.needsUpdate = true;

        // Drift chai steam
        const sAttr = steamGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < steamCount; i++) {
          let y = sAttr.getY(i) + dt * 0.55;
          if (y > 3.1) y = 0.9;
          sAttr.setY(i, y);
        }
        sAttr.needsUpdate = true;
      }

      // Instanced Rain Animation
      const rainSpeedMult = m === "MONSOON" ? 1.35 : m === "TWO_AM" ? 0.55 : 0.85;
      const activeRainCount = reducedRef.current ? Math.min(200, maxRain) : m === "TWO_AM" ? Math.floor(maxRain * 0.4) : maxRain;
      rainInstanced.count = activeRainCount;
      for (let i = 0; i < activeRainCount; i++) {
        const rd = rainData[i];
        rd.y -= rd.speed * rainSpeedMult * dt;
        if (rd.y < 0) rd.y = 13.5;
        dummy.position.set(rd.x, rd.y, rd.z);
        dummy.rotation.set(0, 0, -0.06);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        rainInstanced.setMatrixAt(i, dummy.matrix);
      }
      rainInstanced.instanceMatrix.needsUpdate = true;

      // Ground splash rings
      for (let i = 0; i < splashCount; i++) {
        const sd = splashData[i];
        sd.phase = (sd.phase + dt * 1.8) % 1;
        dummy.position.set(sd.x, 0.03, sd.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.5 + sd.phase * 2.4);
        dummy.updateMatrix();
        splashInstanced.setMatrixAt(i, dummy.matrix);
      }
      splashInstanced.instanceMatrix.needsUpdate = true;

      // Project Echo Distance Badges to screen space (throttled ~12fps for React efficiency)
      if (nowMs - lastProjectionMs > 80) {
        lastProjectionMs = nowMs;
        const rect = renderer.domElement.getBoundingClientRect();
        const sonarWaveDist = sonarAge * 15.0;
        const nextBadges: ProjectedEchoBadge[] = [];

        echoNodes.forEach((entry, id) => {
          projVec.copy(entry.worldPos);
          projVec.y += 0.65;
          projVec.project(camera);
          const onScreen = projVec.z < 1 && projVec.z > -1;
          const xPx = (projVec.x * 0.5 + 0.5) * rect.width;
          const yPx = (-projVec.y * 0.5 + 0.5) * rect.height;
          const inWave =
            sonarAge < 3.6 &&
            Math.hypot(entry.worldPos.x - sharedSonarUniforms.uSonarOrigin.value.x, entry.worldPos.z - sharedSonarUniforms.uSonarOrigin.value.z) <=
              sonarWaveDist + 3.0;
          const isMatched = Math.abs(entry.signal.frequencyMhz - tunedMhzRef.current) < 0.8;
          const show =
            onScreen &&
            (presetRef.current === "radar" ||
              presetRef.current === "echoes" ||
              inWave ||
              isMatched ||
              id === selectedIdRef.current);

          const avoidHeroLowerLeft =
            presetRef.current === "hero" && xPx < Math.min(480, rect.width * 0.72) && yPx > rect.height - 290;

          if (show && !avoidHeroLowerLeft && xPx > 24 && xPx < rect.width - 24 && yPx > 56 && yPx < rect.height - 96) {
            nextBadges.push({
              id,
              title: entry.signal.title,
              meters: entry.signal.approxMeters || 25,
              freq: entry.signal.frequencyMhz,
              xPx,
              yPx,
              within25m: entry.signal.withinDiscoveryRange,
              isSelected: id === selectedIdRef.current,
              visible: true,
            });
          }
        });
        setProjectedBadges(nextBadges);
      }

      if (liteRef.current) {
        renderer.render(scene, camera);
      } else {
        composer.render();
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      domEl.removeEventListener("webglcontextlost", onContextLost);

      echoNodes.forEach((n) => n.mat.dispose());
      echoNodes.clear();
      disposables.forEach((d) => d.dispose());
      composer.dispose();
      renderer.dispose();
    };
  }, [setSelectedSignalId, triggerLampTap, triggerSonarPing]);

  return (
    <>
      {webglLost ? (
        <RainyCanvasFallback onTapWorld={() => triggerSonarPing(0, -10.5, true)} />
      ) : (
        <div
          ref={containerRef}
          aria-label="Interactive 3D Ghost Street Urban Monsoon World"
          className="fixed inset-0 z-0 h-[100dvh] w-full touch-none cursor-crosshair"
        />
      )}

      {/* Diegetic Floating Echo Ping Badges Revealed by Sonar / Tuning */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {projectedBadges.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setSelectedSignalId(b.id);
              navigate(`/discover/${b.id}`);
            }}
            style={{ left: `${b.xPx}px`, top: `${b.yPx}px` }}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded border px-2 py-0.5 text-[10px] font-mono-tech transition-transform hover:scale-105 cursor-pointer backdrop-blur-md ${
              b.within25m || b.isSelected
                ? "border-[#3de8ff]/70 bg-[#06080d]/85 text-[#3de8ff] shadow-[0_0_14px_rgba(61,232,255,0.3)]"
                : "border-[#ff9a3c]/60 bg-[#06080d]/80 text-[#ff9a3c]"
            }`}
          >
            {b.meters}m · {b.freq.toFixed(1)} MHz
          </button>
        ))}
      </div>
    </>
  );
}
