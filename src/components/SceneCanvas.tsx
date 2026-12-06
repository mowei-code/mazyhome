import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Grid, OrbitControls } from '@react-three/drei';
import { Eye, Layers } from 'lucide-react';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type {
  FloorLevel,
  FurnitureItem,
  LightConfig,
  OpeningItem,
  Point2D,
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
import { getOpeningWorldPose } from '../utils/openingPlacement';
import { CirculationMesh } from './CirculationMesh';
import { FurnitureMesh } from './FurnitureMesh';
import { OpeningMesh } from './OpeningMesh';
import { RoofMesh } from './RoofMesh';

interface SceneCanvasProps {
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  onToggleShowAllFloors: () => void;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  selectedId: string | null;
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
  selectedFurnitureId: string | null;
  showGrid: boolean;
  showAxes: boolean;
  lightConfig: LightConfig;
  exportRootRef: React.RefObject<THREE.Group>;
  onSelectShape: (id: string | null) => void;
  onSelectOpening: (id: string | null) => void;
  onSelectCirculation: (id: string | null) => void;
  onSelectFurniture: (id: string | null) => void;
}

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
}

/** 樓層獨立地板層與天花板層 Mesh（套用程式化 PBR 材質，並支援俯視自動隱藏天花板） */
const FloorSurfaceMesh: React.FC<FloorSurfaceMeshProps> = ({
  kind,
  floor,
  floors,
  elevY,
  contour,
  circulations,
}) => {
  const groupRef = useRef<THREE.Group>(null);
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

  const preset = findMaterialPreset(cfg.materialId);
  const texPair = useMemo(
    () => getScaledTexturePair(cfg.materialId, cfg.uvScale),
    [cfg.materialId, cfg.uvScale]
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
    <group ref={groupRef} name={`${floor.name}-${isCeiling ? '天花板群組' : '地板群組'}`}>
      <mesh
        name={`${floor.name}-${isCeiling ? '天花板' : '地板'}`}
        geometry={geometry}
        position={[0, localY, 0]}
        castShadow={!isCeiling}
        receiveShadow
      >
        <meshStandardMaterial
          color={cfg.tintColor}
          map={texPair.map}
          bumpMap={texPair.bumpMap}
          bumpScale={preset.bumpScale}
          roughness={cfg.roughness}
          metalness={preset.metalness}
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
  );
};

interface ExtrudedShapeMeshProps {
  item: Shape2DItem;
  floor: FloorLevel;
  floors: FloorLevel[];
  circulations: VerticalItem[];
  wallOpenings: OpeningItem[];
  isSelected: boolean;
  onSelect: (id: string) => void;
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
  onSelect,
}) => {
  const slabCutHoles = useMemo(() => {
    if (!item.isSlab && !item.isFloorZone) return [];
    return computeFloorCutoutHoles(floor, floors, circulations, false);
  }, [item.isSlab, item.isFloorZone, floor, circulations, floors]);

  const geometry = useMemo(() => {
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
    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: item.depth,
      bevelEnabled: bevel > 0.001,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
    });
    baseGeo.rotateX(-Math.PI / 2);
    baseGeo.computeVertexNormals();

    if (item.isWall && wallOpenings.length > 0) {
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
          // 在圓形、弧線或多段不規則牆體上，加大切割深度以確保完整貫穿弧面弦高
          const isCurvedOrDense =
            item.points.length >= 8 || pose.segmentLengthMeters < w;
          const cutDepth = isCurvedOrDense
            ? pose.wallThickness + Math.max(0.18, Math.min(0.65, w * 0.35))
            : pose.wallThickness + 0.08;

          const cutGeo =
            opening.type === 'wall-opening' && opening.archTop
              ? createArchCutoutGeometry(w, h, cutDepth)
              : new THREE.BoxGeometry(w, h, cutDepth);

          const cutBrush = new Brush(cutGeo);
          cutBrush.position.set(pose.center.x, sill + h / 2, pose.center.y);
          cutBrush.rotation.set(0, -pose.angleRad, 0);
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
    onSelect(item.id);
  };

  const surfaceTex = useMemo(() => {
    if ((!item.isFloorZone && !item.isWall) || !item.materialId) return null;
    return getScaledTexturePair(item.materialId, item.uvScale ?? 1);
  }, [item.isFloorZone, item.isWall, item.materialId, item.uvScale]);

  const surfacePreset = useMemo(() => {
    if ((!item.isFloorZone && !item.isWall) || !item.materialId) return null;
    return findMaterialPreset(item.materialId);
  }, [item.isFloorZone, item.isWall, item.materialId]);

  const isGlassWall = item.isWall && item.materialId === 'wall-glass-curtain';

  // 樓板頂面齊平該樓層地板基準高度；分區地板略微抬高 0.004m 避免 Z-fighting
  const localY = item.isSlab
    ? -item.depth
    : item.isFloorZone
      ? floor.flooring.enabled
        ? floor.flooring.thicknessCm / 100 + 0.004
        : 0.004
      : 0;

  return (
    <mesh
      name={item.name}
      geometry={geometry}
      position={[0, localY, 0]}
      castShadow={!isGlassWall}
      receiveShadow
      renderOrder={isGlassWall ? 10 : 0}
      onClick={handleClick}
    >
      {item.materialKind === 'physical' ? (
        <meshPhysicalMaterial
          color={surfaceTex && item.isWall ? '#ffffff' : item.color}
          map={surfaceTex?.map ?? null}
          bumpMap={surfaceTex?.bumpMap ?? null}
          bumpScale={surfacePreset?.bumpScale ?? 0.01}
          roughness={item.roughness}
          metalness={item.metalness}
          clearcoat={0.35}
          transparent={isGlassWall}
          opacity={isGlassWall ? 0.35 : 1}
          depthWrite={!isGlassWall}
          side={isGlassWall ? THREE.DoubleSide : THREE.FrontSide}
          emissive={isSelected ? '#312e81' : '#000000'}
          emissiveIntensity={isSelected ? 0.18 : 0}
        />
      ) : (
        <meshStandardMaterial
          color={surfaceTex && item.isWall ? '#ffffff' : item.color}
          map={surfaceTex?.map ?? null}
          bumpMap={surfaceTex?.bumpMap ?? null}
          bumpScale={surfacePreset?.bumpScale ?? 0.01}
          roughness={item.roughness}
          metalness={item.metalness}
          transparent={isGlassWall}
          opacity={isGlassWall ? 0.35 : 1}
          depthWrite={!isGlassWall}
          side={isGlassWall ? THREE.DoubleSide : THREE.FrontSide}
          emissive={isSelected ? '#312e81' : '#000000'}
          emissiveIntensity={isSelected ? 0.18 : 0}
        />
      )}
    </mesh>
  );
};

/**
 * 右側 Three.js 3D 即時預覽視窗
 * 規範：
 * 1. 所有樓層 <group>、牆體、門窗、樓板與樓梯電梯統一放在獨立的 <group name="export-root"> 中。
 * 2. 網格地板、座標軸與燈光皆置於 export-root 之外，匯出時嚴禁包含。
 */
export const SceneCanvas: React.FC<SceneCanvasProps> = ({
  floors,
  activeFloorId,
  showAllFloors,
  onToggleShowAllFloors,
  shapes,
  openings,
  circulations,
  furnitures,
  selectedId,
  selectedOpeningId,
  selectedCirculationId,
  selectedFurnitureId,
  showGrid,
  showAxes,
  lightConfig,
  exportRootRef,
  onSelectShape,
  onSelectOpening,
  onSelectCirculation,
  onSelectFurniture,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const lightPosition = useMemo<[number, number, number]>(() => {
    const dist = 16;
    const az = (lightConfig.azimuthDeg * Math.PI) / 180;
    const el = (lightConfig.elevationDeg * Math.PI) / 180;
    return [
      dist * Math.cos(el) * Math.cos(az),
      dist * Math.sin(el),
      dist * Math.cos(el) * Math.sin(az),
    ];
  }, [lightConfig.azimuthDeg, lightConfig.elevationDeg]);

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
    <div ref={containerRef} className="relative h-full w-full touch-none bg-slate-950">
      <Canvas
        shadows
        dpr={[1, 2]}
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
        camera={{ position: [7, 7, 7], fov: 45, near: 0.1, far: 120 }}
        onPointerMissed={() => {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectCirculation(null);
          onSelectFurniture(null);
        }}
      >
        <CanvasResizeSync containerRef={containerRef} />

        {/* 背景與基礎燈光（不屬於 export-root） */}
        <color attach="background" args={['#0f172a']} />
        <ambientLight intensity={0.55} />
        <directionalLight
          position={lightPosition}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
        />
        <Environment preset="apartment" />

        {/* 地面網格輔助線與座標軸（不屬於 export-root） */}
        {showGrid && (
          <Grid
            args={[20, 20]}
            cellSize={0.5}
            cellThickness={0.6}
            cellColor="#334155"
            sectionSize={1}
            sectionThickness={1.2}
            sectionColor="#64748b"
            fadeDistance={24}
            fadeStrength={1}
            position={[0, 0.001, 0]}
          />
        )}
        {showAxes && <axesHelper args={[3]} />}

        {/* 獨立的匯出根節點：依樓層垂直疊加 */}
        <group name="export-root" ref={exportRootRef}>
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

            return (
              <group
                key={floor.id}
                name={floor.name}
                position={[0, elevY, 0]}
                visible={isFloorVisible}
              >
                {/* 樓層獨立地板層與天花板層（自動避讓樓梯井/電梯井開孔） */}
                {surfaceContour && (
                  <>
                    <FloorSurfaceMesh
                      kind="flooring"
                      floor={floor}
                      floors={floors}
                      elevY={elevY}
                      contour={surfaceContour}
                      circulations={circulations}
                    />
                    <FloorSurfaceMesh
                      kind="ceiling"
                      floor={floor}
                      floors={floors}
                      elevY={elevY}
                      contour={surfaceContour}
                      circulations={circulations}
                    />
                  </>
                )}

                {/* 樓層屋頂結構 */}
                <RoofMesh floor={floor} floorShapes={floorShapes} />

                {allFloorShapes.map((item) => {
                  const validCount = item.isWall && item.isOpenPath ? 2 : 3;
                  if (item.points.length < validCount) return null;
                  const wallOpenings = item.isWall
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
                      isSelected={item.id === selectedId}
                      onSelect={(id) => {
                        onSelectOpening(null);
                        onSelectCirculation(null);
                        onSelectShape(id);
                      }}
                    />
                  );
                })}

                {floorOpenings.map((opening) => {
                  const wall = floorShapes.find((s) => s.id === opening.wallId);
                  if (!wall || !wall.isWall) return null;
                  return (
                    <OpeningMesh
                      key={opening.id}
                      opening={opening}
                      wall={wall}
                      isSelected={opening.id === selectedOpeningId}
                      onSelect={(id) => {
                        onSelectShape(null);
                        onSelectCirculation(null);
                        onSelectFurniture(null);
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
                      onSelect={(id) => {
                        onSelectShape(null);
                        onSelectOpening(null);
                        onSelectCirculation(null);
                        onSelectFurniture(id);
                      }}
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
                onSelect={(id) => {
                  onSelectShape(null);
                  onSelectOpening(null);
                  onSelectCirculation(id);
                }}
              />
            );
          })}
        </group>

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          touches={{
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_PAN,
          }}
          minPolarAngle={0}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      </Canvas>

      {/* 空狀態提示 */}
      {shapes.length === 0 && circulations.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-4 py-3 text-center text-xs text-slate-300 backdrop-blur">
            請在左側 2D 畫布繪製圖形或建築牆體，
            <br />
            右側將即時透過 ExtrudeGeometry 生成多樓層 3D 立體模型。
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
            <span>顯示全部樓層</span>
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5" />
            <span>僅顯示目前樓層（已掀頂）</span>
          </>
        )}
      </button>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
        左鍵拖曳旋轉視角 · 右鍵平移 · 滾輪縮放 · 點擊牆體、門窗或樓梯選取
      </div>
    </div>
  );
};
