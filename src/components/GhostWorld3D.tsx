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

/** Procedural soft exponential Gaussian glow texture (zero external images) */
function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
    grad.addColorStop(0.22, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.12)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural ultra-soft feathered downward light curtain texture */
function createSoftShaftTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1); // 0 top (lamp) -> 1 bottom (ground)
      const vertFade = Math.sin(Math.PI * Math.pow(v, 0.85)) * (1 - v * 0.45);
      const halfWidthAtV = 0.14 + v * 0.34;
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1) - 0.5;
        const dist = Math.abs(u) / halfWidthAtV;
        const horizFade = Math.max(0, 1 - dist);
        const soft = Math.pow(horizFade, 2.2) * vertFade;
        const idx = (y * w + x) * 4;
        img.data[idx] = 255;
        img.data[idx + 1] = 255;
        img.data[idx + 2] = 255;
        img.data[idx + 3] = Math.round(Math.max(0, Math.min(255, soft * 255)));
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function getCameraTargetForPreset(preset: CameraPreset) {
  switch (preset) {
    case "hero":
      return { pos: new THREE.Vector3(0.08, 1.72, 11.2), look: new THREE.Vector3(0, 1.42, -11.5) };
    case "radar":
      return { pos: new THREE.Vector3(0, 9.8, 12.8), look: new THREE.Vector3(0, 0.25, -10.0) };
    case "echoes":
      return { pos: new THREE.Vector3(2.4, 2.15, 4.2), look: new THREE.Vector3(-0.2, 1.35, -10.5) };
    case "drop":
      return { pos: new THREE.Vector3(-2.3, 1.75, 5.4), look: new THREE.Vector3(-3.8, 1.5, -12.0) };
    default:
      return { pos: new THREE.Vector3(0.55, 2.2, 11.8), look: new THREE.Vector3(0, 1.4, -11.0) };
  }
}

const CAMERA_POST_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0 },
    uGlitch: { value: 0 },
    uRainOptics: { value: 0.7 },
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
    uniform float uRainOptics;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec2 rainDropOffset(vec2 uv, float scale, float speed) {
      vec2 aspectUv = uv * vec2(1.75, 1.0) * scale;
      float col = floor(aspectUv.x);
      float xShift = (rand(vec2(col, 11.3)) - 0.5) * 0.45;
      float t = uTime * speed + rand(vec2(col, 47.2)) * 12.0;
      float yCell = floor(aspectUv.y + t * 0.42);
      vec2 cellUv = fract(vec2(aspectUv.x + xShift, aspectUv.y + t * 0.42)) - 0.5;
      float dropMask = smoothstep(0.24, 0.0, length(cellUv * vec2(1.0, 0.72))) *
                       step(0.74, rand(vec2(col, yCell)));
      return cellUv * dropMask;
    }

    void main() {
      vec2 uv = vUv;

      // Subtle sliding raindrops strictly around outer camera lens perimeter (keeps center UI crystal sharp)
      vec2 dir = uv - 0.5;
      float edgeMask = smoothstep(0.26, 0.65, length(dir)) * uRainOptics;
      vec2 dropOff = rainDropOffset(uv, 11.0, 0.55) * 0.018 * edgeMask;
      uv += dropOff;

      // Crisp 100ms micro-glitch slice strictly during route transitions or lamp easter egg
      if (uGlitch > 0.01) {
        float slice = step(0.84, rand(vec2(floor(uv.y * 30.0), floor(uTime * 55.0))));
        uv.x += slice * (rand(vec2(uTime, floor(uv.y * 22.0))) - 0.5) * 0.05 * uGlitch;
      }

      // Momentary radial chromatic aberration wave during sonar pings
      float dist = length(dir);
      float shift = (uChromatic * 0.0085 * dist) + length(dropOff) * 0.14;

      float r = texture2D(tDiffuse, uv + dir * shift).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir * shift).b;
      vec3 col = vec3(r, g, b);

      // Ultra-subtle film grain
      float grain = (rand(uv * 320.0 + fract(uTime)) - 0.5) * 0.022;
      col += grain;

      // Deep midnight obsidian vignette
      float vig = smoothstep(0.95, 0.28, dist);
      col *= mix(0.62, 1.0, vig);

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
    const drops = Array.from({ length: 85 }, (_, i) => ({
      x: (i * 47) % 1000,
      y: (i * 83) % 1000,
      len: 14 + (i % 24),
      spd: 6 + (i % 7),
    }));

    const draw = () => {
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#04050a");
      g.addColorStop(0.55, "#090f1d");
      g.addColorStop(1, "#04050a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(0, 240, 255, 0.14)";
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 24, h * 0.44);
        ctx.lineTo(w * 0.5 + i * 260, h);
        ctx.stroke();
      }

      const coral = ctx.createRadialGradient(w * 0.72, h * 0.42, 4, w * 0.72, h * 0.42, 220);
      coral.addColorStop(0, "rgba(255, 51, 102, 0.16)");
      coral.addColorStop(1, "rgba(255, 51, 102, 0)");
      ctx.fillStyle = coral;
      ctx.fillRect(0, 0, w, h);

      const amber = ctx.createRadialGradient(w * 0.25, h * 0.45, 5, w * 0.25, h * 0.45, 220);
      amber.addColorStop(0, "rgba(255, 179, 71, 0.20)");
      amber.addColorStop(1, "rgba(255, 179, 71, 0)");
      ctx.fillStyle = amber;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(200, 232, 255, 0.16)";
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
      aria-label="Vanrah atmospheric rainy street canvas"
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
    renderer.toneMappingExposure = 1.12;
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
    const fogColor = new THREE.Color(0x04050a);
    scene.background = fogColor.clone();
    const expFog = new THREE.FogExp2(0x04050a, 0.036);
    scene.fog = expFog;

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.2, 110);
    const camPos = new THREE.Vector3(0.08, 1.72, 11.2);
    const camLook = new THREE.Vector3(0, 1.42, -11.5);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.55, 0.78);
    composer.addPass(bloomPass);

    const postPass = new ShaderPass(CAMERA_POST_SHADER);
    composer.addPass(postPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    const sharedSonarUniforms = {
      uTime: { value: 0 },
      uWetness: { value: 0.85 },
      uSonarOrigin: { value: new THREE.Vector3(0, 0, -9.5) },
      uSonarAge: { value: 99 },
      uLampFlicker: { value: 1 },
      uGlitchTint: { value: 0 },
      uBeaconPos: { value: new THREE.Vector3(0, 1.55, -11.5) },
    };

    const hemiLight = new THREE.HemisphereLight(0x284068, 0x05060b, 0.65);
    scene.add(hemiLight);

    const rand = mulberry32(20261218);
    const disposables: Array<{ dispose: () => void }> = [];

    const glowTex = createRadialGlowTexture();
    const shaftTex = createSoftShaftTexture();
    disposables.push(glowTex, shaftTex);

    // ------------------------------------------------------------------------
    // 1. MIRROR WET ASPHALT & NEON PUDDLE RIPPLE GLSL SHADER
    // ------------------------------------------------------------------------
    const groundGeo = new THREE.PlaneGeometry(24, 96, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.ShaderMaterial({
      uniforms: sharedSonarUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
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
          float asphaltGrain = noise(p * 16.0) * 0.5 + noise(p * 42.0) * 0.5;
          float puddleField = noise(p * 0.25 + vec2(1.9, 3.4));
          float puddle = smoothstep(0.54 - uWetness * 0.22, 0.66 - uWetness * 0.14, puddleField);

          // Fine concentric raindrop ripples in dark wet puddles
          float rippleSum = 0.0;
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            vec2 cell = floor(p * 1.55 + fi * 3.1);
            vec2 center = cell + vec2(hash21(cell + fi), hash21(cell * 1.9 - fi)) - 0.5;
            float phase = fract(uTime * 0.85 + hash21(cell * 2.3 + fi));
            float d = length((p * 1.55 + fi * 3.1) - center);
            float ring = smoothstep(0.05, 0.0, abs(d - phase * 0.54)) * (1.0 - phase);
            rippleSum += ring * puddle * 0.42;
          }

          vec3 col = mix(vec3(0.012, 0.015, 0.025), vec3(0.005, 0.008, 0.016), puddle);
          col += asphaltGrain * 0.012 * (1.0 - puddle * 0.72);

          // Subtle center wet-road lane dashed reflector strip
          float centerLine = smoothstep(0.055, 0.02, abs(p.x)) * step(0.52, fract(p.y * 0.18));
          col += vec3(0.08, 0.12, 0.18) * centerLine;

          // Warm amber & cool neon reflections stretched along puddles
          for (int i = 0; i < 4; i++) {
            float lz = -2.0 - float(i) * 12.0;
            float side = mod(float(i), 2.0) == 0.0 ? -4.5 : 4.5;
            float flicker = (i == 1) ? uLampFlicker : 1.0;
            vec2 lp = vec2(side, lz);
            vec2 delta = p - lp;
            float spec = exp(-abs(delta.x) * 1.35) * exp(-abs(delta.y) * 0.19);
            float poolSpec = spec * (0.35 + 1.45 * puddle + rippleSum * 0.75) * flicker;
            vec3 lampTint = (i == 2) ? vec3(1.0, 0.22, 0.42) : vec3(1.0, 0.68, 0.26);
            col += lampTint * poolSpec * 0.55;
          }

          // Left corner late-night stall reflection + right sidewalk cyber-cyan trim reflection
          vec2 chaiDelta = p - vec2(-5.4, -14.5);
          col += vec3(1.0, 0.65, 0.24) * exp(-abs(chaiDelta.x) * 0.85) * exp(-abs(chaiDelta.y) * 0.30) * (0.35 + puddle * 0.95) * 0.68;

          vec2 signDelta = p - vec2(5.2, -19.5);
          col += vec3(0.0, 0.94, 1.0) * exp(-abs(signDelta.x) * 1.1) * exp(-abs(signDelta.y) * 0.25) * (0.28 + puddle * 1.1) * 0.55;

          // Central gyroscope cyan reflection
          vec2 bDelta = p - uBeaconPos.xz;
          float bSpec = exp(-abs(bDelta.x) * 1.5) * exp(-abs(bDelta.y) * 0.22) * (0.32 + puddle * 1.25);
          col += vec3(0.0, 0.94, 1.0) * bSpec * 0.68;

          // Expanding Sonar Wavefront Shockwave Ring (cyan -> hot coral trail)
          if (uSonarAge < 3.6) {
            float radius = uSonarAge * 15.5;
            float distToWave = abs(length(p - uSonarOrigin.xz) - radius);
            float wave = smoothstep(0.55, 0.0, distToWave) * max(0.0, 1.0 - uSonarAge / 3.4);
            vec3 waveCol = mix(vec3(0.0, 0.95, 1.0), vec3(1.0, 0.20, 0.42), smoothstep(7.0, 32.0, radius));
            col += waveCol * wave * 1.85;
          }

          col += vec3(0.35, 0.88, 1.0) * rippleSum * 0.24;
          col = mix(col, col * vec3(0.45, 1.3, 1.65) + vec3(0.02, 0.09, 0.14), uGlitchTint * 0.55);

          float distFog = exp(-pow(max(0.0, -vWorldPos.z + 10.0) * 0.022, 2.0));
          col = mix(vec3(0.015, 0.020, 0.040), col, clamp(distFog, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, 0, -24);
    scene.add(groundMesh);
    disposables.push(groundGeo, groundMat);

    // ------------------------------------------------------------------------
    // 2. SLEEK ARCHITECTURAL NIGHT CORRIDOR (NO CONFETTI SQUARES)
    // ------------------------------------------------------------------------
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.82,
      metalness: 0.28,
    });
    buildingMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSonarOrigin = sharedSonarUniforms.uSonarOrigin;
      shader.uniforms.uSonarAge = sharedSonarUniforms.uSonarAge;
      shader.uniforms.uGlitchTint = sharedSonarUniforms.uGlitchTint;

      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGhostWorldPos;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGhostWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uSonarOrigin;\nuniform float uSonarAge;\nuniform float uGlitchTint;\nvarying vec3 vGhostWorldPos;"
        )
        .replace(
          "#include <dithering_fragment>",
          `
          if (uSonarAge < 3.6) {
            float r = uSonarAge * 15.5;
            float d = abs(length(vGhostWorldPos.xz - uSonarOrigin.xz) - r);
            float band = smoothstep(0.78, 0.0, d) * max(0.0, 1.0 - uSonarAge / 3.4);
            float contourY = step(0.93, fract(vGhostWorldPos.y * 1.4));
            float contourX = step(0.95, fract((vGhostWorldPos.x + vGhostWorldPos.z) * 0.72));
            float wire = max(contourY, contourX);
            vec3 scanCol = mix(vec3(0.0, 0.95, 1.0), vec3(1.0, 0.20, 0.42), smoothstep(7.0, 32.0, r));
            gl_FragColor.rgb += scanCol * band * (0.24 + wire * 1.35);
          }
          if (uGlitchTint > 0.01) {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb + vec3(0.02, 0.14, 0.22), uGlitchTint * 0.6);
          }
          #include <dithering_fragment>
          `
        );
    };
    disposables.push(buildingMat);

    const awningMat = new THREE.MeshStandardMaterial({ color: 0x111724, roughness: 0.7, metalness: 0.45 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x080b12, roughness: 0.85 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x121824, roughness: 0.88 });
    // Sleek minimal architectural neon slit & window trim materials
    const trimCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const trimCoralMat = new THREE.MeshBasicMaterial({ color: 0xff3366 });
    const trimAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const slitWarmMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.48 });
    const slitCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.35 });
    disposables.push(awningMat, tankMat, curbMat, trimCyanMat, trimCoralMat, trimAmberMat, slitWarmMat, slitCyanMat);

    const sidewalkGeo = new THREE.BoxGeometry(5.5, 0.22, 86);
    const leftWalk = new THREE.Mesh(sidewalkGeo, curbMat);
    leftWalk.position.set(-7.6, 0.11, -24);
    const rightWalk = new THREE.Mesh(sidewalkGeo, curbMat);
    rightWalk.position.set(7.6, 0.11, -24);
    scene.add(leftWalk, rightWalk);
    disposables.push(sidewalkGeo);

    const bollardGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.64, 10);
    for (let z = 6; z >= -46; z -= 14) {
      for (const side of [-4.65, 4.65]) {
        const bol = new THREE.Mesh(bollardGeo, curbMat);
        bol.position.set(side, 0.33, z - 2);
        scene.add(bol);
      }
    }
    disposables.push(bollardGeo);

    // Distant Elevated Metro / Flyover Silhouette
    const flyoverGroup = new THREE.Group();
    const deckGeo = new THREE.BoxGeometry(38, 1.35, 5.2);
    const pillarGeo = new THREE.CylinderGeometry(0.85, 1.05, 11, 12);
    const deck = new THREE.Mesh(deckGeo, buildingMat);
    deck.position.set(0, 10.4, -48);
    flyoverGroup.add(deck);
    for (const px of [-9.5, 9.5]) {
      const pil = new THREE.Mesh(pillarGeo, buildingMat);
      pil.position.set(px, 5.0, -48);
      flyoverGroup.add(pil);
    }
    scene.add(flyoverGroup);
    disposables.push(deckGeo, pillarGeo);

    // Sleek window slit strips + subtle balcony profiles
    const winSlitGeo = new THREE.PlaneGeometry(1.15, 0.11);
    const neonBarGeo = new THREE.BoxGeometry(0.05, 0.06, 4.2);
    const balconyGeo = new THREE.BoxGeometry(4.0, 0.22, 0.55);
    const tankGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12);
    const awningGeo = new THREE.BoxGeometry(0.16, 0.07, 4.8);
    disposables.push(winSlitGeo, neonBarGeo, balconyGeo, tankGeo, awningGeo);

    const tvFlickerSlits: THREE.Mesh[] = [];

    for (const side of [-1, 1]) {
      for (let z = 9; z >= -46; z -= 8.5) {
        const bWidth = 4.6 + rand() * 2.4;
        const bDepth = 7.4;
        const bHeight = 7.8 + rand() * 8.4;
        const bx = side * (7.25 + bWidth * 0.45);

        const bGeo = new THREE.BoxGeometry(bWidth, bHeight, bDepth);
        const bMesh = new THREE.Mesh(bGeo, buildingMat);
        bMesh.position.set(bx, bHeight * 0.5, z);
        scene.add(bMesh);
        disposables.push(bGeo);

        const streetFaceX = bx - side * (bWidth * 0.5 + 0.03);
        const floors = Math.floor(bHeight / 3.0);
        for (let f = 1; f < floors; f++) {
          if (rand() > 0.36) {
            const bal = new THREE.Mesh(balconyGeo, buildingMat);
            bal.rotation.y = Math.PI / 2;
            bal.position.set(streetFaceX - side * 0.18, f * 2.9, z);
            scene.add(bal);
          }

          // Sparse refined horizontal light slits instead of dot confetti
          if (rand() > 0.55) {
            const isCyan = rand() > 0.62;
            const slit = new THREE.Mesh(winSlitGeo, isCyan ? slitCyanMat : slitWarmMat);
            slit.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            slit.position.set(streetFaceX, f * 2.9 + 0.88, z + (rand() - 0.5) * 2.4);
            scene.add(slit);
            if (isCyan) tvFlickerSlits.push(slit);
          }
        }

        // Crisp neon shopfront / roof accent bar on select buildings (makes wet asphalt glow!)
        if (rand() > 0.48) {
          const tMat =
            side > 0 && Math.abs(z + 19.5) < 5
              ? trimCyanMat
              : rand() > 0.55
                ? trimCoralMat
                : trimCyanMat;
          const neonBar = new THREE.Mesh(neonBarGeo, tMat);
          neonBar.position.set(streetFaceX - side * 0.12, 3.05, z);
          scene.add(neonBar);
        }

        // Slanted corrugated shop awnings along ground floor
        if (rand() > 0.25 && !(side === -1 && Math.abs(z + 14.5) < 5)) {
          const aw = new THREE.Mesh(awningGeo, awningMat);
          aw.scale.x = 7.2;
          aw.position.set(streetFaceX - side * 0.56, 2.72, z);
          aw.rotation.z = side * 0.36;
          scene.add(aw);
        }

        // Rooftop cylindrical water tank silhouette
        if (rand() > 0.4) {
          const tank = new THREE.Mesh(tankGeo, tankMat);
          tank.position.set(bx - side * 0.8, bHeight + 0.55, z - 1.1);
          scene.add(tank);
        }
      }
    }

    // Glowing Warm Amber Corner Chai/Shop Alcove (left sidewalk z = -14.5)
    const chaiAlcoveGroup = new THREE.Group();
    const chaiBackGeo = new THREE.PlaneGeometry(3.0, 1.9);
    const chaiBackMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.42 });
    const chaiBack = new THREE.Mesh(chaiBackGeo, chaiBackMat);
    chaiBack.rotation.y = Math.PI / 2;
    chaiBack.position.set(-5.35, 1.2, -14.5);
    const chaiSpriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff9f43,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chaiHalo = new THREE.Sprite(chaiSpriteMat);
    chaiHalo.position.set(-5.0, 1.6, -14.5);
    chaiHalo.scale.set(5.2, 4.2, 1);
    const chaiLight = new THREE.PointLight(0xffb347, 7.5, 12);
    chaiLight.position.set(-4.7, 2.0, -14.5);
    chaiAlcoveGroup.add(chaiBack, chaiHalo, chaiLight);
    scene.add(chaiAlcoveGroup);
    disposables.push(chaiBackGeo, chaiBackMat, chaiSpriteMat);

    // Rising Chai Steam Particles
    const steamCount = 34;
    const steamPos = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      steamPos[i * 3] = -5.0 + (rand() - 0.5) * 0.85;
      steamPos[i * 3 + 1] = 0.9 + rand() * 2.1;
      steamPos[i * 3 + 2] = -14.5 + (rand() - 0.5) * 1.1;
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
    const steamMat = new THREE.PointsMaterial({ color: 0xffd6a5, size: 0.065, transparent: true, opacity: 0.34 });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    scene.add(steamPoints);
    disposables.push(steamGeo, steamMat);

    // ------------------------------------------------------------------------
    // 3. UTILITY POLES, SAGGING CATENARY CABLES & SOFT HALO STREETLAMPS
    //    (Zero hard ConeGeometry triangles — smooth radial sprites & soft shafts)
    // ------------------------------------------------------------------------
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.10, 6.4, 8);
    const armGeo = new THREE.BoxGeometry(1.1, 0.07, 0.07);
    const bulbGeo = new THREE.SphereGeometry(0.13, 12, 12);
    const shaftGeo = new THREE.PlaneGeometry(4.8, 6.0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.82 });
    const cableMat = new THREE.LineBasicMaterial({ color: 0x161f2e, transparent: true, opacity: 0.78 });
    disposables.push(poleGeo, armGeo, bulbGeo, shaftGeo, poleMat, cableMat);

    let flickerLampBulbMat: THREE.MeshBasicMaterial | null = null;
    let flickerLampLight: THREE.PointLight | null = null;
    let flickerHaloMat: THREE.SpriteMaterial | null = null;
    let flickerShaftMat: THREE.MeshBasicMaterial | null = null;
    let flickerHitbox: THREE.Mesh | null = null;

    const lampPositions: Array<{ side: number; z: number; isFlicker: boolean; colorHex: number }> = [
      { side: -1, z: -2, isFlicker: false, colorHex: 0xffb347 },
      { side: 1, z: -14, isFlicker: true, colorHex: 0xffb347 }, // Easter egg lamp
      { side: -1, z: -26, isFlicker: false, colorHex: 0xff3366 }, // Subtle crimson street sign accent
      { side: 1, z: -38, isFlicker: false, colorHex: 0xffb347 },
    ];

    lampPositions.forEach((lp) => {
      const px = lp.side * 4.85;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, 3.2, lp.z);
      scene.add(pole);

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(px - lp.side * 0.45, 6.1, lp.z);
      scene.add(arm);

      const bx = px - lp.side * 0.9;
      const bMat = new THREE.MeshBasicMaterial({ color: lp.colorHex });
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(bx, 5.95, lp.z);
      scene.add(bulb);
      disposables.push(bMat);

      const light = new THREE.PointLight(lp.colorHex, 8.2, 16, 1.5);
      light.position.set(bx, 5.65, lp.z);
      scene.add(light);

      // Soft Additive Radial Bloom Sprite (no hard geometry lines!)
      const hMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: lp.colorHex,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(hMat);
      halo.position.set(bx, 5.88, lp.z);
      halo.scale.set(4.6, 4.6, 1);
      scene.add(halo);
      disposables.push(hMat);

      // Ultra-soft feathered downward air haze shaft
      const sMat = new THREE.MeshBasicMaterial({
        map: shaftTex,
        color: lp.colorHex,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shaft = new THREE.Mesh(shaftGeo, sMat);
      shaft.position.set(bx, 2.95, lp.z);
      scene.add(shaft);
      disposables.push(sMat);

      if (lp.isFlicker) {
        flickerLampBulbMat = bMat;
        flickerLampLight = light;
        flickerHaloMat = hMat;
        flickerShaftMat = sMat;

        const hitGeo = new THREE.CylinderGeometry(1.1, 1.4, 6.2, 8);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        flickerHitbox = new THREE.Mesh(hitGeo, hitMat);
        flickerHitbox.position.set(px - lp.side * 0.5, 3.1, lp.z);
        flickerHitbox.userData = { isFlickerLamp: true };
        scene.add(flickerHitbox);
        disposables.push(hitGeo, hitMat);
      }

      for (const hOff of [5.3, 5.75]) {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 18; s++) {
          const t = s / 18;
          const x = THREE.MathUtils.lerp(-4.85, 4.85, t);
          const sag = 0.72 * 4 * t * (1 - t);
          pts.push(new THREE.Vector3(x, hOff - sag, lp.z));
        }
        const cGeo = new THREE.BufferGeometry().setFromPoints(pts);
        scene.add(new THREE.Line(cGeo, cableMat));
        disposables.push(cGeo);
      }
    });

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
    // 4. OPTICAL GYROSCOPE ACOUSTIC NODE (Sleek floating artifact, zero UI clash)
    // ------------------------------------------------------------------------
    const anomalyGroup = new THREE.Group();
    anomalyGroup.position.set(0, 1.55, -11.5);
    scene.add(anomalyGroup);

    const fRingGeo1 = new THREE.TorusGeometry(0.82, 0.016, 12, 72);
    const fRingGeo2 = new THREE.TorusGeometry(1.16, 0.013, 12, 84);
    const fRingGeo3 = new THREE.TorusGeometry(1.48, 0.009, 10, 90);
    const fRingMat1 = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85 });
    const fRingMat2 = new THREE.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.55 });
    const fRingMat3 = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.35 });
    const fRing1 = new THREE.Mesh(fRingGeo1, fRingMat1);
    const fRing2 = new THREE.Mesh(fRingGeo2, fRingMat2);
    const fRing3 = new THREE.Mesh(fRingGeo3, fRingMat3);
    anomalyGroup.add(fRing1, fRing2, fRing3);

    const coreGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.5,
      wireframe: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    anomalyGroup.add(coreMesh);

    const coreGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreGlow = new THREE.Sprite(coreGlowMat);
    coreGlow.scale.set(3.2, 3.2, 1);
    anomalyGroup.add(coreGlow);

    // Orbiting reactive dust halo
    const haloCount = 96;
    const haloPos = new Float32Array(haloCount * 3);
    for (let i = 0; i < haloCount; i++) {
      const a = (i / haloCount) * Math.PI * 2;
      const r = 1.05 + (rand() - 0.5) * 0.72;
      haloPos[i * 3] = Math.cos(a) * r;
      haloPos[i * 3 + 1] = (rand() - 0.5) * 0.85;
      haloPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    const haloMat = new THREE.PointsMaterial({ color: 0x00f0ff, size: 0.052, transparent: true, opacity: 0.72 });
    const haloPoints = new THREE.Points(haloGeo, haloMat);
    anomalyGroup.add(haloPoints);

    // Subtle drifting sidewalk echo motes
    const moteCount = 30;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = -5.1 + (i % 2) * 0.36;
      motePos[i * 3 + 1] = 0.28 + rand() * 0.35;
      motePos[i * 3 + 2] = -2 - i * 0.9;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({ color: 0x7ff5ff, size: 0.085, transparent: true, opacity: 0.36 });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    disposables.push(
      fRingGeo1,
      fRingGeo2,
      fRingGeo3,
      fRingMat1,
      fRingMat2,
      fRingMat3,
      coreGeo,
      coreMat,
      coreGlowMat,
      haloGeo,
      haloMat,
      moteGeo,
      moteMat
    );

    // ------------------------------------------------------------------------
    // 5. FINE MONSOON RAIN STREAKS, SPLASH RINGS & FLOATING ECHO CRYSTALS
    // ------------------------------------------------------------------------
    const maxRain = liteRef.current ? 300 : 880;
    const rainGeo = new THREE.BoxGeometry(0.008, 0.72, 0.008);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xbce2ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, maxRain);
    const rainData = Array.from({ length: maxRain }, () => ({
      x: (rand() - 0.5) * 14,
      y: rand() * 14,
      z: 10 - rand() * 52,
      speed: 15 + rand() * 10,
    }));
    scene.add(rainInstanced);

    const splashCount = liteRef.current ? 20 : 46;
    const splashGeo = new THREE.RingGeometry(0.055, 0.082, 16);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0x7df3ff,
      transparent: true,
      opacity: 0.28,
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

    const echoGroup = new THREE.Group();
    scene.add(echoGroup);
    const echoBeaconGeo = new THREE.OctahedronGeometry(0.24, 0);
    disposables.push(echoBeaconGeo);
    const echoNodes = new Map<
      string,
      { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; worldPos: THREE.Vector3; signal: SignalWithFrequency }
    >();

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

      if (flickerHitbox) {
        const lampHits = raycaster.intersectObject(flickerHitbox, false);
        if (lampHits.length > 0) {
          triggerLampTap();
          return;
        }
      }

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

      const groundHit = raycaster.intersectObject(groundMesh, false);
      if (groundHit.length > 0) {
        const pt = groundHit[0].point;
        triggerSonarPing(pt.x, pt.z, true);
      } else {
        triggerSonarPing(0, -11.5, true);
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

      const m = moodRef.current;
      const glitchOn = Date.now() < glitchTintRef.current ? 1 : 0;
      sharedSonarUniforms.uGlitchTint.value = THREE.MathUtils.lerp(sharedSonarUniforms.uGlitchTint.value, glitchOn, 0.25);

      const targetFogHex = m === "MONSOON" ? 0x040710 : m === "TWO_AM" ? 0x030408 : 0x090714;
      const targetFogDensity = m === "MONSOON" ? 0.042 : m === "TWO_AM" ? 0.032 : 0.028;
      const targetWetness = m === "MONSOON" ? 0.96 : m === "TWO_AM" ? 0.65 : 0.78;
      const rainAlpha = m === "MONSOON" ? 0.30 : m === "TWO_AM" ? 0.12 : 0.18;

      fogColor.lerp(new THREE.Color(targetFogHex), 0.04);
      scene.background = fogColor;
      expFog.color.copy(fogColor);
      expFog.density = THREE.MathUtils.lerp(expFog.density, targetFogDensity, 0.04);
      sharedSonarUniforms.uWetness.value = THREE.MathUtils.lerp(sharedSonarUniforms.uWetness.value, targetWetness, 0.04);
      rainMat.opacity = THREE.MathUtils.lerp(rainMat.opacity, rainAlpha, 0.05);
      postPass.uniforms.uRainOptics.value = m === "MONSOON" ? 0.95 : m === "TWO_AM" ? 0.35 : 0.62;

      const flickWave =
        Math.sin(elapsed * 23.0) * Math.sin(elapsed * 7.3) > 0.72
          ? 0.14
          : Math.sin(elapsed * 3.8) > 0.92
            ? 0.44
            : 1.0;
      sharedSonarUniforms.uLampFlicker.value = reducedRef.current ? 1.0 : flickWave;
      if (flickerLampLight && flickerLampBulbMat && flickerHaloMat && flickerShaftMat) {
        flickerLampLight.intensity = 8.2 * sharedSonarUniforms.uLampFlicker.value;
        flickerLampBulbMat.color.setHex(sharedSonarUniforms.uLampFlicker.value > 0.5 ? 0xffb347 : 0x4b2b10);
        flickerHaloMat.opacity = 0.48 * sharedSonarUniforms.uLampFlicker.value;
        flickerShaftMat.opacity = 0.14 * sharedSonarUniforms.uLampFlicker.value;
      }

      if (!reducedRef.current) {
        tvFlickerSlits.forEach((wMesh, i) => {
          const s = 0.5 + 0.5 * Math.sin(elapsed * (3.1 + (i % 5)) + i * 2.1);
          wMesh.visible = s > 0.18;
        });
      }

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
        const depthZ = -5.0 - Math.min(34, (sig.approxMeters || 25) * 0.24);
        const worldPos = new THREE.Vector3(spreadX, 1.35 + (idx % 2) * 0.35, depthZ);
        const isMatchedFreq = Math.abs(sig.frequencyMhz - tunedMhzRef.current) < 0.8;
        const isSelected = sig.id === selectedIdRef.current;
        const colHex = sig.withinDiscoveryRange || isMatchedFreq ? 0x00f0ff : 0xff3366;

        let node = echoNodes.get(sig.id);
        if (!node) {
          const mat = new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: 1.2,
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

        const pulseScale = isMatchedFreq || isSelected ? 1.4 + Math.sin(elapsed * 5) * 0.2 : 0.92;
        node.mesh.scale.setScalar(pulseScale);
        if (!reducedRef.current) {
          node.mesh.rotation.y = elapsed * 1.2 + idx;
        }
      });

      const sp = sonarRef.current;
      let sonarAge = 99;
      if (sp) {
        sonarAge = (nowMs - sp.createdAtMs) / 1000;
        sharedSonarUniforms.uSonarOrigin.value.set(sp.x, 0, sp.z);
        sharedSonarUniforms.uSonarAge.value = sonarAge;
      }

      sharedSonarUniforms.uTime.value = elapsed;
      postPass.uniforms.uTime.value = elapsed;
      postPass.uniforms.uChromatic.value =
        !reducedRef.current && sonarAge < 1.1 ? (1.0 - sonarAge / 1.1) * 1.0 : glitchOn ? 1.4 : 0;
      postPass.uniforms.uGlitch.value =
        !reducedRef.current && (routeGlitchRef.current || glitchOn > 0) ? 1.0 : 0.0;

      const target = getCameraTargetForPreset(presetRef.current);
      const breathX = reducedRef.current ? 0 : Math.sin(elapsed * 0.42) * 0.13;
      const breathY = reducedRef.current ? 0 : Math.cos(elapsed * 0.62) * 0.06;

      const desiredPos = target.pos
        .clone()
        .add(new THREE.Vector3(breathX + lookParallaxX * 0.85 + manualYaw * 4.2, breathY - lookParallaxY * 0.35 + manualPitch * 2.0, 0));
      const desiredLook = target.look
        .clone()
        .add(new THREE.Vector3(lookParallaxX * 1.65 - manualYaw * 3.2, -lookParallaxY * 1.0 - manualPitch * 2.3, 0));

      camPos.lerp(desiredPos, 0.045);
      camLook.lerp(desiredLook, 0.055);
      camera.position.copy(camPos);
      camera.lookAt(camLook);

      // Gentle scale-down & calm presence when viewing foreground forms/pages
      const anomalyFocusScale = presetRef.current === "hero" ? 1.0 : presetRef.current === "radar" ? 1.08 : 0.72;
      anomalyGroup.scale.lerp(new THREE.Vector3(anomalyFocusScale, anomalyFocusScale, anomalyFocusScale), 0.06);

      if (!reducedRef.current) {
        fRing1.rotation.y = elapsed * 0.65;
        fRing1.rotation.x = Math.sin(elapsed * 0.4) * 0.42;
        fRing2.rotation.z = -elapsed * 0.48;
        fRing2.rotation.y = Math.cos(elapsed * 0.35) * 0.45;
        fRing3.rotation.x = elapsed * 0.32;
        fRing3.rotation.z = Math.sin(elapsed * 0.25) * 0.5;
        coreMesh.rotation.y = elapsed * 0.95;
        const boost = 1 + energyRef.current * 0.45;
        haloPoints.scale.setScalar(boost);
        haloPoints.rotation.y = elapsed * 0.35;

        const mAttr = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          let z = mAttr.getZ(i) + dt * 0.9;
          if (z > 4) z = -30;
          mAttr.setZ(i, z);
        }
        mAttr.needsUpdate = true;

        const sAttr = steamGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < steamCount; i++) {
          let y = sAttr.getY(i) + dt * 0.52;
          if (y > 3.1) y = 0.9;
          sAttr.setY(i, y);
        }
        sAttr.needsUpdate = true;
      }

      const rainSpeedMult = m === "MONSOON" ? 1.35 : m === "TWO_AM" ? 0.55 : 0.85;
      const activeRainCount = reducedRef.current ? Math.min(180, maxRain) : m === "TWO_AM" ? Math.floor(maxRain * 0.35) : maxRain;
      rainInstanced.count = activeRainCount;
      for (let i = 0; i < activeRainCount; i++) {
        const rd = rainData[i];
        rd.y -= rd.speed * rainSpeedMult * dt;
        if (rd.y < 0) rd.y = 13.5;
        dummy.position.set(rd.x, rd.y, rd.z);
        dummy.rotation.set(0, 0, -0.075);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        rainInstanced.setMatrixAt(i, dummy.matrix);
      }
      rainInstanced.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < splashCount; i++) {
        const sd = splashData[i];
        sd.phase = (sd.phase + dt * 1.8) % 1;
        dummy.position.set(sd.x, 0.03, sd.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.5 + sd.phase * 2.2);
        dummy.updateMatrix();
        splashInstanced.setMatrixAt(i, dummy.matrix);
      }
      splashInstanced.instanceMatrix.needsUpdate = true;

      if (nowMs - lastProjectionMs > 85) {
        lastProjectionMs = nowMs;
        const rect = renderer.domElement.getBoundingClientRect();
        const sonarWaveDist = sonarAge * 15.5;
        const nextBadges: ProjectedEchoBadge[] = [];

        // Keep Hero unobstructed & calm — project only on active sonar pulse/match or radar view, capped at 3 on hero
        const maxOnScreen = presetRef.current === "hero" ? 3 : 6;
        echoNodes.forEach((entry, id) => {
          if (nextBadges.length >= maxOnScreen) return;
          projVec.copy(entry.worldPos);
          projVec.y += 0.62;
          projVec.project(camera);
          const onScreen = projVec.z < 1 && projVec.z > -1;
          const xPx = (projVec.x * 0.5 + 0.5) * rect.width;
          const yPx = (-projVec.y * 0.5 + 0.5) * rect.height;
          const inWave =
            sonarAge < 3.4 &&
            Math.hypot(entry.worldPos.x - sharedSonarUniforms.uSonarOrigin.value.x, entry.worldPos.z - sharedSonarUniforms.uSonarOrigin.value.z) <=
              sonarWaveDist + 2.5;
          const isMatched = Math.abs(entry.signal.frequencyMhz - tunedMhzRef.current) < 0.75;
          const show =
            onScreen &&
            (presetRef.current === "radar" ||
              presetRef.current === "echoes" ||
              inWave ||
              isMatched);

          const avoidHeroLowerLeft =
            presetRef.current === "hero" && xPx < Math.min(500, rect.width * 0.75) && yPx > rect.height - 300;

          if (show && !avoidHeroLowerLeft && xPx > 32 && xPx < rect.width - 32 && yPx > 60 && yPx < rect.height - 104) {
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
        <RainyCanvasFallback onTapWorld={() => triggerSonarPing(0, -11.5, true)} />
      ) : (
        <div
          ref={containerRef}
          aria-label="Interactive 3D Vanrah Rainy Street World"
          className="fixed inset-0 z-0 h-[100dvh] w-full touch-none cursor-crosshair"
        />
      )}

      {/* Minimal Floating Echo Pings Revealed During Active Sonar / Radar */}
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
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-2.5 py-1 text-[10px] font-mono-tech transition-transform hover:scale-105 cursor-pointer backdrop-blur-md ${
              b.within25m || b.isSelected
                ? "border-[#00f0ff]/80 bg-[#04050a]/85 text-[#00f0ff] shadow-[0_0_16px_rgba(0,240,255,0.35)]"
                : "border-[#ff3366]/70 bg-[#04050a]/80 text-[#ff3366] shadow-[0_0_14px_rgba(255,51,102,0.28)]"
            }`}
          >
            {b.meters}m · {b.freq.toFixed(1)} MHz
          </button>
        ))}
      </div>
    </>
  );
}
