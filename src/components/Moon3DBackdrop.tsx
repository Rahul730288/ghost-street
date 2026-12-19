import { useEffect, useRef } from "react";
import { useWorld } from "@/context/WorldContext";

const VERT_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Lightweight O(1) per-pixel 3D sphere shader sampling pre-baked seamless lunar texture
const FRAG_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
uniform sampler2D u_moonTex;
uniform float u_time;
uniform float u_night;
uniform vec2 u_tilt;

const float PI = 3.14159265359;

vec3 rotateY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

vec3 rotateX(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

vec2 sphereToEquirect(vec3 p) {
  float u = atan(p.z, p.x) / (2.0 * PI) + 0.5;
  float v = asin(clamp(p.y, -0.999, 0.999)) / PI + 0.5;
  return vec2(u, v);
}

void main() {
  float radius = 0.72;
  float r = length(v_uv);

  float corona = exp(-max(r - radius, 0.0) * 5.6) * smoothstep(1.0, radius * 0.85, r);
  vec3 coronaColor = mix(
    vec3(0.95, 0.82, 0.88),
    vec3(0.44, 0.91, 0.65),
    0.45 + 0.55 * u_night
  );

  if (r > radius) {
    float alphaOut = corona * mix(0.28, 0.42, u_night);
    gl_FragColor = vec4(coronaColor, alphaOut);
    return;
  }

  float z = sqrt(max(0.0, radius * radius - dot(v_uv, v_uv)));
  vec3 hit = vec3(v_uv.x, v_uv.y, z);
  vec3 N = normalize(hit);
  vec3 V = vec3(0.0, 0.0, 1.0);

  float rotY = u_time * 0.14 + u_tilt.x;
  float rotX = 0.24 + u_tilt.y;
  vec3 obj = rotateX(rotateY(N, rotY), rotX);

  vec2 uv = sphereToEquirect(obj);
  vec4 texC = texture2D(u_moonTex, uv);
  float h0 = texC.r;
  float mareMask = texC.g;

  // Fast 2-tap tangent bump gradient
  float du = 1.0 / 256.0;
  float dv = 1.0 / 128.0;
  float hu = texture2D(u_moonTex, vec2(uv.x + du, uv.y)).r;
  float hv = texture2D(u_moonTex, vec2(uv.x, min(0.996, uv.y + dv))).r;

  // Local tangent basis around obj on unit sphere
  vec3 upAxis = abs(obj.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangLon = normalize(cross(upAxis, obj));
  vec3 tangLat = normalize(cross(obj, tangLon));
  vec3 bumpObj = (tangLon * (h0 - hu) + tangLat * (h0 - hv)) * 3.4;

  vec3 bumpView = rotateY(rotateX(bumpObj, -rotX), -rotY);
  vec3 bumpedN = normalize(N + bumpView);

  vec3 sunDir = normalize(vec3(-0.68 + u_tilt.x * 0.35, 0.42 - u_tilt.y * 0.25, 0.60));
  float ndotl = max(dot(bumpedN, sunDir), 0.0);
  float ndotv = max(dot(bumpedN, V), 0.08);
  float lunarShade = pow(ndotl / (ndotl + ndotv * 0.55 + 0.001), 0.88) * 1.18;

  vec3 highlandDay = vec3(0.97, 0.99, 0.97);
  vec3 mareDay = vec3(0.80, 0.89, 0.84);
  vec3 highlandNight = vec3(0.92, 0.98, 0.95);
  vec3 mareNight = vec3(0.49, 0.63, 0.56);

  vec3 baseAlbedo = mix(
    mix(highlandDay, mareDay, mareMask * 0.82),
    mix(highlandNight, mareNight, mareMask * 0.88),
    u_night
  );
  baseAlbedo *= (0.88 + 0.22 * h0);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  vec3 shadowFill = mix(
    vec3(0.89, 0.95, 0.91),
    vec3(0.11, 0.20, 0.16),
    u_night
  );
  vec3 rimTint = mix(
    vec3(0.96, 0.78, 0.84),
    vec3(0.48, 0.94, 0.69),
    0.55 * u_night + 0.45 * smoothstep(0.0, 1.0, dot(N, sunDir) * 0.5 + 0.5)
  );

  vec3 color = mix(shadowFill, baseAlbedo, clamp(lunarShade, 0.0, 1.0));
  color += rimTint * fresnel * mix(0.24, 0.46, u_night);

  float edgeAlpha = smoothstep(radius, radius - 0.018, r);
  float finalAlpha = mix(corona * mix(0.28, 0.42, u_night), mix(0.82, 0.96, u_night), edgeAlpha);
  gl_FragColor = vec4(color, finalAlpha);
}
`;

// Deterministic fast CPU bake (<5ms once) of seamless 3D lunar Maria & craters onto 256x128 RGBA texture
function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise3Cpu(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbmCpu(x: number, y: number, z: number): number {
  let v = 0;
  let amp = 0.54;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < 3; i++) {
    v += amp * noise3Cpu(px, py, pz);
    px = px * 2.07 + 1.7;
    py = py * 2.07 - 2.3;
    pz = pz * 2.07 + 0.9;
    amp *= 0.5;
  }
  return v;
}

function buildLunarTextureData(width = 256, height = 128): Uint8Array {
  // Deterministic 3D crater seeds around the unit sphere
  const craters: Array<{ x: number; y: number; z: number; r: number; depth: number }> = [];
  for (let i = 0; i < 42; i++) {
    const phi = (i * 2.3999632) % (Math.PI * 2);
    const cosTheta = 1 - (2 * (i + 0.5)) / 42;
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    const r = i < 12 ? 0.14 + (i % 5) * 0.032 : 0.055 + (i % 7) * 0.015;
    const depth = i < 12 ? 0.24 : 0.16;
    craters.push({
      x: sinTheta * Math.cos(phi),
      y: cosTheta,
      z: sinTheta * Math.sin(phi),
      r,
      depth,
    });
  }

  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const lat = (row / (height - 1) - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    const ny = Math.sin(lat);

    for (let col = 0; col < width; col++) {
      const lon = (col / width - 0.5) * Math.PI * 2;
      const nx = cosLat * Math.cos(lon);
      const nz = cosLat * Math.sin(lon);

      const mareRaw = fbmCpu(nx * 1.45 + 0.4, ny * 1.45 - 0.2, nz * 1.45 + 1.1);
      const mareT = Math.max(0, Math.min(1, (mareRaw - 0.42) / 0.28));
      const mareSmooth = mareT * mareT * (3 - 2 * mareT);

      let h = 0.54 + (fbmCpu(nx * 4.1, ny * 4.1, nz * 4.1) - 0.5) * 0.28;
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        const dx = nx - cr.x;
        const dy = ny - cr.y;
        const dz = nz - cr.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const maxR = cr.r * 1.35;
        if (distSq < maxR * maxR) {
          const d = Math.sqrt(distSq) / cr.r;
          if (d < 1.0) {
            const bowl = d * d - 1.0;
            h += bowl * cr.depth;
          }
          const rim = Math.exp(-((d - 1.0) * (d - 1.0)) / 0.045) * (cr.depth * 0.45);
          h += rim;
        }
      }

      const idx = (row * width + col) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(h * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(mareSmooth * 255)));
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }
  return data;
}

let cachedLunarPixels: Uint8Array | null = null;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function draw2DFallbackMoon(ctx: CanvasRenderingContext2D, size: number, night: boolean, phaseAngle: number) {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = size * 0.36;

  const halo = ctx.createRadialGradient(c, c, r * 0.65, c, c, size * 0.48);
  halo.addColorStop(0, night ? "rgba(110, 231, 162, 0.34)" : "rgba(250, 217, 227, 0.45)");
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const lightX = c - r * 0.34 + Math.cos(phaseAngle) * 4;
  const lightY = c - r * 0.28;
  const sphere = ctx.createRadialGradient(lightX, lightY, r * 0.12, c, c, r);
  if (night) {
    sphere.addColorStop(0, "#F3FCF7");
    sphere.addColorStop(0.55, "#A5D9BD");
    sphere.addColorStop(1, "#183326");
  } else {
    sphere.addColorStop(0, "#FFFFFF");
    sphere.addColorStop(0.6, "#E3F2E9");
    sphere.addColorStop(1, "#B8D2C3");
  }
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = sphere;
  ctx.fill();
}

export function Moon3DBackdrop({ subtle = false }: { subtle?: boolean }) {
  const { theme, liteMode } = useWorld();
  const isNight = theme === "night";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nightRef = useRef(isNight ? 1 : 0);

  useEffect(() => {
    nightRef.current = isNight ? 1 : 0;
  }, [isNight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      liteMode ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const dpr = isMobile ? Math.min(window.devicePixelRatio || 1, 1.15) : Math.min(window.devicePixelRatio || 1, 1.5);
    const cssSize = isMobile ? 205 : 310;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);

    let rafId = 0;
    const tilt = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const finePointer =
      typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;

    const handlePointer = (e: PointerEvent) => {
      if (prefersReduced || !finePointer) return;
      tilt.targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.22;
      tilt.targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.16;
    };
    if (finePointer) {
      window.addEventListener("pointermove", handlePointer, { passive: true });
    }

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", {
        alpha: true,
        antialias: !isMobile,
        premultipliedAlpha: false,
        powerPreference: "low-power",
      });
    } catch {
      gl = null;
    }

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SHADER);
      const prog = vs && fs ? gl.createProgram() : null;
      if (prog && vs && fs) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
      }

      if (prog && gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);

        if (!cachedLunarPixels) {
          cachedLunarPixels = buildLunarTextureData(256, 128);
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          256,
          128,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          cachedLunarPixels
        );

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const locPos = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(locPos);
        gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

        const uTex = gl.getUniformLocation(prog, "u_moonTex");
        const uTime = gl.getUniformLocation(prog, "u_time");
        const uNight = gl.getUniformLocation(prog, "u_night");
        const uTilt = gl.getUniformLocation(prog, "u_tilt");

        gl.uniform1i(uTex, 0);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        let nightSmooth = nightRef.current;
        const start = performance.now();
        let lastDraw = 0;
        const minFrameIntervalMs = isMobile ? 42 : 16; // ~24fps on mobile battery-saver, 60fps desktop

        const renderGl = (now: number) => {
          if (!gl) return;
          if (!document.hidden && (now - lastDraw >= minFrameIntervalMs || lastDraw === 0)) {
            lastDraw = now;
            const elapsed = prefersReduced ? 0 : (now - start) * 0.001;
            nightSmooth += (nightRef.current - nightSmooth) * 0.14;
            tilt.x += (tilt.targetX - tilt.x) * 0.08;
            tilt.y += (tilt.targetY - tilt.y) * 0.08;

            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform1f(uTime, elapsed);
            gl.uniform1f(uNight, nightSmooth);
            gl.uniform2f(uTilt, tilt.x, tilt.y);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
          if (!prefersReduced) {
            rafId = requestAnimationFrame(renderGl);
          }
        };

        rafId = requestAnimationFrame(renderGl);

        return () => {
          cancelAnimationFrame(rafId);
          if (finePointer) window.removeEventListener("pointermove", handlePointer);
          gl?.deleteTexture(tex);
          gl?.deleteBuffer(buf);
          if (vs) gl?.deleteShader(vs);
          if (fs) gl?.deleteShader(fs);
          gl?.deleteProgram(prog);
        };
      }
    }

    let ctx2d: CanvasRenderingContext2D | null = null;
    try {
      ctx2d = canvas.getContext("2d");
    } catch {
      ctx2d = null;
    }

    if (ctx2d) {
      draw2DFallbackMoon(ctx2d, canvas.width, nightRef.current > 0.5, 0.4);
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (finePointer) window.removeEventListener("pointermove", handlePointer);
    };
  }, [liteMode]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute -top-4 -right-10 sm:top-6 sm:right-6 z-[5] select-none transition-opacity duration-500 ${
        subtle ? "opacity-55 sm:opacity-65" : "opacity-85 sm:opacity-95"
      }`}
    >
      <div className="relative h-[205px] w-[205px] sm:h-[265px] sm:w-[265px] lg:h-[310px] lg:w-[310px]">
        <svg viewBox="0 0 200 200" fill="none" className="absolute inset-0 h-full w-full opacity-45">
          <circle
            cx="100"
            cy="100"
            r="84"
            stroke={isNight ? "#6EE7A2" : "#EB96AF"}
            strokeWidth="0.75"
            strokeDasharray="4 6"
          />
          <ellipse
            cx="100"
            cy="100"
            rx="94"
            ry="34"
            transform="rotate(-24 100 100)"
            stroke={isNight ? "#A7F3C7" : "#7DDAA2"}
            strokeWidth="0.75"
            strokeOpacity="0.65"
          />
        </svg>

        <canvas
          ref={canvasRef}
          aria-label="Ambient rotating 3D moon"
          className="relative h-full w-full rounded-full"
        />
      </div>
    </div>
  );
}
