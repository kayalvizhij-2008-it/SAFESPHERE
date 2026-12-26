import React, { useRef, useMemo, Suspense, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Text, ContactShadows, useGLTF, useTexture, Html } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";

const MODEL_BASE = "/models";
const TEX_BASE = "/textures";

// Camera fly-to helper: animates the camera to a target position.
function CameraRig({ target, reduced }: { target: [number, number, number]; reduced: boolean }) {
  const { camera } = useThree();
  const prev = useRef<[number, number, number]>(target);
  useEffect(() => {
    if (reduced) {
      camera.position.set(...target);
      return;
    }
    gsap.to(camera.position, {
      x: target[0], y: target[1], z: target[2],
      duration: 1.1, ease: "power2.inOut",
    });
    prev.current = target;
  }, [target, camera, reduced]);
  return null;
}

function Zone({ id, position, size, status, onClick, selected, zones }: any) {
  const color = status === "critical" ? "#E84C3D" : status === "warning" ? "#FFB547" : status === "inspection" ? "#D9B36C" : "#3a3f47";
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (ref.current && status === "critical") {
      (ref.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(Date.now() * 0.004) * 0.25;
    }
  });
  const z = Array.isArray(zones) ? zones.find((x: any) => x.id === id) : null;
  return (
    <group position={position}>
      <mesh ref={ref} onClick={(e) => { e.stopPropagation(); onClick?.(id); }} receiveShadow>
        <boxGeometry args={[size[0], 0.05, size[1]]} />
        <meshStandardMaterial color="#1f2228" metalness={0.1} roughness={0.85} emissive={color} emissiveIntensity={status === "normal" ? 0.08 : 0.3} transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 0.035, 0]}>
        <boxGeometry args={[size[0] + 0.05, 0.02, size[1] + 0.05]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} transparent opacity={0.35} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[size[0] + 0.3, 0.03, size[1] + 0.3]} />
          <meshStandardMaterial color="#D8B26A" emissive="#D8B26A" emissiveIntensity={1} transparent opacity={0.7} />
        </mesh>
      )}
      <Text position={[0, 0.1, -size[1] / 2 + 0.35]} fontSize={0.3} color="#D8B26A" anchorX="center">{id}</Text>
      {selected && (
        <Html position={[0, 1.6, 0]} center distanceFactor={10} style={{ pointerEvents: "none" }}>
          <div className="glass rounded-control px-3 py-2 text-xs min-w-[160px] border border-gold/40" style={{ background: "rgba(18,20,25,0.85)", backdropFilter: "blur(8px)" }}>
            <div className="font-display font-semibold text-ivory">{id}</div>
            <div className="text-silver">{z?.name || "Zone"}</div>
            <div className="text-silver">Status: {status}</div>
            <div className="text-silver">Risk: {z?.risk_score ?? "—"}</div>
            <div className="text-silver">Workers: {z?.workers ?? "—"}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

function GLBModel({ path, position, scale = 1, rotation, alert = false, exploded = false, explodeOffset = [0, 0, 0] }: any) {
  const gltf = useGLTF(path) as unknown as { scene: THREE.Group };
  const scene = gltf.scene;
  const clone = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o: any) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (alert && o.material) {
          o.material = o.material.clone();
          o.material.emissive = new THREE.Color("#E84C3D");
          o.material.emissiveIntensity = 0.35;
        }
      }
    });
    return c;
  }, [scene, alert]);
  const pos = exploded
    ? [position[0] + explodeOffset[0], position[1] + explodeOffset[1], position[2] + explodeOffset[2]]
    : position;
  return <primitive object={clone} position={pos} scale={scale} rotation={rotation} />;
}

// Heavy 3D assets load on demand via Suspense + useGLTF/useTexture.

function ConcreteFloor() {
  const [map, normalMap, roughnessMap] = useTexture([
    `${TEX_BASE}/concrete_diffuse.jpg`,
    `${TEX_BASE}/concrete_normal.jpg`,
    `${TEX_BASE}/concrete_roughness.jpg`,
  ]);
  useMemo(() => {
    [map, normalMap, roughnessMap].forEach((t: any) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(14, 14);
      t.anisotropy = 4;
    });
    map.colorSpace = THREE.SRGBColorSpace;
  }, [map, normalMap, roughnessMap]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
      <planeGeometry args={[70, 70]} />
      <meshStandardMaterial map={map} normalMap={normalMap} roughnessMap={roughnessMap} normalScale={new THREE.Vector2(0.7, 0.7)} color="#9a9c9e" roughness={1} metalness={0.04} />
    </mesh>
  );
}

const GROUND = {
  building: 0.46 * 9,
  forklift: 0.71 * 1.3,
  pallet: 0.16 * 1.2,
  worker: 0.94,
};

// Risk heat floor: a translucent plane with a radial gradient canvas texture.
function HeatFloor({ risk = 50 }: { risk?: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 128);
    const intensity = Math.min(1, Math.max(0, risk / 100));
    grad.addColorStop(0, `rgba(220,53,69,${0.35 * intensity})`);
    grad.addColorStop(0.5, `rgba(217,107,39,${0.22 * intensity})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, [risk]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.035, 0]}>
      <planeGeometry args={[60, 60]} />
      <meshBasicMaterial map={texture} transparent opacity={0.6} depthWrite={false} />
    </mesh>
  );
}

// Data streams: floating particles drifting upward.
function DataStreams({ count = 120, reduced }: { count?: number; reduced?: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 30;
      arr[i * 3 + 1] = Math.random() * 8;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    return arr;
  }, [count]);
  useFrame((_, delta) => {
    if (reduced || !ref.current) return;
    const pos = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      pos.array[i * 3 + 1] += delta * (0.3 + (i % 5) * 0.1);
      if (pos.array[i * 3 + 1] > 8) pos.array[i * 3 + 1] = 0;
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial size={0.06} color="#D8B26A" transparent opacity={0.55} sizeAttenuation />
    </points>
  );
}

// Ghost trail for incident replay: semi-transparent worker moving along a path.
function GhostTrail({ progress = 0, reduced }: { progress?: number; reduced?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    const t = Math.max(0, Math.min(1, progress));
    ref.current.position.set(-4 + t * 8, 0.94, -3 + t * 6);
    ref.current.rotation.y = t * Math.PI;
  });
  if (reduced) return null;
  return (
    <group ref={ref}>
      <mesh>
        <capsuleGeometry args={[0.35, 1.1, 6, 12]} />
        <meshStandardMaterial color="#E84C3D" transparent opacity={0.35} emissive="#E84C3D" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

export default function FactoryScene({
  zones = [],
  onSelect,
  selected,
  showWorkers = true,
  showMachines = true,
  autoRotate = false,
  cameraPos = [15, 10, 16],
  riskScore = 50,
  showHeat = true,
  showStreams = true,
  showGhosts = false,
  exploded = false,
  replayProgress = 0,
}: any) {
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const zoneDefs = useMemo(() => ([
    { id: "Z-01", pos: [-4, 0, -4], size: [5, 5], status: zones.find((z: any) => z.id === "Z-01")?.status || "normal" },
    { id: "Z-02", pos: [4, 0, -4], size: [5, 5], status: zones.find((z: any) => z.id === "Z-02")?.status || "warning" },
    { id: "Z-03", pos: [-4, 0, 4], size: [5, 5], status: zones.find((z: any) => z.id === "Z-03")?.status || "critical" },
    { id: "Z-04", pos: [4, 0, 4], size: [5, 5], status: zones.find((z: any) => z.id === "Z-04")?.status || "warning" },
  ]), [zones]);

  return (
    <Canvas shadows="percentage" camera={{ position: cameraPos as any, fov: 42 }} dpr={[1, 1.5]} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}>
      <color attach="background" args={["#0a0b0d"]} />
      <fog attach="fog" args={["#0a0b0d", 40, 95]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#FFB547", "#1a1d22", 0.25]} />
      <directionalLight position={[18, 24, 14]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-far={90} shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-26} shadow-bias={-0.0005} />
      <spotLight position={[-12, 16, -6]} intensity={0.7} color="#D9B36C" angle={0.5} penumbra={0.6} />
      <pointLight position={[0, 6, 2]} intensity={0.4} color="#FFB547" distance={25} />

      <CameraRig target={cameraPos as [number, number, number]} reduced={reduced} />

      <Suspense fallback={null}>
        <ConcreteFloor />
      </Suspense>
      <gridHelper args={[70, 35, "#2a2d33", "#15171a"]} position={[0, -0.02, 0]} />

      {showHeat && <HeatFloor risk={riskScore} />}

      <Suspense fallback={null}>
        <GLBModel path={`${MODEL_BASE}/modern-factory-building.glb`} position={[0, GROUND.building, -15]} scale={9} exploded={exploded} explodeOffset={[0, 4, 0]} />
      </Suspense>

      {showMachines && (
        <Suspense fallback={null}>
          <GLBModel path={`${MODEL_BASE}/forklift.glb`} position={[0, GROUND.forklift, 0.4]} scale={1.3} rotation={[0, Math.PI / 5, 0]} exploded={exploded} explodeOffset={[3, 2, 0]} />
          <GLBModel path={`${MODEL_BASE}/wooden-pallet.glb`} position={[5.2, GROUND.pallet, 2.0]} scale={1.2} rotation={[0, 0.15, 0]} exploded={exploded} explodeOffset={[4, 2, 1]} />
          <GLBModel path={`${MODEL_BASE}/blue-steel-barrel.glb`} position={[-5.6, 0, 2.2]} scale={1.15} exploded={exploded} explodeOffset={[-4, 2, 1]} />
          <GLBModel path={`${MODEL_BASE}/blue-steel-barrel.glb`} position={[-5.2, 0, 3.0]} scale={1.15} rotation={[0, 1.1, 0]} exploded={exploded} explodeOffset={[-3, 2, 2]} />
          <GLBModel path={`${MODEL_BASE}/red-hazard-oil-drum.glb`} position={[5.6, 0, 5.2]} scale={1.15} exploded={exploded} explodeOffset={[4, 2, 3]} />
        </Suspense>
      )}

      {zoneDefs.map((z) => (
        <Zone key={z.id} id={z.id} position={z.pos} size={z.size} status={z.status} onClick={onSelect} selected={selected === z.id} zones={zones} />
      ))}

      {showWorkers && (
        <Suspense fallback={null}>
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[-2.4, GROUND.worker, -3.0]} rotation={[0, 0.4, 0]} />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[3.2, GROUND.worker, -2.4]} rotation={[0, -0.6, 0]} alert />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[-3.0, GROUND.worker, 3.2]} rotation={[0, 0.9, 0]} />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[1.9, GROUND.worker, 3.4]} rotation={[0, -0.2, 0]} />
        </Suspense>
      )}

      {showGhosts && <GhostTrail progress={replayProgress} reduced={reduced} />}
      {showStreams && !reduced && <DataStreams reduced={reduced} />}

      <ContactShadows position={[0, -0.03, 0]} opacity={0.55} scale={45} blur={2} far={12} frames={1} resolution={512} />
      <OrbitControls enableDamping dampingFactor={0.08} minDistance={6} maxDistance={55} target={[0, 1.5, -2]} autoRotate={autoRotate && !reduced} autoRotateSpeed={0.3} maxPolarAngle={Math.PI / 2.08} />
      <Environment files={`${TEX_BASE}/warehouse_1k.hdr`} />
    </Canvas>
  );
}