import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export function HeroScene3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const testCanvas = document.createElement("canvas");
    const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
    if (!gl) {
      setWebglSupported(false);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglSupported(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0b0a, 0.055);

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.1,
      100
    );
    camera.position.set(0, 4.2, 10.5);
    camera.lookAt(0, 0.6, 0);

    // Subtle warm & rust rim lights
    const ambient = new THREE.AmbientLight(0xedeae0, 0.45);
    const rustLight = new THREE.PointLight(0xc85a32, 14, 30);
    rustLight.position.set(4, 5, 4);
    const amberLight = new THREE.PointLight(0xe5a93b, 10, 26);
    amberLight.position.set(-5, 3, -2);
    const acidLight = new THREE.PointLight(0x7fa650, 7, 20);
    acidLight.position.set(0, -1, 5);
    scene.add(ambient, rustLight, amberLight, acidLight);

    // 1. Undulating 3D Acoustic Street Terrain Mesh
    const planeGeo = new THREE.PlaneGeometry(34, 34, 48, 48);
    planeGeo.rotateX(-Math.PI / 2);
    const posAttr = planeGeo.attributes.position as THREE.BufferAttribute;
    const baseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.hypot(x, z);
      const y =
        Math.sin(x * 0.42) * Math.cos(z * 0.42) * 0.48 +
        Math.sin(dist * 0.85) * 0.18 -
        1.7;
      baseY[i] = y;
      posAttr.setY(i, y);
    }
    const terrainMat = new THREE.MeshBasicMaterial({
      color: 0x262d28,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const terrainMesh = new THREE.Mesh(planeGeo, terrainMat);
    scene.add(terrainMesh);

    // 2. Central 3D Time-Capsule Core & Gyroscopic Seal Rings
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 1.0, 0);
    scene.add(coreGroup);

    const crystalGeo = new THREE.OctahedronGeometry(1.15, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xc85a32,
      emissive: 0x5c200d,
      roughness: 0.25,
      metalness: 0.75,
      flatShading: true,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    coreGroup.add(crystal);

    const cageGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const cageMat = new THREE.MeshBasicMaterial({
      color: 0xe5a93b,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const cage = new THREE.Mesh(cageGeo, cageMat);
    coreGroup.add(cage);

    const ringGeo1 = new THREE.TorusGeometry(2.35, 0.025, 12, 72);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0xe5a93b, transparent: true, opacity: 0.75 });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI / 3;
    coreGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.85, 0.02, 12, 84);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x7fa650, transparent: true, opacity: 0.55 });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.y = Math.PI / 4;
    coreGroup.add(ring2);

    // 3. Concentric Ground Radar Rings
    const groundRings: THREE.Mesh[] = [];
    for (const [idx, rad] of [2.2, 4.2, 6.4, 8.8].entries()) {
      const g = new THREE.RingGeometry(rad - 0.03, rad, 72);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0x7fa650 : 0x3a403b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.75 : 0.45,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = -1.45;
      scene.add(mesh);
      groundRings.push(mesh);
    }

    // 4. Floating Sector Echo Pillars
    const beaconGeo = new THREE.ConeGeometry(0.18, 0.75, 4);
    const beaconCoords = [
      { x: 4.1, z: -2.4, color: 0x7fa650 },
      { x: -4.6, z: 1.8, color: 0xe5a93b },
      { x: 2.2, z: 4.3, color: 0xc85a32 },
      { x: -2.6, z: -4.7, color: 0xe5a93b },
    ];
    const beacons: THREE.Mesh[] = [];
    const beaconMats: THREE.Material[] = [];
    for (const b of beaconCoords) {
      const bm = new THREE.MeshBasicMaterial({ color: b.color, wireframe: true });
      const mesh = new THREE.Mesh(beaconGeo, bm);
      mesh.position.set(b.x, -0.4, b.z);
      scene.add(mesh);
      beacons.push(mesh);
      beaconMats.push(bm);
    }

    // 5. Atmospheric Floating Embers / Signal Particles
    const particleCount = 260;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 24;
      pPositions[i * 3 + 1] = Math.random() * 8 - 1.5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xe5a93b,
      size: 0.06,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Interactive Pointer/Touch Tilt
    let targetAzimuth = 0;
    let targetElevation = 0;
    let currentAzimuth = 0;
    let currentElevation = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    function onPointerDown(e: PointerEvent) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    }
    function onPointerMove(e: PointerEvent) {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetAzimuth += dx * 0.008;
        targetElevation = Math.max(-0.45, Math.min(0.6, targetElevation + dy * 0.005));
      } else {
        const rect = container!.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        targetAzimuth = nx * 0.45;
        targetElevation = ny * 0.25;
      }
    }
    function onPointerUp() {
      dragging = false;
    }

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      currentAzimuth += (targetAzimuth - currentAzimuth) * 0.06;
      currentElevation += (targetElevation - currentElevation) * 0.06;

      const orbitAngle = (reducedMotion ? 0 : t * 0.14) + currentAzimuth;
      const camDist = 10.6;
      camera.position.x = Math.sin(orbitAngle) * camDist;
      camera.position.z = Math.cos(orbitAngle) * camDist;
      camera.position.y = 3.8 + currentElevation * 3.5;
      camera.lookAt(0, 0.45, 0);

      if (!reducedMotion) {
        crystal.rotation.y = t * 0.55;
        crystal.rotation.x = Math.sin(t * 0.4) * 0.2;
        cage.rotation.y = -t * 0.35;
        cage.rotation.z = t * 0.22;
        ring1.rotation.z = t * 0.4;
        ring2.rotation.x = -t * 0.32;
        coreGroup.position.y = 1.05 + Math.sin(t * 1.4) * 0.16;

        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          const wave = Math.sin(Math.hypot(x, z) * 1.15 - t * 1.5) * 0.14;
          posAttr.setY(i, baseY[i] + wave);
        }
        posAttr.needsUpdate = true;

        beacons.forEach((b, idx) => {
          b.rotation.y = t * 1.1 + idx;
          b.position.y = -0.45 + Math.sin(t * 2 + idx) * 0.18;
        });

        particles.rotation.y = t * 0.04;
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
      planeGeo.dispose();
      terrainMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      beaconGeo.dispose();
      beaconMats.forEach((m) => m.dispose());
      groundRings.forEach((r) => {
        r.geometry.dispose();
        (r.material as THREE.Material).dispose();
      });
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
    };
  }, []);

  if (!webglSupported) {
    return (
      <div className="absolute inset-0 flex items-center justify-center opacity-50 pointer-events-none">
        <svg viewBox="0 0 360 360" className="w-80 h-80" aria-hidden="true">
          <circle cx="180" cy="180" r="150" fill="none" stroke="#262A27" strokeWidth="1" />
          <circle cx="180" cy="180" r="100" fill="none" stroke="#C85A32" strokeDasharray="4 4" strokeWidth="1.2" />
          <circle cx="180" cy="180" r="50" fill="none" stroke="#7FA650" strokeWidth="1.4" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D Ghost Street Holographic Time-Capsule Scene"
    />
  );
}
