import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { RadarSignal } from "@/lib/api";
import { GhostRadarCanvas } from "@/components/GhostRadarCanvas";

interface GhostRadar3DProps {
  signals: RadarSignal[];
  selectedId: string | null;
  onSelectSignal: (signal: RadarSignal) => void;
  headingDegrees: number | null;
  scanning: boolean;
  demoMode: boolean;
  statusLabel?: string;
}

function getStateColorHex(state: RadarSignal["state"]): number {
  switch (state) {
    case "discovery_range":
      return 0x7fa650;
    case "very_close":
      return 0xc85a32;
    case "approaching":
      return 0xe5a93b;
    default:
      return 0x8e9289;
  }
}

export function GhostRadar3D(props: GhostRadar3DProps) {
  const { signals, selectedId, onSelectSignal, headingDegrees, scanning, demoMode, statusLabel } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  // Keep reactive refs so the WebGL loop doesn't tear down & rebuild when signals update
  const signalsRef = useRef(signals);
  const selectedIdRef = useRef(selectedId);
  const headingRef = useRef(headingDegrees ?? 0);
  const scanningRef = useRef(scanning);
  const onSelectRef = useRef(onSelectSignal);

  signalsRef.current = signals;
  selectedIdRef.current = selectedId;
  headingRef.current = headingDegrees ?? 0;
  scanningRef.current = scanning;
  onSelectRef.current = onSelectSignal;

  const beaconMeshesRef = useRef<
    Map<
      string,
      {
        group: THREE.Group;
        crystal: THREE.Mesh;
        ring: THREE.Mesh;
        beam: THREE.Mesh;
        signal: RadarSignal;
      }
    >
  >(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) {
      setWebglReady(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglReady(false);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 440, container.clientHeight || 420);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0b0a, 0.045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 440) / (container.clientHeight || 420),
      0.1,
      80
    );

    const ambient = new THREE.AmbientLight(0xedeae0, 0.55);
    const keyLight = new THREE.PointLight(0xe5a93b, 14, 30);
    keyLight.position.set(3, 6, 4);
    const rimLight = new THREE.PointLight(0xc85a32, 12, 28);
    rimLight.position.set(-4, 4, -4);
    scene.add(ambient, keyLight, rimLight);

    // 3D Holographic Field Base Mesh
    const gridGeo = new THREE.PlaneGeometry(18, 18, 36, 36);
    gridGeo.rotateX(-Math.PI / 2);
    const posAttr = gridGeo.attributes.position as THREE.BufferAttribute;
    const gridMat = new THREE.MeshBasicMaterial({
      color: 0x222723,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    scene.add(gridMesh);

    // 3D Concentric Radar Distance Rings (25m, 75m, 250m, 1.5km+)
    const ringRadii = [1.25, 2.6, 4.1, 5.6];
    const staticGeos: THREE.BufferGeometry[] = [gridGeo];
    const staticMats: THREE.Material[] = [gridMat];

    ringRadii.forEach((r, idx) => {
      const rg = new THREE.RingGeometry(r - 0.035, r, 72);
      rg.rotateX(-Math.PI / 2);
      const rm = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0x7fa650 : 0x3b423d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.85 : 0.55,
      });
      const mesh = new THREE.Mesh(rg, rm);
      mesh.position.y = 0.03;
      scene.add(mesh);
      staticGeos.push(rg);
      staticMats.push(rm);
    });

    // Sweeping 3D Volumetric Radar Sector
    const sweepGeo = new THREE.CircleGeometry(5.6, 36, 0, Math.PI / 4);
    sweepGeo.rotateX(-Math.PI / 2);
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0xe5a93b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const sweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
    sweepMesh.position.y = 0.04;
    scene.add(sweepMesh);
    staticGeos.push(sweepGeo);
    staticMats.push(sweepMat);

    // Central Listener Beacon
    const listenerGeo = new THREE.ConeGeometry(0.2, 0.55, 4);
    const listenerMat = new THREE.MeshStandardMaterial({
      color: 0xedeae0,
      emissive: 0x44423b,
      roughness: 0.3,
    });
    const listenerMesh = new THREE.Mesh(listenerGeo, listenerMat);
    listenerMesh.position.y = 0.3;
    scene.add(listenerMesh);
    staticGeos.push(listenerGeo);
    staticMats.push(listenerMat);

    // Cardinal North Pillar Marker
    const northGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14);
    const northMat = new THREE.MeshBasicMaterial({ color: 0xc85a32 });
    const northMarker = new THREE.Mesh(northGeo, northMat);
    northMarker.position.set(0, 0.25, -5.85);
    scene.add(northMarker);
    staticGeos.push(northGeo);
    staticMats.push(northMat);

    // Orbit Drag + Tap Raycasting
    let azimuth = 0.35;
    let elevation = 0.68;
    let dragging = false;
    let movedDist = 0;
    let startX = 0;
    let startY = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function onPointerDown(e: PointerEvent) {
      dragging = true;
      movedDist = 0;
      startX = e.clientX;
      startY = e.clientY;
    }

    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      movedDist += Math.hypot(dx, dy);
      startX = e.clientX;
      startY = e.clientY;
      azimuth -= dx * 0.009;
      elevation = Math.max(0.28, Math.min(1.32, elevation + dy * 0.007));
    }

    function onPointerUp(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      // Treat short taps (< 8px drag) as 3D beacon selection
      if (movedDist < 8) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const pickTargets: THREE.Object3D[] = [];
        beaconMeshesRef.current.forEach((entry) => {
          pickTargets.push(entry.crystal, entry.beam);
        });
        const hits = raycaster.intersectObjects(pickTargets, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          beaconMeshesRef.current.forEach((entry) => {
            if (entry.crystal === hitObj || entry.beam === hitObj) {
              onSelectRef.current(entry.signal);
            }
          });
        }
      }
    }

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let raf = 0;

    const renderLoop = () => {
      raf = requestAnimationFrame(renderLoop);
      const t = clock.getElapsedTime();

      const camRadius = 9.2;
      const totalAzimuth = azimuth + (headingRef.current * Math.PI) / 180;
      camera.position.x = Math.sin(totalAzimuth) * Math.cos(elevation) * camRadius;
      camera.position.z = Math.cos(totalAzimuth) * Math.cos(elevation) * camRadius;
      camera.position.y = Math.sin(elevation) * camRadius;
      camera.lookAt(0, 0.25, 0);

      if (!reducedMotion) {
        if (scanningRef.current) {
          sweepMesh.rotation.y = -t * 1.1;
          sweepMat.opacity = 0.16;
        } else {
          sweepMat.opacity = 0.04;
        }

        // Subtle acoustic terrain ripple
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          const dist = Math.hypot(x, z);
          posAttr.setY(i, Math.sin(dist * 1.3 - t * 2.1) * 0.06);
        }
        posAttr.needsUpdate = true;
      }

      // Animate signal beacons
      beaconMeshesRef.current.forEach((entry, id) => {
        const isSelected = id === selectedIdRef.current;
        const scaleBase = isSelected ? 1.35 : 1.0;
        if (!reducedMotion) {
          entry.crystal.rotation.y = t * 1.6;
          entry.crystal.position.y = 0.95 + Math.sin(t * 2.4 + entry.group.position.x) * 0.14;
          const pulse = (t * (entry.signal.withinDiscoveryRange ? 1.8 : 0.9)) % 1;
          entry.ring.scale.setScalar(0.6 + pulse * 1.1);
          (entry.ring.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * 0.75;
        }
        entry.crystal.scale.setScalar(scaleBase);
      });

      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      beaconMeshesRef.current.forEach((entry) => {
        entry.crystal.geometry.dispose();
        (entry.crystal.material as THREE.Material).dispose();
        entry.ring.geometry.dispose();
        (entry.ring.material as THREE.Material).dispose();
        entry.beam.geometry.dispose();
        (entry.beam.material as THREE.Material).dispose();
      });
      beaconMeshesRef.current.clear();

      staticGeos.forEach((g) => g.dispose());
      staticMats.forEach((m) => m.dispose());
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Synchronize 3D signal crystal beacons whenever signals array changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove stale beacons
    const nextIds = new Set(signals.map((s) => s.id));
    beaconMeshesRef.current.forEach((entry, id) => {
      if (!nextIds.has(id)) {
        scene.remove(entry.group);
        entry.crystal.geometry.dispose();
        (entry.crystal.material as THREE.Material).dispose();
        entry.ring.geometry.dispose();
        (entry.ring.material as THREE.Material).dispose();
        entry.beam.geometry.dispose();
        (entry.beam.material as THREE.Material).dispose();
        beaconMeshesRef.current.delete(id);
      }
    });

    // Add or reposition beacons by coarse sector + signalStrength
    signals.forEach((sig, idx) => {
      const angleRad = (sig.coarseSector.angleDeg * Math.PI) / 180;
      const distUnits =
        sig.state === "discovery_range"
          ? 0.72 + (idx % 3) * 0.16
          : Math.max(1.45, Math.min(5.3, 5.4 - sig.signalStrength * 4.0));
      const x = Math.sin(angleRad) * distUnits;
      const z = -Math.cos(angleRad) * distUnits;
      const hex = getStateColorHex(sig.state);

      let entry = beaconMeshesRef.current.get(sig.id);
      if (!entry) {
        const group = new THREE.Group();
        const crystalGeo = new THREE.OctahedronGeometry(0.26, 0);
        const crystalMat = new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.6,
        });
        const crystal = new THREE.Mesh(crystalGeo, crystalMat);
        crystal.position.y = 0.95;

        const beamGeo = new THREE.CylinderGeometry(0.03, 0.08, 0.9, 8);
        const beamMat = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.45,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.y = 0.45;

        const ringGeo = new THREE.RingGeometry(0.28, 0.36, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: hex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.06;

        group.add(crystal, beam, ring);
        scene.add(group);
        entry = { group, crystal, ring, beam, signal: sig };
        beaconMeshesRef.current.set(sig.id, entry);
      } else {
        entry.signal = sig;
        (entry.crystal.material as THREE.MeshStandardMaterial).color.setHex(hex);
        (entry.crystal.material as THREE.MeshStandardMaterial).emissive.setHex(hex);
        (entry.beam.material as THREE.MeshBasicMaterial).color.setHex(hex);
        (entry.ring.material as THREE.MeshBasicMaterial).color.setHex(hex);
      }

      entry.group.position.set(x, 0, z);
    });
  }, [signals]);

  if (!webglReady) {
    return <GhostRadarCanvas {...props} />;
  }

  return (
    <div className="relative mx-auto w-full h-[360px] sm:h-[440px] rounded-xl border border-[#2D322E] bg-[#0A0B0A] overflow-hidden shadow-2xl">
      <div
        ref={containerRef}
        role="img"
        aria-label="3D Invisible Ghost Street Holographic Radar"
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Minimal Tactical HUD Corner Chips */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded border border-[#2D322E] bg-[#0A0B0A]/80 px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[#EDEAE0]">
        <span
          className={`h-2 w-2 rounded-full ${
            demoMode ? "bg-[#E5A93B]" : scanning ? "bg-[#7FA650]" : "bg-[#8E9289]"
          }`}
        />
        <span>{statusLabel || (demoMode ? "3D DEMO FIELD" : "3D LIVE SCAN")}</span>
      </div>

      <div className="pointer-events-none absolute top-3 right-3 rounded border border-[#262A27] bg-[#0A0B0A]/80 px-2.5 py-1 text-[10px] font-mono-tech text-[#8E9289]">
        DRAG TO ORBIT · TAP CRYSTAL
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2 text-[10px] font-mono-tech">
        <span className="rounded bg-[#0A0B0A]/85 px-2 py-0.5 text-[#9CC76A] border border-[#7FA650]/40">
          ● ≤25m Lock
        </span>
        <span className="rounded bg-[#0A0B0A]/85 px-2 py-0.5 text-[#F08C67] border border-[#C85A32]/40">
          ● Close
        </span>
        <span className="rounded bg-[#0A0B0A]/85 px-2 py-0.5 text-[#E5A93B] border border-[#E5A93B]/40">
          ● Approaching
        </span>
      </div>
    </div>
  );
}
