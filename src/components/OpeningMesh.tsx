import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { OpeningItem, Shape2DItem } from '../types/scene';
import { getOpeningWorldPose } from '../utils/openingPlacement';
import {
  createCurvedBandGeometry,
  detectCurvedWallArc,
  pointOnCurvedArc,
  type CurvedWallArc,
} from '../utils/curvedWallMapping';
import {
  findMaterialPreset,
  getScaledTexturePair,
} from '../utils/proceduralMaterials';

interface OpeningMeshProps {
  opening: OpeningItem;
  wall: Shape2DItem;
  isSelected: boolean;
  isTourOpen?: boolean;
  onSelect: (id: string) => void;
}

/**
 * 3D 門窗實體模型（置於 <group name="export-root"> 內）
 * 材質嚴格使用 MeshStandardMaterial 與 MeshPhysicalMaterial
 */
export const OpeningMesh: React.FC<OpeningMeshProps> = ({
  opening,
  wall,
  isSelected,
  isTourOpen = false,
  onSelect,
}) => {
  const openProgressRef = useRef(0);
  const singleLeafRef = useRef<THREE.Group>(null);
  const doubleLeftRef = useRef<THREE.Group>(null);
  const doubleRightRef = useRef<THREE.Group>(null);
  const slidingLeftRef = useRef<THREE.Mesh>(null);
  const slidingRightRef = useRef<THREE.Mesh>(null);
  const foldingRef = useRef<THREE.Group>(null);

  const pose = getOpeningWorldPose(opening, wall);
  const w = opening.widthCm / 100;
  const frameThick = 0.05;

  useFrame((_, delta) => {
    const target = isTourOpen ? 1 : 0;
    openProgressRef.current = THREE.MathUtils.lerp(
      openProgressRef.current,
      target,
      Math.min(1, delta * 6)
    );
    const p = openProgressRef.current;

    if (opening.type === 'single-door' && singleLeafRef.current) {
      const swingSign =
        (opening.swingHinge === 'left' ? 1 : -1) *
        (opening.swingSide === 'inward' ? -1 : 1);
      const baseAngle = swingSign * (Math.PI / 7);
      const openAngle = swingSign * (Math.PI / 2);
      singleLeafRef.current.rotation.y = THREE.MathUtils.lerp(baseAngle, openAngle, p);
    } else if (opening.type === 'double-door') {
      const openAngle = Math.PI * 0.48;
      if (doubleLeftRef.current) {
        doubleLeftRef.current.rotation.y = THREE.MathUtils.lerp(0, openAngle, p);
      }
      if (doubleRightRef.current) {
        doubleRightRef.current.rotation.y = THREE.MathUtils.lerp(0, -openAngle, p);
      }
    } else if (opening.type === 'sliding-door') {
      const leafW = Math.max(0.25, (w - frameThick * 2) * 0.54);
      const innerHalf = (w - frameThick * 2) / 2;
      if (slidingLeftRef.current) {
        slidingLeftRef.current.position.x =
          -innerHalf + leafW / 2 - p * (leafW * 0.72);
      }
      if (slidingRightRef.current) {
        slidingRightRef.current.position.x =
          innerHalf - leafW / 2 + p * (leafW * 0.72);
      }
    } else if (opening.type === 'folding-door' && foldingRef.current) {
      foldingRef.current.scale.x = THREE.MathUtils.lerp(1, 0.22, p);
    }
  });

  if (!pose) return null;

  // 純牆體開孔無實體門窗框
  if (opening.type === 'wall-opening') return null;

  const h = opening.heightCm / 100;
  const sill = opening.sillHeightCm / 100;
  const t = pose.wallThickness + 0.02;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(opening.id);
  };

  const preset = opening.materialId
    ? findMaterialPreset(opening.materialId)
    : null;
  const texPair = useMemo(
    () =>
      opening.materialId
        ? getScaledTexturePair(opening.materialId, opening.uvScale ?? 1)
        : null,
    [opening.materialId, opening.uvScale]
  );

  const frameColor = opening.color || (preset ? '#ffffff' : '#334155');
  const leafColor = opening.color || (preset ? '#ffffff' : '#92400e');
  const matRoughness = opening.roughness ?? preset?.defaultRoughness ?? 0.55;
  const matMetalness = opening.metalness ?? preset?.metalness ?? 0.15;
  const selEmissive = isSelected ? '#312e81' : '#000000';
  const selIntensity = isSelected ? 0.28 : 0;

  const customMatProps = {
    map: texPair?.map ?? null,
    bumpMap: texPair?.bumpMap ?? null,
    bumpScale: preset ? preset.bumpScale : 0,
    roughness: matRoughness,
    metalness: matMetalness,
    emissive: selEmissive,
    emissiveIntensity: selIntensity,
  };

  // 若宿主牆體為圓形／弧形，改用共用弧形貼牆幾何體渲染（完全齊平圓牆不凸出）
  const curvedArc = useMemo(
    () => detectCurvedWallArc(wall, pose.center, w, pose.wallThickness),
    [wall, pose.center.x, pose.center.y, w, pose.wallThickness]
  );

  if (curvedArc) {
    return (
      <CurvedOpeningMesh
        opening={opening}
        arc={curvedArc}
        h={h}
        sill={sill}
        t={t}
        frameThick={frameThick}
        frameColor={frameColor}
        leafColor={leafColor}
        customMatProps={customMatProps}
        isTourOpen={isTourOpen}
        onClick={handleClick}
      />
    );
  }

  return (
    <group
      name={opening.name}
      position={[pose.center.x, sill, pose.center.y]}
      rotation={[0, -pose.angleRad, 0]}
      onClick={handleClick}
    >
      {/* 外框：左右兩側 + 頂部 */}
      <mesh position={[-w / 2 + frameThick / 2, h / 2, 0]} castShadow receiveShadow name="左框">
        <boxGeometry args={[frameThick, h, t]} />
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>
      <mesh position={[w / 2 - frameThick / 2, h / 2, 0]} castShadow receiveShadow name="右框">
        <boxGeometry args={[frameThick, h, t]} />
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>
      <mesh position={[0, h - frameThick / 2, 0]} castShadow receiveShadow name="上框">
        <boxGeometry args={[w - frameThick * 2, frameThick, t]} />
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>

      {/* 窗戶加裝下窗台框 */}
      {(opening.type === 'standard-window' ||
        opening.type === 'floor-window' ||
        opening.type === 'bay-window' ||
        opening.type === 'fixed-window') && (
        <mesh position={[0, frameThick / 2, 0]} castShadow receiveShadow name="下框">
          <boxGeometry args={[w - frameThick * 2, frameThick, t]} />
          <meshStandardMaterial color={frameColor} {...customMatProps} />
        </mesh>
      )}

      {/* 單開門門扇（依開啟方向微開 25 度方便辨識） */}
      {opening.type === 'single-door' && (() => {
        const leafW = Math.max(0.2, w - frameThick * 2);
        const leafH = Math.max(0.2, h - frameThick);
        const hingeX = opening.swingHinge === 'left' ? -leafW / 2 : leafW / 2;
        const swingSign =
          (opening.swingHinge === 'left' ? 1 : -1) *
          (opening.swingSide === 'inward' ? -1 : 1);
        const swingAngle = swingSign * (Math.PI / 7);

        return (
          <group ref={singleLeafRef} position={[hingeX, leafH / 2, 0]} rotation={[0, swingAngle, 0]} name="門扇軸心">
            <mesh
              position={[opening.swingHinge === 'left' ? leafW / 2 : -leafW / 2, 0, 0]}
              castShadow
              receiveShadow
              name="門扇"
            >
              <boxGeometry args={[leafW, leafH, 0.045]} />
              <meshStandardMaterial color={leafColor} {...customMatProps} />
            </mesh>
            {/* 金屬門把 */}
            <mesh
              position={[
                opening.swingHinge === 'left' ? leafW - 0.1 : -leafW + 0.1,
                0,
                0.035,
              ]}
              castShadow
              name="門把"
            >
              <sphereGeometry args={[0.025, 12, 12]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        );
      })()}

      {/* 雙開門（雙扇木門微縫 + 門把，導覽時可自動推開） */}
      {opening.type === 'double-door' && (() => {
        const leafW = Math.max(0.2, (w - frameThick * 2) / 2);
        const leafH = Math.max(0.2, h - frameThick);
        const innerW = Math.max(0.4, w - frameThick * 2);
        return (
          <group name="雙開門扇">
            <group ref={doubleLeftRef} position={[-innerW / 2, leafH / 2, 0]}>
              <mesh position={[leafW / 2, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
                <meshStandardMaterial color={leafColor} {...customMatProps} />
              </mesh>
              <mesh position={[leafW - 0.08, -0.04, 0.035]} castShadow>
                <sphereGeometry args={[0.022, 10, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
              </mesh>
            </group>
            <group ref={doubleRightRef} position={[innerW / 2, leafH / 2, 0]}>
              <mesh position={[-leafW / 2, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
                <meshStandardMaterial color={leafColor} {...customMatProps} />
              </mesh>
              <mesh position={[-leafW + 0.08, -0.04, 0.035]} castShadow>
                <sphereGeometry args={[0.022, 10, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
              </mesh>
            </group>
          </group>
        );
      })()}

      {/* 推拉門（雙軌鋁框玻璃門扇） */}
      {opening.type === 'sliding-door' && (() => {
        const leafW = Math.max(0.25, (w - frameThick * 2) * 0.54);
        const leafH = Math.max(0.2, h - frameThick);
        return (
          <group name="推拉門扇">
            {/* 後軌左門扇 */}
            <mesh ref={slidingLeftRef} position={[-(w - frameThick * 2) / 2 + leafW / 2, leafH / 2, -0.025]} castShadow>
              <boxGeometry args={[leafW, leafH, 0.026]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.08}
                metalness={0.05}
                transparent
                opacity={0.36}
                clearcoat={0.8}
              />
            </mesh>
            {/* 前軌右門扇 */}
            <mesh ref={slidingRightRef} position={[(w - frameThick * 2) / 2 - leafW / 2, leafH / 2, 0.025]} castShadow>
              <boxGeometry args={[leafW, leafH, 0.026]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.08}
                metalness={0.05}
                transparent
                opacity={0.36}
                clearcoat={0.8}
              />
            </mesh>
            {/* 軌道與門框中梃 */}
            <mesh position={[0, frameThick / 2, 0]}>
              <boxGeometry args={[w - frameThick * 2, 0.02, t * 0.7]} />
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.35} />
            </mesh>
            <mesh position={[0, leafH / 2, 0.025]} castShadow>
              <boxGeometry args={[0.035, leafH, 0.032]} />
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
            </mesh>
          </group>
        );
      })()}

      {/* 摺疊門（4 扇手風琴式鋁框玻璃折門） */}
      {opening.type === 'folding-door' && (() => {
        const innerW = Math.max(0.6, w - frameThick * 2);
        const leafH = Math.max(0.2, h - frameThick);
        const panels = 4;
        const panelW = innerW / panels;
        const foldAngle = Math.PI / 11;
        return (
          <group ref={foldingRef} name="摺疊門扇">
            {Array.from({ length: panels }, (_, i) => {
              const cx = -innerW / 2 + panelW * (i + 0.5);
              const sign = i % 2 === 0 ? 1 : -1;
              return (
                <group
                  key={i}
                  position={[cx, leafH / 2, sign * 0.035]}
                  rotation={[0, sign * foldAngle, 0]}
                >
                  <mesh castShadow>
                    <boxGeometry args={[panelW - 0.015, leafH, 0.032]} />
                    <meshPhysicalMaterial
                      color="#bae6fd"
                      roughness={0.07}
                      metalness={0.08}
                      transparent
                      opacity={0.38}
                      clearcoat={0.85}
                    />
                  </mesh>
                  <mesh position={[-panelW / 2 + 0.02, 0, 0]} castShadow>
                    <boxGeometry args={[0.035, leafH, 0.038]} />
                    <meshStandardMaterial color={frameColor} roughness={0.45} metalness={0.4} />
                  </mesh>
                  <mesh position={[panelW / 2 - 0.02, 0, 0]} castShadow>
                    <boxGeometry args={[0.035, leafH, 0.038]} />
                    <meshStandardMaterial color={frameColor} roughness={0.45} metalness={0.4} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })()}

      {/* 凸窗 / 飄窗（外凸坐檯 + 三面景觀玻璃） */}
      {opening.type === 'bay-window' && (() => {
        const bayDepth = 0.42;
        const innerW = Math.max(0.6, w - frameThick * 2);
        return (
          <group name="凸窗飄窗">
            {/* 底部坐檯板 */}
            <mesh position={[0, 0.025, -t / 2 - bayDepth / 2]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.055, bayDepth + t * 0.6]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.55} metalness={0.05} />
            </mesh>
            {/* 頂部挑檐 */}
            <mesh position={[0, h - 0.025, -t / 2 - bayDepth / 2]} castShadow>
              <boxGeometry args={[w, 0.05, bayDepth + t * 0.6]} />
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
            </mesh>
            {/* 前面大面玻璃 */}
            <mesh position={[0, h / 2, -t / 2 - bayDepth + 0.02]}>
              <boxGeometry args={[innerW, h - 0.1, 0.016]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.05}
                metalness={0.06}
                transparent
                opacity={0.3}
                clearcoat={0.92}
              />
            </mesh>
            {/* 左右側玻璃 */}
            <mesh position={[-w / 2 + 0.02, h / 2, -t / 2 - bayDepth / 2]}>
              <boxGeometry args={[0.016, h - 0.1, bayDepth]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.05}
                metalness={0.06}
                transparent
                opacity={0.3}
                clearcoat={0.92}
              />
            </mesh>
            <mesh position={[w / 2 - 0.02, h / 2, -t / 2 - bayDepth / 2]}>
              <boxGeometry args={[0.016, h - 0.1, bayDepth]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.05}
                metalness={0.06}
                transparent
                opacity={0.3}
                clearcoat={0.92}
              />
            </mesh>
          </group>
        );
      })()}

      {/* 固定景觀窗（無中梃極簡大片清透玻璃） */}
      {opening.type === 'fixed-window' && (
        <group name="固定景觀窗">
          <mesh position={[0, h / 2, 0]} name="景觀玻璃">
            <boxGeometry args={[w - frameThick * 2, h - frameThick * 2, 0.014]} />
            <meshPhysicalMaterial
              color="#e0f2fe"
              roughness={0.04}
              metalness={0.04}
              transparent
              opacity={0.28}
              clearcoat={0.95}
            />
          </mesh>
        </group>
      )}

      {/* 標準窗戶 / 落地窗（中央窗櫺 + 半透明玻璃） */}
      {(opening.type === 'standard-window' || opening.type === 'floor-window') && (
        <group name="窗扇">
          <mesh position={[0, h / 2, 0]} castShadow name="窗櫺">
            <boxGeometry args={[0.035, h - frameThick * 2, 0.04]} />
            <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh position={[0, h / 2, 0]} name="玻璃">
            <boxGeometry args={[w - frameThick * 2, h - frameThick * 2, 0.014]} />
            <meshPhysicalMaterial
              color="#bae6fd"
              roughness={0.06}
              metalness={0.05}
              transparent
              opacity={0.32}
              clearcoat={0.9}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

interface CurvedOpeningMeshProps {
  opening: OpeningItem;
  arc: CurvedWallArc;
  h: number;
  sill: number;
  t: number;
  frameThick: number;
  frameColor: string;
  leafColor: string;
  customMatProps: {
    map: THREE.Texture | null;
    bumpMap: THREE.Texture | null;
    bumpScale: number;
    roughness: number;
    metalness: number;
    emissive: string;
    emissiveIntensity: number;
  };
  isTourOpen: boolean;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}

/**
 * 圓形／弧形牆面專用的 3D 門窗實體元件
 * 使用共用的 createCurvedBandGeometry 讓門框、窗框、玻璃、軌道與飄窗完全貼合圓牆弧度不凸出。
 */
const CurvedOpeningMesh: React.FC<CurvedOpeningMeshProps> = ({
  opening,
  arc,
  h,
  sill,
  t,
  frameThick,
  frameColor,
  leafColor,
  customMatProps,
  isTourOpen,
  onClick,
}) => {
  const openProgressRef = useRef(0);
  const slideLeftGroupRef = useRef<THREE.Group>(null);
  const slideRightGroupRef = useRef<THREE.Group>(null);
  const singleLeafRef = useRef<THREE.Group>(null);
  const doubleLeftRef = useRef<THREE.Group>(null);
  const doubleRightRef = useRef<THREE.Group>(null);

  const frameAngle = Math.min(arc.spanAngle * 0.2, frameThick / arc.radius);
  const innerStart = arc.startAngle + frameAngle;
  const innerEnd = arc.endAngle - frameAngle;
  const innerSpan = Math.max(0.01, innerEnd - innerStart);
  const innerWidthM = innerSpan * arc.radius;
  const hasBottomSill =
    opening.type === 'standard-window' ||
    opening.type === 'floor-window' ||
    opening.type === 'bay-window' ||
    opening.type === 'fixed-window';

  const geos = useMemo(() => {
    const list: THREE.BufferGeometry[] = [];
    const keep = (g: THREE.BufferGeometry) => {
      list.push(g);
      return g;
    };

    const leftJamb = keep(
      createCurvedBandGeometry(arc, arc.startAngle, innerStart, 0, t, sill, sill + h, 3)
    );
    const rightJamb = keep(
      createCurvedBandGeometry(arc, innerEnd, arc.endAngle, 0, t, sill, sill + h, 3)
    );
    const topLintel = keep(
      createCurvedBandGeometry(
        arc,
        innerStart,
        innerEnd,
        0,
        t,
        sill + h - frameThick,
        sill + h,
        arc.segments
      )
    );
    const bottomSill = hasBottomSill
      ? keep(
          createCurvedBandGeometry(
            arc,
            innerStart,
            innerEnd,
            0,
            t,
            sill,
            sill + frameThick,
            arc.segments
          )
        )
      : null;

    // 推拉門（雙軌弧形玻璃 + 底部弧形軌道）
    let slideTrack: THREE.BufferGeometry | null = null;
    let slideLeftGlass: THREE.BufferGeometry | null = null;
    let slideRightGlass: THREE.BufferGeometry | null = null;
    let slideCenterStile: THREE.BufferGeometry | null = null;
    if (opening.type === 'sliding-door') {
      const leafSpan = innerSpan * 0.54;
      const leafH = Math.max(0.2, h - frameThick);
      slideTrack = keep(
        createCurvedBandGeometry(
          arc,
          innerStart,
          innerEnd,
          0,
          t * 0.7,
          sill,
          sill + 0.024,
          arc.segments
        )
      );
      slideLeftGlass = keep(
        createCurvedBandGeometry(
          arc,
          innerStart,
          innerStart + leafSpan,
          -0.025,
          0.026,
          sill + 0.02,
          sill + leafH,
          Math.max(8, Math.ceil(arc.segments * 0.6))
        )
      );
      slideRightGlass = keep(
        createCurvedBandGeometry(
          arc,
          innerEnd - leafSpan,
          innerEnd,
          0.025,
          0.026,
          sill + 0.02,
          sill + leafH,
          Math.max(8, Math.ceil(arc.segments * 0.6))
        )
      );
      const midA = (innerStart + innerEnd) / 2;
      const stileHalf = Math.min(innerSpan * 0.1, 0.018 / arc.radius);
      slideCenterStile = keep(
        createCurvedBandGeometry(
          arc,
          midA - stileHalf,
          midA + stileHalf,
          0.025,
          0.032,
          sill + 0.02,
          sill + leafH,
          2
        )
      );
    }

    // 標準窗／落地窗／固定景觀窗
    let windowGlass: THREE.BufferGeometry | null = null;
    let windowMullion: THREE.BufferGeometry | null = null;
    if (
      opening.type === 'standard-window' ||
      opening.type === 'floor-window' ||
      opening.type === 'fixed-window'
    ) {
      windowGlass = keep(
        createCurvedBandGeometry(
          arc,
          innerStart,
          innerEnd,
          0,
          0.016,
          sill + frameThick,
          sill + h - frameThick,
          arc.segments
        )
      );
      if (opening.type !== 'fixed-window') {
        const midA = (innerStart + innerEnd) / 2;
        const mHalf = Math.min(innerSpan * 0.1, 0.018 / arc.radius);
        windowMullion = keep(
          createCurvedBandGeometry(
            arc,
            midA - mHalf,
            midA + mHalf,
            0,
            0.04,
            sill + frameThick,
            sill + h - frameThick,
            2
          )
        );
      }
    }

    // 摺疊門（4 片沿弧線排列的玻璃扇 + 邊框梃）
    const foldPanels: Array<{ glass: THREE.BufferGeometry; stile: THREE.BufferGeometry }> = [];
    if (opening.type === 'folding-door') {
      const panels = 4;
      const pSpan = innerSpan / panels;
      const leafH = Math.max(0.2, h - frameThick);
      for (let i = 0; i < panels; i++) {
        const a0 = innerStart + pSpan * i;
        const a1 = innerStart + pSpan * (i + 1);
        const sign = i % 2 === 0 ? 1 : -1;
        const rOff = sign * 0.028;
        foldPanels.push({
          glass: keep(
            createCurvedBandGeometry(
              arc,
              a0 + 0.004,
              a1 - 0.004,
              rOff,
              0.028,
              sill,
              sill + leafH,
              Math.max(4, Math.ceil(arc.segments / panels))
            )
          ),
          stile: keep(
            createCurvedBandGeometry(
              arc,
              a0,
              Math.min(a1, a0 + 0.035 / arc.radius),
              rOff,
              0.038,
              sill,
              sill + leafH,
              2
            )
          ),
        });
      }
    }

    // 凸窗／飄窗（向外凸出弧形坐檯、挑檐、大面弧形玻璃與兩側放射玻璃）
    let baySill: THREE.BufferGeometry | null = null;
    let bayRoof: THREE.BufferGeometry | null = null;
    let bayGlass: THREE.BufferGeometry | null = null;
    let bayLeftGlass: THREE.BufferGeometry | null = null;
    let bayRightGlass: THREE.BufferGeometry | null = null;
    if (opening.type === 'bay-window') {
      const bayDepth = 0.42;
      baySill = keep(
        createCurvedBandGeometry(
          arc,
          arc.startAngle,
          arc.endAngle,
          t / 2 + bayDepth / 2,
          bayDepth + t * 0.6,
          sill,
          sill + 0.055,
          arc.segments
        )
      );
      bayRoof = keep(
        createCurvedBandGeometry(
          arc,
          arc.startAngle,
          arc.endAngle,
          t / 2 + bayDepth / 2,
          bayDepth + t * 0.6,
          sill + h - 0.05,
          sill + h,
          arc.segments
        )
      );
      bayGlass = keep(
        createCurvedBandGeometry(
          arc,
          innerStart,
          innerEnd,
          t / 2 + bayDepth - 0.02,
          0.016,
          sill + 0.055,
          sill + h - 0.05,
          arc.segments
        )
      );
      const sideAngle = Math.min(innerSpan * 0.1, 0.016 / arc.radius);
      bayLeftGlass = keep(
        createCurvedBandGeometry(
          arc,
          arc.startAngle,
          arc.startAngle + sideAngle,
          t / 2 + bayDepth / 2,
          bayDepth,
          sill + 0.055,
          sill + h - 0.05,
          2
        )
      );
      bayRightGlass = keep(
        createCurvedBandGeometry(
          arc,
          arc.endAngle - sideAngle,
          arc.endAngle,
          t / 2 + bayDepth / 2,
          bayDepth,
          sill + 0.055,
          sill + h - 0.05,
          2
        )
      );
    }

    return {
      list,
      leftJamb,
      rightJamb,
      topLintel,
      bottomSill,
      slideTrack,
      slideLeftGlass,
      slideRightGlass,
      slideCenterStile,
      windowGlass,
      windowMullion,
      foldPanels,
      baySill,
      bayRoof,
      bayGlass,
      bayLeftGlass,
      bayRightGlass,
    };
  }, [
    arc.cx,
    arc.cz,
    arc.radius,
    arc.startAngle,
    arc.endAngle,
    arc.segments,
    h,
    sill,
    t,
    frameThick,
    frameAngle,
    innerStart,
    innerEnd,
    innerSpan,
    hasBottomSill,
    opening.type,
  ]);

  React.useEffect(() => {
    return () => {
      geos.list.forEach((g) => g.dispose());
    };
  }, [geos]);

  // 導覽自動開門動畫：推拉門沿圓心旋轉滑開，平開門繞門軸轉開
  useFrame((_, delta) => {
    const target = isTourOpen ? 1 : 0;
    openProgressRef.current = THREE.MathUtils.lerp(
      openProgressRef.current,
      target,
      Math.min(1, delta * 6)
    );
    const p = openProgressRef.current;

    if (opening.type === 'sliding-door') {
      const slideAngle = innerSpan * 0.38 * p;
      if (slideLeftGroupRef.current) {
        slideLeftGroupRef.current.rotation.y = slideAngle;
      }
      if (slideRightGroupRef.current) {
        slideRightGroupRef.current.rotation.y = -slideAngle;
      }
    } else if (opening.type === 'single-door' && singleLeafRef.current) {
      const swingSign =
        (opening.swingHinge === 'left' ? 1 : -1) *
        (opening.swingSide === 'inward' ? -1 : 1);
      const baseAngle = swingSign * (Math.PI / 7);
      const openAngle = swingSign * (Math.PI / 2);
      const tangentRot = -(arc.centerAngle + Math.PI / 2);
      singleLeafRef.current.rotation.y =
        tangentRot + THREE.MathUtils.lerp(baseAngle, openAngle, p);
    } else if (opening.type === 'double-door') {
      const openAngle = Math.PI * 0.48;
      const tangentRot = -(arc.centerAngle + Math.PI / 2);
      if (doubleLeftRef.current) {
        doubleLeftRef.current.rotation.y =
          tangentRot + THREE.MathUtils.lerp(0, openAngle, p);
      }
      if (doubleRightRef.current) {
        doubleRightRef.current.rotation.y =
          tangentRot - THREE.MathUtils.lerp(0, openAngle, p);
      }
    }
  });

  const hingeLeftPt = pointOnCurvedArc(arc, innerStart, 0);
  const hingeRightPt = pointOnCurvedArc(arc, innerEnd, 0);
  const tangentRot = -(arc.centerAngle + Math.PI / 2);

  return (
    <group name={opening.name} onClick={onClick}>
      {/* 貼合圓牆的弧形外框 */}
      <mesh geometry={geos.leftJamb} castShadow receiveShadow name="左框">
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>
      <mesh geometry={geos.rightJamb} castShadow receiveShadow name="右框">
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>
      <mesh geometry={geos.topLintel} castShadow receiveShadow name="上框">
        <meshStandardMaterial color={frameColor} {...customMatProps} />
      </mesh>
      {geos.bottomSill && (
        <mesh geometry={geos.bottomSill} castShadow receiveShadow name="下框">
          <meshStandardMaterial color={frameColor} {...customMatProps} />
        </mesh>
      )}

      {/* 弧形推拉門（繞圓心軌道滑動） */}
      {opening.type === 'sliding-door' && geos.slideTrack && geos.slideLeftGlass && geos.slideRightGlass && (
        <group name="推拉門扇">
          <mesh geometry={geos.slideTrack} name="弧形軌道">
            <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.35} />
          </mesh>
          <group position={[arc.cx, 0, arc.cz]}>
            <group ref={slideLeftGroupRef}>
              <mesh
                geometry={geos.slideLeftGlass}
                position={[-arc.cx, 0, -arc.cz]}
                castShadow
              >
                <meshPhysicalMaterial
                  color="#bae6fd"
                  roughness={0.08}
                  metalness={0.05}
                  transparent
                  opacity={0.36}
                  clearcoat={0.8}
                />
              </mesh>
            </group>
            <group ref={slideRightGroupRef}>
              <mesh
                geometry={geos.slideRightGlass}
                position={[-arc.cx, 0, -arc.cz]}
                castShadow
              >
                <meshPhysicalMaterial
                  color="#bae6fd"
                  roughness={0.08}
                  metalness={0.05}
                  transparent
                  opacity={0.36}
                  clearcoat={0.8}
                />
              </mesh>
            </group>
          </group>
          {geos.slideCenterStile && (
            <mesh geometry={geos.slideCenterStile} castShadow name="中梃">
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
            </mesh>
          )}
        </group>
      )}

      {/* 弧形標準窗／落地窗／固定景觀窗 */}
      {geos.windowGlass && (
        <group name="窗扇">
          {geos.windowMullion && (
            <mesh geometry={geos.windowMullion} castShadow name="窗櫺">
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
            </mesh>
          )}
          <mesh geometry={geos.windowGlass} name="弧形玻璃">
            <meshPhysicalMaterial
              color={opening.type === 'fixed-window' ? '#e0f2fe' : '#bae6fd'}
              roughness={0.05}
              metalness={0.05}
              transparent
              opacity={opening.type === 'fixed-window' ? 0.28 : 0.32}
              clearcoat={0.92}
            />
          </mesh>
        </group>
      )}

      {/* 弧形摺疊門 */}
      {opening.type === 'folding-door' && geos.foldPanels.length > 0 && (
        <group name="摺疊門扇">
          {geos.foldPanels.map((p, idx) => (
            <React.Fragment key={idx}>
              <mesh geometry={p.glass} castShadow>
                <meshPhysicalMaterial
                  color="#bae6fd"
                  roughness={0.07}
                  metalness={0.08}
                  transparent
                  opacity={0.38}
                  clearcoat={0.85}
                />
              </mesh>
              <mesh geometry={p.stile} castShadow>
                <meshStandardMaterial color={frameColor} roughness={0.45} metalness={0.4} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      )}

      {/* 弧形凸窗／飄窗 */}
      {opening.type === 'bay-window' && geos.baySill && geos.bayRoof && geos.bayGlass && (
        <group name="凸窗飄窗">
          <mesh geometry={geos.baySill} castShadow receiveShadow>
            <meshStandardMaterial color="#e2e8f0" roughness={0.55} metalness={0.05} />
          </mesh>
          <mesh geometry={geos.bayRoof} castShadow>
            <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh geometry={geos.bayGlass}>
            <meshPhysicalMaterial
              color="#bae6fd"
              roughness={0.05}
              metalness={0.06}
              transparent
              opacity={0.3}
              clearcoat={0.92}
            />
          </mesh>
          {geos.bayLeftGlass && (
            <mesh geometry={geos.bayLeftGlass}>
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.05}
                metalness={0.06}
                transparent
                opacity={0.3}
                clearcoat={0.92}
              />
            </mesh>
          )}
          {geos.bayRightGlass && (
            <mesh geometry={geos.bayRightGlass}>
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.05}
                metalness={0.06}
                transparent
                opacity={0.3}
                clearcoat={0.92}
              />
            </mesh>
          )}
        </group>
      )}

      {/* 單開門門扇（外框已貼合弧度，門扇錨定於弧形門軸） */}
      {opening.type === 'single-door' && (() => {
        const leafW = Math.max(0.2, innerWidthM);
        const leafH = Math.max(0.2, h - frameThick);
        const isLeft = opening.swingHinge === 'left';
        const pt = isLeft ? hingeLeftPt : hingeRightPt;
        return (
          <group
            ref={singleLeafRef}
            position={[pt.x, sill + leafH / 2, pt.y]}
            rotation={[0, tangentRot, 0]}
            name="門扇軸心"
          >
            <mesh
              position={[isLeft ? leafW / 2 : -leafW / 2, 0, 0]}
              castShadow
              receiveShadow
              name="門扇"
            >
              <boxGeometry args={[leafW, leafH, 0.045]} />
              <meshStandardMaterial color={leafColor} {...customMatProps} />
            </mesh>
            <mesh position={[isLeft ? leafW - 0.1 : -leafW + 0.1, 0, 0.035]} castShadow name="門把">
              <sphereGeometry args={[0.025, 12, 12]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        );
      })()}

      {/* 雙開門門扇 */}
      {opening.type === 'double-door' && (() => {
        const leafW = Math.max(0.2, innerWidthM / 2);
        const leafH = Math.max(0.2, h - frameThick);
        return (
          <group name="雙開門扇">
            <group
              ref={doubleLeftRef}
              position={[hingeLeftPt.x, sill + leafH / 2, hingeLeftPt.y]}
              rotation={[0, tangentRot, 0]}
            >
              <mesh position={[leafW / 2, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
                <meshStandardMaterial color={leafColor} {...customMatProps} />
              </mesh>
              <mesh position={[leafW - 0.08, -0.04, 0.035]} castShadow>
                <sphereGeometry args={[0.022, 10, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
              </mesh>
            </group>
            <group
              ref={doubleRightRef}
              position={[hingeRightPt.x, sill + leafH / 2, hingeRightPt.y]}
              rotation={[0, tangentRot, 0]}
            >
              <mesh position={[-leafW / 2, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
                <meshStandardMaterial color={leafColor} {...customMatProps} />
              </mesh>
              <mesh position={[-leafW + 0.08, -0.04, 0.035]} castShadow>
                <sphereGeometry args={[0.022, 10, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
              </mesh>
            </group>
          </group>
        );
      })()}
    </group>
  );
};
