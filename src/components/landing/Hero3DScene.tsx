import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const GlbProp: React.FC<{
  url: string;
  position: [number, number, number];
  rotationY?: number;
  targetSize: number;
  delay: number;
}> = ({ url, position, rotationY = 0, targetSize, delay }) => {
  const ref = useRef<THREE.Group>(null);
  const { scene } = useGLTF(url);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = targetSize / maxDim;
    clone.scale.setScalar(s);
    clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [scene, targetSize]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = Math.max(0, clock.getElapsedTime() - delay);
    const progress = Math.min(1, t / 0.85);
    const eased = 1 - Math.pow(1 - progress, 3);
    ref.current.scale.setScalar(Math.max(0.001, eased));
    ref.current.position.y = position[1] + (1 - eased) * 0.45;
  });

  return (
    <group
      ref={ref}
      position={position}
      rotation={[0, rotationY, 0]}
    >
      <primitive object={normalized} />
    </group>
  );
};

/** 牆體平緩向上生長的明亮建築空間模型 */
const ArchitecturalShowcase: React.FC = () => {
  const roomRef = useRef<THREE.Group>(null);
  const wallARef = useRef<THREE.Mesh>(null);
  const wallBRef = useRef<THREE.Mesh>(null);
  const wallCRef = useRef<THREE.Mesh>(null);
  const wallDRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (roomRef.current) {
      // 柔和的建築工作室呼吸式微幅擺動
      roomRef.current.rotation.y = Math.sin(t * 0.22) * 0.14 + 0.55;
    }
    const growWall = (mesh: THREE.Mesh | null, delay: number, targetH: number) => {
      if (!mesh) return;
      const p = Math.min(1, Math.max(0, (t - delay) / 1.1));
      const eased = 1 - Math.pow(1 - p, 3);
      const h = Math.max(0.02, eased * targetH);
      mesh.scale.y = eased;
      mesh.position.y = h / 2;
    };
    growWall(wallARef.current, 0.1, 2.35);
    growWall(wallBRef.current, 0.28, 2.35);
    growWall(wallCRef.current, 0.44, 2.35);
    growWall(wallDRef.current, 0.58, 2.35);
    void delta;
  });

  return (
    <group ref={roomRef} position={[0, -0.85, 0]}>
      {/* 溫潤淺橡木地板基座 */}
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[6.4, 0.16, 4.8]} />
        <meshStandardMaterial color="#e5c8a3" roughness={0.62} metalness={0.02} />
      </mesh>
      {/* 基底建築平板 */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <boxGeometry args={[6.9, 0.14, 5.3]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.75} metalness={0.02} />
      </mesh>

      {/* 後主牆（純白乳膠漆） */}
      <mesh ref={wallARef} position={[0, 1.17, -2.3]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 2.35, 0.2]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.85} metalness={0.0} />
      </mesh>

      {/* 左側牆（含大面落地窗開口意象） */}
      <mesh ref={wallBRef} position={[-3.1, 1.17, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 2.35, 4.8]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.86} metalness={0.0} />
      </mesh>

      {/* 室內溫潤原木隔間半牆 */}
      <mesh ref={wallCRef} position={[0.45, 1.17, -0.95]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 2.35, 2.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.82} metalness={0.0} />
      </mesh>

      {/* 右後玻璃採光框 */}
      <mesh ref={wallDRef} position={[3.1, 1.17, -1.25]} castShadow>
        <boxGeometry args={[0.12, 2.35, 2.3]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          roughness={0.08}
          metalness={0.05}
          transparent
          opacity={0.38}
          clearcoat={0.9}
        />
      </mesh>

      {/* 2D 墨線感藍圖邊線 */}
      <lineSegments position={[0, 0.01, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(6.42, 0.01, 4.82)]} />
        <lineBasicMaterial color="#0284c7" transparent opacity={0.4} />
      </lineSegments>

      {/* 輕量 Kenney CC0 家具柔和落位（客廳＋臥室＋植栽） */}
      <Suspense fallback={null}>
        <GlbProp
          url="/models/furniture/kenney/loungeDesignSofaCorner.glb"
          position={[-1.45, 0, -0.85]}
          rotationY={Math.PI / 2}
          targetSize={2.1}
          delay={0.75}
        />
        <GlbProp
          url="/models/furniture/kenney/tableCoffeeGlass.glb"
          position={[-1.15, 0, 0.55]}
          rotationY={0}
          targetSize={1.15}
          delay={0.95}
        />
        <GlbProp
          url="/models/furniture/kenney/lampRoundFloor.glb"
          position={[-2.6, 0, -1.75]}
          targetSize={1.5}
          delay={1.1}
        />
        <GlbProp
          url="/models/furniture/kenney/pottedPlant.glb"
          position={[2.45, 0, 1.55]}
          targetSize={1.1}
          delay={1.2}
        />
        <GlbProp
          url="/models/furniture/kenney/bedSingle.glb"
          position={[1.75, 0, -1.1]}
          rotationY={0}
          targetSize={1.95}
          delay={1.0}
        />
        <GlbProp
          url="/models/furniture/kenney/desk.glb"
          position={[-0.65, 0, -1.75]}
          rotationY={0}
          targetSize={1.2}
          delay={1.15}
        />
        <GlbProp
          url="/models/furniture/kenney/tableRound.glb"
          position={[1.45, 0, 1.1]}
          targetSize={1.05}
          delay={1.3}
        />
      </Suspense>
    </group>
  );
};

/**
 * 明亮現代建築工作室風格的 3D Three.js 品牌展示動畫
 */
export const Hero3DScene: React.FC = () => {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-sky-50 via-white to-amber-50/60 shadow-xl">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [6.2, 5.2, 7.6], fov: 36, near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.78} color="#f8fafc" />
        <hemisphereLight args={['#e0f2fe', '#f1e4d3', 0.65]} />
        <directionalLight
          position={[7, 10, 6]}
          intensity={1.35}
          color="#fff7ed"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-6, 5, -4]} intensity={0.35} color="#bae6fd" />

        <Environment preset="apartment" />
        <ArchitecturalShowcase />
        <ContactShadows
          position={[0, -0.95, 0]}
          opacity={0.32}
          scale={14}
          blur={2.4}
          far={4.5}
          color="#334155"
        />

        <OrbitControls
          enablePan={false}
          enableZoom={false}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>
    </div>
  );
};
