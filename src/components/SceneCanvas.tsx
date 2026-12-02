import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Grid, OrbitControls } from '@react-three/drei';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type {
  FloorLevel,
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
  getCirculationWorldFootprint,
  getFloorClimbInfo,
  getFloorElevationM,
} from '../utils/circulationGeometry';
import { getOpeningWorldPose } from '../utils/openingPlacement';
import { CirculationMesh } from './CirculationMesh';
import { OpeningMesh } from './OpeningMesh';

interface SceneCanvasProps {
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  selectedId: string | null;
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
  showGrid: boolean;
  showAxes: boolean;
  lightConfig: LightConfig;
  exportRootRef: React.RefObject<THREE.Group>;
  onSelectShape: (id: string | null) => void;
  onSelectOpening: (id: string | null) => void;
  onSelectCirculation: (id: string | null) => void;
}

/** 監聽容器尺寸變化並即時更新 WebGLRenderer 與相機長寬比，避免切換視圖時變形或裁切 */
const CanvasResizeSync: React.FC<{
  containerRef: React.RefObject<HTMLDivElement>;
}> = ({ containerRef }) => {
  const { gl, camera, invalidate } = useThree();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      gl.setSize(width, height, false);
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
  }, [containerRef, gl, camera, invalidate]);

  return null;
};

/** 將 2D 點陣列轉換為指定繞向（CCW 或 CW）的 Vector2 陣列 */
function toOrientedVec2(points: Point2D[], wantClockwise: boolean): THREE.Vector2[] {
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

interface ExtrudedShapeMeshProps {
  item: Shape2DItem;
  floors: FloorLevel[];
  circulations: VerticalItem[];
  wallOpenings: OpeningItem[];
  isSelected: boolean;
  onSelect: (id: string) => void;
}

/**
 * 單一 2D 圖形、樓板或建築牆體對應的 3D 擠出網格
 * - 牆體上有門窗時，使用 three-bvh-csg 執行真正的幾何體減法挖洞
 * - 樓板（isSlab）會自動偵測穿過該樓層的樓梯/電梯輪廓並加入 holes 挖空
 */
const ExtrudedShapeMesh: React.FC<ExtrudedShapeMeshProps> = ({
  item,
  floors,
  circulations,
  wallOpenings,
  isSelected,
  onSelect,
}) => {
  const floorId = item.floorId ?? floors[0]?.id ?? 'floor-1';
  const floorIndex = Math.max(
    0,
    floors.findIndex((f) => f.id === floorId)
  );
  const baseElevationM = useMemo(
    () => getFloorElevationM(floors, floorId),
    [floors, floorId]
  );

  // 若為樓板，計算需要自動挖空的樓梯井/電梯井投影輪廓
  const slabCutHoles = useMemo(() => {
    if (!item.isSlab || floorIndex <= 0) return [];
    const holes: Point2D[][] = [];

    for (const c of circulations) {
      if (!c.autoCutSlab) continue;
      if (c.type === 'elevator') {
        if (floorIndex > c.startFloorIndex && floorIndex <= c.endFloorIndex) {
          holes.push(getCirculationWorldFootprint(c, 2.95, 0.03));
        }
      } else {
        const climb = getFloorClimbInfo(floors, c.floorId);
        // 若樓梯位於下一層 (floorIndex - 1)，則在上層樓板自動挖出樓梯井
        if (climb.floorIndex === floorIndex - 1) {
          holes.push(
            getCirculationWorldFootprint(c, climb.totalRiseM, 0.06)
          );
        }
      }
    }
    return holes;
  }, [item.isSlab, floorIndex, circulations, floors]);

  const geometry = useMemo(() => {
    const thickness = item.wallThickness ?? 0.15;
    const shape = new THREE.Shape();

    if (item.isWall) {
      if (item.isOpenPath) {
        const outline = computeOpenWallOutline(item.points, thickness);
        if (outline.length >= 3) {
          const vecs = toOrientedVec2(outline, false);
          shape.setFromPoints(vecs);
          shape.closePath();
        }
      } else {
        const { outer, inner } = computeClosedWallRings(item.points, thickness);
        if (outer.length >= 3) {
          const outerVecs = toOrientedVec2(outer, false);
          shape.setFromPoints(outerVecs);
          shape.closePath();

          if (inner.length >= 3) {
            const hole = new THREE.Path();
            const innerVecs = toOrientedVec2(inner, true);
            hole.setFromPoints(innerVecs);
            hole.closePath();
            shape.holes.push(hole);
          }
        }
      }
    } else if (item.points.length >= 3) {
      const vecs = toOrientedVec2(item.points, false);
      shape.setFromPoints(vecs);
      shape.closePath();

      // 若為樓板，將自動開孔輪廓加入 holes
      if (item.isSlab && slabCutHoles.length > 0) {
        for (const holePts of slabCutHoles) {
          if (holePts.length < 3) continue;
          const holePath = new THREE.Path();
          holePath.setFromPoints(toOrientedVec2(holePts, true));
          holePath.closePath();
          shape.holes.push(holePath);
        }
      }
    }

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: item.depth,
      bevelEnabled: false,
    });
    // 將 -90 度旋轉直接烘培至頂點，使模型站立於 Y >= 0 地面
    baseGeo.rotateX(-Math.PI / 2);

    // 若為牆體且有門窗，執行 CSG 實體挖洞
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
          const cutDepth = pose.wallThickness + 0.08;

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

  // 樓板頂面齊平該樓層基準高度（即從 baseElevationM - depth 往上擠出 depth）
  const yOffset = item.isSlab ? baseElevationM - item.depth : baseElevationM;

  return (
    <mesh
      name={item.name}
      geometry={geometry}
      position={[0, yOffset, 0]}
      castShadow
      receiveShadow
      onClick={handleClick}
    >
      {item.materialKind === 'physical' ? (
        <meshPhysicalMaterial
          color={item.color}
          roughness={item.roughness}
          metalness={item.metalness}
          clearcoat={0.35}
          emissive={isSelected ? '#312e81' : '#000000'}
          emissiveIntensity={isSelected ? 0.18 : 0}
        />
      ) : (
        <meshStandardMaterial
          color={item.color}
          roughness={item.roughness}
          metalness={item.metalness}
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
 * 1. 所有使用者建立的 3D 模型、CSG 挖洞牆體與門窗統一放在獨立的 <group name="export-root"> 中。
 * 2. 網格地板、座標軸與燈光皆置於 export-root 之外，匯出時嚴禁包含。
 */
export const SceneCanvas: React.FC<SceneCanvasProps> = ({
  floors,
  activeFloorId,
  showAllFloors,
  shapes,
  openings,
  circulations,
  selectedId,
  selectedOpeningId,
  selectedCirculationId,
  showGrid,
  showAxes,
  lightConfig,
  exportRootRef,
  onSelectShape,
  onSelectOpening,
  onSelectCirculation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const visibleShapes = useMemo(() => {
    if (showAllFloors) return shapes;
    return shapes.filter((s) => (s.floorId ?? floors[0]?.id) === activeFloorId);
  }, [shapes, showAllFloors, floors, activeFloorId]);

  const visibleCirculations = useMemo(() => {
    if (showAllFloors) return circulations;
    return circulations.filter((c) => c.floorId === activeFloorId || c.type === 'elevator');
  }, [circulations, showAllFloors, activeFloorId]);

  // 依據水平角與仰角計算方向光位置
  const lightPosition = useMemo<[number, number, number]>(() => {
    const dist = 16;
    const az = (lightConfig.azimuthDeg * Math.PI) / 180;
    const el = (lightConfig.elevationDeg * Math.PI) / 180;
    const x = dist * Math.cos(el) * Math.cos(az);
    const y = dist * Math.sin(el);
    const z = dist * Math.cos(el) * Math.sin(az);
    return [x, y, z];
  }, [lightConfig.azimuthDeg, lightConfig.elevationDeg]);

  return (
    <div ref={containerRef} className="relative h-full w-full bg-slate-950">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [6.5, 6.2, 6.5], fov: 45, near: 0.1, far: 100 }}
        onPointerMissed={() => {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectCirculation(null);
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

        {/* 獨立的匯出根節點：僅包含使用者建立的 3D 模型、挖洞牆體、門窗、樓板與樓梯電梯 */}
        <group name="export-root" ref={exportRootRef}>
          {visibleShapes.map((item) => {
            const validCount = item.isWall && item.isOpenPath ? 2 : 3;
            if (item.points.length < validCount) return null;
            const wallOpenings = item.isWall
              ? openings.filter((o) => o.wallId === item.id)
              : [];
            return (
              <ExtrudedShapeMesh
                key={item.id}
                item={item}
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

          {openings.map((opening) => {
            const wall = visibleShapes.find((s) => s.id === opening.wallId);
            if (!wall || !wall.isWall) return null;
            const wallElev = getFloorElevationM(
              floors,
              wall.floorId ?? floors[0]?.id ?? 'floor-1'
            );
            return (
              <group key={opening.id} position={[0, wallElev, 0]}>
                <OpeningMesh
                  opening={opening}
                  wall={wall}
                  isSelected={opening.id === selectedOpeningId}
                  onSelect={(id) => {
                    onSelectShape(null);
                    onSelectCirculation(null);
                    onSelectOpening(id);
                  }}
                />
              </group>
            );
          })}

          {visibleCirculations.map((item) => (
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
          ))}
        </group>

        <OrbitControls
          makeDefault
          minPolarAngle={0}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      </Canvas>

      {/* 空狀態提示 */}
      {shapes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-4 py-3 text-center text-xs text-slate-300 backdrop-blur">
            請在左側 2D 畫布繪製圖形或建築牆體，
            <br />
            右側將即時透過 ExtrudeGeometry 生成 3D 立體模型。
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
        左鍵拖曳旋轉視角 · 右鍵平移 · 滾輪縮放 · 點擊牆體或門窗選取
      </div>
    </div>
  );
};
