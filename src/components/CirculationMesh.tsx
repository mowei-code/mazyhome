import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  CIRCULATION_MATERIALS,
  type FloorLevel,
  type VerticalItem,
} from '../types/scene';
import {
  computeStairMetrics,
  getFloorClimbInfo,
} from '../utils/circulationGeometry';

export interface ElevatorTourState {
  doorOpen: boolean;
  carOffsetY: number;
}

interface CirculationMeshProps {
  item: VerticalItem;
  floors: FloorLevel[];
  isSelected: boolean;
  wireframe?: boolean;
  elevatorTourState?: ElevatorTourState;
  onSelect: (id: string) => void;
  onRegisterObject?: (key: string, obj: THREE.Object3D | null) => void;
}

/** 計算兩點間的 3D 圓柱扶手桿位置與四元數旋轉 */
function computeRodTransform(a: THREE.Vector3, b: THREE.Vector3) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = dir.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize()
  );
  return { mid, quat, length };
}

/**
 * 程式化 3D 樓梯與電梯元件（置於 <group name="export-root"> 內）
 * 所有材質皆使用 MeshStandardMaterial（玻璃使用 MeshPhysicalMaterial）
 */
export const CirculationMesh: React.FC<CirculationMeshProps> = ({
  item,
  floors,
  isSelected,
  wireframe = false,
  elevatorTourState,
  onSelect,
  onRegisterObject,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const elevatorCarRef = useRef<THREE.Group>(null);
  const elevatorDoorRefs = useRef<Array<{ left: THREE.Mesh | null; right: THREE.Mesh | null }>>([]);
  const elevatorDoorProgressRef = useRef(0);

  useEffect(() => {
    if (!onRegisterObject) return;
    onRegisterObject(`circulation:${item.id}`, groupRef.current);
    return () => onRegisterObject(`circulation:${item.id}`, null);
  }, [item.id, item.type, onRegisterObject]);

  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    g.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = Boolean(wireframe);
            }
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = Boolean(wireframe);
        }
      }
    });
  }, [wireframe, item.type, item.materialId]);
  const climbInfo = useMemo(
    () => getFloorClimbInfo(floors, item.floorId),
    [floors, item.floorId]
  );

  const matSpec = useMemo(
    () =>
      CIRCULATION_MATERIALS.find((m) => m.id === item.materialId) ??
      CIRCULATION_MATERIALS[0],
    [item.materialId]
  );

  const metrics = useMemo(
    () =>
      computeStairMetrics(
        climbInfo.totalRiseM,
        item.widthCm,
        item.treadDepthCm
      ),
    [climbInfo.totalRiseM, item.widthCm, item.treadDepthCm]
  );

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(item.id);
  };

  const rotY = -(item.rotationDeg * Math.PI) / 180;
  const m = item.mirror ? -1 : 1;
  const stepColor = isSelected ? '#818cf8' : matSpec.stepColor;
  const frameColor = matSpec.frameColor;

  // 電梯門開關與車廂升降平滑動畫（導覽觸發）
  useFrame((_, delta) => {
    if (item.type !== 'elevator') return;
    const targetOpen = elevatorTourState?.doorOpen ? 1 : 0;
    elevatorDoorProgressRef.current = THREE.MathUtils.lerp(
      elevatorDoorProgressRef.current,
      targetOpen,
      Math.min(1, delta * 5)
    );
    const p = elevatorDoorProgressRef.current;
    const w = metrics.widthM;
    for (const pair of elevatorDoorRefs.current) {
      if (pair?.left) {
        pair.left.position.x = -w * 0.22 - p * (w * 0.26);
      }
      if (pair?.right) {
        pair.right.position.x = w * 0.22 + p * (w * 0.26);
      }
    }
    if (elevatorCarRef.current) {
      const targetY = 0.15 + (elevatorTourState?.carOffsetY ?? 0);
      elevatorCarRef.current.position.y = THREE.MathUtils.lerp(
        elevatorCarRef.current.position.y,
        targetY,
        Math.min(1, delta * 4.5)
      );
    }
  });

  // 螺旋梯扇形踏階幾何
  const spiralStepGeo = useMemo(() => {
    if (item.type !== 'spiral-stair') return null;
    const outerR = metrics.widthM + 0.15;
    const innerR = 0.14;
    const sweepAngle = (Math.PI * 2) / Math.max(8, metrics.stepCount);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, sweepAngle, false);
    shape.absarc(0, 0, innerR, sweepAngle, 0, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [item.type, metrics.widthM, metrics.stepCount]);

  useEffect(() => {
    return () => {
      spiralStepGeo?.dispose();
    };
  }, [spiralStepGeo]);

  // 繪製直跑梯 / L 型梯 / U 型梯的單側或雙側扶手
  const renderHandrailSpan = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    key: string
  ) => {
    if (item.handrailStyle === 'none') return null;
    const handrailHeight = 0.9;
    const p1 = new THREE.Vector3(start.x, start.y + handrailHeight, start.z);
    const p2 = new THREE.Vector3(end.x, end.y + handrailHeight, end.z);
    const { mid, quat, length } = computeRodTransform(p1, p2);

    return (
      <group key={key} name={`扶手-${key}`}>
        {/* 起終點立柱 */}
        <mesh
          position={[start.x, start.y + handrailHeight / 2, start.z]}
          castShadow
        >
          <cylinderGeometry args={[0.02, 0.02, handrailHeight, 10]} />
          <meshStandardMaterial
            color={frameColor}
            roughness={0.4}
            metalness={0.7}
          />
        </mesh>
        <mesh
          position={[end.x, end.y + handrailHeight / 2, end.z]}
          castShadow
        >
          <cylinderGeometry args={[0.02, 0.02, handrailHeight, 10]} />
          <meshStandardMaterial
            color={frameColor}
            roughness={0.4}
            metalness={0.7}
          />
        </mesh>
        {/* 斜向扶手桿 */}
        <mesh position={mid} quaternion={quat} castShadow>
          <cylinderGeometry args={[0.024, 0.024, length, 10]} />
          <meshStandardMaterial
            color={frameColor}
            roughness={0.35}
            metalness={0.75}
          />
        </mesh>
        {/* 玻璃護欄擋板 */}
        {item.handrailStyle === 'glass' && (
          <mesh
            position={[
              (start.x + end.x) / 2,
              (start.y + end.y) / 2 + handrailHeight * 0.48,
              (start.z + end.z) / 2,
            ]}
            rotation={[0, -Math.atan2(end.z - start.z, end.x - start.x), 0]}
          >
            <boxGeometry args={[length, handrailHeight * 0.78, 0.016]} />
            <meshPhysicalMaterial
              color="#bae6fd"
              roughness={0.08}
              metalness={0.05}
              transparent
              opacity={0.35}
              clearcoat={0.9}
            />
          </mesh>
        )}
      </group>
    );
  };

  // 1. 電梯井道渲染（貫穿 startFloorIndex ~ endFloorIndex）
  if (item.type === 'elevator') {
    const startIdx = Math.max(0, Math.min(floors.length - 1, item.startFloorIndex));
    const endIdx = Math.max(startIdx, Math.min(floors.length - 1, item.endFloorIndex));

    let baseElev = 0;
    for (let i = 0; i < startIdx; i++) {
      baseElev += (floors[i].floorHeightCm + floors[i].slabThicknessCm) / 100;
    }

    let totalShaftHeight = 0;
    const floorDoorOffsets: number[] = [];
    for (let i = startIdx; i <= endIdx; i++) {
      floorDoorOffsets.push(totalShaftHeight);
      totalShaftHeight +=
        (floors[i].floorHeightCm + floors[i].slabThicknessCm) / 100;
    }

    const w = metrics.widthM;
    const hw = w / 2;
    const wallT = 0.08;
    const isGlassShaft = item.elevatorShaftType === 'glass';

    return (
      <group
        ref={groupRef}
        name={item.name}
        position={[item.position.x, baseElev, item.position.y]}
        rotation={[0, rotY, 0]}
        onClick={handleClick}
      >
        {/* 四隅結構鋼柱 */}
        {(
          [
            [-hw + 0.04, -hw + 0.04],
            [hw - 0.04, -hw + 0.04],
            [-hw + 0.04, hw - 0.04],
            [hw - 0.04, hw - 0.04],
          ] as const
        ).map(([px, pz], idx) => (
          <mesh
            key={idx}
            position={[px, totalShaftHeight / 2, pz]}
            castShadow
            receiveShadow
            name={`井道柱-${idx + 1}`}
          >
            <boxGeometry args={[0.08, totalShaftHeight, 0.08]} />
            <meshStandardMaterial
              color={frameColor}
              roughness={0.4}
              metalness={0.75}
            />
          </mesh>
        ))}

        {/* 後壁與左右側壁（實心牆或全景透明玻璃） */}
        {(
          [
            { pos: [0, totalShaftHeight / 2, -hw + wallT / 2], args: [w, totalShaftHeight, wallT] },
            { pos: [-hw + wallT / 2, totalShaftHeight / 2, 0], args: [wallT, totalShaftHeight, w - wallT * 2] },
            { pos: [hw - wallT / 2, totalShaftHeight / 2, 0], args: [wallT, totalShaftHeight, w - wallT * 2] },
          ] as const
        ).map((wallSpec, idx) => (
          <mesh
            key={idx}
            position={[wallSpec.pos[0], wallSpec.pos[1], wallSpec.pos[2]]}
            castShadow={!isGlassShaft}
            receiveShadow
            name={`井道壁-${idx + 1}`}
          >
            <boxGeometry
              args={[wallSpec.args[0], wallSpec.args[1], wallSpec.args[2]]}
            />
            {isGlassShaft ? (
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.06}
                metalness={0.05}
                transparent
                opacity={0.28}
                clearcoat={0.9}
              />
            ) : (
              <meshStandardMaterial
                color={stepColor}
                roughness={matSpec.roughness}
                metalness={matSpec.metalness}
              />
            )}
          </mesh>
        ))}

        {/* 電梯頂蓋 */}
        <mesh position={[0, totalShaftHeight - 0.04, 0]} castShadow name="井道頂蓋">
          <boxGeometry args={[w, 0.08, w]} />
          <meshStandardMaterial
            color={frameColor}
            roughness={0.5}
            metalness={0.5}
          />
        </mesh>

        {/* 各樓層出入口標準雙開對開門 */}
        {floorDoorOffsets.map((yOff, idx) => (
          <group key={idx} position={[0, yOff, hw - 0.03]} name={`樓層門-${idx + 1}`}>
            <mesh
              ref={(el) => {
                if (!elevatorDoorRefs.current[idx]) {
                  elevatorDoorRefs.current[idx] = { left: null, right: null };
                }
                elevatorDoorRefs.current[idx].left = el;
              }}
              position={[-w * 0.22, 1.05, 0]}
              castShadow
            >
              <boxGeometry args={[w * 0.42, 2.1, 0.04]} />
              <meshStandardMaterial
                color={isSelected ? '#818cf8' : '#94a3b8'}
                roughness={0.3}
                metalness={0.7}
              />
            </mesh>
            <mesh
              ref={(el) => {
                if (!elevatorDoorRefs.current[idx]) {
                  elevatorDoorRefs.current[idx] = { left: null, right: null };
                }
                elevatorDoorRefs.current[idx].right = el;
              }}
              position={[w * 0.22, 1.05, 0]}
              castShadow
            >
              <boxGeometry args={[w * 0.42, 2.1, 0.04]} />
              <meshStandardMaterial
                color={isSelected ? '#818cf8' : '#94a3b8'}
                roughness={0.3}
                metalness={0.7}
              />
            </mesh>
          </group>
        ))}

        {/* 內部電梯車廂模型 */}
        <group ref={elevatorCarRef} position={[0, 0.15, 0]} name="電梯車廂">
          <mesh position={[0, 1.1, 0]} castShadow>
            <boxGeometry args={[w - 0.28, 2.15, w - 0.28]} />
            <meshStandardMaterial
              color="#e2e8f0"
              roughness={0.4}
              metalness={0.4}
            />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[w - 0.24, 0.06, w - 0.24]} />
            <meshStandardMaterial color="#334155" roughness={0.7} metalness={0.2} />
          </mesh>
        </group>
      </group>
    );
  }

  // 2. 直跑梯
  if (item.type === 'straight-stair') {
    const { stepCount, riserHeightM, treadDepthM, widthM } = metrics;
    const totalLen = stepCount * treadDepthM;
    const startZ = totalLen / 2;
    const handrailSides =
      item.handrailStyle === 'single'
        ? [-widthM / 2 + 0.03]
        : item.handrailStyle === 'double' || item.handrailStyle === 'glass'
          ? [-widthM / 2 + 0.03, widthM / 2 - 0.03]
          : [];

    return (
      <group
        ref={groupRef}
        name={item.name}
        position={[item.position.x, climbInfo.baseElevationM, item.position.y]}
        rotation={[0, rotY, 0]}
        onClick={handleClick}
      >
        {Array.from({ length: stepCount }).map((_, i) => {
          const yTop = (i + 1) * riserHeightM;
          const zCenter = startZ - (i + 0.5) * treadDepthM;
          return (
            <group key={i} name={`踏階-${i + 1}`}>
              {/* 踏板 */}
              <mesh
                position={[0, yTop - 0.025, zCenter]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[widthM, 0.05, treadDepthM + 0.02]} />
                <meshStandardMaterial
                  color={stepColor}
                  roughness={matSpec.roughness}
                  metalness={matSpec.metalness}
                />
              </mesh>
              {/* 踢面支撐 */}
              <mesh
                position={[0, yTop - riserHeightM / 2 - 0.025, zCenter + treadDepthM / 2 - 0.02]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[widthM - 0.04, riserHeightM, 0.04]} />
                <meshStandardMaterial
                  color={frameColor}
                  roughness={0.6}
                  metalness={0.3}
                />
              </mesh>
            </group>
          );
        })}

        {handrailSides.map((sx, idx) =>
          renderHandrailSpan(
            new THREE.Vector3(sx, riserHeightM, startZ - treadDepthM * 0.5),
            new THREE.Vector3(
              sx,
              climbInfo.totalRiseM,
              startZ - (stepCount - 0.5) * treadDepthM
            ),
            `straight-${idx}`
          )
        )}
      </group>
    );
  }

  // 3. L 型轉角梯
  if (item.type === 'l-stair') {
    const { stepCount, riserHeightM, treadDepthM, widthM } = metrics;
    const firstSteps = Math.floor(stepCount / 2);
    const secondSteps = stepCount - firstSteps - 1;
    const landingY = (firstSteps + 1) * riserHeightM;
    const showSingle = item.handrailStyle === 'single';
    const showDouble =
      item.handrailStyle === 'double' || item.handrailStyle === 'glass';

    return (
      <group
        ref={groupRef}
        name={item.name}
        position={[item.position.x, climbInfo.baseElevationM, item.position.y]}
        rotation={[0, rotY, 0]}
        onClick={handleClick}
      >
        {/* 第一段踏階（沿 -Z 向上至平台） */}
        {Array.from({ length: firstSteps }).map((_, i) => {
          const yTop = (i + 1) * riserHeightM;
          const zCenter = widthM / 2 + (firstSteps - i - 0.5) * treadDepthM;
          return (
            <mesh
              key={`f1-${i}`}
              position={[0, yTop - 0.025, zCenter]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[widthM, 0.05, treadDepthM + 0.02]} />
              <meshStandardMaterial
                color={stepColor}
                roughness={matSpec.roughness}
                metalness={matSpec.metalness}
              />
            </mesh>
          );
        })}

        {/* 90° 轉角平台 */}
        <mesh position={[0, landingY - 0.04, 0]} castShadow receiveShadow name="轉角平台">
          <boxGeometry args={[widthM, 0.08, widthM]} />
          <meshStandardMaterial
            color={stepColor}
            roughness={matSpec.roughness}
            metalness={matSpec.metalness}
          />
        </mesh>

        {/* 第二段踏階（沿 +X 或 mirror -X 向上至上層） */}
        {Array.from({ length: secondSteps }).map((_, i) => {
          const yTop = landingY + (i + 1) * riserHeightM;
          const xCenter = m * (widthM / 2 + (i + 0.5) * treadDepthM);
          return (
            <mesh
              key={`f2-${i}`}
              position={[xCenter, yTop - 0.025, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[treadDepthM + 0.02, 0.05, widthM]} />
              <meshStandardMaterial
                color={stepColor}
                roughness={matSpec.roughness}
                metalness={matSpec.metalness}
              />
            </mesh>
          );
        })}

        {(showSingle || showDouble) &&
          renderHandrailSpan(
            new THREE.Vector3(
              -m * (widthM / 2 - 0.04),
              riserHeightM,
              widthM / 2 + firstSteps * treadDepthM
            ),
            new THREE.Vector3(-m * (widthM / 2 - 0.04), landingY, 0),
            'l-outer-1'
          )}
        {showDouble &&
          renderHandrailSpan(
            new THREE.Vector3(-m * (widthM / 2 - 0.04), landingY, -widthM / 2 + 0.04),
            new THREE.Vector3(
              m * (widthM / 2 + secondSteps * treadDepthM),
              climbInfo.totalRiseM,
              -widthM / 2 + 0.04
            ),
            'l-outer-2'
          )}
      </group>
    );
  }

  // 4. U 型折返梯
  if (item.type === 'u-stair') {
    const { stepCount, riserHeightM, treadDepthM, widthM } = metrics;
    const halfSteps = Math.floor((stepCount - 1) / 2);
    const secondSteps = stepCount - halfSteps - 1;
    const gap = 0.12;
    const totalW = widthM * 2 + gap;
    const runLen = Math.max(halfSteps, secondSteps) * treadDepthM;
    const landingZ = -(widthM + runLen) / 2 + widthM / 2;
    const landingY = (halfSteps + 1) * riserHeightM;
    const lane1X = -m * (widthM / 2 + gap / 2);
    const lane2X = m * (widthM / 2 + gap / 2);

    return (
      <group
        ref={groupRef}
        name={item.name}
        position={[item.position.x, climbInfo.baseElevationM, item.position.y]}
        rotation={[0, rotY, 0]}
        onClick={handleClick}
      >
        {/* 第一跑 */}
        {Array.from({ length: halfSteps }).map((_, i) => {
          const yTop = (i + 1) * riserHeightM;
          const zCenter = landingZ + widthM / 2 + (halfSteps - i - 0.5) * treadDepthM;
          return (
            <mesh
              key={`u1-${i}`}
              position={[lane1X, yTop - 0.025, zCenter]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[widthM, 0.05, treadDepthM + 0.02]} />
              <meshStandardMaterial
                color={stepColor}
                roughness={matSpec.roughness}
                metalness={matSpec.metalness}
              />
            </mesh>
          );
        })}

        {/* 中間休息平台 */}
        <mesh position={[0, landingY - 0.04, landingZ]} castShadow receiveShadow name="休息平台">
          <boxGeometry args={[totalW, 0.08, widthM]} />
          <meshStandardMaterial
            color={stepColor}
            roughness={matSpec.roughness}
            metalness={matSpec.metalness}
          />
        </mesh>

        {/* 第二跑（180° 折返沿 +Z 向上） */}
        {Array.from({ length: secondSteps }).map((_, i) => {
          const yTop = landingY + (i + 1) * riserHeightM;
          const zCenter = landingZ + widthM / 2 + (i + 0.5) * treadDepthM;
          return (
            <mesh
              key={`u2-${i}`}
              position={[lane2X, yTop - 0.025, zCenter]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[widthM, 0.05, treadDepthM + 0.02]} />
              <meshStandardMaterial
                color={stepColor}
                roughness={matSpec.roughness}
                metalness={matSpec.metalness}
              />
            </mesh>
          );
        })}

        {item.handrailStyle !== 'none' &&
          renderHandrailSpan(
            new THREE.Vector3(
              lane1X - m * (widthM / 2 - 0.04),
              riserHeightM,
              landingZ + widthM / 2 + halfSteps * treadDepthM
            ),
            new THREE.Vector3(lane1X - m * (widthM / 2 - 0.04), landingY, landingZ),
            'u-1'
          )}
        {(item.handrailStyle === 'double' || item.handrailStyle === 'glass') &&
          renderHandrailSpan(
            new THREE.Vector3(lane2X + m * (widthM / 2 - 0.04), landingY, landingZ),
            new THREE.Vector3(
              lane2X + m * (widthM / 2 - 0.04),
              climbInfo.totalRiseM,
              landingZ + widthM / 2 + secondSteps * treadDepthM
            ),
            'u-2'
          )}
      </group>
    );
  }

  // 5. 螺旋旋轉梯
  const { stepCount, riserHeightM, widthM } = metrics;
  const outerR = widthM + 0.15;
  const anglePerStep = (Math.PI * 2) / Math.max(8, stepCount);

  return (
    <group
      ref={groupRef}
      name={item.name}
      position={[item.position.x, climbInfo.baseElevationM, item.position.y]}
      rotation={[0, rotY, 0]}
      onClick={handleClick}
    >
      {/* 中心立柱 */}
      <mesh position={[0, climbInfo.totalRiseM / 2, 0]} castShadow receiveShadow name="中心立柱">
        <cylinderGeometry args={[0.12, 0.12, climbInfo.totalRiseM + 0.2, 20]} />
        <meshStandardMaterial
          color={frameColor}
          roughness={0.35}
          metalness={0.75}
        />
      </mesh>

      {/* 扇形踏階與外緣欄杆立柱 */}
      {spiralStepGeo &&
        Array.from({ length: stepCount }).map((_, i) => {
          const yTop = (i + 1) * riserHeightM;
          const stepAngle = m * i * anglePerStep;
          const postAngle = stepAngle + m * (anglePerStep * 0.5);
          return (
            <group key={i}>
              <mesh
                geometry={spiralStepGeo}
                position={[0, yTop - 0.05, 0]}
                rotation={[0, stepAngle, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={stepColor}
                  roughness={matSpec.roughness}
                  metalness={matSpec.metalness}
                />
              </mesh>
              {item.handrailStyle !== 'none' && (
                <mesh
                  position={[
                    Math.cos(-postAngle) * (outerR - 0.04),
                    yTop + 0.45,
                    Math.sin(-postAngle) * (outerR - 0.04),
                  ]}
                  castShadow
                >
                  <cylinderGeometry args={[0.016, 0.016, 0.9, 8]} />
                  <meshStandardMaterial
                    color={frameColor}
                    roughness={0.4}
                    metalness={0.7}
                  />
                </mesh>
              )}
            </group>
          );
        })}
    </group>
  );
};
