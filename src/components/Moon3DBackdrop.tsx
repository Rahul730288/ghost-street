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

const FRAG_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
uniform float u_time;
uniform float u_night;
uniform vec2 u_tilt;

float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p, p.yxz + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 4; i++) {
    v += amp * noise3(p);
    p = p * 2.07 + vec3(1.7, -2.3, 0.9);
    amp *= 0.5;
  }
  return v;
}

float craterLayer(vec3 p, float scale) {
  vec3 sp = p * scale;
  vec3 ip = floor(sp);
  vec3 fp = fract(sp);
  float res = 0.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 off = vec3(float(x), float(y), float(z));
        vec3 cell = ip + off;
        float spawn = hash31(cell + vec3(5.17, 1.93, 8.41));
        if (spawn > 0.56) {
          vec3 rnd = vec3(
            hash31(cell + vec3(0.11, 0.0, 0.0)),
            hash31(cell + vec3(0.0, 0.23, 0.0)),
            hash31(cell + vec3(0.0, 0.0, 0.37))
          );
          float cr = mix(0.20, 0.42, hash31(cell + vec3(2.3, 4.1, 1.7)));
          vec3 dvec = off + (0.25 + 0.5 * rnd) - fp;
          float d = length(dvec) / cr;
          float bowl = smoothstep(0.0, 1.0, d) - 1.0;
          float rim = exp(-pow((d - 0.92) / 0.22, 2.0)) * 0.22;
          res += bowl * 0.28 + rim;
        }
      }
    }
  }
  return clamp(res, -0.35, 0.25);
}

float lunarSurface(vec3 pos, out float mareMask) {
  float mare = fbm(pos * 1.45 + vec3(0.4, -0.2, 1.1));
  mareMask = smoothstep(0.43, 0.68, mare);
  float detail = fbm(pos * 4.4);
  float c1 = craterLayer(pos, 2.4) * 0.42;
  float c2 = craterLayer(pos + vec3(4.1, -1.7, 2.2), 5.2) * 0.22;
  return detail * 0.36 + c1 + c2;
}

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

void main() {
  float radius = 0.72;
  float r = length(v_uv);

  // Soft outer coronal aura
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

  // Rotate lunar surface slowly in 3D space + gentle pointer tilt
  vec3 obj = rotateY(N, u_time * 0.14 + u_tilt.x);
  obj = rotateX(obj, 0.24 + u_tilt.y);

  float mareMask = 0.0;
  float h0 = lunarSurface(obj, mareMask);
  float eps = 0.014;
  float dummy = 0.0;
  float hx = lunarSurface(normalize(obj + vec3(eps, 0.0, 0.0)), dummy);
  float hy = lunarSurface(normalize(obj + vec3(0.0, eps, 0.0)), dummy);
  float hz = lunarSurface(normalize(obj + vec3(0.0, 0.0, eps)), dummy);
  vec3 gradObj = vec3(hx - h0, hy - h0, hz - h0) / eps;

  // Map perturbation back to view normal space for delicate crater relief
  vec3 gradView = rotateX(gradObj, -(0.24 + u_tilt.y));
  gradView = rotateY(gradView, -(u_time * 0.14 + u_tilt.x));
  vec3 bumpedN = normalize(N - (gradView - N * dot(gradView, N)) * 0.20);

  // Directional sun light creates clear crescent/gibbous phase and crater relief
  vec3 sunDir = normalize(vec3(-0.68 + u_tilt.x * 0.35, 0.42 - u_tilt.y * 0.25, 0.60));
  float ndotl = max(dot(bumpedN, sunDir), 0.0);
  // Lommel-Seeliger lunar scattering gives flat powdery limb brightness without plastic hotspot
  float ndotv = max(dot(bumpedN, V), 0.08);
  float lunarShade = pow(ndotl / (ndotl + ndotv * 0.55 + 0.001), 0.88) * 1.18;

  // Day Mint & Night Mint harmonious surface palette
  vec3 highlandDay = vec3(0.97, 0.99, 0.97);
  vec3 mareDay = vec3(0.80, 0.89, 0.84);
  vec3 highlandNight = vec3(0.92, 0.98, 0.95);
  vec3 mareNight = vec3(0.49, 0.63, 0.56);

  vec3 baseAlbedo = mix(
    mix(highlandDay, mareDay, mareMask * 0.82),
    mix(highlandNight, mareNight, mareMask * 0.88),
    u_night
  );
  baseAlbedo *= (0.90 + 0.20 * h0);

  // Earthshine on shadow side + subtle sakura-mint atmospheric Fresnel rim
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

  // Smooth antialiased edge blending
  float edgeAlpha = smoothstep(radius, radius - 0.018, r);
  float finalAlpha = mix(corona * mix(0.28, 0.42, u_night), mix(0.82, 0.96, u_night), edgeAlpha);
  gl_FragColor = vec4(color, finalAlpha);
}
`;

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

  // Outer coronal halo
  const halo = ctx.createRadialGradient(c, c, r * 0.65, c, c, size * 0.48);
  halo.addColorStop(0, night ? "rgba(110, 231, 162, 0.34)" : "rgba(250, 217, 227, 0.45)");
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // 3D lit sphere gradient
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

  // Subtle shaded craters
  const craters = [
    { x: -0.26, y: -0.18, rr: 0.14 },
    { x: 0.18, y: 0.22, rr: 0.11 },
    { x: 0.22, y: -0.25, rr: 0.08 },
    { x: -0.12, y: 0.32, rr: 0.07 },
  ];
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();
  for (const cr of craters) {
    const cx = c + cr.x * r + Math.sin(phaseAngle) * 6;
    const cy = c + cr.y * r;
    ctx.beginPath();
    ctx.arc(cx, cy, cr.rr * r, 0, Math.PI * 2);
    ctx.fillStyle = night ? "rgba(18, 42, 30, 0.26)" : "rgba(120, 158, 138, 0.20)";
    ctx.fill();
  }
  ctx.restore();
}

export function Moon3DBackdrop({ subtle = false }: { subtle?: boolean }) {
  const { theme } = useWorld();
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
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const cssSize = 320;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);

    let rafId = 0;
    const tilt = { x: 0, y: 0, targetX: 0, targetY: 0 };

    const handlePointer = (e: PointerEvent) => {
      if (prefersReduced) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.22;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.16;
      tilt.targetX = nx;
      tilt.targetY = ny;
    };
    window.addEventListener("pointermove", handlePointer, { passive: true });

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false });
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
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW
        );
        const locPos = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(locPos);
        gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

        const uTime = gl.getUniformLocation(prog, "u_time");
        const uNight = gl.getUniformLocation(prog, "u_night");
        const uTilt = gl.getUniformLocation(prog, "u_tilt");

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        let nightSmooth = nightRef.current;
        const start = performance.now();

        const renderGl = (now: number) => {
          if (!gl) return;
          if (!document.hidden) {
            const elapsed = prefersReduced ? 0 : (now - start) * 0.001;
            nightSmooth += (nightRef.current - nightSmooth) * 0.08;
            tilt.x += (tilt.targetX - tilt.x) * 0.06;
            tilt.y += (tilt.targetY - tilt.y) * 0.06;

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
          window.removeEventListener("pointermove", handlePointer);
          gl?.deleteBuffer(buf);
          if (vs) gl?.deleteShader(vs);
          if (fs) gl?.deleteShader(fs);
          gl?.deleteProgram(prog);
        };
      }
    }

    // Crisp 2D Canvas fallback (runs cleanly in environments without WebGL, including jsdom)
    let ctx2d: CanvasRenderingContext2D | null = null;
    try {
      ctx2d = canvas.getContext("2d");
    } catch {
      ctx2d = null;
    }

    const start2d = performance.now();
    const render2d = (now: number) => {
      if (ctx2d && !document.hidden) {
        const angle = prefersReduced ? 0.4 : (now - start2d) * 0.0004;
        draw2DFallbackMoon(ctx2d, canvas.width, nightRef.current > 0.5, angle);
      }
      if (!prefersReduced && ctx2d) {
        rafId = requestAnimationFrame(render2d);
      }
    };

    if (ctx2d) {
      draw2DFallbackMoon(ctx2d, canvas.width, nightRef.current > 0.5, 0.4);
      if (!prefersReduced) rafId = requestAnimationFrame(render2d);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointer);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute -top-4 -right-10 sm:top-6 sm:right-6 z-[5] select-none transition-opacity duration-700 ${
        subtle ? "opacity-55 sm:opacity-65" : "opacity-85 sm:opacity-95"
      }`}
    >
      <div className="relative h-[205px] w-[205px] sm:h-[265px] sm:w-[265px] lg:h-[310px] lg:w-[310px]">
        {/* Thin celestial orbit accent behind the 3D Moon */}
        <svg
          viewBox="0 0 200 200"
          fill="none"
          className="absolute inset-0 h-full w-full opacity-45"
        >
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
