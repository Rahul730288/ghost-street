import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface AudioOrb3DProps {
  active: boolean;
  energy?: number; // 0..1 audio energy
  sealed?: boolean;
}

export function AudioOrb3D({ active, energy = 0.25, sealed = false }: AudioOrb3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hasWebgl, setHasWebgl] = useState(true);
  const energyRef = useRef(energy);
  const activeRef = useRef(active);
  energyRef.current = energy;
  activeRef.current = active;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const probe = document.createElement("canvas");
    if (!probe.getContext("webgl2") && !probe.getContext("webgl")) {
      setHasWebgl(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setHasWebgl(false);
      return;
    }

    const w = container.clientWidth || 240;
    const h = container.clientHeight || 180;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 40);
    camera.position.set(0, 0.4, 4.4);

    const light1 = new THREE.PointLight(sealed ? 0xe5a93b : 0xc85a32, 12, 20);
    light1.position.set(2.5, 2.5, 3);
    const light2 = new THREE.AmbientLight(0xedeae0, 0.6);
    scene.add(light1, light2);

    const geo = new THREE.IcosahedronGeometry(1.15, 2);
    const origPos = new Float32Array((geo.attributes.position as THREE.BufferAttribute).array);
    const mat = new THREE.MeshStandardMaterial({
      color: sealed ? 0xe5a93b : 0xc85a32,
      wireframe: true,
      roughness: 0.3,
      metalness: 0.6,
    });
    const sphere = new THREE.Mesh(geo, mat);
    scene.add(sphere);

    const coreGeo = new THREE.OctahedronGeometry(0.62, 0);
    const coreMat = new THREE.MeshBasicMaterial({
      color: sealed ? 0x7fa650 : 0xe5a93b,
      transparent: true,
      opacity: 0.65,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    scene.add(core);

    const clock = new THREE.Clock();
    let raf = 0;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      const boost = activeRef.current ? 0.18 + energyRef.current * 0.42 : 0.05;

      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const ox = origPos[i * 3];
        const oy = origPos[i * 3 + 1];
        const oz = origPos[i * 3 + 2];
        const ripple = 1 + Math.sin(ox * 3.1 + t * 3.5) * Math.cos(oy * 2.8 - t * 2.4) * boost;
        posAttr.setXYZ(i, ox * ripple, oy * ripple, oz * ripple);
      }
      posAttr.needsUpdate = true;

      sphere.rotation.y = t * (activeRef.current ? 0.9 : 0.25);
      sphere.rotation.x = Math.sin(t * 0.6) * 0.2;
      core.rotation.y = -t * 0.7;

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      geo.dispose();
      mat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      renderer.dispose();
    };
  }, [sealed]);

  if (!hasWebgl) {
    return (
      <div className="h-36 flex items-center justify-center rounded border border-[#262A27] bg-[#0A0B0A] text-xs font-mono-tech text-[#8E9289]">
        ACOUSTIC CORE {active ? "ACTIVE" : "STANDBY"}
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-44 rounded-lg border border-[#262A27] bg-[#0A0B0A] overflow-hidden" />;
}
