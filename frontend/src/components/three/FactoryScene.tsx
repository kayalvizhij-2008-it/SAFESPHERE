import React, { useRef, useMemo, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Environment, Text, ContactShadows, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";

// Realistic assets. All models are CC0 1.0 (public domain) from mint.gg.
// Concrete PBR maps are CC0 from Poly Haven. See public/models/CREDITS.md.
const MODEL_BASE = "/models";
const TEX_BASE = "/textures";

function Zone({ id, position, size, status, onClick, selected }: any) {
  const color = status === "critical" ? "#E84C3D" : status === "warning" ? "#FFB547" : status === "inspection" ? "#D9B36C" : "#3a3f47";
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (ref.current && status === "critical") {
      (ref.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(Date.now() * 0.004) * 0.25;
    }
  });
  return (
    <group position={position}>
      <mesh ref={ref} onClick={(e) => { e.stopPropagation(); onClick?.(id); }} receiveShadow>
        <boxGeometry args={[size[0], 0.05, size[1]]} />
        <meshStandardMaterial color="#1f2228" metalness={0.1} roughness={0.85} emissive={color} emissiveIntensity={status === "normal" ? 0.08 : 0.3} transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 0.035, 0]}>
        <boxGeometry args={[size[0]+0.05, 0.02, size[1]+0.05]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} transparent opacity={0.35} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[size[0]+0.3, 0.03, size[1]+0.3]} />
          <meshStandardMaterial color="#FFB547" emissive="#FFB547" emissiveIntensity={1} transparent opacity={0.7} />
        </mesh>
      )}
      <Text position={[0, 0.1, -size[1]/2 + 0.35]} fontSize={0.3} color="#D9B36C" anchorX="center">{id}</Text>
    </group>
  );
}

function GLBModel({ path, position, scale = 1, rotation, alert = false }: any) {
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
  return <primitive object={clone} position={position} scale={scale} rotation={rotation} />;
}

// Preload the models once the scene chunk loads.
useGLTF.preload(`${MODEL_BASE}/modern-factory-building.glb`);
useGLTF.preload(`${MODEL_BASE}/forklift.glb`);
useGLTF.preload(`${MODEL_BASE}/blue-steel-barrel.glb`);
useGLTF.preload(`${MODEL_BASE}/red-hazard-oil-drum.glb`);
useGLTF.preload(`${MODEL_BASE}/wooden-pallet.glb`);
useGLTF.preload(`${MODEL_BASE}/factory-worker.glb`);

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

// Heights come from the GLB bounding boxes (assets are centered on Y).
const GROUND = {
  building: 0.46 * 9,
  forklift: 0.71 * 1.3,
  pallet: 0.16 * 1.2,
  worker: 0.94,
};

export default function FactoryScene({ zones = [], onSelect, selected, showWorkers = true, showMachines = true, autoRotate = false, cameraPos = [15, 10, 16] }: any) {
  const zoneDefs = useMemo(() => ([
    { id: "Z-01", pos: [-4, 0, -4], size: [5, 5], status: zones.find((z:any)=>z.id==="Z-01")?.status || "normal" },
    { id: "Z-02", pos: [4, 0, -4], size: [5, 5], status: zones.find((z:any)=>z.id==="Z-02")?.status || "warning" },
    { id: "Z-03", pos: [-4, 0, 4], size: [5, 5], status: zones.find((z:any)=>z.id==="Z-03")?.status || "critical" },
    { id: "Z-04", pos: [4, 0, 4], size: [5, 5], status: zones.find((z:any)=>z.id==="Z-04")?.status || "warning" },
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

      <Suspense fallback={null}>
        <ConcreteFloor />
      </Suspense>
      <gridHelper args={[70, 35, "#2a2d33", "#15171a"]} position={[0, -0.02, 0]} />

      {/* Photoreal plant building at the back of the yard (CC0 GLB, 18.7k tris). */}
      <Suspense fallback={null}>
        <GLBModel path={`${MODEL_BASE}/modern-factory-building.glb`} position={[0, GROUND.building, -15]} scale={9} />
      </Suspense>

      {/* Realistic equipment and workers (CC0 GLBs). */}
      {showMachines && (
        <Suspense fallback={null}>
          <GLBModel path={`${MODEL_BASE}/forklift.glb`} position={[0, GROUND.forklift, 0.4]} scale={1.3} rotation={[0, Math.PI / 5, 0]} />
          <GLBModel path={`${MODEL_BASE}/wooden-pallet.glb`} position={[5.2, GROUND.pallet, 2.0]} scale={1.2} rotation={[0, 0.15, 0]} />
          <GLBModel path={`${MODEL_BASE}/blue-steel-barrel.glb`} position={[-5.6, 0, 2.2]} scale={1.15} />
          <GLBModel path={`${MODEL_BASE}/blue-steel-barrel.glb`} position={[-5.2, 0, 3.0]} scale={1.15} rotation={[0, 1.1, 0]} />
          <GLBModel path={`${MODEL_BASE}/red-hazard-oil-drum.glb`} position={[5.6, 0, 5.2]} scale={1.15} />
        </Suspense>
      )}

      {zoneDefs.map((z) => (
        <Zone key={z.id} id={z.id} position={z.pos} size={z.size} status={z.status} onClick={onSelect} selected={selected === z.id} />
      ))}

      {showWorkers && (
        <Suspense fallback={null}>
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[-2.4, GROUND.worker, -3.0]} rotation={[0, 0.4, 0]} />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[3.2, GROUND.worker, -2.4]} rotation={[0, -0.6, 0]} alert />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[-3.0, GROUND.worker, 3.2]} rotation={[0, 0.9, 0]} />
          <GLBModel path={`${MODEL_BASE}/factory-worker.glb`} position={[1.9, GROUND.worker, 3.4]} rotation={[0, -0.2, 0]} />
        </Suspense>
      )}

      <ContactShadows position={[0, -0.03, 0]} opacity={0.55} scale={45} blur={2} far={12} frames={1} resolution={512} />
      <OrbitControls enableDamping dampingFactor={0.08} minDistance={6} maxDistance={55} target={[0, 1.5, -2]} autoRotate={autoRotate} autoRotateSpeed={0.3} maxPolarAngle={Math.PI / 2.08} />
      <Environment files={`${TEX_BASE}/warehouse_1k.hdr`} />
    </Canvas>
  );
}
