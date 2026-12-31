import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type {
  FloorLevel,
  OpeningItem,
  Point2D,
  Shape2DItem,
  VerticalItem,
} from '../types/scene';
import { getOpeningWorldPose } from '../utils/openingPlacement';
import {
  computeStairMetrics,
  getFloorClimbInfo,
  getFloorElevationM,
} from '../utils/circulationGeometry';
import type { ElevatorTourState } from './CirculationMesh';

export type TourPerspective = 'first-person' | 'third-person';
export type TourMotionMode = 'walk' | 'look';

export interface TourConfig {
  active: boolean;
  perspective: TourPerspective;
  motionMode: TourMotionMode;
  resetNonce: number;
}

export interface ElevatorFloorOption {
  levelIndex: number;
  label: string;
  offsetY: number;
}

export interface ActiveElevatorHudInfo {
  elevatorId: string;
  name: string;
  floorOptions: ElevatorFloorOption[];
  currentLevelIndex: number;
}

interface TourControllerProps {
  config: TourConfig;
  floors: FloorLevel[];
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  exportRootRef: React.RefObject<THREE.Group>;
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
  targetElevatorFloorSignal?: {
    elevatorId: string;
    offsetY: number;
    nonce: number;
  } | null;
  onOpenDoorsChange: (openIds: Set<string>) => void;
  onElevatorStatesChange: (states: Record<string, ElevatorTourState>) => void;
  onActiveElevatorHudChange?: (info: ActiveElevatorHudInfo | null) => void;
}

function isPointInPoly2D(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** 計算樓梯在 (x, z) 位置對應的目標高度（公尺），若不在樓梯範圍內回傳 null */
function sampleStairElevation(
  item: VerticalItem,
  floors: FloorLevel[],
  worldX: number,
  worldZ: number,
  currentY: number
): number | null {
  if (item.type === 'elevator') return null;
  const climb = getFloorClimbInfo(floors, item.floorId);
  const metrics = computeStairMetrics(
    climb.totalRiseM,
    item.widthCm,
    item.treadDepthCm
  );

  // 高度容許範圍：需在該樓梯起點與終點高度附近
  const minY = climb.baseElevationM - 0.6;
  const maxY = climb.baseElevationM + climb.totalRiseM + 0.6;
  if (currentY < minY || currentY > maxY) return null;

  const rotY = -(item.rotationDeg * Math.PI) / 180;
  const dx = worldX - item.position.x;
  const dz = worldZ - item.position.y;
  // 逆轉 Group 的 rotation.y
  const cosR = Math.cos(-rotY);
  const sinR = Math.sin(-rotY);
  const lx = dx * cosR + dz * sinR;
  const lz = -dx * sinR + dz * cosR;

  const pad = 0.32;
  const m = item.mirror ? -1 : 1;

  if (item.type === 'straight-stair') {
    const totalLen = metrics.stepCount * metrics.treadDepthM;
    const halfW = metrics.widthM / 2 + pad;
    const halfL = totalLen / 2 + pad;
    if (Math.abs(lx) > halfW || Math.abs(lz) > halfL) return null;
    const t = THREE.MathUtils.clamp(
      (totalLen / 2 - lz) / Math.max(0.2, totalLen),
      0,
      1
    );
    return climb.baseElevationM + t * climb.totalRiseM;
  }

  if (item.type === 'l-stair') {
    const { stepCount, treadDepthM, widthM } = metrics;
    const halfSteps = Math.floor((stepCount - 1) / 2);
    const secondSteps = stepCount - halfSteps - 1;
    const run1Len = halfSteps * treadDepthM;
    const run2Len = secondSteps * treadDepthM;
    const splitFrac = (halfSteps + 0.5) / Math.max(1, stepCount);

    // 第一跑：沿 -Z 走向休息平台 (lx ≈ 0, lz ∈ [-widthM/2, widthM/2 + run1Len])
    if (
      Math.abs(lx) <= widthM / 2 + pad &&
      lz >= -widthM / 2 - pad &&
      lz <= widthM / 2 + run1Len + pad
    ) {
      const t1 = THREE.MathUtils.clamp(
        (widthM / 2 + run1Len - lz) / Math.max(0.2, run1Len + widthM / 2),
        0,
        1
      );
      return climb.baseElevationM + t1 * splitFrac * climb.totalRiseM;
    }

    // 第二跑：自休息平台沿 m * +X 走
    const xStart = m * (widthM / 2);
    const xEnd = m * (widthM / 2 + run2Len);
    const xMin = Math.min(xStart, xEnd) - pad;
    const xMax = Math.max(xStart, xEnd) + pad;
    if (Math.abs(lz) <= widthM / 2 + pad && lx >= xMin && lx <= xMax) {
      const t2 = THREE.MathUtils.clamp(
        (lx * m - widthM / 2) / Math.max(0.2, run2Len),
        0,
        1
      );
      return (
        climb.baseElevationM +
        (splitFrac + t2 * (1 - splitFrac)) * climb.totalRiseM
      );
    }
    return null;
  }

  if (item.type === 'u-stair') {
    const { stepCount, treadDepthM, widthM } = metrics;
    const halfSteps = Math.floor((stepCount - 1) / 2);
    const secondSteps = stepCount - halfSteps - 1;
    const gap = 0.12;
    const runLen = Math.max(halfSteps, secondSteps) * treadDepthM;
    const landingZ = -(widthM + runLen) / 2 + widthM / 2;
    const lane1X = -m * (widthM / 2 + gap / 2);
    const lane2X = m * (widthM / 2 + gap / 2);
    const splitFrac = (halfSteps + 0.5) / Math.max(1, stepCount);

    // 休息平台
    if (
      Math.abs(lx) <= widthM + gap / 2 + pad &&
      Math.abs(lz - landingZ) <= widthM / 2 + pad
    ) {
      // 第一跑進入側
      if (Math.abs(lx - lane1X) <= widthM / 2 + pad) {
        return climb.baseElevationM + splitFrac * climb.totalRiseM;
      }
    }
    // 第一跑
    if (
      Math.abs(lx - lane1X) <= widthM / 2 + pad &&
      lz >= landingZ &&
      lz <= landingZ + widthM / 2 + halfSteps * treadDepthM + pad
    ) {
      const t1 = THREE.MathUtils.clamp(
        (landingZ + widthM / 2 + halfSteps * treadDepthM - lz) /
          Math.max(0.2, halfSteps * treadDepthM + widthM / 2),
        0,
        1
      );
      return climb.baseElevationM + t1 * splitFrac * climb.totalRiseM;
    }
    // 第二跑
    if (
      Math.abs(lx - lane2X) <= widthM / 2 + pad &&
      lz >= landingZ &&
      lz <= landingZ + widthM / 2 + secondSteps * treadDepthM + pad
    ) {
      const t2 = THREE.MathUtils.clamp(
        (lz - landingZ) / Math.max(0.2, secondSteps * treadDepthM + widthM / 2),
        0,
        1
      );
      return (
        climb.baseElevationM +
        (splitFrac + t2 * (1 - splitFrac)) * climb.totalRiseM
      );
    }
    return null;
  }

  // 螺旋梯
  const outerR = metrics.widthM + 0.35;
  const r = Math.hypot(lx, lz);
  if (r > outerR || r < 0.08) return null;
  const rawAngle = Math.atan2(-lz, lx);
  const norm = ((rawAngle * m) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const t = THREE.MathUtils.clamp(norm / (Math.PI * 2), 0, 1);
  return climb.baseElevationM + t * climb.totalRiseM;
}

/**
 * 3D 導覽控制器：
 * - 在作品前方生成透明 3D 人體模型
 * - 支援 WASD 移動前後左右、滑鼠拖曳旋轉視角、第一／第三人稱切換、走路／環視模式
 * - 碰到門自動開啟、碰到電梯開門並搭乘升降、碰到樓梯上下行走
 */
export const TourController: React.FC<TourControllerProps> = ({
  config,
  floors,
  shapes,
  openings,
  circulations,
  exportRootRef,
  orbitRef,
  targetElevatorFloorSignal,
  onOpenDoorsChange,
  onElevatorStatesChange,
  onActiveElevatorHudChange,
}) => {
  const { camera, gl } = useThree();

  const humanGroupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  const posRef = useRef(new THREE.Vector3(0, 0, 4));
  const yawRef = useRef(0); // 0 = 面向 -Z（朝向作品前方）
  const pitchRef = useRef(-0.08);
  const walkCycleRef = useRef(0);

  const keysRef = useRef<Record<string, boolean>>({});
  const dragLookRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // 記錄目前各電梯門與車廂位置狀態，避免每幀重設 React state
  const prevOpenDoorsKeyRef = useRef<string>('');
  const doorKeepOpenUntilRef = useRef<Record<string, number>>({});
  const prevElevatorKeyRef = useRef<string>('');
  const prevElevatorHudKeyRef = useRef<string>('');
  const elevatorRideRef = useRef<
    Record<
      string,
      {
        carOffsetY: number;
        targetOffsetY: number;
        riding: boolean;
        cooldownUntil: number;
      }
    >
  >({});

  // 當使用者在電梯 HUD 點擊樓層按鈕時，驅動該電梯平滑升降至指定樓層
  useEffect(() => {
    if (!targetElevatorFloorSignal) return;
    const { elevatorId, offsetY } = targetElevatorFloorSignal;
    const existing = elevatorRideRef.current[elevatorId] ?? {
      carOffsetY: 0,
      targetOffsetY: 0,
      riding: false,
      cooldownUntil: 0,
    };
    existing.targetOffsetY = offsetY;
    existing.riding = Math.abs(existing.carOffsetY - offsetY) > 0.01;
    elevatorRideRef.current[elevatorId] = existing;
  }, [targetElevatorFloorSignal]);

  // 計算作品前方的起始站位
  const computeSpawnPose = useMemo(() => {
    return () => {
      if (exportRootRef.current && exportRootRef.current.children.length > 0) {
        const box = new THREE.Box3().setFromObject(exportRootRef.current);
        if (!box.isEmpty()) {
          const cx = (box.min.x + box.max.x) / 2;
          const spawnZ = box.max.z + 2.2;
          return { x: cx, y: 0, z: spawnZ, yaw: 0 };
        }
      }
      return { x: 0, y: 0, z: 4.0, yaw: 0 };
    };
  }, [exportRootRef]);

  // 啟動導覽或按下重置時，將透明人體放置到作品前方
  useEffect(() => {
    if (!config.active) {
      prevOpenDoorsKeyRef.current = '';
      prevElevatorKeyRef.current = '';
      prevElevatorHudKeyRef.current = '';
      onOpenDoorsChange(new Set());
      onElevatorStatesChange({});
      onActiveElevatorHudChange?.(null);
      return;
    }
    const spawn = computeSpawnPose();
    posRef.current.set(spawn.x, spawn.y, spawn.z);
    yawRef.current = spawn.yaw;
    pitchRef.current = -0.06;
    elevatorRideRef.current = {};

    if (humanGroupRef.current) {
      humanGroupRef.current.position.copy(posRef.current);
      humanGroupRef.current.rotation.y = yawRef.current;
    }
  }, [config.active, config.resetNonce, computeSpawnPose, onOpenDoorsChange, onElevatorStatesChange]);

  // 監聽鍵盤 WASD 與方向鍵
  useEffect(() => {
    if (!config.active) {
      keysRef.current = {};
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current[k] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [config.active]);

  // 滑鼠拖曳旋轉視角（第一人稱全模式，或第三人稱「走路」模式）
  useEffect(() => {
    if (!config.active) return;
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // 第三人稱「環視」模式交由 OrbitControls 自由環繞
      if (config.perspective === 'third-person' && config.motionMode === 'look') {
        return;
      }
      dragLookRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragLookRef.current.active) return;
      const dx = e.clientX - dragLookRef.current.lastX;
      const dy = e.clientY - dragLookRef.current.lastY;
      dragLookRef.current.lastX = e.clientX;
      dragLookRef.current.lastY = e.clientY;
      yawRef.current -= dx * 0.005;
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current - dy * 0.004,
        -Math.PI / 3,
        Math.PI / 3
      );
    };
    const onPointerUp = () => {
      dragLookRef.current.active = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [config.active, config.perspective, config.motionMode, gl.domElement]);

  useFrame((_, delta) => {
    if (!config.active) return;
    const dt = Math.min(0.05, delta);
    const keys = keysRef.current;

    // 1. 計算 WASD 移動輸入（僅在「走路」模式移動；或第三人稱「環視」模式仍允許 WASD 輔助微調）
    let moveForward = 0;
    let moveRight = 0;
    if (keys['w'] || keys['arrowup']) moveForward += 1;
    if (keys['s'] || keys['arrowdown']) moveForward -= 1;
    if (keys['d'] || keys['arrowright']) moveRight += 1;
    if (keys['a'] || keys['arrowleft']) moveRight -= 1;

    const isMoving =
      config.motionMode === 'walk' && (moveForward !== 0 || moveRight !== 0);

    // 環視模式：鍵盤 A/D 左右旋轉視角、W/S 上下抬頭低頭看天花板與地板（同時支援滑鼠拖曳）
    if (config.motionMode === 'look' && (moveForward !== 0 || moveRight !== 0)) {
      const lookSpeed = 1.65; // 弧度/秒
      yawRef.current -= moveRight * lookSpeed * dt;
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current + moveForward * lookSpeed * 0.75 * dt,
        -Math.PI / 2.4,
        Math.PI / 2.4
      );
    }

    if (isMoving) {
      const speed = 2.6; // 公尺/秒
      const yaw = yawRef.current;
      // 前方為 (-sin(yaw), -cos(yaw))；右方為 (cos(yaw), -sin(yaw))
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      let vx = fwdX * moveForward + rightX * moveRight;
      let vz = fwdZ * moveForward + rightZ * moveRight;
      const len = Math.hypot(vx, vz);
      if (len > 1e-4) {
        vx = (vx / len) * speed * dt;
        vz = (vz / len) * speed * dt;
        posRef.current.x += vx;
        posRef.current.z += vz;
      }
      walkCycleRef.current += dt * 9;
    } else {
      walkCycleRef.current = THREE.MathUtils.lerp(walkCycleRef.current, 0, dt * 8);
    }

    // 2. 門感應（遲滯距離 + 通過延遲）：
    // 靠近 <= 1.65m 開門；開啟後只要人還在 <= 2.4m 內就保持開啟，
    // 走進門並遠離 > 2.4m 後再延遲 1.8 秒才關門，避免還沒進去就提前關上。
    const doorNowMs = performance.now();
    const nextOpenDoors = new Set<string>();
    for (const op of openings) {
      if (
        op.type !== 'single-door' &&
        op.type !== 'double-door' &&
        op.type !== 'sliding-door' &&
        op.type !== 'folding-door'
      ) {
        continue;
      }
      const wall = shapes.find((s) => s.id === op.wallId);
      if (!wall) continue;
      const pose = getOpeningWorldPose(op, wall);
      if (!pose) continue;
      const floorElev = getFloorElevationM(floors, wall.floorId ?? floors[0]?.id ?? '');
      const distXZ = Math.hypot(
        posRef.current.x - pose.center.x,
        posRef.current.z - pose.center.y
      );
      const sameFloor = Math.abs(posRef.current.y - floorElev) <= 1.2;
      const wasOpen = (doorKeepOpenUntilRef.current[op.id] ?? 0) > doorNowMs;

      if (sameFloor && (distXZ <= 1.65 || (wasOpen && distXZ <= 2.4))) {
        doorKeepOpenUntilRef.current[op.id] = doorNowMs + 1800;
        nextOpenDoors.add(op.id);
      } else if (wasOpen) {
        nextOpenDoors.add(op.id);
      }
    }
    const openKey = Array.from(nextOpenDoors).sort().join(',');
    if (openKey !== prevOpenDoorsKeyRef.current) {
      prevOpenDoorsKeyRef.current = openKey;
      onOpenDoorsChange(nextOpenDoors);
    }

    // 3. 樓梯與電梯感應
    let targetGroundY: number | null = null;

    // 先檢查是否踩在樓梯上
    for (const circ of circulations) {
      if (circ.type === 'elevator') continue;
      const stairY = sampleStairElevation(
        circ,
        floors,
        posRef.current.x,
        posRef.current.z,
        posRef.current.y
      );
      if (stairY !== null) {
        targetGroundY =
          targetGroundY === null ? stairY : Math.max(targetGroundY, stairY);
      }
    }

    // 再檢查電梯感應與升降搭乘
    const nextElevStates: Record<string, ElevatorTourState> = {};
    let ridingElevatorY: number | null = null;
    let activeHudInfo: ActiveElevatorHudInfo | null = null;
    const nowMs = performance.now();

    for (const circ of circulations) {
      if (circ.type !== 'elevator') continue;
      const startIdx = Math.max(0, Math.min(floors.length - 1, circ.startFloorIndex));
      const endIdx = Math.max(startIdx, Math.min(floors.length - 1, circ.endFloorIndex));
      let baseElev = 0;
      for (let i = 0; i < startIdx; i++) {
        baseElev += (floors[i].floorHeightCm + floors[i].slabThicknessCm) / 100;
      }
      const floorOptionsAsc: ElevatorFloorOption[] = [];
      let accumOffset = 0;
      for (let i = startIdx; i <= endIdx; i++) {
        floorOptionsAsc.push({
          levelIndex: floors[i].levelIndex,
          label: floors[i].name || `${floors[i].levelIndex + 1}F`,
          offsetY: Number(accumOffset.toFixed(3)),
        });
        accumOffset += (floors[i].floorHeightCm + floors[i].slabThicknessCm) / 100;
      }

      if (!elevatorRideRef.current[circ.id]) {
        elevatorRideRef.current[circ.id] = {
          carOffsetY: 0,
          targetOffsetY: 0,
          riding: false,
          cooldownUntil: 0,
        };
      }
      const st = elevatorRideRef.current[circ.id];
      const dist = Math.hypot(
        posRef.current.x - circ.position.x,
        posRef.current.z - circ.position.y
      );
      const halfShaft = Math.max(0.65, circ.widthCm / 200);
      const nearDoor = dist <= halfShaft + 0.85;
      const insideShaft = dist <= halfShaft * 0.82;

      if (st.riding) {
        const diff = st.targetOffsetY - st.carOffsetY;
        const stepY = Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.8);
        st.carOffsetY += stepY;
        if (Math.abs(st.targetOffsetY - st.carOffsetY) < 0.01) {
          st.carOffsetY = st.targetOffsetY;
          st.riding = false;
          st.cooldownUntil = nowMs + 600;
        }
      }

      if (insideShaft) {
        ridingElevatorY = baseElev + st.carOffsetY;
        // 找出目前最接近的樓層索引
        let closestOpt = floorOptionsAsc[0];
        let minDiff = Infinity;
        for (const opt of floorOptionsAsc) {
          const d = Math.abs(opt.offsetY - st.carOffsetY);
          if (d < minDiff) {
            minDiff = d;
            closestOpt = opt;
          }
        }
        // 由上到下排列樓層（頂樓在最上方）
        activeHudInfo = {
          elevatorId: circ.id,
          name: circ.name,
          floorOptions: [...floorOptionsAsc].reverse(),
          currentLevelIndex: closestOpt?.levelIndex ?? 0,
        };
      }

      nextElevStates[circ.id] = {
        doorOpen: nearDoor && !st.riding,
        carOffsetY: Number(st.carOffsetY.toFixed(3)),
      };
    }

    const hudKey = activeHudInfo
      ? `${activeHudInfo.elevatorId}:${activeHudInfo.currentLevelIndex}:${activeHudInfo.floorOptions.length}`
      : '';
    if (hudKey !== prevElevatorHudKeyRef.current) {
      prevElevatorHudKeyRef.current = hudKey;
      onActiveElevatorHudChange?.(activeHudInfo);
    }

    const elevKey = Object.entries(nextElevStates)
      .map(([id, s]) => `${id}:${s.doorOpen ? 1 : 0}:${s.carOffsetY.toFixed(2)}`)
      .join('|');
    if (elevKey !== prevElevatorKeyRef.current) {
      prevElevatorKeyRef.current = elevKey;
      onElevatorStatesChange(nextElevStates);
    }

    // 4. 決定人體所在樓層高度（電梯 > 樓梯 > 所在樓層地板 > 地面 0）
    if (ridingElevatorY !== null) {
      posRef.current.y = ridingElevatorY;
    } else if (targetGroundY !== null) {
      posRef.current.y = THREE.MathUtils.lerp(posRef.current.y, targetGroundY, Math.min(1, dt * 12));
    } else {
      // 檢查當前高度下方最近的樓層樓板，確保離開樓梯／電梯後留在對應樓層
      let bestFloorY = 0;
      for (const fl of floors) {
        const flY = getFloorElevationM(floors, fl.id);
        if (flY > posRef.current.y + 0.45) continue;
        if (flY <= 0.01) continue;
        const floorShapes = shapes.filter(
          (s) =>
            !s.hidden &&
            (s.isSlab || s.isFloorZone || (s.isWall && !s.isOpenPath)) &&
            (s.floorId ?? floors[0]?.id) === fl.id
        );
        const onFloor = floorShapes.some((s) =>
          isPointInPoly2D({ x: posRef.current.x, y: posRef.current.z }, s.points)
        );
        if (onFloor && flY > bestFloorY) {
          bestFloorY = flY;
        }
      }
      posRef.current.y = THREE.MathUtils.lerp(posRef.current.y, bestFloorY, Math.min(1, dt * 8));
    }

    // 5. 更新透明人體網格位置、朝向與四肢擺動
    if (humanGroupRef.current) {
      humanGroupRef.current.position.copy(posRef.current);
      humanGroupRef.current.rotation.y = yawRef.current;
    }
    const swing = isMoving ? Math.sin(walkCycleRef.current) * 0.48 : 0;
    if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
    if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;

    // 6. 同步第一人稱／第三人稱攝影機
    const yaw = yawRef.current;
    const pitch = pitchRef.current;
    const lookDir = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    ).normalize();

    if (config.perspective === 'first-person') {
      const eyePos = new THREE.Vector3(
        posRef.current.x,
        posRef.current.y + 1.32,
        posRef.current.z
      );
      camera.position.copy(eyePos);
      const lookAtPos = eyePos.clone().add(lookDir);
      camera.lookAt(lookAtPos);
      if (orbitRef.current) {
        orbitRef.current.target.copy(lookAtPos);
      }
    } else if (config.perspective === 'third-person') {
      // 第三人稱（走路與環視皆繞著透明人體平滑跟隨／360° 環視）
      const followDist = 3.3;
      if (config.motionMode === 'walk') {
        const camPos = new THREE.Vector3(
          posRef.current.x - lookDir.x * followDist,
          Math.max(0.4, posRef.current.y + 1.75 - lookDir.y * followDist * 0.6),
          posRef.current.z - lookDir.z * followDist
        );
        const focus = new THREE.Vector3(
          posRef.current.x,
          posRef.current.y + 1.25,
          posRef.current.z
        );
        camera.position.lerp(camPos, Math.min(1, dt * 10));
        camera.lookAt(focus);
        if (orbitRef.current) {
          orbitRef.current.target.copy(focus);
        }
      } else if (orbitRef.current) {
        // 第三人稱環視：若用 WASD 環視則同步轉動攝影機，並保持 OrbitControls 焦點在人體身上
        const focus = new THREE.Vector3(
          posRef.current.x,
          posRef.current.y + 1.25,
          posRef.current.z
        );
        orbitRef.current.target.lerp(focus, Math.min(1, dt * 10));
        if (moveForward !== 0 || moveRight !== 0) {
          const camPos = new THREE.Vector3(
            posRef.current.x - lookDir.x * followDist,
            Math.max(0.4, posRef.current.y + 1.75 - lookDir.y * followDist * 0.6),
            posRef.current.z - lookDir.z * followDist
          );
          camera.position.lerp(camPos, Math.min(1, dt * 10));
        }
        orbitRef.current.update();
      }
    }
  });

  if (!config.active) return null;

  const showBody = config.perspective === 'third-person';

  return (
    <group ref={humanGroupRef} name="__tour-human__" visible={showBody}>
      {/* 腳底發光導引光環 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.24, 0.32, 24]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>

      {/* 左腳 */}
      <group ref={leftLegRef} position={[-0.1, 0.82, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <capsuleGeometry args={[0.07, 0.64, 6, 10]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.35}
            transparent
            opacity={0.44}
            roughness={0.15}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 右腳 */}
      <group ref={rightLegRef} position={[0.1, 0.82, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <capsuleGeometry args={[0.07, 0.64, 6, 10]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.35}
            transparent
            opacity={0.44}
            roughness={0.15}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 軀幹 */}
      <mesh position={[0, 1.12, 0]}>
        <capsuleGeometry args={[0.16, 0.36, 8, 14]} />
        <meshPhysicalMaterial
          color="#7dd3fc"
          emissive="#0ea5e9"
          emissiveIntensity={0.4}
          transparent
          opacity={0.45}
          roughness={0.12}
          depthWrite={false}
        />
      </mesh>

      {/* 左手 */}
      <group ref={leftArmRef} position={[-0.24, 1.32, 0]}>
        <mesh position={[0, -0.24, 0]}>
          <capsuleGeometry args={[0.055, 0.38, 6, 10]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.35}
            transparent
            opacity={0.42}
            roughness={0.15}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 右手 */}
      <group ref={rightArmRef} position={[0.24, 1.32, 0]}>
        <mesh position={[0, -0.24, 0]}>
          <capsuleGeometry args={[0.055, 0.38, 6, 10]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.35}
            transparent
            opacity={0.42}
            roughness={0.15}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 頭部與前方視線指示 */}
      <mesh position={[0, 1.58, 0]}>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          emissive="#38bdf8"
          emissiveIntensity={0.45}
          transparent
          opacity={0.5}
          roughness={0.1}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};
