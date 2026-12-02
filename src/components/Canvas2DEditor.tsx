import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Copy,
  Hexagon,
  Magnet,
  MousePointer2,
  PenTool,
  Pentagon,
  Redo2,
  Scissors,
  Spline,
  Square,
  Star,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type {
  AppMode,
  CirculationPreset,
  DrawTool,
  FloorLevel,
  OpeningItem,
  OpeningPreset,
  Point2D,
  Shape2DItem,
  ShapeType,
  VerticalItem,
  WallSettings,
} from '../types/scene';
import {
  generateArcPoints,
  generateCirclePoints,
  generateRectanglePoints,
  generateRegularPolygonPoints,
  generateSemicirclePoints,
  generateStarPoints,
  hasValidBounds,
  isPointInPolygon,
  simplifyFreehandPoints,
  snapPoint,
} from '../utils/geometry2d';
import {
  computeClosedWallRings,
  computeCornerAngleDeg,
  computeOpenWallOutline,
  isPointNearPolyline,
} from '../utils/wallGeometry';
import {
  findNearestWallSnap,
  getOpeningWorldPose,
  type WallSnapResult,
} from '../utils/openingPlacement';
import {
  computeStairMetrics,
  getCirculationWorldFootprint,
  getFloorClimbInfo,
} from '../utils/circulationGeometry';

interface Canvas2DEditorProps {
  appMode: AppMode;
  floors: FloorLevel[];
  activeFloorId: string;
  hideToolbar?: boolean;
  forceShowDimensions?: boolean;
  wallSettings: WallSettings;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  selectedId: string | null;
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  activeTool: DrawTool;
  snapEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectShape: (id: string | null) => void;
  onSelectOpening: (id: string | null) => void;
  onSelectCirculation: (id: string | null) => void;
  onCancelPendingOpening: () => void;
  onCancelPendingCirculation: () => void;
  onPlaceOpening: (preset: OpeningPreset, snap: WallSnapResult) => void;
  onPlaceCirculation: (
    preset: CirculationPreset,
    position: Point2D,
    rotationDeg: number
  ) => void;
  onMoveOpening: (id: string, snap: WallSnapResult) => void;
  onMoveCirculation: (id: string, position: Point2D, rotationDeg?: number) => void;
  onAddSlabCutout: (floorId: string, polygon: Point2D[]) => void;
  onChangeTool: (tool: DrawTool) => void;
  onToggleSnap: () => void;
  onCreateShape: (
    type: ShapeType,
    points: Point2D[],
    options?: { isWall?: boolean; isOpenPath?: boolean }
  ) => void;
  onMoveShape: (id: string, deltaX: number, deltaY: number, commit: boolean) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
}

const PIXELS_PER_METER = 50;
const SNAP_RADIUS_PX = 14;

const SemicircleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M3 17a9 9 0 0 1 18 0Z" />
  </svg>
);

const ArcIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M4 18A12 12 0 0 1 20 8" />
    <circle cx="4" cy="18" r="1.5" fill="currentColor" />
    <circle cx="20" cy="8" r="1.5" fill="currentColor" />
  </svg>
);

function createHatchPattern(
  ctx: CanvasRenderingContext2D,
  color: string
): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 10;
  tile.height = 10;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.strokeStyle = color;
  tctx.globalAlpha = 0.45;
  tctx.lineWidth = 1.2;
  tctx.beginPath();
  tctx.moveTo(0, 10);
  tctx.lineTo(10, 0);
  tctx.moveTo(-5, 5);
  tctx.lineTo(5, -5);
  tctx.moveTo(5, 15);
  tctx.lineTo(15, 5);
  tctx.stroke();
  return ctx.createPattern(tile, 'repeat');
}

export const Canvas2DEditor: React.FC<Canvas2DEditorProps> = ({
  appMode,
  floors,
  activeFloorId,
  hideToolbar = false,
  forceShowDimensions = false,
  wallSettings,
  shapes,
  openings,
  circulations,
  selectedId,
  selectedOpeningId,
  selectedCirculationId,
  pendingOpeningPreset,
  pendingCirculationPreset,
  activeTool,
  snapEnabled,
  canUndo,
  canRedo,
  onSelectShape,
  onSelectOpening,
  onSelectCirculation,
  onCancelPendingOpening,
  onCancelPendingCirculation,
  onPlaceOpening,
  onPlaceCirculation,
  onMoveOpening,
  onMoveCirculation,
  onAddSlabCutout,
  onChangeTool,
  onToggleSnap,
  onCreateShape,
  onMoveShape,
  onDuplicateSelected,
  onDeleteSelected,
  onUndo,
  onRedo,
  onClearAll,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 640 });

  const [polyPoints, setPolyPoints] = useState<Point2D[]>([]);
  const [hoverWorld, setHoverWorld] = useState<Point2D | null>(null);
  const [isSnappingStart, setIsSnappingStart] = useState(false);
  const [snappedCornerTarget, setSnappedCornerTarget] = useState<Point2D | null>(
    null
  );
  const [pendingWallSnap, setPendingWallSnap] = useState<WallSnapResult | null>(
    null
  );
  const [pendingCircPreview, setPendingCircPreview] = useState<{
    position: Point2D;
    rotationDeg: number;
  } | null>(null);

  const [isDrawingDrag, setIsDrawingDrag] = useState(false);
  const [dragStartWorld, setDragStartWorld] = useState<Point2D | null>(null);
  const [previewPoints, setPreviewPoints] = useState<Point2D[]>([]);
  const [freehandAutoClose, setFreehandAutoClose] = useState(true);
  const [showGeoMenu, setShowGeoMenu] = useState(false);

  const [isMovingShape, setIsMovingShape] = useState(false);
  const [isMovingOpening, setIsMovingOpening] = useState(false);
  const [isMovingCirculation, setIsMovingCirculation] = useState(false);
  const moveLastWorldRef = useRef<Point2D | null>(null);
  const hasMovedRef = useRef(false);

  const isDirectWall = appMode === 'architecture' && wallSettings.directWallMode;

  const activeFloorShapes = useMemo(
    () =>
      shapes.filter(
        (s) => (s.floorId ?? floors[0]?.id ?? 'floor-1') === activeFloorId
      ),
    [shapes, floors, activeFloorId]
  );

  const activeFloorIndex = Math.max(
    0,
    floors.findIndex((f) => f.id === activeFloorId)
  );

  const activeFloorCirculations = useMemo(
    () =>
      circulations.filter(
        (c) =>
          c.floorId === activeFloorId ||
          (c.type === 'elevator' &&
            activeFloorIndex >= c.startFloorIndex &&
            activeFloorIndex <= c.endFloorIndex)
      ),
    [circulations, activeFloorId, activeFloorIndex]
  );

  const activeFloor = useMemo(
    () => floors.find((f) => f.id === activeFloorId) ?? floors[0],
    [floors, activeFloorId]
  );

  const lowerFloor = useMemo(
    () =>
      activeFloor
        ? floors.find((f) => f.levelIndex === activeFloor.levelIndex - 1)
        : undefined,
    [floors, activeFloor]
  );

  const wallEndpoints = useMemo(() => {
    const pts: Point2D[] = [];
    activeFloorShapes.forEach((s) => {
      if (s.isWall && s.points.length >= 2) {
        if (s.isOpenPath) {
          pts.push(s.points[0], s.points[s.points.length - 1]);
        } else {
          pts.push(...s.points);
        }
      }
    });
    // 跨樓層端點吸附：當顯示下層參考線時，允許吸附至下一層牆體端點
    if (wallSettings.showLowerFloorRef && lowerFloor) {
      shapes
        .filter((s) => s.isWall && s.floorId === lowerFloor.id && s.points.length >= 2)
        .forEach((s) => {
          if (s.isOpenPath) {
            pts.push(s.points[0], s.points[s.points.length - 1]);
          } else {
            pts.push(...s.points);
          }
        });
    }
    return pts;
  }, [activeFloorShapes, wallSettings.showLowerFloorRef, lowerFloor, shapes]);

  const worldToScreen = useCallback(
    (pt: Point2D) => ({
      x: canvasSize.width / 2 + pt.x * PIXELS_PER_METER,
      y: canvasSize.height / 2 + pt.y * PIXELS_PER_METER,
    }),
    [canvasSize]
  );

  const screenToWorld = useCallback(
    (sx: number, sy: number): Point2D => ({
      x: (sx - canvasSize.width / 2) / PIXELS_PER_METER,
      y: (sy - canvasSize.height / 2) / PIXELS_PER_METER,
    }),
    [canvasSize]
  );

  useEffect(() => {
    setPolyPoints([]);
    setPreviewPoints([]);
    setIsDrawingDrag(false);
    setDragStartWorld(null);
    setIsSnappingStart(false);
    setSnappedCornerTarget(null);
  }, [activeTool, appMode, pendingOpeningPreset]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setCanvasSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingOpeningPreset) {
          onCancelPendingOpening();
          setPendingWallSnap(null);
          return;
        }
        if (pendingCirculationPreset) {
          onCancelPendingCirculation();
          setPendingCircPreview(null);
          return;
        }
      }
      if (e.key === 'Enter' && activeTool === 'polygon' && polyPoints.length >= 2) {
        if (isDirectWall) {
          onCreateShape('polygon', polyPoints, { isWall: true, isOpenPath: true });
          setPolyPoints([]);
        } else if (polyPoints.length >= 3 && hasValidBounds(polyPoints)) {
          onCreateShape('polygon', polyPoints);
          setPolyPoints([]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    polyPoints,
    isDirectWall,
    pendingOpeningPreset,
    onCancelPendingOpening,
    onCreateShape,
  ]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const rawWorld = screenToWorld(sx, sy);

    let cornerHit: Point2D | null = null;
    if (
      appMode === 'architecture' &&
      wallSettings.cornerSnap &&
      activeTool !== 'select' &&
      !pendingOpeningPreset
    ) {
      for (const ep of wallEndpoints) {
        const epScreen = worldToScreen(ep);
        if (Math.hypot(sx - epScreen.x, sy - epScreen.y) <= SNAP_RADIUS_PX) {
          cornerHit = ep;
          break;
        }
      }
    }

    const snappedWorld = cornerHit ?? snapPoint(rawWorld, snapEnabled);
    return { sx, sy, rawWorld, snappedWorld, cornerHit };
  };

  /** 繪製 2D 門窗建築符號（包含單開門四分之一圓弧與左右距離標註） */
  const drawOpeningSymbol = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      pose: WallSnapResult,
      spec: {
        type: OpeningItem['type'];
        widthCm: number;
        swingHinge: OpeningItem['swingHinge'];
        swingSide: OpeningItem['swingSide'];
        archTop?: boolean;
      },
      isSelected: boolean,
      showDistLabel: boolean
    ) => {
      const sc = worldToScreen(pose.center);
      const wPx = (spec.widthCm / 100) * PIXELS_PER_METER;
      const tPx = pose.wallThickness * PIXELS_PER_METER;

      ctx.save();
      ctx.translate(sc.x, sc.y);
      ctx.rotate(pose.angleRad);

      // 1. 清除牆體內部斜線，形成開口底色
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(-wPx / 2, -tPx / 2 - 1, wPx, tPx + 2);

      // 2. 門窗兩側端框線
      ctx.strokeStyle = isSelected ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = isSelected ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(-wPx / 2, -tPx / 2);
      ctx.lineTo(-wPx / 2, tPx / 2);
      ctx.moveTo(wPx / 2, -tPx / 2);
      ctx.lineTo(wPx / 2, tPx / 2);
      ctx.stroke();

      // 3. 依門窗類型繪製專屬符號
      if (spec.type === 'single-door') {
        const hingeX = spec.swingHinge === 'left' ? -wPx / 2 : wPx / 2;
        const sideDir = spec.swingSide === 'inward' ? -1 : 1;
        const leafEndY = sideDir * wPx;

        // 門扇直線
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(hingeX, 0);
        ctx.lineTo(hingeX, leafEndY);
        ctx.stroke();

        // 經典四分之一圓弧開門方向符號
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isSelected
          ? 'rgba(251, 191, 36, 0.9)'
          : 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (spec.swingHinge === 'left') {
          if (sideDir > 0) {
            ctx.arc(hingeX, 0, wPx, 0, Math.PI / 2, false);
          } else {
            ctx.arc(hingeX, 0, wPx, -Math.PI / 2, 0, false);
          }
        } else {
          if (sideDir > 0) {
            ctx.arc(hingeX, 0, wPx, Math.PI / 2, Math.PI, false);
          } else {
            ctx.arc(hingeX, 0, wPx, Math.PI, Math.PI * 1.5, false);
          }
        }
        ctx.stroke();
        ctx.restore();
      } else if (spec.type === 'double-door') {
        // 雙開拉門交錯線條
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, -tPx * 0.2);
        ctx.lineTo(wPx * 0.05, -tPx * 0.2);
        ctx.moveTo(-wPx * 0.05, tPx * 0.2);
        ctx.lineTo(wPx / 2, tPx * 0.2);
        ctx.stroke();
      } else if (
        spec.type === 'standard-window' ||
        spec.type === 'floor-window'
      ) {
        // 窗戶雙層玻璃線條
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-wPx / 2, -tPx / 2, wPx, tPx);
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, 0);
        ctx.lineTo(wPx / 2, 0);
        ctx.stroke();
      } else if (spec.type === 'wall-opening') {
        // 純牆體開孔虛線（若為拱門洞額外繪製中心弧線標示）
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-wPx / 2, -tPx / 2, wPx, tPx);
        if (spec.archTop) {
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(wPx / 4, tPx * 0.4), Math.PI, 0, false);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();

      // 4. 即時顯示距離牆體左右兩端點的公分數
      if (showDistLabel) {
        const label = `左側 ${pose.leftDistCm} cm | 右側 ${pose.rightDistCm} cm`;
        ctx.save();
        ctx.font = '600 11px sans-serif';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(sc.x - tw / 2, sc.y - 34, tw, 20);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sc.x - tw / 2, sc.y - 34, tw, 20);
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, sc.x, sc.y - 24);
        ctx.restore();
      }
    },
    [worldToScreen]
  );

  const drawDimensionsForPolyline = useCallback(
    (ctx: CanvasRenderingContext2D, pts: Point2D[], isClosedLoop: boolean) => {
      if (pts.length < 2) return;
      const segCount = isClosedLoop ? pts.length : pts.length - 1;

      ctx.save();
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < segCount; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const lenMeters = Math.hypot(b.x - a.x, b.y - a.y);
        if (lenMeters < 0.15) continue;

        const sa = worldToScreen(a);
        const sb = worldToScreen(b);
        const mx = (sa.x + sb.x) / 2;
        const my = (sa.y + sb.y) / 2;

        const dx = sb.x - sa.x;
        const dy = sb.y - sa.y;
        const dLen = Math.hypot(dx, dy) || 1;
        const nx = (-dy / dLen) * 14;
        const ny = (dx / dLen) * 14;

        const label = `${Math.round(lenMeters * 100)} cm`;
        const textW = ctx.measureText(label).width + 8;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(mx + nx - textW / 2, my + ny - 9, textW, 18);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(label, mx + nx, my + ny);
      }

      if (pts.length >= 3 && pts.length <= 16) {
        const startIdx = isClosedLoop ? 0 : 1;
        const endIdx = isClosedLoop ? pts.length : pts.length - 1;
        for (let i = startIdx; i < endIdx; i++) {
          const prev = pts[(i - 1 + pts.length) % pts.length];
          const curr = pts[i];
          const next = pts[(i + 1) % pts.length];
          const angle = computeCornerAngleDeg(prev, curr, next);
          if (angle > 0 && angle < 180) {
            const sc = worldToScreen(curr);
            ctx.fillStyle = '#fbbf24';
            ctx.fillText(`${angle}°`, sc.x + 14, sc.y - 12);
          }
        }
      }
      ctx.restore();
    },
    [worldToScreen]
  );

  /** 繪製標準 2D 樓梯與電梯建築平面符號（踏階線條、UP 箭頭、折斷線、電梯 X 符號） */
  const drawCirculationSymbol = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      item: VerticalItem,
      isSelected: boolean,
      isPreview = false
    ) => {
      const climb = getFloorClimbInfo(floors, item.floorId);
      const metrics = computeStairMetrics(
        climb.totalRiseM,
        item.widthCm,
        item.treadDepthCm
      );
      const sc = worldToScreen(item.position);
      const rad = (item.rotationDeg * Math.PI) / 180;
      const m = item.mirror ? -1 : 1;
      const wPx = metrics.widthM * PIXELS_PER_METER;
      const dPx = metrics.treadDepthM * PIXELS_PER_METER;

      ctx.save();
      ctx.translate(sc.x, sc.y);
      ctx.rotate(rad);
      ctx.globalAlpha = isPreview ? 0.72 : 1;

      const strokeColor = isSelected ? '#fbbf24' : '#38bdf8';
      const fillBg = isSelected
        ? 'rgba(251, 191, 36, 0.14)'
        : 'rgba(56, 189, 248, 0.12)';

      if (item.type === 'elevator') {
        // 正方形井道 + 對角線 X 符號
        ctx.fillStyle = fillBg;
        ctx.fillRect(-wPx / 2, -wPx / 2, wPx, wPx);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.8;
        ctx.strokeRect(-wPx / 2, -wPx / 2, wPx, wPx);

        ctx.beginPath();
        ctx.moveTo(-wPx / 2, -wPx / 2);
        ctx.lineTo(wPx / 2, wPx / 2);
        ctx.moveTo(wPx / 2, -wPx / 2);
        ctx.lineTo(-wPx / 2, wPx / 2);
        ctx.stroke();

        // 出入口雙開門方向線（下方 +Y 側）
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(-wPx * 0.35, wPx / 2 - 3, wPx * 0.7, 6);
        ctx.strokeStyle = '#f8fafc';
        ctx.strokeRect(-wPx * 0.35, wPx / 2 - 3, wPx * 0.7, 6);

        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('電梯', 0, -wPx / 2 - 8);
        ctx.restore();
        return;
      }

      if (item.type === 'straight-stair') {
        const lenPx = metrics.stepCount * dPx;
        ctx.fillStyle = fillBg;
        ctx.fillRect(-wPx / 2, -lenPx / 2, wPx, lenPx);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.6;
        ctx.strokeRect(-wPx / 2, -lenPx / 2, wPx, lenPx);

        // 繪製踏階平行線
        ctx.beginPath();
        for (let i = 1; i < metrics.stepCount; i++) {
          const y = lenPx / 2 - i * dPx;
          ctx.moveTo(-wPx / 2, y);
          ctx.lineTo(wPx / 2, y);
        }
        ctx.stroke();

        // UP 行進方向箭頭（由下 +Y 往上 -Y）
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, lenPx / 2 - 8);
        ctx.lineTo(0, -lenPx / 2 + 8);
        ctx.moveTo(-6, -lenPx / 2 + 16);
        ctx.lineTo(0, -lenPx / 2 + 8);
        ctx.lineTo(6, -lenPx / 2 + 16);
        ctx.stroke();

        // 標準斜向折斷線（Break Line）
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2 - 6, -lenPx * 0.1);
        ctx.lineTo(wPx / 2 + 6, -lenPx * 0.25);
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('UP', 0, lenPx / 2 - 12);
        ctx.restore();
        return;
      }

      if (item.type === 'spiral-stair') {
        const rPx = (metrics.widthM + 0.15) * PIXELS_PER_METER;
        ctx.fillStyle = fillBg;
        ctx.beginPath();
        ctx.arc(0, 0, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.6;
        ctx.stroke();

        // 中心立柱圓與放射狀踏階線
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < metrics.stepCount; i++) {
          const a = m * (i / metrics.stepCount) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
          ctx.lineTo(Math.cos(a) * rPx, Math.sin(a) * rPx);
          ctx.stroke();
        }
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('UP', 0, rPx + 12);
        ctx.restore();
        return;
      }

      // L 型與 U 型樓梯：使用計算好的外輪廓加上 UP 標示與折斷線
      const worldPts = getCirculationWorldFootprint(item, climb.totalRiseM, 0);
      ctx.restore();
      if (worldPts.length >= 3) {
        const sPts = worldPts.map(worldToScreen);
        ctx.save();
        ctx.globalAlpha = isPreview ? 0.72 : 1;
        ctx.beginPath();
        ctx.moveTo(sPts[0].x, sPts[0].y);
        for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
        ctx.closePath();
        ctx.fillStyle = fillBg;
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.6;
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          item.type === 'l-stair' ? 'L梯 UP' : 'U梯 UP',
          sc.x,
          sc.y + 4
        );
        ctx.restore();
      }
    },
    [floors, worldToScreen]
  );

  /** 畫布繪製主迴圈 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { width, height } = canvasSize;
    const cx = width / 2;
    const cy = height / 2;

    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, width, height);

    const drawGrid = (step: number, stroke: string) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = cx % step; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = cy % step; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    };

    drawGrid(PIXELS_PER_METER * 0.25, 'rgba(148, 163, 184, 0.08)');
    drawGrid(PIXELS_PER_METER, 'rgba(148, 163, 184, 0.18)');

    ctx.strokeStyle = 'rgba(99, 102, 241, 0.5)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(129, 140, 248, 0.8)';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.stroke();

    // 繪製樓下參考底圖（25% 透明度淺灰色虛線，Ghost / Onion Skin 模式）
    if (wallSettings.showLowerFloorRef && lowerFloor) {
      shapes
        .filter((s) => s.isWall && s.floorId === lowerFloor.id)
        .forEach((shape) => {
          if (shape.points.length < 2) return;
          const sPts = shape.points.map(worldToScreen);
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sPts[0].x, sPts[0].y);
          for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
          if (!shape.isOpenPath) ctx.closePath();
          ctx.stroke();
          ctx.restore();
        });
    }

    // 繪製目前樓層的樓板開孔 / 挑高天井區域
    if (activeFloor && activeFloor.slabCutouts.length > 0) {
      activeFloor.slabCutouts.forEach((holePts) => {
        if (holePts.length < 3) return;
        const sPts = holePts.map(worldToScreen);
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(sPts[0].x, sPts[0].y);
        for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 中心標註
        const avgX = sPts.reduce((acc, p) => acc + p.x, 0) / sPts.length;
        const avgY = sPts.reduce((acc, p) => acc + p.y, 0) / sPts.length;
        ctx.fillStyle = '#fda4af';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('樓板開孔', avgX, avgY + 4);
        ctx.restore();
      });
    }

    // 繪製目前樓層的造型、牆體與樓板
    activeFloorShapes.forEach((shape) => {
      const isSelected = shape.id === selectedId;

      if (shape.isWall) {
        const thickness = shape.wallThickness ?? wallSettings.thicknessCm / 100;
        const hatch = createHatchPattern(ctx, shape.color);

        if (shape.isOpenPath) {
          const outline = computeOpenWallOutline(shape.points, thickness);
          if (outline.length < 3) return;
          const screenPts = outline.map(worldToScreen);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(screenPts[0].x, screenPts[0].y);
          for (let i = 1; i < screenPts.length; i++) {
            ctx.lineTo(screenPts[i].x, screenPts[i].y);
          }
          ctx.closePath();

          ctx.fillStyle = `${shape.color}30`;
          ctx.fill();
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill();
          }

          ctx.lineWidth = isSelected ? 2.5 : 1.6;
          ctx.strokeStyle = isSelected ? '#f8fafc' : shape.color;
          ctx.stroke();
          ctx.restore();
        } else {
          const { outer, inner } = computeClosedWallRings(shape.points, thickness);
          if (outer.length < 3) return;
          const outerScreen = outer.map(worldToScreen);
          const innerScreen = inner.map(worldToScreen);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(outerScreen[0].x, outerScreen[0].y);
          for (let i = 1; i < outerScreen.length; i++) {
            ctx.lineTo(outerScreen[i].x, outerScreen[i].y);
          }
          ctx.closePath();

          if (innerScreen.length >= 3) {
            ctx.moveTo(innerScreen[0].x, innerScreen[0].y);
            for (let i = 1; i < innerScreen.length; i++) {
              ctx.lineTo(innerScreen[i].x, innerScreen[i].y);
            }
            ctx.closePath();
          }

          ctx.fillStyle = `${shape.color}30`;
          ctx.fill('evenodd');
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill('evenodd');
          }

          ctx.lineWidth = isSelected ? 2.5 : 1.6;
          ctx.strokeStyle = isSelected ? '#f8fafc' : shape.color;
          ctx.stroke();
          ctx.restore();
        }

        if (
          (wallSettings.showDimensions || forceShowDimensions) &&
          (isSelected || appMode === 'architecture' || forceShowDimensions)
        ) {
          if (shape.points.length <= 16) {
            drawDimensionsForPolyline(ctx, shape.points, !shape.isOpenPath);
          }
        }
        return;
      }

      if (shape.points.length < 3) return;
      const screenPts = shape.points.map(worldToScreen);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(screenPts[0].x, screenPts[0].y);
      for (let i = 1; i < screenPts.length; i++) {
        ctx.lineTo(screenPts[i].x, screenPts[i].y);
      }
      ctx.closePath();

      ctx.fillStyle = `${shape.color}38`;
      ctx.fill();

      ctx.lineWidth = isSelected ? 2.8 : 1.8;
      ctx.strokeStyle = isSelected ? '#f8fafc' : shape.color;
      ctx.stroke();
      ctx.restore();
    });

    // 繪製已放置的門窗符號（僅限目前樓層牆體）
    openings.forEach((op) => {
      const wall = activeFloorShapes.find((s) => s.id === op.wallId);
      if (!wall || !wall.isWall) return;
      const pose = getOpeningWorldPose(op, wall);
      if (!pose) return;
      const isOpSelected = op.id === selectedOpeningId;
      drawOpeningSymbol(ctx, pose, op, isOpSelected, isOpSelected);
    });

    // 繪製目前樓層的樓梯與電梯建築平面符號
    activeFloorCirculations.forEach((circ) => {
      drawCirculationSymbol(ctx, circ, circ.id === selectedCirculationId, false);
    });

    // 繪製正在放置預覽的樓梯或電梯
    if (pendingCirculationPreset && pendingCircPreview) {
      const previewItem: VerticalItem = {
        id: 'preview-circ',
        name: pendingCirculationPreset.label,
        type: pendingCirculationPreset.type,
        floorId: activeFloorId,
        startFloorIndex: activeFloorIndex,
        endFloorIndex: Math.max(activeFloorIndex + 1, floors.length - 1),
        position: pendingCircPreview.position,
        rotationDeg: pendingCircPreview.rotationDeg,
        mirror: false,
        widthCm: pendingCirculationPreset.defaultWidthCm,
        treadDepthCm: pendingCirculationPreset.defaultTreadDepthCm,
        handrailStyle: 'double',
        materialId: 'wood',
        elevatorShaftType: 'glass',
        autoCutSlab: true,
      };
      drawCirculationSymbol(ctx, previewItem, true, true);
    }

    // 繪製正在吸附預覽放置的門窗
    if (pendingOpeningPreset && pendingWallSnap) {
      drawOpeningSymbol(
        ctx,
        pendingWallSnap,
        {
          type: pendingOpeningPreset.type,
          widthCm: pendingOpeningPreset.widthCm,
          swingHinge: 'left',
          swingSide: 'inward',
          archTop: pendingOpeningPreset.archTop,
        },
        true,
        true
      );
    }

    // 繪製多邊形 / 直接畫牆草稿
    if (!pendingOpeningPreset && activeTool === 'polygon' && polyPoints.length > 0) {
      const livePoints = hoverWorld ? [...polyPoints, hoverWorld] : polyPoints;
      const thickness = wallSettings.thicknessCm / 100;

      if (isDirectWall && livePoints.length >= 2) {
        const outline = computeOpenWallOutline(livePoints, thickness);
        if (outline.length >= 3) {
          const sPts = outline.map(worldToScreen);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sPts[0].x, sPts[0].y);
          for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
          ctx.closePath();
          ctx.fillStyle = `${wallSettings.color}35`;
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      const screenPts = polyPoints.map(worldToScreen);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(screenPts[0].x, screenPts[0].y);
      for (let i = 1; i < screenPts.length; i++) {
        ctx.lineTo(screenPts[i].x, screenPts[i].y);
      }
      ctx.stroke();

      if (hoverWorld) {
        const last = screenPts[screenPts.length - 1];
        const target = isSnappingStart ? screenPts[0] : worldToScreen(hoverWorld);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = isSnappingStart ? '#34d399' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.restore();
      }

      screenPts.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, idx === 0 && isSnappingStart ? 7 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle =
          idx === 0 && polyPoints.length >= 3
            ? isSnappingStart
              ? '#34d399'
              : '#fbbf24'
            : '#38bdf8';
        ctx.fill();
      });

      if (isDirectWall && wallSettings.showDimensions) {
        drawDimensionsForPolyline(ctx, livePoints, false);
      }

      if (isSnappingStart && polyPoints.length >= 3) {
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('點擊起點閉合', screenPts[0].x + 10, screenPts[0].y + 16);
      }
    }

    // 繪製拖曳預覽
    if (!pendingOpeningPreset && isDrawingDrag && previewPoints.length >= 2) {
      const thickness = wallSettings.thicknessCm / 100;
      const isOpenWallPreview =
        isDirectWall && (activeTool === 'freehand' || activeTool === 'arc');

      if (isOpenWallPreview) {
        const outline = computeOpenWallOutline(previewPoints, thickness);
        if (outline.length >= 3) {
          const sPts = outline.map(worldToScreen);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sPts[0].x, sPts[0].y);
          for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
          ctx.closePath();
          ctx.fillStyle = `${wallSettings.color}35`;
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        const screenPts = previewPoints.map(worldToScreen);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(screenPts[0].x, screenPts[0].y);
        for (let i = 1; i < screenPts.length; i++) {
          ctx.lineTo(screenPts[i].x, screenPts[i].y);
        }
        if (activeTool !== 'arc' && (activeTool !== 'freehand' || freehandAutoClose)) {
          ctx.closePath();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
          ctx.fill();
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (snappedCornerTarget) {
      const sc = worldToScreen(snappedCornerTarget);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('吸附端點', sc.x + 10, sc.y - 10);
      ctx.restore();
    }
  }, [
    canvasSize,
    floors,
    activeFloorId,
    activeFloorIndex,
    shapes,
    activeFloorShapes,
    openings,
    activeFloorCirculations,
    selectedId,
    selectedOpeningId,
    selectedCirculationId,
    pendingOpeningPreset,
    pendingWallSnap,
    pendingCirculationPreset,
    pendingCircPreview,
    activeTool,
    polyPoints,
    hoverWorld,
    isSnappingStart,
    isDrawingDrag,
    previewPoints,
    freehandAutoClose,
    appMode,
    wallSettings,
    isDirectWall,
    forceShowDimensions,
    snappedCornerTarget,
    worldToScreen,
    drawDimensionsForPolyline,
    drawOpeningSymbol,
    drawCirculationSymbol,
  ]);

  const finishPolyline = (pts: Point2D[], forceClosed: boolean) => {
    if (isDirectWall && !forceClosed) {
      if (pts.length >= 2) {
        onCreateShape('polygon', pts, { isWall: true, isOpenPath: true });
      }
    } else if (hasValidBounds(pts)) {
      onCreateShape('polygon', pts, {
        isWall: isDirectWall,
        isOpenPath: false,
      });
    }
    setPolyPoints([]);
    setIsSnappingStart(false);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    setShowGeoMenu(false);
    const { sx, sy, rawWorld, snappedWorld } = getCoords(e);

    // 1. 若處於門窗放置模式，點擊牆體吸附位置即放置門窗
    if (pendingOpeningPreset) {
      if (pendingWallSnap) {
        onPlaceOpening(pendingOpeningPreset, pendingWallSnap);
      }
      return;
    }

    // 1.5 若處於樓梯/電梯放置模式，點擊即放置（靠近牆體時自動平行對齊）
    if (pendingCirculationPreset) {
      const pos = pendingCircPreview?.position ?? snappedWorld;
      const rot = pendingCircPreview?.rotationDeg ?? 0;
      onPlaceCirculation(pendingCirculationPreset, pos, rot);
      setPendingCircPreview(null);
      return;
    }

    // 2. 選取工具：優先檢查是否點擊到已放置的門窗或樓梯/電梯
    if (activeTool === 'select') {
      for (const op of [...openings].reverse()) {
        const wall = activeFloorShapes.find((s) => s.id === op.wallId);
        if (!wall) continue;
        const pose = getOpeningWorldPose(op, wall);
        if (!pose) continue;
        const hitRadius = Math.max(0.25, op.widthCm / 200);
        if (Math.hypot(rawWorld.x - pose.center.x, rawWorld.y - pose.center.y) <= hitRadius) {
          onSelectShape(null);
          onSelectCirculation(null);
          onSelectOpening(op.id);
          setIsMovingOpening(true);
          return;
        }
      }

      for (const circ of [...activeFloorCirculations].reverse()) {
        const climb = getFloorClimbInfo(floors, circ.floorId);
        const fp = getCirculationWorldFootprint(circ, climb.totalRiseM, 0.1);
        if (isPointInPolygon(rawWorld, fp)) {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectCirculation(circ.id);
          setIsMovingCirculation(true);
          return;
        }
      }

      const hit = [...activeFloorShapes].reverse().find((s) => {
        if (s.isWall && s.isOpenPath) {
          const tol = Math.max(0.15, (s.wallThickness ?? 0.15) / 2 + 0.08);
          return isPointNearPolyline(rawWorld, s.points, tol);
        }
        return isPointInPolygon(rawWorld, s.points);
      });

      onSelectOpening(null);
      onSelectCirculation(null);
      if (hit) {
        onSelectShape(hit.id);
        setIsMovingShape(true);
        moveLastWorldRef.current = snappedWorld;
        hasMovedRef.current = false;
      } else {
        onSelectShape(null);
      }
      return;
    }

    if (activeTool === 'polygon') {
      if (polyPoints.length >= 3) {
        const firstScreen = worldToScreen(polyPoints[0]);
        if (Math.hypot(sx - firstScreen.x, sy - firstScreen.y) <= SNAP_RADIUS_PX) {
          finishPolyline(polyPoints, true);
          return;
        }
      }
      setPolyPoints((prev) => [...prev, snappedWorld]);
      return;
    }

    setIsDrawingDrag(true);
    setDragStartWorld(snappedWorld);
    setPreviewPoints([snappedWorld]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { sx, sy, rawWorld, snappedWorld, cornerHit } = getCoords(e);
    setHoverWorld(snappedWorld);
    setSnappedCornerTarget(cornerHit);

    // 門窗放置預覽沿牆吸附
    if (pendingOpeningPreset) {
      const snap = findNearestWallSnap(
        rawWorld,
        activeFloorShapes,
        pendingOpeningPreset.widthCm / 100
      );
      setPendingWallSnap(snap);
      return;
    }

    // 樓梯/電梯放置預覽（靠近牆體時自動平行吸附角度）
    if (pendingCirculationPreset) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.9);
      const rot = wallSnap ? Math.round((wallSnap.angleRad * 180) / Math.PI) : 0;
      setPendingCircPreview({
        position: snappedWorld,
        rotationDeg: rot,
      });
      return;
    }

    // 拖曳移動已放置的樓梯/電梯（靠近牆體自動平行對齊）
    if (activeTool === 'select' && isMovingCirculation && selectedCirculationId) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.55);
      const rot = wallSnap ? Math.round((wallSnap.angleRad * 180) / Math.PI) : undefined;
      onMoveCirculation(selectedCirculationId, snappedWorld, rot);
      return;
    }

    // 沿牆拖曳移動已放置的門窗
    if (activeTool === 'select' && isMovingOpening && selectedOpeningId) {
      const op = openings.find((o) => o.id === selectedOpeningId);
      if (op) {
        const snap = findNearestWallSnap(
          rawWorld,
          activeFloorShapes,
          op.widthCm / 100,
          1.2
        );
        if (snap) {
          onMoveOpening(op.id, snap);
        }
      }
      return;
    }

    if (activeTool === 'select' && isMovingShape && selectedId && moveLastWorldRef.current) {
      const dx = snappedWorld.x - moveLastWorldRef.current.x;
      const dy = snappedWorld.y - moveLastWorldRef.current.y;
      if (dx !== 0 || dy !== 0) {
        onMoveShape(selectedId, dx, dy, false);
        moveLastWorldRef.current = snappedWorld;
        hasMovedRef.current = true;
      }
      return;
    }

    if (activeTool === 'polygon' && polyPoints.length >= 3) {
      const firstScreen = worldToScreen(polyPoints[0]);
      setIsSnappingStart(
        Math.hypot(sx - firstScreen.x, sy - firstScreen.y) <= SNAP_RADIUS_PX
      );
      return;
    }

    if (!isDrawingDrag || !dragStartWorld) return;

    if (activeTool === 'freehand') {
      setPreviewPoints((prev) => [...prev, rawWorld]);
      return;
    }

    if (activeTool === 'arc') {
      setPreviewPoints(generateArcPoints(dragStartWorld, snappedWorld));
      return;
    }

    const radius = Math.hypot(
      snappedWorld.x - dragStartWorld.x,
      snappedWorld.y - dragStartWorld.y
    );

    switch (activeTool) {
      case 'rectangle':
      case 'slab-cutout':
        setPreviewPoints(
          generateRectanglePoints(dragStartWorld, snappedWorld, e.shiftKey)
        );
        break;
      case 'circle':
        setPreviewPoints(generateCirclePoints(dragStartWorld, radius));
        break;
      case 'semicircle':
        setPreviewPoints(generateSemicirclePoints(dragStartWorld, radius));
        break;
      case 'pentagon':
        setPreviewPoints(generateRegularPolygonPoints(dragStartWorld, radius, 5));
        break;
      case 'hexagon':
        setPreviewPoints(generateRegularPolygonPoints(dragStartWorld, radius, 6));
        break;
      case 'star':
        setPreviewPoints(generateStarPoints(dragStartWorld, radius, 5));
        break;
    }
  };

  const handleMouseUp = () => {
    if (isMovingOpening) {
      setIsMovingOpening(false);
      return;
    }
    if (isMovingCirculation) {
      setIsMovingCirculation(false);
      return;
    }

    if (isMovingShape && selectedId) {
      if (hasMovedRef.current) {
        onMoveShape(selectedId, 0, 0, true);
      }
      setIsMovingShape(false);
      moveLastWorldRef.current = null;
      hasMovedRef.current = false;
      return;
    }

    if (!isDrawingDrag) return;
    setIsDrawingDrag(false);
    setDragStartWorld(null);

    if (activeTool === 'freehand') {
      const simplified = simplifyFreehandPoints(previewPoints, 0.08);
      if (isDirectWall) {
        if (simplified.length >= 2) {
          onCreateShape('freehand', simplified, { isWall: true, isOpenPath: true });
        }
      } else if (
        freehandAutoClose &&
        simplified.length >= 3 &&
        hasValidBounds(simplified)
      ) {
        onCreateShape('freehand', simplified);
      }
      setPreviewPoints([]);
      return;
    }

    if (activeTool === 'arc') {
      if (previewPoints.length >= 3) {
        onCreateShape('arc', previewPoints, { isWall: true, isOpenPath: true });
      }
      setPreviewPoints([]);
      return;
    }

    if (activeTool === 'slab-cutout') {
      if (hasValidBounds(previewPoints)) {
        onAddSlabCutout(activeFloorId, previewPoints);
      }
      setPreviewPoints([]);
      return;
    }

    if (activeTool !== 'select' && activeTool !== 'polygon') {
      if (hasValidBounds(previewPoints)) {
        onCreateShape(activeTool, previewPoints, {
          isWall: isDirectWall,
          isOpenPath: false,
        });
      }
      setPreviewPoints([]);
    }
  };

  const handleDoubleClick = () => {
    if (activeTool === 'polygon') {
      if (isDirectWall && polyPoints.length >= 2) {
        finishPolyline(polyPoints, false);
      } else if (polyPoints.length >= 3) {
        finishPolyline(polyPoints, true);
      }
    }
  };

  const isGeoToolActive =
    activeTool === 'pentagon' || activeTool === 'hexagon' || activeTool === 'star';

  const toolButtonClass = (active: boolean) =>
    `relative flex h-8 w-8 items-center justify-center rounded-lg transition ${
      active
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-slate-950"
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          setHoverWorld(null);
          setSnappedCornerTarget(null);
          setPendingWallSnap(null);
          if (isDrawingDrag) handleMouseUp();
        }}
        onDoubleClick={handleDoubleClick}
        className={`block h-full w-full ${
          pendingOpeningPreset
            ? 'cursor-cell'
            : activeTool === 'select'
              ? 'cursor-default'
              : 'cursor-crosshair'
        }`}
      />

      {/* 上方半透明毛玻璃浮動式工具選單（僅顯示 3D 時自動隱藏） */}
      {!hideToolbar && (
      <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-slate-700/70 bg-slate-900/75 px-2 py-1.5 shadow-xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => onChangeTool('select')}
          className={toolButtonClass(activeTool === 'select' && !pendingOpeningPreset)}
          title="選取 / 移動圖形、牆體與門窗"
        >
          <MousePointer2 className="h-4 w-4" />
        </button>

        <div className="mx-0.5 h-5 w-px bg-slate-700/70" />

        <button
          type="button"
          onClick={() => onChangeTool('polygon')}
          className={toolButtonClass(activeTool === 'polygon' && !pendingOpeningPreset)}
          title={
            isDirectWall
              ? '直線 / 折線牆工具（雙擊或 Enter 完成牆段）'
              : '多邊形 / 折線工具'
          }
        >
          <Spline className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('freehand')}
          className={toolButtonClass(activeTool === 'freehand' && !pendingOpeningPreset)}
          title={isDirectWall ? '自由曲線牆工具' : '自由曲線工具'}
        >
          <PenTool className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('arc')}
          className={toolButtonClass(activeTool === 'arc' && !pendingOpeningPreset)}
          title="圓弧線工具（弧形牆體）"
        >
          <ArcIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('rectangle')}
          className={toolButtonClass(activeTool === 'rectangle' && !pendingOpeningPreset)}
          title="矩形工具（按住 Shift 鎖定正方形）"
        >
          <Square className="h-4 w-4" />
        </button>

        {appMode === 'architecture' && (activeFloor?.levelIndex ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => onChangeTool('slab-cutout')}
            className={toolButtonClass(activeTool === 'slab-cutout' && !pendingOpeningPreset)}
            title="樓板挖洞工具（於 2F 以上拉出樓梯口或挑高天井開孔）"
          >
            <Scissors className="h-4 w-4 text-rose-400" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeTool('circle')}
          className={toolButtonClass(activeTool === 'circle' && !pendingOpeningPreset)}
          title="圓形工具"
        >
          <Circle className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('semicircle')}
          className={toolButtonClass(activeTool === 'semicircle' && !pendingOpeningPreset)}
          title="半圓形工具"
        >
          <SemicircleIcon className="h-4 w-4" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowGeoMenu((v) => !v)}
            className={toolButtonClass(isGeoToolActive && !pendingOpeningPreset)}
            title="常用幾何（正五邊形 / 正六邊形 / 五角星）"
          >
            {activeTool === 'pentagon' ? (
              <Pentagon className="h-4 w-4" />
            ) : activeTool === 'hexagon' ? (
              <Hexagon className="h-4 w-4" />
            ) : (
              <Star className="h-4 w-4" />
            )}
          </button>

          {showGeoMenu && (
            <div className="absolute left-0 top-10 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onChangeTool('pentagon');
                  setShowGeoMenu(false);
                }}
                className="flex items-center gap-2 whitespace-nowrap rounded px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                <Pentagon className="h-3.5 w-3.5 text-indigo-400" />
                正五邊形
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeTool('hexagon');
                  setShowGeoMenu(false);
                }}
                className="flex items-center gap-2 whitespace-nowrap rounded px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                <Hexagon className="h-3.5 w-3.5 text-sky-400" />
                正六邊形
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeTool('star');
                  setShowGeoMenu(false);
                }}
                className="flex items-center gap-2 whitespace-nowrap rounded px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                <Star className="h-3.5 w-3.5 text-amber-400" />
                五角星
              </button>
            </div>
          )}
        </div>

        <div className="mx-0.5 h-5 w-px bg-slate-700/70" />

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
          title="復原上一步（Ctrl+Z / Cmd+Z）"
        >
          <Undo2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
          title="重做（Ctrl+Shift+Z / Ctrl+Y）"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSnap}
          className={toolButtonClass(snapEnabled)}
          title={snapEnabled ? '網格吸附：開啟' : '網格吸附：關閉'}
        >
          <Magnet className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={shapes.length === 0 && polyPoints.length === 0}
          onClick={onClearAll}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35"
          title="清空 2D 畫布與 3D 模型"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      )}

      {/* 門窗或樓梯/電梯放置模式提示條 */}
      {pendingOpeningPreset && (
        <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/50 bg-slate-900/90 px-3 py-1.5 text-xs text-amber-200 shadow-lg backdrop-blur-md">
          <span>
            正在放置「{pendingOpeningPreset.label}」：將滑鼠移至任意牆體上點擊放置
          </span>
          <button
            type="button"
            onClick={() => {
              onCancelPendingOpening();
              setPendingWallSnap(null);
            }}
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
            title="取消放置 (Esc)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {pendingCirculationPreset && (
        <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-sky-500/50 bg-slate-900/90 px-3 py-1.5 text-xs text-sky-200 shadow-lg backdrop-blur-md">
          <span>
            正在放置「{pendingCirculationPreset.label}」：點擊畫布放置（靠近牆體自動平行對齊）
          </span>
          <button
            type="button"
            onClick={() => {
              onCancelPendingCirculation();
              setPendingCircPreview(null);
            }}
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
            title="取消放置 (Esc)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isDirectWall && !pendingOpeningPreset && activeTool === 'polygon' && polyPoints.length >= 2 && (
        <div className="absolute left-3 top-16 z-10 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-slate-900/85 px-3 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
          <span>繪製牆體中（{polyPoints.length} 點）</span>
          <button
            type="button"
            onClick={() => finishPolyline(polyPoints, false)}
            className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-white hover:bg-emerald-500"
          >
            <Check className="h-3.5 w-3.5" />
            完成牆段
          </button>
        </div>
      )}

      {!isDirectWall && !pendingOpeningPreset && activeTool === 'freehand' && (
        <div className="absolute left-3 top-16 z-10 flex items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/75 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-md">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={freehandAutoClose}
              onChange={(e) => setFreehandAutoClose(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
            <span>自由曲線放開自動閉合</span>
          </label>
        </div>
      )}

      {activeTool === 'select' &&
        (selectedId || selectedOpeningId || selectedCirculationId) &&
        !pendingOpeningPreset &&
        !pendingCirculationPreset && (
        <div className="absolute bottom-12 left-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 text-xs backdrop-blur-md">
          {selectedId && (
            <button
              type="button"
              onClick={onDuplicateSelected}
              className="flex items-center gap-1 rounded px-2 py-1 text-slate-200 transition hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5 text-sky-400" />
              複製
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex items-center gap-1 rounded px-2 py-1 text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            刪除
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
        {pendingOpeningPreset
          ? '移動滑鼠至牆體中心線即可自動吸附並對齊角度，點擊完成挖洞放置'
          : isDirectWall
            ? '直接畫牆：繪製牆體後可從右側「門窗元件庫」選取門窗並點擊牆體挖洞'
            : '按住左鍵拖曳繪製閉合圖形，右側 3D 視窗將即時擠出生成'}
      </div>
    </div>
  );
};
