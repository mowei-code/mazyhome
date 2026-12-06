import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Building2,
  Columns2,
  Download,
  Eye,
  EyeOff,
  Grid3x3,
  PenTool,
  Shapes,
} from 'lucide-react';
import { Canvas2DEditor } from './components/Canvas2DEditor';
import { RightSidebar, type SidebarTab } from './components/RightSidebar';
import { SceneCanvas } from './components/SceneCanvas';
import {
  DEFAULT_CEILING_CONFIG,
  DEFAULT_FLOORING_CONFIG,
  DEFAULT_FLOORS,
  DEFAULT_ROOF_CONFIG,
  DEFAULT_WALL_SETTINGS,
  SHAPE_LABELS,
  SHAPE_PALETTE,
  type AppMode,
  type CirculationPreset,
  type DrawTool,
  type FloorLevel,
  type FurnitureItem,
  type FurniturePreset,
  type LightConfig,
  type MaterialKind,
  type OpeningItem,
  type OpeningPreset,
  type Point2D,
  type Shape2DItem,
  type ShapeType,
  type VerticalItem,
  type ViewMode,
  type WallMaterialPreset,
  type WallSettings,
} from './types/scene';
import type { WallSnapResult } from './utils/openingPlacement';
import { exportSceneToGLB, exportSceneToUSDZ } from './utils/exporters';

export function App() {
  const [appMode, setAppMode] = useState<AppMode>('shape');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [floors, setFloors] = useState<FloorLevel[]>(DEFAULT_FLOORS);
  const [activeFloorId, setActiveFloorId] = useState<string>(
    DEFAULT_FLOORS[0].id
  );
  const [showAllFloors, setShowAllFloors] = useState(true);
  const [wallSettings, setWallSettings] = useState<WallSettings>(
    DEFAULT_WALL_SETTINGS
  );
  const [lightConfig, setLightConfig] = useState<LightConfig>({
    azimuthDeg: 45,
    elevationDeg: 48,
  });

  // 歷史紀錄堆疊（支援 Undo / Redo）
  const [history, setHistory] = useState<Shape2DItem[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const shapes = history[historyIndex];

  // 門窗、垂直動線（樓梯/電梯）與室內家具實體狀態
  const [openings, setOpenings] = useState<OpeningItem[]>([]);
  const [circulations, setCirculations] = useState<VerticalItem[]>([]);
  const [furnitures, setFurnitures] = useState<FurnitureItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [selectedCirculationId, setSelectedCirculationId] = useState<
    string | null
  >(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(
    null
  );
  const [pendingOpeningPreset, setPendingOpeningPreset] =
    useState<OpeningPreset | null>(null);
  const [pendingCirculationPreset, setPendingCirculationPreset] =
    useState<CirculationPreset | null>(null);
  const [pendingFurniturePreset, setPendingFurniturePreset] =
    useState<FurniturePreset | null>(null);

  const [activeTool, setActiveTool] = useState<DrawTool>('select');
  const [snapEnabled, setSnapEnabled] = useState(false);

  // 左右分割比例（預設 50% / 50%）
  const [splitPercent, setSplitPercent] = useState(50);
  const isResizingRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement>(null);

  // 3D 檢視與匯出狀態
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('structure');
  const [isExporting, setIsExporting] = useState<'glb' | 'usdz' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const exportRootRef = useRef<THREE.Group>(null);
  const moveStartSnapshotRef = useRef<Shape2DItem[] | null>(null);

  const selectedShape = useMemo(
    () => shapes.find((s) => s.id === selectedId) ?? null,
    [shapes, selectedId]
  );

  const selectedOpening = useMemo(
    () => openings.find((o) => o.id === selectedOpeningId) ?? null,
    [openings, selectedOpeningId]
  );

  const selectedCirculation = useMemo(
    () => circulations.find((c) => c.id === selectedCirculationId) ?? null,
    [circulations, selectedCirculationId]
  );

  const selectedFurniture = useMemo(
    () => furnitures.find((f) => f.id === selectedFurnitureId) ?? null,
    [furnitures, selectedFurnitureId]
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const commitShapes = useCallback(
    (nextShapes: Shape2DItem[]) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, nextShapes];
      });
      setHistoryIndex((idx) => idx + 1);
    },
    [historyIndex]
  );

  const replaceCurrentShapes = useCallback(
    (updater: (curr: Shape2DItem[]) => Shape2DItem[]) => {
      setHistory((prev) => {
        const copy = [...prev];
        copy[historyIndex] = updater(copy[historyIndex]);
        return copy;
      });
    },
    [historyIndex]
  );

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    setHistoryIndex((idx) => idx - 1);
    setStatusMessage('已復原上一步');
  }, [canUndo]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    setHistoryIndex((idx) => idx + 1);
    setStatusMessage('已重做');
  }, [canRedo]);

  const handleSwitchMode = (mode: AppMode) => {
    setAppMode(mode);
    setPendingOpeningPreset(null);
    setPendingCirculationPreset(null);
    setPendingFurniturePreset(null);
    if (mode === 'architecture') {
      setActiveTool('polygon');
      setSidebarTab('structure');
      setIsPanelOpen(true);
      setStatusMessage('已切換至「建築格局模式」：折線/曲線/圓弧可直接畫牆');
    } else {
      setActiveTool('rectangle');
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setSelectedFurnitureId(null);
      setSidebarTab('structure');
      setStatusMessage('已切換至「一般造型模式」');
    }
  };

  /** 切換 2D / 3D 畫布視圖模式並自動聯動對應浮動面板 */
  const handleSwitchViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    if (mode === '3d') {
      setIsPanelOpen(true);
      setStatusMessage('已切換至「僅顯示 3D」立體檢視模式');
    } else if (mode === '2d') {
      setStatusMessage('已切換至「僅顯示 2D」平面繪圖模式');
    } else {
      setStatusMessage('已切換至「2D / 3D 雙分割」模式');
    }
  }, []);

  const handleCreateShape = useCallback(
    (
      type: ShapeType,
      points: Point2D[],
      options?: { isWall?: boolean; isOpenPath?: boolean; isFloorZone?: boolean }
    ) => {
      const isWall = Boolean(options?.isWall);
      const isOpenPath = Boolean(options?.isOpenPath);
      const isFloorZone = Boolean(options?.isFloorZone);
      const activeFloor =
        floors.find((f) => f.id === activeFloorId) ?? floors[0];
      const count =
        shapes.filter((s) => s.type === type && Boolean(s.isWall) === isWall)
          .length + 1;

      const newItem: Shape2DItem = isFloorZone
        ? {
            id: `floor-zone-${Date.now()}`,
            name: `分區地板 ${count} (${activeFloor.flooring.thicknessCm}cm)`,
            type,
            points,
            depth: activeFloor.flooring.thicknessCm / 100,
            color: activeFloor.flooring.tintColor,
            materialKind: 'standard',
            roughness: activeFloor.flooring.roughness,
            metalness: 0.04,
            floorId: activeFloorId,
            isWall: false,
            isOpenPath: false,
            isFloorZone: true,
            materialId: activeFloor.flooring.materialId,
            uvScale: activeFloor.flooring.uvScale,
          }
        : isWall
          ? {
              id: `wall-${Date.now()}`,
              name: `${SHAPE_LABELS[type]}牆體 ${count}`,
              type,
              points,
              depth: wallSettings.heightCm / 100,
              color: wallSettings.color,
              materialKind: 'standard',
              roughness: wallSettings.roughness,
              metalness: wallSettings.metalness,
              floorId: activeFloorId,
              isWall: true,
              isOpenPath,
              wallThickness: wallSettings.thicknessCm / 100,
              materialId: wallSettings.materialId ?? 'wall-white-paint',
              uvScale: wallSettings.uvScale ?? 1.0,
            }
          : {
              id: `${type}-${Date.now()}`,
              name: `${SHAPE_LABELS[type]} ${count}`,
              type,
              points,
              depth: 1.2,
              color: SHAPE_PALETTE[shapes.length % SHAPE_PALETTE.length],
              materialKind: 'standard',
              roughness: 0.45,
              metalness: 0.1,
              floorId: activeFloorId,
              isWall: false,
              isOpenPath: false,
            };

      commitShapes([...shapes, newItem]);
      setSelectedId(newItem.id);
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setStatusMessage(
        isFloorZone
          ? `已建立「${newItem.name}」`
          : isWall
            ? `已建立「${newItem.name}」並即時生成 3D 實體牆壁`
            : `已建立「${newItem.name}」並即時擠出 3D 模型`
      );
    },
    [shapes, wallSettings, floors, activeFloorId, commitShapes]
  );

  const handleMoveShape = useCallback(
    (id: string, deltaX: number, deltaY: number, commit: boolean) => {
      if (!commit) {
        if (!moveStartSnapshotRef.current) {
          moveStartSnapshotRef.current = shapes;
        }
        replaceCurrentShapes((curr) =>
          curr.map((item) =>
            item.id === id
              ? {
                  ...item,
                  points: item.points.map((pt) => ({
                    x: Number((pt.x + deltaX).toFixed(3)),
                    y: Number((pt.y + deltaY).toFixed(3)),
                  })),
                }
              : item
          )
        );
      } else if (moveStartSnapshotRef.current) {
        const snapshotBefore = moveStartSnapshotRef.current;
        const currentAfter = shapes;
        moveStartSnapshotRef.current = null;
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIndex);
          return [...sliced, snapshotBefore, currentAfter];
        });
        setHistoryIndex((idx) => idx + 1);
      }
    },
    [shapes, historyIndex, replaceCurrentShapes]
  );

  /** 支援 2D 控制點縮放/旋轉/頂點編輯的即時與提交更新 */
  const handleUpdateShapePoints = useCallback(
    (id: string, nextPoints: Point2D[], commit: boolean) => {
      if (!commit) {
        if (!moveStartSnapshotRef.current) {
          moveStartSnapshotRef.current = shapes;
        }
        replaceCurrentShapes((curr) =>
          curr.map((item) =>
            item.id === id ? { ...item, points: nextPoints } : item
          )
        );
      } else {
        if (moveStartSnapshotRef.current) {
          const snapshotBefore = moveStartSnapshotRef.current;
          moveStartSnapshotRef.current = null;
          const updated = shapes.map((item) =>
            item.id === id ? { ...item, points: nextPoints } : item
          );
          setHistory((prev) => {
            const sliced = prev.slice(0, historyIndex);
            return [...sliced, snapshotBefore, updated];
          });
          setHistoryIndex((idx) => idx + 1);
        } else {
          commitShapes(
            shapes.map((item) =>
              item.id === id ? { ...item, points: nextPoints } : item
            )
          );
        }
      }
    },
    [shapes, historyIndex, replaceCurrentShapes, commitShapes]
  );

  /** 更新指定造型/牆體屬性 */
  const handleUpdateShapeById = useCallback(
    (id: string, patch: Partial<Shape2DItem>) => {
      replaceCurrentShapes((curr) =>
        curr.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    [replaceCurrentShapes]
  );

  /** 放置門窗並觸發 3D CSG 挖洞 */
  const handlePlaceOpening = useCallback(
    (preset: OpeningPreset, snap: WallSnapResult) => {
      const count = openings.filter((o) => o.type === preset.type).length + 1;
      const newOpening: OpeningItem = {
        id: `opening-${Date.now()}`,
        wallId: snap.wallId,
        segmentIndex: snap.segmentIndex,
        t: snap.t,
        type: preset.type,
        name: `${preset.label} ${count}`,
        widthCm: preset.widthCm,
        heightCm: preset.heightCm,
        sillHeightCm: preset.sillHeightCm,
        swingHinge: 'left',
        swingSide: 'inward',
        archTop: preset.archTop,
      };
      setOpenings((prev) => [...prev, newOpening]);
      setSelectedId(null);
      setSelectedOpeningId(newOpening.id);
      setPendingOpeningPreset(null);
      setActiveTool('select');
      setStatusMessage(`已於牆體挖洞並放置「${newOpening.name}」`);
    },
    [openings]
  );

  /** 沿牆拖曳移動門窗 */
  const handleMoveOpening = useCallback((id: string, snap: WallSnapResult) => {
    setOpenings((prev) =>
      prev.map((o) =>
        o.id === id
          ? {
              ...o,
              wallId: snap.wallId,
              segmentIndex: snap.segmentIndex,
              t: snap.t,
            }
          : o
      )
    );
  }, []);

  /** 更新門窗參數 */
  const handleUpdateOpening = useCallback(
    (id: string, patch: Partial<OpeningItem>) => {
      setOpenings((prev) =>
        prev.map((o) => (o.id === id ? { ...o, ...patch } : o))
      );
    },
    []
  );

  /** 刪除門窗 */
  const handleDeleteOpening = useCallback(
    (id: string) => {
      setOpenings((prev) => prev.filter((o) => o.id !== id));
      if (selectedOpeningId === id) {
        setSelectedOpeningId(null);
      }
      setStatusMessage('已移除門窗並還原牆面');
    },
    [selectedOpeningId]
  );

  /** 向上新增空白樓層 */
  const handleAddFloor = useCallback(() => {
    const maxLevel = floors.reduce(
      (max, f) => Math.max(max, f.levelIndex),
      0
    );
    const nextLevel = maxLevel + 1;
    const newFloor: FloorLevel = {
      id: `floor-${Date.now()}`,
      name: `${nextLevel + 1}F`,
      levelIndex: nextLevel,
      floorHeightCm: 280,
      slabThicknessCm: 15,
      visible: true,
      slabCutouts: [],
      flooring: { ...DEFAULT_FLOORING_CONFIG },
      ceiling: { ...DEFAULT_CEILING_CONFIG },
      roof: { ...DEFAULT_ROOF_CONFIG },
    };
    setFloors((prev) =>
      [...prev, newFloor].sort((a, b) => a.levelIndex - b.levelIndex)
    );
    setActiveFloorId(newFloor.id);
    setStatusMessage(`已新增「${newFloor.name}」並切換至此樓層`);
  }, [floors]);

  /** 複製目前樓層外牆與門窗向上增建 */
  const handleDuplicateFloorUp = useCallback(() => {
    const sourceFloor =
      floors.find((f) => f.id === activeFloorId) ?? floors[0];
    if (!sourceFloor) return;

    const maxLevel = floors.reduce(
      (max, f) => Math.max(max, f.levelIndex),
      0
    );
    const nextLevel = maxLevel + 1;
    const now = Date.now();
    const newFloorId = `floor-${now}`;
    const newFloor: FloorLevel = {
      id: newFloorId,
      name: `${nextLevel + 1}F`,
      levelIndex: nextLevel,
      floorHeightCm: sourceFloor.floorHeightCm,
      slabThicknessCm: sourceFloor.slabThicknessCm,
      visible: true,
      slabCutouts: [],
      flooring: { ...sourceFloor.flooring },
      ceiling: { ...sourceFloor.ceiling },
      roof: { ...sourceFloor.roof, enabled: false },
    };

    const idMap = new Map<string, string>();
    const sourceShapes = shapes.filter(
      (s) => (s.floorId ?? floors[0]?.id) === sourceFloor.id
    );
    const clonedShapes: Shape2DItem[] = sourceShapes.map((s, idx) => {
      const newId = `${s.type}-copy-${now}-${idx}`;
      idMap.set(s.id, newId);
      return {
        ...s,
        id: newId,
        floorId: newFloorId,
        points: s.points.map((pt) => ({ ...pt })),
      };
    });

    const clonedOpenings: OpeningItem[] = openings
      .filter((o) => idMap.has(o.wallId))
      .map((o, idx) => ({
        ...o,
        id: `opening-copy-${now}-${idx}`,
        wallId: idMap.get(o.wallId)!,
      }));

    setFloors((prev) =>
      [...prev, newFloor].sort((a, b) => a.levelIndex - b.levelIndex)
    );
    if (clonedShapes.length > 0) {
      commitShapes([...shapes, ...clonedShapes]);
    }
    if (clonedOpenings.length > 0) {
      setOpenings((prev) => [...prev, ...clonedOpenings]);
    }
    setActiveFloorId(newFloorId);
    setStatusMessage(
      `已複製「${sourceFloor.name}」並向上增建「${newFloor.name}」`
    );
  }, [floors, activeFloorId, shapes, openings, commitShapes]);

  /** 向下新增地下室 (B1 / B2...) */
  const handleAddBasement = useCallback(() => {
    const minLevel = floors.reduce(
      (min, f) => Math.min(min, f.levelIndex),
      0
    );
    const nextLevel = minLevel - 1;
    const newBasement: FloorLevel = {
      id: `floor-b${Math.abs(nextLevel)}-${Date.now()}`,
      name: `B${Math.abs(nextLevel)}`,
      levelIndex: nextLevel,
      floorHeightCm: 280,
      slabThicknessCm: 15,
      visible: true,
      slabCutouts: [],
      flooring: { ...DEFAULT_FLOORING_CONFIG },
      ceiling: { ...DEFAULT_CEILING_CONFIG },
      roof: { ...DEFAULT_ROOF_CONFIG },
    };
    setFloors((prev) =>
      [...prev, newBasement].sort((a, b) => a.levelIndex - b.levelIndex)
    );
    setActiveFloorId(newBasement.id);
    setStatusMessage(`已新增地下室「${newBasement.name}」並切換至此樓層`);
  }, [floors]);

  /** 切換指定樓層 3D 顯示或隱藏 */
  const handleToggleFloorVisible = useCallback((id: string) => {
    setFloors((prev) =>
      prev.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f))
    );
  }, []);

  /** 刪除指定樓層與該樓層圖形/門窗/垂直動線 */
  const handleDeleteFloor = useCallback(
    (id: string) => {
      const target = floors.find((f) => f.id === id);
      if (!target || target.levelIndex === 0 || floors.length <= 1) return;

      const remainingFloors = floors.filter((f) => f.id !== id);
      const removedShapeIds = new Set(
        shapes.filter((s) => s.floorId === id).map((s) => s.id)
      );

      setFloors(remainingFloors);
      if (removedShapeIds.size > 0) {
        commitShapes(shapes.filter((s) => s.floorId !== id));
        setOpenings((prev) =>
          prev.filter((o) => !removedShapeIds.has(o.wallId))
        );
      }
      setCirculations((prev) => prev.filter((c) => c.floorId !== id));

      if (activeFloorId === id) {
        const fallback =
          remainingFloors.find((f) => f.levelIndex === 0) ??
          remainingFloors[0];
        if (fallback) setActiveFloorId(fallback.id);
      }
      setStatusMessage(`已刪除樓層「${target.name}」`);
    },
    [floors, shapes, activeFloorId, commitShapes]
  );

  /** 更新樓層淨高或樓板厚度 */
  const handleUpdateFloor = useCallback(
    (id: string, patch: Partial<FloorLevel>) => {
      setFloors((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
      );
    },
    []
  );

  /** 於指定樓層新增樓板開孔 / 挑高天井區域 */
  const handleAddSlabCutout = useCallback(
    (floorId: string, polygon: Point2D[]) => {
      setFloors((prev) =>
        prev.map((f) =>
          f.id === floorId
            ? { ...f, slabCutouts: [...f.slabCutouts, polygon] }
            : f
        )
      );
      setStatusMessage('已於目前樓層樓板建立開孔');
    },
    []
  );

  /** 為指定樓層建立樓板（依據現有圖形包圍盒或預設 6m × 6m） */
  const buildSlabForFloor = useCallback(
    (targetFloorId: string, existingShapes: Shape2DItem[]): Shape2DItem => {
      const targetFloor =
        floors.find((f) => f.id === targetFloorId) ?? floors[0];
      const slabThicknessM = (targetFloor?.slabThicknessCm ?? 15) / 100;

      let minX = -3;
      let maxX = 3;
      let minY = -3;
      let maxY = 3;
      const wallPts = existingShapes
        .filter((s) => s.isWall)
        .flatMap((s) => s.points);
      if (wallPts.length >= 2) {
        minX = Math.min(...wallPts.map((p) => p.x)) - 0.5;
        maxX = Math.max(...wallPts.map((p) => p.x)) + 0.5;
        minY = Math.min(...wallPts.map((p) => p.y)) - 0.5;
        maxY = Math.max(...wallPts.map((p) => p.y)) + 0.5;
      }

      return {
        id: `slab-${targetFloorId}-${Date.now()}`,
        name: `${targetFloor?.name ?? '樓層'} 樓板`,
        type: 'rectangle',
        points: [
          { x: minX, y: minY },
          { x: maxX, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
        ],
        depth: slabThicknessM,
        color: '#64748b',
        materialKind: 'standard',
        roughness: 0.85,
        metalness: 0.05,
        floorId: targetFloorId,
        isWall: false,
        isOpenPath: false,
        isSlab: true,
      };
    },
    [floors]
  );

  const handleGenerateSlabForActiveFloor = useCallback(() => {
    const hasSlab = shapes.some(
      (s) => s.isSlab && (s.floorId ?? floors[0]?.id) === activeFloorId
    );
    if (hasSlab) {
      setStatusMessage('目前樓層已存在樓板');
      return;
    }
    const slab = buildSlabForFloor(activeFloorId, shapes);
    commitShapes([...shapes, slab]);
    setStatusMessage(`已生成「${slab.name}」`);
  }, [shapes, floors, activeFloorId, buildSlabForFloor, commitShapes]);

  /** 放置樓梯或電梯，並自動為上層樓板建立開孔 */
  const handlePlaceCirculation = useCallback(
    (preset: CirculationPreset, position: Point2D, rotationDeg: number) => {
      const floorIdx = Math.max(
        0,
        floors.findIndex((f) => f.id === activeFloorId)
      );
      const count =
        circulations.filter((c) => c.type === preset.type).length + 1;

      const newItem: VerticalItem = {
        id: `circ-${Date.now()}`,
        name: `${preset.label} ${count}`,
        type: preset.type,
        floorId: activeFloorId,
        startFloorIndex: floorIdx,
        endFloorIndex: Math.max(floorIdx + 1, floors.length - 1),
        position,
        rotationDeg,
        mirror: false,
        widthCm: preset.defaultWidthCm,
        treadDepthCm: preset.defaultTreadDepthCm,
        handrailStyle: 'double',
        materialId: 'wood',
        elevatorShaftType: preset.elevatorShaftType ?? 'solid',
        autoCutSlab: true,
      };

      setCirculations((prev) => [...prev, newItem]);
      setSelectedId(null);
      setSelectedOpeningId(null);
      setSelectedCirculationId(newItem.id);
      setPendingCirculationPreset(null);
      setActiveTool('select');

      // 若上層樓層尚無樓板，自動生成上層樓板以即時呈現樓梯井/電梯井開孔
      const upperFloor = floors[floorIdx + 1];
      if (upperFloor) {
        const hasUpperSlab = shapes.some(
          (s) => s.isSlab && s.floorId === upperFloor.id
        );
        if (!hasUpperSlab) {
          const upperSlab = buildSlabForFloor(upperFloor.id, shapes);
          commitShapes([...shapes, upperSlab]);
        }
      }

      setStatusMessage(
        `已放置「${newItem.name}」並自動在上層樓板建立樓梯/電梯井開口`
      );
    },
    [floors, activeFloorId, circulations, shapes, buildSlabForFloor, commitShapes]
  );

  const handleMoveCirculation = useCallback(
    (id: string, position: Point2D, rotationDeg?: number) => {
      setCirculations((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                position,
                rotationDeg:
                  rotationDeg !== undefined ? rotationDeg : c.rotationDeg,
              }
            : c
        )
      );
    },
    []
  );

  const handleUpdateCirculation = useCallback(
    (id: string, patch: Partial<VerticalItem>) => {
      setCirculations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
    },
    []
  );

  const handleDeleteCirculation = useCallback(
    (id: string) => {
      setCirculations((prev) => prev.filter((c) => c.id !== id));
      if (selectedCirculationId === id) {
        setSelectedCirculationId(null);
      }
      setStatusMessage('已移除樓梯/電梯並自動補平上層樓板');
    },
    [selectedCirculationId]
  );

  const handlePlaceFurniture = useCallback(
    (preset: FurniturePreset, position: Point2D, rotationDeg: number) => {
      const count =
        furnitures.filter((f) => f.type === preset.type).length + 1;
      const newFur: FurnitureItem = {
        id: `fur-${Date.now()}`,
        name: `${preset.label} ${count}`,
        type: preset.type,
        category: preset.category,
        floorId: activeFloorId,
        position,
        rotationDeg,
        widthCm: preset.widthCm,
        depthCm: preset.depthCm,
        heightCm: preset.heightCm,
        materialId: preset.defaultMaterialId,
      };
      setFurnitures((prev) => [...prev, newFur]);
      setSelectedId(null);
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setSelectedFurnitureId(newFur.id);
      setPendingFurniturePreset(null);
      setActiveTool('select');
      setStatusMessage(`已擺放「${newFur.name}」`);
    },
    [activeFloorId, furnitures]
  );

  const handleUpdateFurniture = useCallback(
    (id: string, patch: Partial<FurnitureItem>) => {
      setFurnitures((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
      );
    },
    []
  );

  const handleMoveFurniture = useCallback(
    (id: string, position: Point2D, rotationDeg?: number) => {
      setFurnitures((prev) =>
        prev.map((f) =>
          f.id === id
            ? {
                ...f,
                position,
                rotationDeg: rotationDeg !== undefined ? rotationDeg : f.rotationDeg,
              }
            : f
        )
      );
    },
    []
  );

  const handleDeleteFurniture = useCallback(
    (id: string) => {
      setFurnitures((prev) => prev.filter((f) => f.id !== id));
      if (selectedFurnitureId === id) {
        setSelectedFurnitureId(null);
      }
      setStatusMessage('已刪除家具');
    },
    [selectedFurnitureId]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedFurnitureId) {
      handleDeleteFurniture(selectedFurnitureId);
      return;
    }
    if (selectedCirculationId) {
      handleDeleteCirculation(selectedCirculationId);
      return;
    }
    if (selectedOpeningId) {
      handleDeleteOpening(selectedOpeningId);
      return;
    }
    if (!selectedId) return;
    const next = shapes.filter((s) => s.id !== selectedId);
    commitShapes(next);
    setOpenings((prev) => prev.filter((o) => o.wallId !== selectedId));
    setSelectedId(null);
    setStatusMessage('已刪除選取項目');
  }, [
    selectedId,
    selectedOpeningId,
    selectedCirculationId,
    selectedFurnitureId,
    shapes,
    commitShapes,
    handleDeleteOpening,
    handleDeleteCirculation,
    handleDeleteFurniture,
  ]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedShape) return;
    const copy: Shape2DItem = {
      ...selectedShape,
      id: `${selectedShape.type}-${Date.now()}`,
      name: `${selectedShape.name} (複製)`,
      points: selectedShape.points.map((pt) => ({
        x: Number((pt.x + 0.5).toFixed(3)),
        y: Number((pt.y + 0.5).toFixed(3)),
      })),
    };
    commitShapes([...shapes, copy]);
    setSelectedId(copy.id);
    setStatusMessage(`已複製「${selectedShape.name}」`);
  }, [selectedShape, shapes, commitShapes]);

  const handleClearAll = useCallback(() => {
    if (
      shapes.length === 0 &&
      openings.length === 0 &&
      circulations.length === 0 &&
      floors.every((f) => f.slabCutouts.length === 0)
    )
      return;
    commitShapes([]);
    setOpenings([]);
    setCirculations([]);
    setFloors((prev) => prev.map((f) => ({ ...f, slabCutouts: [] })));
    setSelectedId(null);
    setSelectedOpeningId(null);
    setSelectedCirculationId(null);
    setPendingOpeningPreset(null);
    setPendingCirculationPreset(null);
    setStatusMessage('已清空畫布與 3D 模型');
  }, [shapes.length, openings.length, circulations.length, floors, commitShapes]);

  const handleConvertToWall = useCallback(() => {
    if (!selectedShape || selectedShape.isWall) return;
    const next = shapes.map((item) =>
      item.id === selectedShape.id
        ? {
            ...item,
            name: `${item.name} (牆體)`,
            isWall: true,
            isOpenPath: false,
            wallThickness: wallSettings.thicknessCm / 100,
            depth: wallSettings.heightCm / 100,
            color: wallSettings.color,
            materialKind: 'standard' as MaterialKind,
            roughness: wallSettings.roughness,
            metalness: wallSettings.metalness,
            materialId: wallSettings.materialId ?? 'wall-white-paint',
            uvScale: wallSettings.uvScale ?? 1.0,
          }
        : item
    );
    commitShapes(next);
    setStatusMessage(`已將「${selectedShape.name}」轉換為中空環形 3D 牆體`);
  }, [selectedShape, shapes, wallSettings, commitShapes]);

  const handleChangeWallSettings = (patch: Partial<WallSettings>) => {
    const nextSettings = { ...wallSettings, ...patch };
    setWallSettings(nextSettings);

    if (selectedShape?.isWall) {
      replaceCurrentShapes((curr) =>
        curr.map((item) =>
          item.id === selectedShape.id
            ? {
                ...item,
                wallThickness:
                  patch.thicknessCm !== undefined
                    ? patch.thicknessCm / 100
                    : item.wallThickness,
                depth:
                  patch.heightCm !== undefined
                    ? patch.heightCm / 100
                    : item.depth,
                color: patch.color ?? item.color,
                roughness: patch.roughness ?? item.roughness,
                metalness: patch.metalness ?? item.metalness,
                materialId: patch.materialId ?? item.materialId,
                uvScale: patch.uvScale ?? item.uvScale,
              }
            : item
        )
      );
    }
  };

  const handleApplyWallPreset = (preset: WallMaterialPreset) => {
    handleChangeWallSettings({
      color: preset.color,
      roughness: preset.roughness,
      metalness: preset.metalness,
      materialId: preset.materialId,
    });
    setStatusMessage(`已套用牆體材質：${preset.label}`);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (!mod && !e.altKey) {
        if (e.key === '1') {
          e.preventDefault();
          handleSwitchViewMode('2d');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          handleSwitchViewMode('split');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          handleSwitchViewMode('3d');
          return;
        }
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSwitchViewMode,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteSelected,
  ]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isResizingRef.current || !workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(75, Math.max(25, pct)));
    };
    const handlePointerUp = () => {
      isResizingRef.current = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const handleExport = async (format: 'glb' | 'usdz') => {
    if (!exportRootRef.current) {
      setStatusMessage('找不到 export-root 節點，無法匯出。');
      return;
    }

    setIsExporting(format);
    setStatusMessage(
      format === 'glb' ? '正在匯出 .glb 模型...' : '正在匯出 .usdz 模型...'
    );

    try {
      if (format === 'glb') {
        await exportSceneToGLB(exportRootRef.current, 'mazyhome-model.glb');
        setStatusMessage('已成功匯出 mazyhome-model.glb');
      } else {
        await exportSceneToUSDZ(exportRootRef.current, 'mazyhome-model.usdz');
        setStatusMessage('已成功匯出 mazyhome-model.usdz');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '匯出過程發生未知錯誤';
      setStatusMessage(`匯出失敗：${msg}`);
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden overscroll-none bg-slate-950 text-slate-100">
      {/* 頂部工具列 */}
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-1.5">
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
              <Box className="h-4 w-4" />
            </div>
            <div className="hidden lg:block">
              <h1 className="text-sm font-semibold tracking-wide text-white">
                MazyHome
              </h1>
              <p className="text-[11px] text-slate-400">
                2D/3D 造型與建築門窗設計
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center rounded-lg border border-slate-700/80 bg-slate-950/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleSwitchMode('shape')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                appMode === 'shape'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shapes className="h-3.5 w-3.5 shrink-0" />
              一般造型
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('architecture')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                appMode === 'architecture'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              建築格局
            </button>
          </div>
        </div>

        {/* 中央膠囊狀 2D / 3D 畫布視圖模式切換器 */}
        <div
          className="flex shrink-0 items-center rounded-full border border-slate-700/80 bg-slate-950/90 p-1 text-xs shadow-inner"
          role="group"
          aria-label="畫布視圖模式切換"
        >
          <button
            type="button"
            onClick={() => handleSwitchViewMode('2d')}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition ${
              viewMode === '2d'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="僅顯示 2D 平面繪圖畫布（快捷鍵 1）"
          >
            <PenTool className="h-3.5 w-3.5 shrink-0" />
            <span>僅顯示 2D</span>
            <kbd className="hidden rounded bg-black/25 px-1 text-[10px] text-slate-300 xl:inline">
              1
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchViewMode('split')}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition ${
              viewMode === 'split'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="2D / 3D 雙分割同時顯示（快捷鍵 2）"
          >
            <Columns2 className="h-3.5 w-3.5 shrink-0" />
            <span>雙分割</span>
            <kbd className="hidden rounded bg-black/25 px-1 text-[10px] text-slate-300 xl:inline">
              2
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchViewMode('3d')}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition ${
              viewMode === '3d'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="僅顯示 3D 立體檢視視窗（快捷鍵 3）"
          >
            <Box className="h-3.5 w-3.5 shrink-0" />
            <span>僅顯示 3D</span>
            <kbd className="hidden rounded bg-black/25 px-1 text-[10px] text-slate-300 xl:inline">
              3
            </kbd>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {statusMessage && (
            <span className="mr-1 hidden rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300 2xl:inline-block">
              {statusMessage}
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1.5 text-xs font-medium transition ${
              showGrid
                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3x3 className="h-3.5 w-3.5 shrink-0" />
            網格地板
          </button>

          <button
            type="button"
            onClick={() => setShowAxes((v) => !v)}
            className={`flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1.5 text-xs font-medium transition ${
              showAxes
                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {showAxes ? (
              <Eye className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
            )}
            座標軸
          </button>

          <div className="mx-0.5 h-5 w-px bg-slate-800" />

          <button
            type="button"
            disabled={
              isExporting !== null ||
              (shapes.length === 0 && circulations.length === 0)
            }
            onClick={() => handleExport('glb')}
            className="flex items-center gap-1 whitespace-nowrap rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            {isExporting === 'glb' ? '匯出中...' : '匯出 .glb'}
          </button>

          <button
            type="button"
            disabled={
              isExporting !== null ||
              (shapes.length === 0 && circulations.length === 0)
            }
            onClick={() => handleExport('usdz')}
            className="flex items-center gap-1 whitespace-nowrap rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            {isExporting === 'usdz' ? '匯出中...' : '匯出 .usdz'}
          </button>
        </div>
      </header>

      {/* 全螢幕左右分割主工作區（嚴禁卸載 Canvas，使用 CSS hidden 保留完整狀態） */}
      <div ref={workspaceRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* 左側：2D 繪圖畫布 */}
        <section
          style={{
            width:
              viewMode === '3d'
                ? '0px'
                : viewMode === '2d'
                  ? '100%'
                  : `${splitPercent}%`,
          }}
          className={
            viewMode === '3d'
              ? 'pointer-events-none min-w-0 shrink-0 overflow-hidden opacity-0'
              : 'min-w-0 shrink-0'
          }
        >
          <Canvas2DEditor
            appMode={appMode}
            floors={floors}
            activeFloorId={activeFloorId}
            hideToolbar={viewMode === '3d'}
            forceShowDimensions={viewMode === '2d'}
            wallSettings={wallSettings}
            shapes={shapes}
            openings={openings}
            circulations={circulations}
            furnitures={furnitures}
            selectedId={selectedId}
            selectedOpeningId={selectedOpeningId}
            selectedCirculationId={selectedCirculationId}
            selectedFurnitureId={selectedFurnitureId}
            pendingOpeningPreset={pendingOpeningPreset}
            pendingCirculationPreset={pendingCirculationPreset}
            pendingFurniturePreset={pendingFurniturePreset}
            activeTool={activeTool}
            snapEnabled={snapEnabled}
            canUndo={canUndo}
            canRedo={canRedo}
            onSelectShape={(id) => {
              setSelectedId(id);
              if (id) {
                setSidebarTab('structure');
                setIsPanelOpen(true);
              }
            }}
            onSelectOpening={(id) => {
              setSelectedOpeningId(id);
              if (id) {
                setSidebarTab('openings');
                setIsPanelOpen(true);
              }
            }}
            onSelectCirculation={(id) => {
              setSelectedCirculationId(id);
              if (id) {
                setSidebarTab('openings');
                setIsPanelOpen(true);
              }
            }}
            onSelectFurniture={(id) => {
              setSelectedFurnitureId(id);
              if (id) {
                setSidebarTab('furniture');
                setIsPanelOpen(true);
              }
            }}
            onCancelPendingOpening={() => setPendingOpeningPreset(null)}
            onCancelPendingCirculation={() => setPendingCirculationPreset(null)}
            onCancelPendingFurniture={() => setPendingFurniturePreset(null)}
            onPlaceOpening={handlePlaceOpening}
            onPlaceCirculation={handlePlaceCirculation}
            onPlaceFurniture={handlePlaceFurniture}
            onMoveOpening={handleMoveOpening}
            onMoveCirculation={handleMoveCirculation}
            onMoveFurniture={handleMoveFurniture}
            onAddSlabCutout={handleAddSlabCutout}
            onChangeTool={(tool) => {
              setPendingOpeningPreset(null);
              setPendingCirculationPreset(null);
              setPendingFurniturePreset(null);
              setActiveTool(tool);
            }}
            onToggleSnap={() => setSnapEnabled((v) => !v)}
            onCreateShape={handleCreateShape}
            onMoveShape={handleMoveShape}
            onUpdateShapePoints={handleUpdateShapePoints}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onConvertShapeToWall={(id) => {
              const target = shapes.find((s) => s.id === id);
              if (target && !target.isWall) {
                setSelectedId(id);
                const next = shapes.map((item) =>
                  item.id === id
                    ? {
                        ...item,
                        name: `${item.name} (牆體)`,
                        isWall: true,
                        isOpenPath: false,
                        wallThickness: wallSettings.thicknessCm / 100,
                        depth: wallSettings.heightCm / 100,
                        color: wallSettings.color,
                        materialKind: 'standard' as const,
                        roughness: wallSettings.roughness,
                        metalness: wallSettings.metalness,
                      }
                    : item
                );
                commitShapes(next);
                setStatusMessage(`已將「${target.name}」轉換為中空環形 3D 牆體`);
              }
            }}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClearAll={handleClearAll}
          />
        </section>

        {/* 中央可拖曳分隔條與一鍵重設 50/50 比例按鈕（支援滑鼠與 iPad 觸控） */}
        {viewMode === 'split' && (
          <div
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              isResizingRef.current = true;
            }}
            className="group relative flex w-3 shrink-0 cursor-col-resize touch-none select-none items-center justify-center bg-slate-800 transition hover:bg-indigo-500"
            title="左右拖曳調整分割視窗比例"
          >
            <div className="h-12 w-1 rounded-full bg-slate-500 group-hover:bg-white" />
            {Math.abs(splitPercent - 50) > 1 && (
              <button
                type="button"
                onClick={() => setSplitPercent(50)}
                className="absolute top-1/2 z-20 -translate-y-1/2 rounded-full border border-slate-600 bg-slate-900 px-1.5 py-0.5 text-[10px] font-mono text-slate-200 shadow-md transition hover:border-indigo-400 hover:bg-indigo-600 hover:text-white"
                title="一鍵重設為 50% / 50% 分割比例"
              >
                50:50
              </button>
            )}
          </div>
        )}

        {/* 右側：Three.js 3D 預覽視窗 + 應用選單 */}
        <section
          className={
            viewMode === '2d'
              ? 'pointer-events-none relative w-0 flex-none overflow-hidden opacity-0'
              : 'relative min-w-0 flex-1'
          }
        >
          <SceneCanvas
            floors={floors}
            activeFloorId={activeFloorId}
            showAllFloors={showAllFloors}
            onToggleShowAllFloors={() => setShowAllFloors((v) => !v)}
            shapes={shapes}
            openings={openings}
            circulations={circulations}
            furnitures={furnitures}
            selectedId={selectedId}
            selectedOpeningId={selectedOpeningId}
            selectedCirculationId={selectedCirculationId}
            selectedFurnitureId={selectedFurnitureId}
            showGrid={showGrid}
            showAxes={showAxes}
            lightConfig={lightConfig}
            exportRootRef={exportRootRef}
            onSelectShape={(id) => {
              setSelectedId(id);
              if (id) {
                setSidebarTab('structure');
                setIsPanelOpen(true);
              }
            }}
            onSelectOpening={(id) => {
              setSelectedOpeningId(id);
              if (id) {
                setSidebarTab('openings');
                setIsPanelOpen(true);
              }
            }}
            onSelectCirculation={(id) => {
              setSelectedCirculationId(id);
              if (id) {
                setSidebarTab('openings');
                setIsPanelOpen(true);
              }
            }}
            onSelectFurniture={(id) => {
              setSelectedFurnitureId(id);
              if (id) {
                setSidebarTab('furniture');
                setIsPanelOpen(true);
              }
            }}
          />
        </section>

        {/* 最右側極簡四分頁次目錄控制板 */}
        <RightSidebar
          isOpen={isPanelOpen}
          activeTab={sidebarTab}
          onToggleOpen={setIsPanelOpen}
          onChangeTab={setSidebarTab}
          floors={floors}
          activeFloorId={activeFloorId}
          showAllFloors={showAllFloors}
          selectedShape={selectedShape}
          selectedOpening={selectedOpening}
          selectedCirculation={selectedCirculation}
          selectedFurniture={selectedFurniture}
          wallSettings={wallSettings}
          lightConfig={lightConfig}
          pendingOpeningPreset={pendingOpeningPreset}
          pendingCirculationPreset={pendingCirculationPreset}
          pendingFurniturePreset={pendingFurniturePreset}
          onChangeLightConfig={(patch) =>
            setLightConfig((prev) => ({ ...prev, ...patch }))
          }
          onUpdateShape={handleUpdateShapeById}
          onUpdateShapePoints={handleUpdateShapePoints}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          onConvertToWall={handleConvertToWall}
          onUpdateOpening={handleUpdateOpening}
          onDeleteOpening={handleDeleteOpening}
          onUpdateCirculation={handleUpdateCirculation}
          onDeleteCirculation={handleDeleteCirculation}
          onUpdateFurniture={handleUpdateFurniture}
          onDeleteFurniture={handleDeleteFurniture}
          onChangeWallSettings={handleChangeWallSettings}
          onApplyWallPreset={handleApplyWallPreset}
          onSelectOpeningPreset={(preset) => {
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setPendingOpeningPreset(preset);
            if (preset) {
              setStatusMessage(`已選擇「${preset.label}」，請點擊左側牆體放置`);
            }
          }}
          onSelectCirculationPreset={(preset) => {
            setPendingOpeningPreset(null);
            setPendingFurniturePreset(null);
            setPendingCirculationPreset(preset);
            if (preset) {
              setStatusMessage(`已選擇「${preset.label}」，請點擊左側畫布放置`);
            }
          }}
          onSelectFurniturePreset={(preset) => {
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(preset);
            if (preset) {
              setStatusMessage(
                `已選擇「${preset.label}」，請點擊左側畫布擺放（靠近牆體自動對齊）`
              );
            }
          }}
          onSelectFloor={setActiveFloorId}
          onAddFloor={handleAddFloor}
          onDuplicateFloorUp={handleDuplicateFloorUp}
          onAddBasement={handleAddBasement}
          onToggleFloorVisible={handleToggleFloorVisible}
          onDeleteFloor={handleDeleteFloor}
          onUpdateFloor={handleUpdateFloor}
          onToggleShowAllFloors={() => setShowAllFloors((v) => !v)}
          onGenerateSlabForActiveFloor={handleGenerateSlabForActiveFloor}
          onStartDrawFloorZone={() => {
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setActiveTool('floor-zone');
            setStatusMessage('請在左側 2D 畫布拖曳框選繪製分區地板');
          }}
        />
      </div>
    </div>
  );
}

export default App;