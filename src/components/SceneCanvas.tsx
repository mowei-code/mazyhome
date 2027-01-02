import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Grid, OrbitControls, TransformControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  Eye,
  EyeOff,
  Grid3x3,
  Layers,
  Move,
  RotateCcw,
  RotateCw,
  Scaling,
} from 'lucide-react';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { TourController, type ActiveElevatorHudInfo, type TourConfig } from './TourController';
import type { ElevatorTourState } from './CirculationMesh';
import { getPaintBrushCursor, type PendingMaterialPaint } from '../utils/toolCursors';
import type {
  FloorLevel,
  FurnitureItem,
  ImportedModelItem,
  LightConfig,
  OpeningItem,
  Point2D,
  SceneLightItem,
  Shape2DItem,
  VerticalItem,
} from '../types/scene';
import {
  computeClosedWallRings,
  computeOpenWallOutline,
} from '../utils/wallGeometry';
import {
  computeAutoSlabContour,
  getCirculationWorldFootprint,
  getFloorClimbInfo,
  getFloorElevationM,
} from '../utils/circulationGeometry';
import {
  findMaterialPreset,
  getScaledTexturePair,
} from '../utils/proceduralMaterials';
import { getOpeningWorldPose, isOpeningHost } from '../utils/openingPlacement';
import {
  createCurvedCutoutGeometry,
  detectCurvedWallArc,
} from '../utils/curvedWallMapping';
import { AnimationControlBar } from './AnimationControlBar';
import { CirculationMesh } from './CirculationMesh';
import { FurnitureMesh } from './FurnitureMesh';
import { ImportedModelMesh } from './ImportedModelMesh';
import { OpeningMesh } from './OpeningMesh';
import { RoofMesh } from './RoofMesh';
import { ViewCube } from './ViewCube';
import { I18N, type AppLanguage, type ResolvedTheme } from '../utils/i18n';

export type GizmoMode = 'none' | 'translate' | 'rotate' | 'scale';
export type CameraViewPreset =
  | 'home'
  | 'iso'
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'fit';

interface SceneCanvasProps {
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  onToggleShowAllFloors: () => void;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  importedModels: ImportedModelItem[];
  sceneLights?: SceneLightItem[];
  selectedId: string | null;
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
  selectedFurnitureId: string | null;
  selectedModelId: string | null;
  selectedPartId: string | null;
  selectedLightId?: string | null;
  selectedIds?: string[];
  showLightHelpers?: boolean;
  gizmoModeSignal?: { mode: GizmoMode; nonce: number } | null;
  tourConfig?: TourConfig;
  onExitTour?: () => void;
  pendingMaterialPaint?: PendingMaterialPaint | null;
  onPaintShape?: (shapeId: string) => void;
  onPaintOpening?: (openingId: string) => void;
  onPaintFurniture?: (furnitureId: string) => void;
  onPaintModelPart?: (modelId: string, partId: string | null) => void;
  onPaintFloorSurface?: (floorId: string, kind: 'flooring' | 'ceiling') => void;
  onCancelMaterialPaint?: () => void;
  showGrid: boolean;
  showAxes: boolean;
  lightConfig: LightConfig;
  northAngleDeg?: number;
  resolvedTheme?: ResolvedTheme;
  language?: AppLanguage;
  exportRootRef: React.RefObject<THREE.Group>;
  onSelectShape: (id: string | null) => void;
  onSelectShapes?: (ids: string[]) => void;
  onSelectOpening: (id: string | null) => void;
  onSelectCirculation: (id: string | null) => void;
  onSelectFurniture: (id: string | null) => void;
  onSelectModel: (id: string | null, partId?: string | null) => void;
  onSelectLight?: (id: string | null) => void;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
  onUpdateFurniture?: (id: string, patch: Partial<FurnitureItem>) => void;
  onUpdateShape?: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateShapesBatch?: (
    updates: Array<{ id: string; patch: Partial<Shape2DItem> }>
  ) => void;
  onUpdateCirculation?: (id: string, patch: Partial<VerticalItem>) => void;
  onUpdateLight?: (id: string, patch: Partial<SceneLightItem>) => void;
  onHideSelected?: () => void;
  onUnhideLast?: () => void;
  onShowAll?: () => void;
  hiddenCount?: number;
}

/** 響應 ViewCube / 標準視角切換，並即時將主相機旋轉同步至右上角 ViewCube 與羅盤 */
const CameraPresetSync: React.FC<{
  presetSignal: { preset: CameraViewPreset; nonce: number } | null;
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
  exportRootRef: React.RefObject<THREE.Group>;
  cubeRef: React.RefObject<HTMLDivElement>;
  compassRef: React.RefObject<HTMLDivElement>;
  pendingOrbitDeltaRef: React.MutableRefObject<{ yaw: number; pitch: number }>;
  northAngleDeg: number;
}> = ({
  presetSignal,
  orbitRef,
  exportRootRef,
  cubeRef,
  compassRef,
  pendingOrbitDeltaRef,
  northAngleDeg,
}) => {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const sphericalRef = useRef(new THREE.Spherical());

  useFrame(() => {
    const { yaw, pitch } = pendingOrbitDeltaRef.current;
    if (Math.abs(yaw) > 1e-5 || Math.abs(pitch) > 1e-5) {
      pendingOrbitDeltaRef.current.yaw = 0;
      pendingOrbitDeltaRef.current.pitch = 0;
      const target = orbitRef.current
        ? orbitRef.current.target
        : new THREE.Vector3(0, 0, 0);
      const offset = camera.position.clone().sub(target);
      sphericalRef.current.setFromVector3(offset);
      sphericalRef.current.theta += yaw;
      sphericalRef.current.phi = THREE.MathUtils.clamp(
        sphericalRef.current.phi + pitch,
        0.05,
        Math.PI - 0.05
      );
      offset.setFromSpherical(sphericalRef.current);
      camera.position.copy(target).add(offset);
      if (orbitRef.current) {
        orbitRef.current.update();
      } else {
        camera.lookAt(target);
      }
      invalidate();
    }

    eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
    const pitchDeg = THREE.MathUtils.radToDeg(eulerRef.current.x);
    const yawDeg = THREE.MathUtils.radToDeg(eulerRef.current.y);
    if (cubeRef.current) {
      cubeRef.current.style.transform = `rotateX(${-pitchDeg}deg) rotateY(${-yawDeg}deg)`;
    }
    if (compassRef.current) {
      compassRef.current.style.transform = `rotateX(68deg) rotateZ(${-yawDeg + northAngleDeg}deg)`;
    }
  });

  useEffect(() => {
    if (!presetSignal) return;
    const { preset } = presetSignal;

    // 點擊小房子按鈕：直接回到預設等角透視原點 [7, 7, 7] -> [0, 0, 0]
    if (preset === 'home') {
      camera.position.set(7, 7, 7);
      if (orbitRef.current) {
        orbitRef.current.target.set(0, 0, 0);
        orbitRef.current.update();
      } else {
        camera.lookAt(0, 0, 0);
      }
      invalidate();
      return;
    }

    const target = new THREE.Vector3(0, 1, 0);
    let dist = 10;

    if (exportRootRef.current && exportRootRef.current.children.length > 0) {
      const box = new THREE.Box3().setFromObject(exportRootRef.current);
      if (!box.isEmpty()) {
        box.getCenter(target);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        dist = Math.max(6, sz.length() * 1.15);
      }
    }

    if (preset === 'top') {
      camera.position.set(target.x, target.y + dist * 1.1, target.z + 0.01);
    } else if (preset === 'bottom') {
      camera.position.set(target.x, Math.max(0.2, target.y - dist * 0.5), target.z + 0.01);
    } else if (preset === 'front') {
      camera.position.set(target.x, target.y + dist * 0.12, target.z + dist);
    } else if (preset === 'back') {
      camera.position.set(target.x, target.y + dist * 0.12, target.z - dist);
    } else if (preset === 'right') {
      camera.position.set(target.x + dist, target.y + dist * 0.12, target.z);
    } else if (preset === 'left') {
      camera.position.set(target.x - dist, target.y + dist * 0.12, target.z);
    } else {
      camera.position.set(
        target.x + dist * 0.7,
        target.y + dist * 0.65,
        target.z + dist * 0.7
      );
    }

    if (orbitRef.current) {
      orbitRef.current.target.copy(target);
      orbitRef.current.update();
    } else {
      camera.lookAt(target);
    }
    invalidate();
  }, [presetSignal, camera, orbitRef, exportRootRef, invalidate]);

  return null;
};

/** 監聽容器尺寸變化並透過 R3F setSize 即時更新畫布與相機長寬比，確保切換分頁後觸控與座標精準 */
const CanvasResizeSync: React.FC<{
  containerRef: React.RefObject<HTMLDivElement>;
}> = ({ containerRef }) => {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const setSize = useThree((s) => s.setSize);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    gl.domElement.style.touchAction = 'none';
  }, [gl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = (width: number, height: number) => {
      if (width <= 1 || height <= 1) return;
      setSize(width, height);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      invalidate();
    };

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateSize(entry.contentRect.width, entry.contentRect.height);
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, setSize, camera, invalidate]);

  return null;
};

/** 將 2D 點陣列轉換為指定繞向（CCW 或 CW）的 Vector2 陣列 */
function toOrientedVec2(
  points: Point2D[],
  wantClockwise: boolean
): THREE.Vector2[] {
  const vecs = points.map((p) => new THREE.Vector2(p.x, -p.y));
  const isCW = THREE.ShapeUtils.isClockWise(vecs);
  if (isCW !== wantClockwise) {
    vecs.reverse();
  }
  return vecs;
}

/** 建立拱門形狀切割幾何體（下方矩形 + 上方半圓/橢圓拱頂，總高度嚴格等於 height） */
function createArchCutoutGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BufferGeometry {
  const rx = width / 2;
  const ry = Math.min(rx, height);
  const rectH = Math.max(0, height - ry);

  const shape = new THREE.Shape();
  shape.moveTo(-rx, -height / 2);
  shape.lineTo(rx, -height / 2);
  if (rectH > 0.001) {
    shape.lineTo(rx, -height / 2 + rectH);
  }
  shape.absellipse(0, -height / 2 + rectH, rx, ry, 0, Math.PI, false, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** 計算樓板、地板與天花板需要自動避讓的樓梯井/電梯井與手動挖洞開孔 */
function computeFloorCutoutHoles(
  floor: FloorLevel,
  floors: FloorLevel[],
  circulations: VerticalItem[],
  forCeiling: boolean
): Point2D[][] {
  const holes: Point2D[][] = forCeiling ? [] : [...floor.slabCutouts];

  // 若為天花板，也需避讓上層樓層的手動樓板開孔
  if (forCeiling) {
    const upperFloor = floors.find((f) => f.levelIndex === floor.levelIndex + 1);
    if (upperFloor) {
      holes.push(...upperFloor.slabCutouts);
    }
  }

  for (const c of circulations) {
    if (!c.autoCutSlab) continue;
    if (c.type === 'elevator') {
      const startLvl = floors[c.startFloorIndex]?.levelIndex ?? 0;
      const endLvl = floors[c.endFloorIndex]?.levelIndex ?? 1;
      const hit = forCeiling
        ? floor.levelIndex >= startLvl && floor.levelIndex < endLvl
        : floor.levelIndex > startLvl && floor.levelIndex <= endLvl;
      if (hit) {
        holes.push(getCirculationWorldFootprint(c, 2.95, 0.03));
      }
    } else {
      const climb = getFloorClimbInfo(floors, c.floorId);
      const hit = forCeiling
        ? climb.levelIndex === floor.levelIndex
        : climb.levelIndex === floor.levelIndex - 1;
      if (hit) {
        holes.push(getCirculationWorldFootprint(c, climb.totalRiseM, 0.06));
      }
    }
  }
  return holes;
}

interface FloorSurfaceMeshProps {
  kind: 'flooring' | 'ceiling';
  floor: FloorLevel;
  floors: FloorLevel[];
  elevY: number;
  contour: Point2D[];
  circulations: VerticalItem[];
  tiltX?: number;
  tiltZ?: number;
  onRegisterObject?: (key: string, obj: THREE.Object3D | null) => void;
  onPaint?: () => void;
}

/** 樓層獨立地板層與天花板層 Mesh（套用程式化 PBR 材質，並支援俯視自動隱藏天花板） */
const FloorSurfaceMesh: React.FC<FloorSurfaceMeshProps> = ({
  kind,
  floor,
  floors,
  elevY,
  contour,
  circulations,
  tiltX = 0,
  tiltZ = 0,
  onRegisterObject,
  onPaint,
}) => {
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!onRegisterObject) return;
    const key = `floorSurface:${floor.id}:${kind}`;
    onRegisterObject(key, groupRef.current);
    return () => onRegisterObject(key, null);
  }, [floor.id, kind, onRegisterObject]);
  const isCeiling = kind === 'ceiling';
  const cfg = isCeiling ? floor.ceiling : floor.flooring;
  const ceilingStyle = isCeiling ? (floor.ceiling.style ?? 'flat') : 'flat';

  const holes = useMemo(
    () => computeFloorCutoutHoles(floor, floors, circulations, isCeiling),
    [floor, floors, circulations, isCeiling]
  );

  const thicknessM = Math.max(0.01, cfg.thicknessCm / 100);

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.setFromPoints(toOrientedVec2(contour, false));
    shape.closePath();

    for (const hPts of holes) {
      if (hPts.length < 3) continue;
      const holePath = new THREE.Path();
      holePath.setFromPoints(toOrientedVec2(hPts, true));
      holePath.closePath();
      shape.holes.push(holePath);
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thicknessM,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [contour, holes, thicknessM]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const isSolidColor = cfg.materialId === 'solid';
  const preset = findMaterialPreset(isSolidColor ? 'oak-wood' : cfg.materialId);
  const texPair = useMemo(
    () =>
      isSolidColor
        ? null
        : getScaledTexturePair(cfg.materialId, cfg.uvScale),
    [isSolidColor, cfg.materialId, cfg.uvScale]
  );

  // 智慧視角穿透：相機位於該樓層上方俯視時自動隱藏天花板（匯出時仍保留完整實體）
  useFrame(({ camera }) => {
    if (!isCeiling || !groupRef.current) return;
    if (floor.ceiling.visibleInTopView) {
      groupRef.current.visible = true;
      return;
    }
    const ceilingTopWorldY =
      elevY +
      (floor.floorHeightCm - floor.ceiling.heightOffsetCm) / 100;
    groupRef.current.visible = camera.position.y < ceilingTopWorldY - 0.15;
  });

  const contourBounds = useMemo(() => {
    if (contour.length === 0) return { cx: 0, cz: 0, w: 4, d: 4 };
    const xs = contour.map((p) => p.x);
    const ys = contour.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...ys);
    const maxZ = Math.max(...ys);
    return {
      cx: (minX + maxX) / 2,
      cz: (minZ + maxZ) / 2,
      w: Math.max(0.6, maxX - minX),
      d: Math.max(0.6, maxZ - minZ),
    };
  }, [contour]);

  if (!cfg.enabled || contour.length < 3 || (isCeiling && ceilingStyle === 'none')) {
    return null;
  }

  const localY = isCeiling
    ? (floor.floorHeightCm - floor.ceiling.heightOffsetCm) / 100 - thicknessM
    : 0.001;

  // 木格柵條數量
  const slatCount =
    isCeiling && ceilingStyle === 'wood-slat'
      ? Math.max(3, Math.floor(contourBounds.w / 0.24))
      : 0;
  const slatOffsets =
    slatCount > 0
      ? Array.from({ length: slatCount }, (_, i) => {
          const t = slatCount === 1 ? 0 : i / (slatCount - 1) - 0.5;
          return contourBounds.cx + t * (contourBounds.w - 0.16);
        })
      : [];

  return (
    <group
      ref={groupRef}
      name={`${floor.name}-${isCeiling ? '天花板群組' : '地板群組'}`}
      position={[contourBounds.cx, 0, contourBounds.cz]}
      rotation={[tiltX, 0, tiltZ]}
      userData={{ origCenterX: contourBounds.cx, origCenterZ: contourBounds.cz }}
    >
      <group position={[-contourBounds.cx, 0, -contourBounds.cz]}>
        <mesh
          name={`${floor.name}-${isCeiling ? '天花板' : '地板'}`}
          geometry={geometry}
          position={[0, localY, 0]}
          castShadow={!isCeiling}
          receiveShadow
          onClick={(e) => {
            if (onPaint) {
              e.stopPropagation();
              onPaint();
            }
          }}
        >
          <meshStandardMaterial
            color={cfg.tintColor}
            map={texPair?.map ?? null}
            bumpMap={texPair?.bumpMap ?? null}
            bumpScale={isSolidColor ? 0 : preset.bumpScale}
            roughness={cfg.roughness}
            metalness={isSolidColor ? 0 : preset.metalness}
          />
        </mesh>

      {/* 四周間接照明層板天花（凹槽造型） */}
      {isCeiling && ceilingStyle === 'cove' && contourBounds.w > 1 && contourBounds.d > 1 && (
        <group position={[contourBounds.cx, localY - 0.045, contourBounds.cz]} name="間接照明層板">
          {/* 4 邊降板層板 */}
          <mesh position={[0, 0, contourBounds.d / 2 - 0.22]} receiveShadow>
            <boxGeometry args={[contourBounds.w - 0.08, 0.07, 0.42]} />
            <meshStandardMaterial color={cfg.tintColor} roughness={cfg.roughness} metalness={0} />
          </mesh>
          <mesh position={[0, 0, -contourBounds.d / 2 + 0.22]} receiveShadow>
            <boxGeometry args={[contourBounds.w - 0.08, 0.07, 0.42]} />
            <meshStandardMaterial color={cfg.tintColor} roughness={cfg.roughness} metalness={0} />
          </mesh>
          <mesh position={[-contourBounds.w / 2 + 0.22, 0, 0]} receiveShadow>
            <boxGeometry args={[0.42, 0.07, Math.max(0.2, contourBounds.d - 0.92)]} />
            <meshStandardMaterial color={cfg.tintColor} roughness={cfg.roughness} metalness={0} />
          </mesh>
          <mesh position={[contourBounds.w / 2 - 0.22, 0, 0]} receiveShadow>
            <boxGeometry args={[0.42, 0.07, Math.max(0.2, contourBounds.d - 0.92)]} />
            <meshStandardMaterial color={cfg.tintColor} roughness={cfg.roughness} metalness={0} />
          </mesh>
          {/* 柔和暖白間接燈條 */}
          <mesh position={[0, 0.038, contourBounds.d / 2 - 0.44]}>
            <boxGeometry args={[Math.max(0.2, contourBounds.w - 0.9), 0.012, 0.03]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.45} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.038, -contourBounds.d / 2 + 0.44]}>
            <boxGeometry args={[Math.max(0.2, contourBounds.w - 0.9), 0.012, 0.03]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.45} roughness={0.4} />
          </mesh>
        </group>
      )}

      {/* 現代木格柵天花 */}
      {isCeiling && ceilingStyle === 'wood-slat' && (
        <group position={[0, localY - 0.028, contourBounds.cz]} name="木格柵條">
          {slatOffsets.map((sx, idx) => (
            <mesh key={idx} position={[sx, 0, 0]} receiveShadow>
              <boxGeometry args={[0.04, 0.045, Math.max(0.3, contourBounds.d - 0.12)]} />
              <meshStandardMaterial color="#9a683f" roughness={0.68} metalness={0.04} />
            </mesh>
          ))}
        </group>
      )}
      </group>
    </group>
  );
};

interface ExtrudedShapeMeshProps {
  item: Shape2DItem;
  floor: FloorLevel;
  floors: FloorLevel[];
  circulations: VerticalItem[];
  wallOpenings: OpeningItem[];
  isSelected: boolean;
  wireframe?: boolean;
  onSelect: (id: string, shiftKey?: boolean) => void;
  onRegisterObject?: (key: string, obj: THREE.Object3D | null) => void;
}

/**
 * 單一 2D 圖形、樓板或建築牆體對應的 3D 擠出網格（位於所屬樓層群組的局部原點上）
 * - 牆體上有門窗時，使用 three-bvh-csg 執行真正的幾何體減法挖洞
 * - 樓板（isSlab）會自動合併該樓層的手動挖洞（slabCutouts）與樓梯/電梯井自動開孔
 */
const ExtrudedShapeMesh: React.FC<ExtrudedShapeMeshProps> = ({
  item,
  floor,
  floors,
  circulations,
  wallOpenings,
  isSelected,
  wireframe = false,
  onSelect,
  onRegisterObject,
}) => {
  const gizmoGroupRef = useRef<THREE.Group>(null);

  const { centerX, centerZ, boundsW, boundsD } = useMemo(() => {
    if (!item.points.length) {
      return { centerX: 0, centerZ: 0, boundsW: 1, boundsD: 1 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of item.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      centerX: (minX + maxX) / 2,
      centerZ: (minY + maxY) / 2,
      boundsW: Math.max(0.05, maxX - minX),
      boundsD: Math.max(0.05, maxY - minY),
    };
  }, [item.points]);

  useEffect(() => {
    if (!onRegisterObject) return;
    onRegisterObject(`shape:${item.id}`, gizmoGroupRef.current);
    return () => onRegisterObject(`shape:${item.id}`, null);
  }, [item.id, onRegisterObject]);
  const slabCutHoles = useMemo(() => {
    if (!item.isSlab && !item.isFloorZone) return [];
    return computeFloorCutoutHoles(floor, floors, circulations, false);
  }, [item.isSlab, item.isFloorZone, floor, circulations, floors]);

  const geometry = useMemo(() => {
    // 0. 3D CSG 布林運算結果（保留球面、錐面、斜切面與 3D 凹槽等真實三維幾何）
    if (item.csgGeometry && item.csgGeometry.positions.length >= 9) {
      const csgGeo = new THREE.BufferGeometry();
      const posArr = new Float32Array(item.csgGeometry.positions);
      csgGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const sx = boundsW / Math.max(0.05, item.csgGeometry.baseW);
      const sy =
        (item.depth > 0.01 ? item.depth : item.csgGeometry.baseH) /
        Math.max(0.05, item.csgGeometry.baseH);
      const sz = boundsD / Math.max(0.05, item.csgGeometry.baseD);
      if (Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4 || Math.abs(sz - 1) > 1e-4) {
        csgGeo.scale(sx, sy, sz);
      }
      const posAttr = csgGeo.getAttribute('position');
      const uvs = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        uvs[i * 2] = posAttr.getX(i) * 0.5;
        uvs[i * 2 + 1] = posAttr.getZ(i) * 0.5;
      }
      csgGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      csgGeo.translate(centerX, 0, centerZ);
      csgGeo.computeVertexNormals();
      return csgGeo;
    }

    // 1. 3D 基本圖形（立方體 / 球體 / 圓柱體 / 圓錐體）
    if (item.primitive3D) {
      const h = Math.max(0.05, item.depth > 0.01 ? item.depth : Math.min(boundsW, boundsD));
      let primGeo: THREE.BufferGeometry;
      if (item.primitive3D === 'sphere') {
        primGeo = new THREE.SphereGeometry(0.5, 36, 24);
        primGeo.scale(boundsW, h, boundsD);
      } else if (item.primitive3D === 'cylinder') {
        primGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 36);
        primGeo.scale(boundsW, h, boundsD);
      } else if (item.primitive3D === 'cone') {
        primGeo = new THREE.ConeGeometry(0.5, 1, 36);
        primGeo.scale(boundsW, h, boundsD);
      } else {
        primGeo = new THREE.BoxGeometry(boundsW, h, boundsD);
      }
      primGeo.translate(centerX, h / 2, centerZ);
      primGeo.computeVertexNormals();
      return primGeo;
    }

    // 2. 路徑跟隨（Follow Me：沿邊線路徑掃掠截面建立 3D 表面）
    if (item.followMeProfile && item.points.length >= 2) {
      const profW = Math.max(0.02, item.followMeProfile.widthCm / 100);
      const profH = Math.max(0.02, (item.depth > 0.02 ? item.depth : item.followMeProfile.heightCm / 100));
      const profile = new THREE.Shape();
      if (item.followMeProfile.shape === 'round') {
        profile.absarc(0, 0, profW / 2, 0, Math.PI * 2, false);
      } else if (item.followMeProfile.shape === 'molding') {
        const hw = profW / 2;
        const hh = profH / 2;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, 0);
        profile.lineTo(hw * 0.45, hh * 0.45);
        profile.lineTo(hw * 0.45, hh);
        profile.lineTo(-hw, hh);
        profile.closePath();
      } else {
        const hw = profW / 2;
        const hh = profH / 2;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, hh);
        profile.lineTo(-hw, hh);
        profile.closePath();
      }

      const pathPts = item.points.map((p) => new THREE.Vector3(p.x, profH / 2, p.y));
      if (!item.isOpenPath && pathPts.length >= 3) {
        pathPts.push(pathPts[0].clone());
      }
      const curvePath = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i < pathPts.length - 1; i++) {
        if (pathPts[i].distanceTo(pathPts[i + 1]) > 1e-4) {
          curvePath.add(new THREE.LineCurve3(pathPts[i], pathPts[i + 1]));
        }
      }
      if (curvePath.curves.length > 0) {
        const sweepGeo = new THREE.ExtrudeGeometry(profile, {
          steps: Math.max(16, curvePath.curves.length * 6),
          bevelEnabled: false,
          extrudePath: curvePath,
        });
        sweepGeo.computeVertexNormals();
        return sweepGeo;
      }
    }

    const thickness = item.wallThickness ?? 0.15;
    const shape = new THREE.Shape();

    if (item.isWall) {
      if (item.isOpenPath) {
        const outline = computeOpenWallOutline(item.points, thickness);
        if (outline.length >= 3) {
          shape.setFromPoints(toOrientedVec2(outline, false));
          shape.closePath();
        }
      } else {
        const { outer, inner } = computeClosedWallRings(item.points, thickness);
        if (outer.length >= 3) {
          shape.setFromPoints(toOrientedVec2(outer, false));
          shape.closePath();

          if (inner.length >= 3) {
            const hole = new THREE.Path();
            hole.setFromPoints(toOrientedVec2(inner, true));
            hole.closePath();
            shape.holes.push(hole);
          }
        }
      }
    } else if (item.isOpenPath) {
      const outline = computeOpenWallOutline(item.points, 0.02);
      if (outline.length >= 3) {
        shape.setFromPoints(toOrientedVec2(outline, false));
        shape.closePath();
      }
    } else if (item.points.length >= 3) {
      shape.setFromPoints(toOrientedVec2(item.points, false));
      shape.closePath();

      if ((item.isSlab || item.isFloorZone) && slabCutHoles.length > 0) {
        for (const holePts of slabCutHoles) {
          if (holePts.length < 3) continue;
          const holePath = new THREE.Path();
          holePath.setFromPoints(toOrientedVec2(holePts, true));
          holePath.closePath();
          shape.holes.push(holePath);
        }
      }
    }

    const bevel =
      !item.isWall && !item.isSlab && !item.isFloorZone
        ? item.bevelSize ?? 0
        : 0;
    const extrudeDepth = item.isWall || item.isSlab || item.isFloorZone
      ? item.depth
      : Math.max(0.004, item.depth);
    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: bevel > 0.001,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
    });
    baseGeo.rotateX(-Math.PI / 2);
    baseGeo.computeVertexNormals();

    if (isOpeningHost(item) && wallOpenings.length > 0) {
      try {
        const evaluator = new Evaluator();
        evaluator.useGroups = false;

        let wallBrush = new Brush(baseGeo);
        wallBrush.updateMatrixWorld(true);

        for (const opening of wallOpenings) {
          const pose = getOpeningWorldPose(opening, item);
          if (!pose) continue;

          const w = opening.widthCm / 100;
          const h = opening.heightCm / 100;
          const sill = opening.sillHeightCm / 100;
          const curvedArc = detectCurvedWallArc(
            item,
            pose.center,
            w,
            pose.wallThickness
          );

          let cutBrush: Brush;
          let cutGeo: THREE.BufferGeometry;
          if (curvedArc) {
            // 圓形／弧形牆：使用精準環形扇區（或弧形拱頂）沿曲率挖洞，不凸出也不誤切鄰牆
            const cutDepth = pose.wallThickness + 0.14;
            cutGeo = createCurvedCutoutGeometry(
              curvedArc,
              sill,
              h,
              cutDepth,
              opening.type === 'wall-opening' && opening.archTop
            );
            cutBrush = new Brush(cutGeo);
          } else {
            // 直牆或非圓形折線牆：維持原有切割邏輯
            const isCurvedOrDense =
              item.points.length >= 8 || pose.segmentLengthMeters < w;
            const cutDepth = isCurvedOrDense
              ? pose.wallThickness + Math.max(0.18, Math.min(0.65, w * 0.35))
              : pose.wallThickness + 0.08;

            cutGeo =
              opening.type === 'wall-opening' && opening.archTop
                ? createArchCutoutGeometry(w, h, cutDepth)
                : new THREE.BoxGeometry(w, h, cutDepth);

            cutBrush = new Brush(cutGeo);
            cutBrush.position.set(pose.center.x, sill + h / 2, pose.center.y);
            cutBrush.rotation.set(0, -pose.angleRad, 0);
          }
          cutBrush.updateMatrixWorld(true);

          const nextBrush = evaluator.evaluate(wallBrush, cutBrush, SUBTRACTION);
          wallBrush.geometry.dispose();
          cutGeo.dispose();
          wallBrush = nextBrush;
          wallBrush.updateMatrixWorld(true);
        }

        wallBrush.geometry.computeVertexNormals();
        return wallBrush.geometry;
      } catch (err) {
        console.error('CSG 牆體挖洞失敗:', err);
        return baseGeo;
      }
    }

    return baseGeo;
  }, [item, wallOpenings, slabCutHoles]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(item.id, Boolean(e.shiftKey || e.ctrlKey || e.metaKey));
  };

  const surfaceTex = useMemo(() => {
    if (!item.materialId) return null;
    return getScaledTexturePair(item.materialId, item.uvScale ?? 1);
  }, [item.materialId, item.uvScale]);

  const surfacePreset = useMemo(() => {
    if (!item.materialId) return null;
    return findMaterialPreset(item.materialId);
  }, [item.materialId]);

  const isGlassWall =
    item.materialId === 'wall-glass-curtain' ||
    item.materialId === 'frosted-glass';
  const effectiveColor =
    surfaceTex &&
    surfacePreset &&
    item.color.toLowerCase() === surfacePreset.baseColor.toLowerCase()
      ? '#ffffff'
      : item.color;
  const effectiveBumpScale = item.bumpScale ?? surfacePreset?.bumpScale ?? 0.015;
  const matKey = `${item.materialKind}-${item.materialId ?? 'solid'}-${Boolean(surfaceTex)}-${isGlassWall}`;

  // 樓板頂面齊平該樓層地板基準高度；分區地板略微抬高 0.004m 避免 Z-fighting
  const localY = item.isSlab
    ? -item.depth
    : item.isFloorZone
      ? floor.flooring.enabled
        ? floor.flooring.thicknessCm / 100 + 0.004
        : 0.004
      : 0;

  return (
    <group
      ref={gizmoGroupRef}
      name={`shape-group-${item.id}`}
      position={[centerX, localY, centerZ]}
      rotation={[item.tiltX ?? 0, 0, item.tiltZ ?? 0]}
      userData={{ origCenterX: centerX, origCenterZ: centerZ }}
    >
      <mesh
        name={item.name}
        geometry={geometry}
        position={[-centerX, 0, -centerZ]}
        castShadow={!isGlassWall}
        receiveShadow
        renderOrder={isGlassWall ? 10 : 0}
        onClick={handleClick}
      >
        {item.materialKind === 'physical' ? (
          <meshPhysicalMaterial
            key={matKey}
            color={effectiveColor}
            map={surfaceTex?.map ?? null}
            bumpMap={surfaceTex?.bumpMap ?? null}
            bumpScale={effectiveBumpScale}
            roughness={item.roughness}
            metalness={item.metalness}
            clearcoat={0.35}
            transparent={isGlassWall}
            opacity={isGlassWall ? (item.materialId === 'frosted-glass' ? 0.58 : 0.35) : 1}
            depthWrite={!isGlassWall}
            side={isGlassWall ? THREE.DoubleSide : THREE.FrontSide}
            wireframe={wireframe}
            emissive={isSelected ? '#312e81' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : 0}
          />
        ) : (
          <meshStandardMaterial
            key={matKey}
            color={effectiveColor}
            map={surfaceTex?.map ?? null}
            bumpMap={surfaceTex?.bumpMap ?? null}
            bumpScale={effectiveBumpScale}
            roughness={item.roughness}
            metalness={item.metalness}
            transparent={isGlassWall}
            opacity={isGlassWall ? (item.materialId === 'frosted-glass' ? 0.58 : 0.35) : 1}
            depthWrite={!isGlassWall}
            side={isGlassWall ? THREE.DoubleSide : THREE.FrontSide}
            wireframe={wireframe}
            emissive={isSelected ? '#312e81' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : 0}
          />
        )}
      </mesh>
    </group>
  );
};

/**
 * 可互動 3D 場景光點燈源（支援選取、位移、旋轉光軸、縮放範圍/光束角）
 */
const SceneLightNode: React.FC<{
  light: SceneLightItem;
  isSelected: boolean;
  showHelper: boolean;
  onSelect: (id: string, shiftKey?: boolean) => void;
  onRegisterObject: (key: string, obj: THREE.Object3D | null) => void;
}> = ({ light, isSelected, showHelper, onSelect, onRegisterObject }) => {
  const groupRef = useRef<THREE.Group>(null);
  const spotTargetRef = useRef<THREE.Object3D>(null);
  const spotLightRef = useRef<THREE.SpotLight>(null);

  useEffect(() => {
    onRegisterObject(`light:${light.id}`, groupRef.current);
    return () => onRegisterObject(`light:${light.id}`, null);
  }, [light.id, onRegisterObject]);

  useEffect(() => {
    if (spotLightRef.current && spotTargetRef.current) {
      spotLightRef.current.target = spotTargetRef.current;
      spotTargetRef.current.updateMatrixWorld();
    }
  }, [light.type, light.enabled, light.rotation]);

  useFrame(() => {
    if (spotLightRef.current && spotTargetRef.current) {
      if (spotLightRef.current.target !== spotTargetRef.current) {
        spotLightRef.current.target = spotTargetRef.current;
      }
      spotTargetRef.current.updateMatrixWorld(true);
    }
  });

  // 雷達錐體長度與半徑隨照射範圍 (distance) 與光束角度 (angleDeg) 即時縮放
  const coneLength = Math.max(0.45, light.distance * 0.35);
  const coneRadius = Math.tan((light.angleDeg * Math.PI) / 180) * coneLength;
  const helperOpacity = Math.min(0.95, 0.32 + light.intensity * 0.04);

  return (
    <group
      ref={groupRef}
      name={`scene-light-${light.id}`}
      position={light.position}
      rotation={light.rotation}
    >
      {showHelper && (
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelect(light.id);
          }}
        >
          <sphereGeometry args={[0.13, 16, 16]} />
          <meshStandardMaterial
            color={light.enabled ? light.color : '#64748b'}
            emissive={light.enabled ? light.color : '#000000'}
            emissiveIntensity={light.enabled ? (isSelected ? 1.8 : 1.1) : 0}
            roughness={0.2}
          />
        </mesh>
      )}

      {showHelper && isSelected && (
        <mesh>
          <sphereGeometry args={[0.2, 12, 12]} />
          <meshBasicMaterial color="#facc15" wireframe />
        </mesh>
      )}

      {light.type === 'spot' && (
        <>
          {showHelper && (
            <group>
              <mesh position={[0, -coneLength / 2, 0]}>
                <coneGeometry args={[coneRadius, coneLength, 20, 1, true]} />
                <meshBasicMaterial
                  color={isSelected ? '#fde047' : light.color}
                  wireframe
                  transparent
                  opacity={isSelected ? helperOpacity : Math.min(0.45, helperOpacity * 0.6)}
                />
              </mesh>
              <mesh position={[0, -coneLength / 2, 0]}>
                <cylinderGeometry args={[0.012, 0.012, coneLength, 6]} />
                <meshBasicMaterial
                  color={isSelected ? '#facc15' : light.color}
                  transparent
                  opacity={isSelected ? 0.85 : 0.45}
                />
              </mesh>
            </group>
          )}
          <object3D ref={spotTargetRef} position={[0, -1, 0]} />
        </>
      )}

      {light.enabled && light.type === 'spot' && (
        <spotLight
          ref={spotLightRef}
          color={light.color}
          intensity={light.intensity * 8}
          distance={light.distance}
          angle={(light.angleDeg * Math.PI) / 180}
          penumbra={light.penumbra}
          decay={1.2}
          castShadow={light.castShadow}
        />
      )}

      {light.enabled && light.type !== 'spot' && (
        <pointLight
          color={light.color}
          intensity={
            light.type === 'area' ? light.intensity * 2.2 : light.intensity * 2.6
          }
          distance={light.distance}
          decay={light.type === 'area' ? 1.0 : 1.5}
          castShadow={light.castShadow}
        />
      )}
    </group>
  );
};

/**
 * 右側 Three.js 3D 即時預覽視窗
 * 規範：
 * 1. 所有樓層 <group>、牆體、門窗、樓板與樓梯電梯統一放在獨立的 <group name="export-root"> 中。
 * 2. 網格地板、座標軸與燈光皆置於 export-root 之外，匯出時嚴禁包含。
 */
/** 從四元數精確萃取水平面繞 Y 軸的旋轉角度（避免 Three.js Euler 超過 ±90° 時翻轉導致角度跳回） */
function getYawFromQuaternion(q: THREE.Quaternion): number {
  const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  return Math.atan2(-xAxis.z, xAxis.x);
}

export const SceneCanvas: React.FC<SceneCanvasProps> = ({
  floors,
  activeFloorId,
  showAllFloors,
  onToggleShowAllFloors,
  shapes,
  openings,
  circulations,
  furnitures,
  importedModels,
  sceneLights = [],
  selectedId,
  selectedOpeningId,
  selectedCirculationId,
  selectedFurnitureId,
  selectedModelId,
  selectedPartId,
  selectedLightId = null,
  selectedIds = [],
  showLightHelpers = true,
  gizmoModeSignal = null,
  tourConfig,
  onExitTour,
  pendingMaterialPaint = null,
  onPaintShape,
  onPaintOpening,
  onPaintFurniture,
  onPaintModelPart,
  onPaintFloorSurface,
  onCancelMaterialPaint,
  showGrid,
  showAxes,
  lightConfig,
  northAngleDeg = 0,
  resolvedTheme = 'dark',
  language = 'zh-TW',
  exportRootRef,
  onSelectShape,
  onSelectShapes,
  onSelectOpening,
  onSelectCirculation,
  onSelectFurniture,
  onSelectModel,
  onSelectLight,
  onUpdateModel,
  onUpdateFurniture,
  onUpdateShape,
  onUpdateShapesBatch,
  onUpdateCirculation,
  onUpdateLight,
  onHideSelected,
  onUnhideLast,
  onShowAll,
  hiddenCount = 0,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rightClickStartRef = useRef<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(
    null
  );
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const cubeRef = useRef<HTMLDivElement>(null);
  const compassRef = useRef<HTMLDivElement>(null);
  const pendingOrbitDeltaRef = useRef({ yaw: 0, pitch: 0 });
  const objectRegistryRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const [tourOpenDoorIds, setTourOpenDoorIds] = useState<Set<string>>(() => new Set());
  const [elevatorTourStates, setElevatorTourStates] = useState<
    Record<string, ElevatorTourState>
  >({});
  const [activeElevatorHud, setActiveElevatorHud] =
    useState<ActiveElevatorHudInfo | null>(null);
  const [targetElevatorFloorSignal, setTargetElevatorFloorSignal] = useState<{
    elevatorId: string;
    offsetY: number;
    nonce: number;
  } | null>(null);

  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [isWireframe, setIsWireframe] = useState(false);

  useEffect(() => {
    if (gizmoModeSignal) {
      setGizmoMode(gizmoModeSignal.mode);
    }
  }, [gizmoModeSignal]);
  const [cameraPresetSignal, setCameraPresetSignal] = useState<{
    preset: CameraViewPreset;
    nonce: number;
  } | null>(null);
  const [, setRegistryTick] = useState(0);

  const registerObject = useCallback(
    (key: string, obj: THREE.Object3D | null) => {
      if (obj) {
        objectRegistryRef.current.set(key, obj);
      } else {
        objectRegistryRef.current.delete(key);
      }
      setRegistryTick((t) => t + 1);
    },
    []
  );

  // 3D 變形工具快捷鍵 (T=位移, R=旋轉, S=比例, Esc=關閉軸桿)
  useEffect(() => {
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
      if (k === 't') setGizmoMode('translate');
      else if (k === 'r') setGizmoMode('rotate');
      else if (k === 's' && !e.ctrlKey && !e.metaKey) setGizmoMode('scale');
      else if (e.key === 'Escape') setGizmoMode('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeGizmoKey = useMemo(() => {
    if (gizmoMode === 'none') return null;
    if (selectedLightId) return `light:${selectedLightId}`;
    if (selectedModelId) {
      return selectedPartId
        ? `part:${selectedModelId}:${selectedPartId}`
        : `model:${selectedModelId}`;
    }
    if (selectedFurnitureId) return `furniture:${selectedFurnitureId}`;
    if (selectedCirculationId) return `circulation:${selectedCirculationId}`;
    if (selectedId) return `shape:${selectedId}`;
    return null;
  }, [
    gizmoMode,
    selectedLightId,
    selectedModelId,
    selectedPartId,
    selectedFurnitureId,
    selectedCirculationId,
    selectedId,
  ]);

  const activeGizmoTarget = activeGizmoKey
    ? objectRegistryRef.current.get(activeGizmoKey) ?? null
    : null;

  // 若當前選取的造型屬於群組，記錄群組 ID 以同步高亮與拖曳
  const activeShapeGroupId = useMemo(() => {
    if (!selectedId) return null;
    const found = shapes.find((s) => s.id === selectedId);
    return found?.groupId ?? null;
  }, [selectedId, shapes]);

  const dragGroupSnapshotsRef = useRef<
    Array<{
      id: string;
      obj: THREE.Object3D;
      origX: number;
      origY: number;
      origZ: number;
    }>
  >([]);

  const handleGizmoDragStart = useCallback(() => {
    if (orbitRef.current) orbitRef.current.enabled = false;
    dragGroupSnapshotsRef.current = [];

    if (selectedId && activeShapeGroupId && activeGizmoTarget) {
      const members = shapes.filter(
        (s) => s.groupId === activeShapeGroupId && s.id !== selectedId
      );
      for (const m of members) {
        const obj = objectRegistryRef.current.get(`shape:${m.id}`);
        if (obj) {
          dragGroupSnapshotsRef.current.push({
            id: m.id,
            obj,
            origX: obj.position.x,
            origY: obj.position.y,
            origZ: obj.position.z,
          });
        }
      }
    }
  }, [selectedId, activeShapeGroupId, activeGizmoTarget, shapes]);

  const handleGizmoObjectChange = useCallback(() => {
    if (!activeGizmoTarget) return;

    // 若目前拖曳的是該樓層唯一的封閉牆體（或全部封閉牆體都在同一群組），同步即時旋轉/移動對應樓層地板與天花板
    if (selectedId) {
      const targetShape = shapes.find((s) => s.id === selectedId);
      if (targetShape && targetShape.isWall && !targetShape.isOpenPath) {
        const floorId = targetShape.floorId ?? floors[0]?.id;
        if (floorId) {
          const closedWallsOnFloor = shapes.filter(
            (s) =>
              (s.floorId ?? floors[0]?.id) === floorId &&
              s.isWall &&
              !s.isOpenPath &&
              s.points.length >= 3 &&
              !s.hidden
          );
          const allControlled =
            closedWallsOnFloor.length > 0 &&
            closedWallsOnFloor.every(
              (w) =>
                w.id === selectedId ||
                Boolean(activeShapeGroupId && w.groupId === activeShapeGroupId)
            );
          if (allControlled) {
            const origCx = (activeGizmoTarget.userData.origCenterX as number | undefined) ?? 0;
            const origCz = (activeGizmoTarget.userData.origCenterZ as number | undefined) ?? 0;
            const dx = activeGizmoTarget.position.x - origCx;
            const dz = activeGizmoTarget.position.z - origCz;
            for (const kind of ['flooring', 'ceiling'] as const) {
              const surfObj = objectRegistryRef.current.get(`floorSurface:${floorId}:${kind}`);
              if (surfObj) {
                const sCx = (surfObj.userData.origCenterX as number | undefined) ?? origCx;
                const sCz = (surfObj.userData.origCenterZ as number | undefined) ?? origCz;
                surfObj.position.set(sCx + dx, 0, sCz + dz);
                surfObj.quaternion.copy(activeGizmoTarget.quaternion);
                surfObj.scale.copy(activeGizmoTarget.scale);
              }
            }
          }
        }
      }
    }

    if (dragGroupSnapshotsRef.current.length === 0) return;
    const origCx = (activeGizmoTarget.userData.origCenterX as number | undefined) ?? 0;
    const origCz = (activeGizmoTarget.userData.origCenterZ as number | undefined) ?? 0;
    const dx = activeGizmoTarget.position.x - origCx;
    const dz = activeGizmoTarget.position.z - origCz;
    const rotY = getYawFromQuaternion(activeGizmoTarget.quaternion);
    const sx = activeGizmoTarget.scale.x;
    const sy = activeGizmoTarget.scale.y;
    const sz = activeGizmoTarget.scale.z;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    for (const snap of dragGroupSnapshotsRef.current) {
      const relX = (snap.origX - origCx) * sx;
      const relZ = (snap.origZ - origCz) * sz;
      const rotRelX = relX * cosR + relZ * sinR;
      const rotRelZ = -relX * sinR + relZ * cosR;
      snap.obj.position.set(
        origCx + dx + rotRelX,
        snap.origY,
        origCz + dz + rotRelZ
      );
      snap.obj.rotation.set(0, rotY, 0);
      snap.obj.scale.set(sx, sy, sz);
    }
  }, [activeGizmoTarget, selectedId, activeShapeGroupId, shapes, floors]);

  const handleGizmoCommit = useCallback(() => {
    if (!activeGizmoTarget) return;

    if (selectedLightId && onUpdateLight) {
      const light = sceneLights.find((l) => l.id === selectedLightId);
      if (!light) return;
      const sx = activeGizmoTarget.scale.x;
      const sy = activeGizmoTarget.scale.y;
      const sz = activeGizmoTarget.scale.z;
      const avgScale = (sx + sy + sz) / 3;
      const xzScale = (sx + sz) / 2;
      onUpdateLight(light.id, {
        position: [
          Number(activeGizmoTarget.position.x.toFixed(3)),
          Number(activeGizmoTarget.position.y.toFixed(3)),
          Number(activeGizmoTarget.position.z.toFixed(3)),
        ],
        rotation: [
          Number(activeGizmoTarget.rotation.x.toFixed(3)),
          Number(activeGizmoTarget.rotation.y.toFixed(3)),
          Number(activeGizmoTarget.rotation.z.toFixed(3)),
        ],
        distance: Number(
          Math.max(1, Math.min(30, light.distance * avgScale)).toFixed(2)
        ),
        angleDeg:
          light.type === 'spot'
            ? Math.round(Math.max(10, Math.min(80, light.angleDeg * xzScale)))
            : light.angleDeg,
      });
      activeGizmoTarget.scale.set(1, 1, 1);
      return;
    }

    if (selectedModelId) {
      const model = importedModels.find((m) => m.id === selectedModelId);
      if (!model) return;

      if (selectedPartId) {
        const origPos = activeGizmoTarget.userData.origPos as
          | THREE.Vector3
          | undefined;
        const origRot = activeGizmoTarget.userData.origRot as
          | THREE.Euler
          | undefined;
        const origScale = activeGizmoTarget.userData.origScale as
          | THREE.Vector3
          | undefined;

        const prevAll = model.partOverrides ?? {};
        const prevPart = prevAll[selectedPartId] ?? {};
        onUpdateModel(model.id, {
          partOverrides: {
            ...prevAll,
            [selectedPartId]: {
              ...prevPart,
              positionOffset: origPos
                ? [
                    Number((activeGizmoTarget.position.x - origPos.x).toFixed(3)),
                    Number((activeGizmoTarget.position.y - origPos.y).toFixed(3)),
                    Number((activeGizmoTarget.position.z - origPos.z).toFixed(3)),
                  ]
                : [0, 0, 0],
              rotationOffset: origRot
                ? [
                    Number((activeGizmoTarget.rotation.x - origRot.x).toFixed(3)),
                    Number((activeGizmoTarget.rotation.y - origRot.y).toFixed(3)),
                    Number((activeGizmoTarget.rotation.z - origRot.z).toFixed(3)),
                  ]
                : [0, 0, 0],
              scaleFactor: origScale
                ? [
                    Number((activeGizmoTarget.scale.x / Math.max(0.01, origScale.x)).toFixed(3)),
                    Number((activeGizmoTarget.scale.y / Math.max(0.01, origScale.y)).toFixed(3)),
                    Number((activeGizmoTarget.scale.z / Math.max(0.01, origScale.z)).toFixed(3)),
                  ]
                : [1, 1, 1],
            },
          },
        });
      } else {
        const sx = Math.max(0.01, Number(activeGizmoTarget.scale.x.toFixed(3)));
        const sy = Math.max(0.01, Number(activeGizmoTarget.scale.y.toFixed(3)));
        const sz = Math.max(0.01, Number(activeGizmoTarget.scale.z.toFixed(3)));
        const avgScale = (sx + sy + sz) / 3;
        const yaw = getYawFromQuaternion(activeGizmoTarget.quaternion);
        onUpdateModel(model.id, {
          position: {
            x: Number(activeGizmoTarget.position.x.toFixed(3)),
            y: Number(activeGizmoTarget.position.z.toFixed(3)),
          },
          rotationDeg: Math.round((-yaw * 180) / Math.PI),
          scale: Math.max(0.01, Number(avgScale.toFixed(3))),
          scaleX: sx,
          scaleY: sy,
          scaleZ: sz,
        });
      }
      return;
    }

    if (selectedFurnitureId && onUpdateFurniture) {
      const fur = furnitures.find((f) => f.id === selectedFurnitureId);
      if (!fur) return;
      const yaw = getYawFromQuaternion(activeGizmoTarget.quaternion);
      onUpdateFurniture(fur.id, {
        position: {
          x: Number(activeGizmoTarget.position.x.toFixed(3)),
          y: Number(activeGizmoTarget.position.z.toFixed(3)),
        },
        rotationDeg: Math.round((-yaw * 180) / Math.PI),
        widthCm: Math.max(20, Math.round(fur.widthCm * activeGizmoTarget.scale.x)),
        heightCm: Math.max(20, Math.round(fur.heightCm * activeGizmoTarget.scale.y)),
        depthCm: Math.max(20, Math.round(fur.depthCm * activeGizmoTarget.scale.z)),
      });
      activeGizmoTarget.scale.set(1, 1, 1);
      return;
    }

    if (selectedCirculationId && onUpdateCirculation) {
      const circ = circulations.find((c) => c.id === selectedCirculationId);
      if (!circ) return;
      const yaw = getYawFromQuaternion(activeGizmoTarget.quaternion);
      onUpdateCirculation(circ.id, {
        position: {
          x: Number(activeGizmoTarget.position.x.toFixed(3)),
          y: Number(activeGizmoTarget.position.z.toFixed(3)),
        },
        rotationDeg: Math.round((-yaw * 180) / Math.PI),
        widthCm: Math.max(40, Math.round(circ.widthCm * activeGizmoTarget.scale.x)),
        treadDepthCm: Math.max(18, Math.round(circ.treadDepthCm * activeGizmoTarget.scale.z)),
      });
      activeGizmoTarget.scale.set(1, 1, 1);
      return;
    }

    if (selectedId && (onUpdateShapesBatch || onUpdateShape)) {
      const shape = shapes.find((s) => s.id === selectedId);
      if (!shape) return;
      const origCx = (activeGizmoTarget.userData.origCenterX as number | undefined) ?? 0;
      const origCz = (activeGizmoTarget.userData.origCenterZ as number | undefined) ?? 0;
      const dx = activeGizmoTarget.position.x - origCx;
      const dz = activeGizmoTarget.position.z - origCz;
      const euler = new THREE.Euler().setFromQuaternion(
        activeGizmoTarget.quaternion,
        'YXZ'
      );
      const rotY = euler.y;
      const nextTiltX = Math.abs(euler.x) < 1e-4 ? 0 : Number(euler.x.toFixed(4));
      const nextTiltZ = Math.abs(euler.z) < 1e-4 ? 0 : Number(euler.z.toFixed(4));
      const sx = activeGizmoTarget.scale.x;
      const sy = activeGizmoTarget.scale.y;
      const sz = activeGizmoTarget.scale.z;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      const groupMembers = shape.groupId
        ? shapes.filter((s) => s.groupId === shape.groupId)
        : [shape];

      const updates = groupMembers.map((member) => {
        const nextPoints = member.points.map((pt) => {
          const lx = (pt.x - origCx) * sx;
          const lz = (pt.y - origCz) * sz;
          const rx = lx * cosR + lz * sinR;
          const rz = -lx * sinR + lz * cosR;
          return {
            x: Number((origCx + dx + rx).toFixed(4)),
            y: Number((origCz + dz + rz).toFixed(4)),
          };
        });
        const patch: Partial<Shape2DItem> = {
          points: nextPoints,
          tiltX: nextTiltX,
          tiltZ: nextTiltZ,
        };
        if (Math.abs(sy - 1) > 0.005) {
          const baseDepth = member.depth < 0.02 ? 0.5 : member.depth;
          patch.depth = Math.max(0, Number((baseDepth * sy).toFixed(3)));
        }
        return { id: member.id, patch };
      });

      if (onUpdateShapesBatch) {
        onUpdateShapesBatch(updates);
      } else if (onUpdateShape && updates[0]) {
        onUpdateShape(updates[0].id, updates[0].patch);
      }

      activeGizmoTarget.rotation.set(nextTiltX, 0, nextTiltZ);
      activeGizmoTarget.scale.set(1, 1, 1);
      for (const snap of dragGroupSnapshotsRef.current) {
        snap.obj.rotation.set(nextTiltX, 0, nextTiltZ);
        snap.obj.scale.set(1, 1, 1);
      }
      dragGroupSnapshotsRef.current = [];
    }
  }, [
    activeGizmoTarget,
    selectedModelId,
    selectedPartId,
    selectedFurnitureId,
    selectedCirculationId,
    selectedId,
    importedModels,
    furnitures,
    circulations,
    shapes,
    onUpdateModel,
    onUpdateFurniture,
    onUpdateCirculation,
    onUpdateShape,
    onUpdateShapesBatch,
  ]);

  const lightPosition = useMemo<[number, number, number]>(() => {
    const dist = 16;
    const az = ((lightConfig.azimuthDeg + northAngleDeg) * Math.PI) / 180;
    const el = (lightConfig.elevationDeg * Math.PI) / 180;
    return [
      dist * Math.cos(el) * Math.cos(az),
      dist * Math.sin(el),
      dist * Math.cos(el) * Math.sin(az),
    ];
  }, [lightConfig.azimuthDeg, lightConfig.elevationDeg, northAngleDeg]);

  // 依據各樓層計算自動樓板（2F 以上若尚未手動建置樓板則依外牆輪廓自動生成）
  const autoSlabsByFloorId = useMemo(() => {
    const map = new Map<string, Shape2DItem>();
    for (const floor of floors) {
      if (floor.levelIndex <= 0) continue;
      const hasManualSlab = shapes.some(
        (s) => s.isSlab && (s.floorId ?? floors[0]?.id) === floor.id
      );
      if (hasManualSlab) continue;

      const contour = computeAutoSlabContour(shapes, floors, floor);
      if (!contour) continue;

      map.set(floor.id, {
        id: `auto-slab-${floor.id}`,
        name: `${floor.name} 自動樓板`,
        type: 'rectangle',
        points: contour,
        depth: floor.slabThicknessCm / 100,
        color: '#64748b',
        materialKind: 'standard',
        roughness: 0.85,
        metalness: 0.05,
        floorId: floor.id,
        isWall: false,
        isOpenPath: false,
        isSlab: true,
      });
    }
    return map;
  }, [floors, shapes]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none bg-slate-950"
      style={{
        cursor: pendingMaterialPaint
          ? getPaintBrushCursor(pendingMaterialPaint.color)
          : undefined,
      }}
      onPointerDown={(e) => {
        if (e.button === 2) {
          rightClickStartRef.current = { x: e.clientX, y: e.clientY };
        } else if (contextMenu) {
          const target = e.target as HTMLElement;
          if (!target.closest('[data-scene-context-menu]')) {
            setContextMenu(null);
          }
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (pendingMaterialPaint) {
          onCancelMaterialPaint?.();
          return;
        }
        const start = rightClickStartRef.current;
        rightClickStartRef.current = null;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          // 右鍵拖曳平移視角時不彈出選單
          return;
        }
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const menuW = 196;
        const menuH = 132;
        const lx = Math.max(8, Math.min(rect.width - menuW - 8, e.clientX - rect.left));
        const ly = Math.max(8, Math.min(rect.height - menuH - 8, e.clientY - rect.top));
        setContextMenu({ x: lx, y: ly });
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true }}
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
        camera={{ position: [7, 7, 7], fov: 45, near: 0.1, far: 120 }}
        onPointerMissed={() => {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectCirculation(null);
          onSelectFurniture(null);
          onSelectModel(null, null);
          onSelectLight?.(null);
        }}
      >
        <CanvasResizeSync containerRef={containerRef} />
        <CameraPresetSync
          presetSignal={cameraPresetSignal}
          orbitRef={orbitRef}
          exportRootRef={exportRootRef}
          cubeRef={cubeRef}
          compassRef={compassRef}
          pendingOrbitDeltaRef={pendingOrbitDeltaRef}
          northAngleDeg={northAngleDeg}
        />

        {/* 背景與基礎燈光（不屬於 export-root） */}
        <color
          attach="background"
          args={[resolvedTheme === 'light' ? '#e2e8f0' : '#0f172a']}
        />
        <ambientLight intensity={lightConfig.ambientIntensity ?? 0.55} />
        <directionalLight
          position={lightPosition}
          intensity={lightConfig.sunIntensity ?? 1.25}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
        />
        <Environment preset="apartment" />

        {/* 自訂場景光點燈源（不屬於 export-root，支援選取與 3D 光軸 Gizmo） */}
        {sceneLights.map((light) => (
          <SceneLightNode
            key={light.id}
            light={light}
            isSelected={light.id === selectedLightId}
            showHelper={showLightHelpers}
            onSelect={(id) => {
              onSelectShape(null);
              onSelectOpening(null);
              onSelectCirculation(null);
              onSelectFurniture(null);
              onSelectModel(null, null);
              onSelectLight?.(id);
            }}
            onRegisterObject={registerObject}
          />
        ))}

        {/* 地面網格輔助線與座標軸（不屬於 export-root） */}
        {showGrid && (
          <Grid
            args={[20, 20]}
            cellSize={0.5}
            cellThickness={0.6}
            cellColor={resolvedTheme === 'light' ? '#cbd5e1' : '#334155'}
            sectionSize={1}
            sectionThickness={1.2}
            sectionColor={resolvedTheme === 'light' ? '#94a3b8' : '#64748b'}
            fadeDistance={24}
            fadeStrength={1}
            position={[0, 0.001, 0]}
          />
        )}
        {showAxes && <axesHelper args={[3]} />}

        {/* 獨立的匯出根節點：依樓層垂直疊加 */}
        <group
          name="export-root"
          ref={exportRootRef}
          userData={{ sceneLights, lightConfig }}
        >
          {floors.map((floor) => {
            const elevY = getFloorElevationM(floors, floor.id);
            const isFloorVisible =
              floor.visible && (showAllFloors || floor.id === activeFloorId);

            const floorShapes = shapes.filter(
              (s) => (s.floorId ?? floors[0]?.id) === floor.id
            );
            const autoSlab = autoSlabsByFloorId.get(floor.id);
            const allFloorShapes = autoSlab
              ? [...floorShapes, autoSlab]
              : floorShapes;

            const floorOpenings = openings.filter((op) =>
              floorShapes.some((s) => s.id === op.wallId)
            );
            const surfaceContour = computeAutoSlabContour(
              shapes,
              floors,
              floor
            );
            const closedFloorWalls = floorShapes.filter(
              (s) => s.isWall && !s.isOpenPath && s.points.length >= 3 && !s.hidden
            );
            const firstClosedWall = closedFloorWalls[0];
            const shareFloorTilt =
              closedFloorWalls.length > 0 &&
              closedFloorWalls.every(
                (w) =>
                  Math.abs((w.tiltX ?? 0) - (firstClosedWall.tiltX ?? 0)) < 1e-4 &&
                  Math.abs((w.tiltZ ?? 0) - (firstClosedWall.tiltZ ?? 0)) < 1e-4
              );
            const floorTiltX = shareFloorTilt ? (firstClosedWall.tiltX ?? 0) : 0;
            const floorTiltZ = shareFloorTilt ? (firstClosedWall.tiltZ ?? 0) : 0;

            return (
              <group
                key={floor.id}
                name={floor.name}
                position={[0, elevY, 0]}
                visible={isFloorVisible}
              >
                {/* 樓層獨立地板層與天花板層（自動避讓樓梯井/電梯井開孔，並隨封閉牆體同步 3D 傾斜） */}
                {surfaceContour && (
                  <>
                    <FloorSurfaceMesh
                      kind="flooring"
                      floor={floor}
                      floors={floors}
                      elevY={elevY}
                      contour={surfaceContour}
                      circulations={circulations}
                      tiltX={floorTiltX}
                      tiltZ={floorTiltZ}
                      onRegisterObject={registerObject}
                      onPaint={
                        pendingMaterialPaint && onPaintFloorSurface
                          ? () => onPaintFloorSurface(floor.id, 'flooring')
                          : undefined
                      }
                    />
                    <FloorSurfaceMesh
                      kind="ceiling"
                      floor={floor}
                      floors={floors}
                      elevY={elevY}
                      contour={surfaceContour}
                      circulations={circulations}
                      tiltX={floorTiltX}
                      tiltZ={floorTiltZ}
                      onRegisterObject={registerObject}
                      onPaint={
                        pendingMaterialPaint && onPaintFloorSurface
                          ? () => onPaintFloorSurface(floor.id, 'ceiling')
                          : undefined
                      }
                    />
                  </>
                )}

                {/* 樓層屋頂結構 */}
                <RoofMesh floor={floor} floorShapes={floorShapes} />

                {allFloorShapes.map((item) => {
                  if (item.hidden || item.isAnnotation) return null;
                  const validCount = item.isOpenPath ? 2 : 3;
                  if (item.points.length < validCount) return null;
                  const wallOpenings = isOpeningHost(item)
                    ? floorOpenings.filter((o) => o.wallId === item.id)
                    : [];
                  return (
                    <ExtrudedShapeMesh
                      key={item.id}
                      item={item}
                      floor={floor}
                      floors={floors}
                      circulations={circulations}
                      wallOpenings={wallOpenings}
                      isSelected={
                        item.id === selectedId ||
                        selectedIds.includes(item.id) ||
                        Boolean(
                          activeShapeGroupId &&
                            item.groupId === activeShapeGroupId
                        )
                      }
                      wireframe={isWireframe}
                      onRegisterObject={registerObject}
                      onSelect={(id, shiftKey) => {
                        if (pendingMaterialPaint && onPaintShape) {
                          onPaintShape(id);
                          return;
                        }
                        onSelectOpening(null);
                        onSelectCirculation(null);
                        onSelectFurniture(null);
                        if (shiftKey && onSelectShapes) {
                          const targetObj = shapes.find((s) => s.id === id);
                          const targetIds = targetObj?.groupId
                            ? shapes
                                .filter((s) => s.groupId === targetObj.groupId && !s.hidden)
                                .map((s) => s.id)
                            : [id];
                          const currentSet = new Set(
                            selectedIds.length ? selectedIds : selectedId ? [selectedId] : []
                          );
                          const allIn = targetIds.every((tid) => currentSet.has(tid));
                          if (allIn) {
                            targetIds.forEach((tid) => currentSet.delete(tid));
                          } else {
                            targetIds.forEach((tid) => currentSet.add(tid));
                          }
                          onSelectShapes(Array.from(currentSet));
                        } else {
                          onSelectModel(null, null);
                          onSelectShape(id);
                        }
                      }}
                    />
                  );
                })}

                {floorOpenings.map((opening) => {
                  const wall = floorShapes.find((s) => s.id === opening.wallId);
                  if (!wall || !isOpeningHost(wall)) return null;
                  return (
                    <OpeningMesh
                      key={opening.id}
                      opening={opening}
                      wall={wall}
                      isSelected={opening.id === selectedOpeningId}
                      isTourOpen={tourOpenDoorIds.has(opening.id)}
                      onSelect={(id) => {
                        if (pendingMaterialPaint && onPaintOpening) {
                          onPaintOpening(id);
                          return;
                        }
                        onSelectShape(null);
                        onSelectCirculation(null);
                        onSelectFurniture(null);
                        onSelectModel(null, null);
                        onSelectOpening(id);
                      }}
                    />
                  );
                })}

                {/* 該樓層室內家具 */}
                {furnitures
                  .filter((f) => f.floorId === floor.id)
                  .map((fur) => (
                    <FurnitureMesh
                      key={fur.id}
                      item={fur}
                      floor={floor}
                      isSelected={fur.id === selectedFurnitureId}
                      wireframe={isWireframe}
                      onRegisterObject={registerObject}
                      onSelect={(id) => {
                        if (pendingMaterialPaint && onPaintFurniture) {
                          onPaintFurniture(id);
                          return;
                        }
                        onSelectShape(null);
                        onSelectOpening(null);
                        onSelectCirculation(null);
                        onSelectModel(null, null);
                        onSelectFurniture(id);
                      }}
                    />
                  ))}

                {/* 匯入的外部 3D 模型（支援動畫與子組件單獨選取編輯） */}
                {importedModels
                  .filter((m) => m.floorId === floor.id)
                  .map((model) => (
                    <ImportedModelMesh
                      key={model.id}
                      item={model}
                      floor={floor}
                      isSelected={model.id === selectedModelId}
                      selectedPartId={selectedPartId}
                      wireframe={isWireframe}
                      isPainting={Boolean(pendingMaterialPaint)}
                      onRegisterObject={registerObject}
                      onPartsDetected={(id, parts) =>
                        onUpdateModel(id, { parts })
                      }
                      onSelect={(id, partId, shiftKey) => {
                        if (pendingMaterialPaint && onPaintModelPart) {
                          onPaintModelPart(id, partId ?? null);
                          return;
                        }
                        onSelectOpening(null);
                        onSelectCirculation(null);
                        onSelectFurniture(null);
                        if (shiftKey) {
                          if (selectedModelId === id) {
                            onSelectModel(null, null);
                          } else {
                            onSelectModel(id, partId ?? null);
                          }
                        } else {
                          onSelectShape(null);
                          onSelectModel(id, partId ?? null);
                        }
                      }}
                      onSyncTime={(id, time, duration) =>
                        onUpdateModel(id, { currentTime: time, duration })
                      }
                    />
                  ))}
              </group>
            );
          })}

          {/* 樓梯與電梯（內部已依樓層基準高度定位） */}
          {circulations.map((item) => {
            const floor = floors.find((f) => f.id === item.floorId);
            const isVisible =
              (floor?.visible ?? true) &&
              (showAllFloors ||
                item.floorId === activeFloorId ||
                item.type === 'elevator');
            if (!isVisible) return null;

            return (
              <CirculationMesh
                key={item.id}
                item={item}
                floors={floors}
                isSelected={item.id === selectedCirculationId}
                wireframe={isWireframe}
                elevatorTourState={elevatorTourStates[item.id]}
                onRegisterObject={registerObject}
                onSelect={(id) => {
                  onSelectShape(null);
                  onSelectOpening(null);
                  onSelectFurniture(null);
                  onSelectModel(null, null);
                  onSelectCirculation(id);
                }}
              />
            );
          })}
        </group>

        {/* 3D 導覽透明人體模型與門／電梯／樓梯互動控制（置於 export-root 之外） */}
        {tourConfig && (
          <TourController
            config={tourConfig}
            floors={floors}
            shapes={shapes}
            openings={openings}
            circulations={circulations}
            exportRootRef={exportRootRef}
            orbitRef={orbitRef}
            targetElevatorFloorSignal={targetElevatorFloorSignal}
            onOpenDoorsChange={setTourOpenDoorIds}
            onElevatorStatesChange={setElevatorTourStates}
            onActiveElevatorHudChange={setActiveElevatorHud}
          />
        )}

        {/* 3D 變形軸桿 Gizmo（置於 export-root 之外，匯出時絕對不會被包含） */}
        {activeGizmoTarget && gizmoMode !== 'none' && !tourConfig?.active && (
          <TransformControls
            object={activeGizmoTarget}
            mode={gizmoMode}
            size={0.85}
            onMouseDown={handleGizmoDragStart}
            onObjectChange={handleGizmoObjectChange}
            onMouseUp={() => {
              if (orbitRef.current) orbitRef.current.enabled = true;
              handleGizmoCommit();
            }}
          />
        )}

        <OrbitControls
          ref={orbitRef}
          makeDefault
          enabled={
            !tourConfig?.active ||
            (tourConfig.perspective === 'third-person' &&
              tourConfig.motionMode === 'look')
          }
          enableDamping
          dampingFactor={0.08}
          touches={{
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_PAN,
          }}
          minPolarAngle={0}
          maxPolarAngle={Math.PI - 0.05}
        />
      </Canvas>

      {/* 導覽進行中浮動提示條（一鍵退出並恢復 3D 編輯） */}
      {tourConfig?.active && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-sky-400/50 bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-medium text-sky-200 shadow-xl backdrop-blur-md">
          <span>
            {language === 'en-US'
              ? tourConfig.motionMode === 'look'
                ? '3D Tour (Look) · Drag or WASD'
                : '3D Tour (Walk) · WASD + Drag'
              : tourConfig.motionMode === 'look'
                ? '3D 導覽中（環視）· 滑鼠拖曳或 WASD'
                : '3D 導覽中（走路）· WASD 移動'}
          </span>
          {onExitTour && (
            <button
              type="button"
              onClick={onExitTour}
              className="pointer-events-auto rounded-full bg-rose-500/85 px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-rose-500"
            >
              {language === 'en-US' ? 'Exit Tour (N)' : '結束導覽 (N)'}
            </button>
          )}
        </div>
      )}

      {/* 進入電梯時自動彈出的樓層選擇 HUD（由上到下排列，支援滑鼠與觸控點擊） */}
      {tourConfig?.active && activeElevatorHud && (
        <div
          className="absolute right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-1.5 rounded-2xl border border-sky-400/50 bg-slate-900/90 p-2.5 shadow-2xl backdrop-blur-md"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="border-b border-slate-700/80 pb-1 text-center text-[10px] font-semibold tracking-wider text-sky-300">
            {language === 'en-US' ? 'ELEVATOR' : '電梯樓層'}
          </div>
          <div className="flex flex-col gap-1.5">
            {activeElevatorHud.floorOptions.map((opt) => {
              const isCurrent = opt.levelIndex === activeElevatorHud.currentLevelIndex;
              return (
                <button
                  key={opt.levelIndex}
                  type="button"
                  onClick={() =>
                    setTargetElevatorFloorSignal({
                      elevatorId: activeElevatorHud.elevatorId,
                      offsetY: opt.offsetY,
                      nonce: Date.now(),
                    })
                  }
                  className={`flex h-9 min-w-[54px] items-center justify-center rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                    isCurrent
                      ? 'border-sky-400 bg-sky-500 text-white shadow-md shadow-sky-500/30'
                      : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:border-sky-400/70 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3D 瀏覽器右上角視角導覽方塊 (ViewCube + 小房子回透視原點 + 東南西北羅盤) */}
      <ViewCube
        cubeRef={cubeRef}
        compassRef={compassRef}
        language={language}
        onSelectPreset={(preset) => {
          if (tourConfig?.active) onExitTour?.();
          setCameraPresetSignal((prev) => ({
            preset,
            nonce: (prev?.nonce ?? 0) + 1,
          }));
        }}
        onOrbitDelta={(yawDelta, pitchDelta) => {
          if (tourConfig?.active) onExitTour?.();
          pendingOrbitDeltaRef.current.yaw += yawDelta;
          pendingOrbitDeltaRef.current.pitch += pitchDelta;
        }}
      />

      {/* 3D 動畫時間軸控制條（選取包含動畫的匯入模型時自動顯示） */}
      <AnimationControlBar
        model={importedModels.find((m) => m.id === selectedModelId) ?? null}
        onUpdateModel={onUpdateModel}
      />

      {/* 3D 視窗右鍵快捷選單（隱藏選取物件 / 恢復上一個 / 全部顯示） */}
      {contextMenu && (
        <div
          data-scene-context-menu
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="absolute z-40 w-48 space-y-1 rounded-xl border border-slate-700/90 bg-slate-900/95 p-1.5 text-xs text-slate-200 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            disabled={!(selectedId || selectedIds.length > 0 || selectedModelId)}
            onClick={() => {
              onHideSelected?.();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="flex items-center gap-2">
              <EyeOff className="h-3.5 w-3.5 text-amber-400" />
              {selectedModelId && selectedPartId
                ? language === 'en-US'
                  ? 'Hide Part'
                  : '隱藏此零件'
                : language === 'en-US'
                  ? 'Hide Selected'
                  : '隱藏選取物件'}
            </span>
            <span className="font-mono text-[9px] text-slate-400">Alt+H</span>
          </button>

          <button
            type="button"
            disabled={hiddenCount === 0}
            onClick={() => {
              onUnhideLast?.();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="flex items-center gap-2">
              <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
              {language === 'en-US' ? 'Restore Last' : '恢復上一個隱藏'}
            </span>
            {hiddenCount > 0 && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                {hiddenCount}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={hiddenCount === 0}
            onClick={() => {
              onShowAll?.();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              {language === 'en-US' ? 'Show All Hidden' : '全部顯示'}
            </span>
          </button>
        </div>
      )}

      {/* 3D 場景下方中央編輯工具列：隨點選 3D 物件自動顯示（位移 / 旋轉 / 比例 / 線框） */}
      {(selectedId ||
        selectedOpeningId ||
        selectedCirculationId ||
        selectedFurnitureId ||
        selectedModelId ||
        selectedLightId) && (
        <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              if (tourConfig?.active) onExitTour?.();
              setGizmoMode('translate');
            }}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              gizmoMode === 'translate'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="3D 位移 (T)"
          >
            <Move className="h-3.5 w-3.5" />
            <span>{I18N[language].gizmoMove}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (tourConfig?.active) onExitTour?.();
              setGizmoMode('rotate');
            }}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              gizmoMode === 'rotate'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="3D 旋轉 (R)"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>{I18N[language].gizmoRotate}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (tourConfig?.active) onExitTour?.();
              setGizmoMode('scale');
            }}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              gizmoMode === 'scale'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="3D 比例縮放 (S)"
          >
            <Scaling className="h-3.5 w-3.5" />
            <span>{I18N[language].gizmoScale}</span>
          </button>

          <div className="mx-0.5 h-4 w-px bg-slate-700/80" />

          <button
            type="button"
            onClick={() => setIsWireframe((v) => !v)}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              isWireframe
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="切換 3D 線框檢視"
          >
            <Grid3x3 className="h-3.5 w-3.5" />
            <span>{I18N[language].gizmoWireframe}</span>
          </button>
        </div>
      )}

      {/* 空狀態提示 */}
      {shapes.length === 0 &&
        circulations.length === 0 &&
        importedModels.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-4 py-3 text-center text-xs text-slate-300 backdrop-blur">
            {language === 'en-US' ? (
              <>
                Draw shapes or walls on the 2D canvas on the left,
                <br />
                and multi-floor 3D models will update here in real time.
              </>
            ) : (
              <>
                請在左側 2D 畫布繪製圖形或建築牆體，
                <br />
                右側將即時透過 ExtrudeGeometry 生成多樓層 3D 立體模型。
              </>
            )}
          </div>
        </div>
      )}

      {/* 3D 視窗角落快速切換鈕：顯示全部樓層 vs 僅顯示目前編輯樓層（一鍵掀頂） */}
      <button
        type="button"
        onClick={onToggleShowAllFloors}
        className={`absolute bottom-11 left-3 z-10 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md transition ${
          showAllFloors
            ? 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
            : 'border-amber-500/60 bg-amber-600/90 text-white hover:bg-amber-500'
        }`}
        title="切換顯示全部樓層或僅檢視目前樓層（一鍵掀頂）"
      >
        {showAllFloors ? (
          <>
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            <span>{I18N[language].showAllFloors}</span>
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5" />
            <span>{I18N[language].showCurrentFloorOnly}</span>
          </>
        )}
      </button>

      <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-md bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur 2xl:block">
        {I18N[language].hint3D}
      </div>
    </div>
  );
};
