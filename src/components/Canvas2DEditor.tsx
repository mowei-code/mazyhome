import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass2DOverlay } from './Compass2DOverlay';
import type { SolidBooleanOp } from '../utils/solidBoolean';
import {
  getCirculationCursor,
  getFurnitureCursor,
  getOpeningCursor,
  getPaintBrushCursor,
  type PendingMaterialPaint,
} from '../utils/toolCursors';
import type { CustomComponentItem } from '../utils/customComponentsStore';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpFromLine,
  ArrowUpToLine,
  Box,
  Check,
  Circle,
  Compass,
  Cone,
  Copy,
  Crosshair,
  Cylinder,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Globe,
  GripVertical,
  Group,
  Hexagon,
  MousePointer2,
  PenTool,
  Pentagon,
  Redo2,
  RotateCcw,
  Route,
  Ruler,
  Scissors,
  Square,
  SquareDashedBottomCode,
  Star,
  Trash2,
  Undo2,
  Ungroup,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppMode,
  CirculationPreset,
  DimensionUnit,
  DrawTool,
  FloorLevel,
  FollowMeProfile,
  FurnitureItem,
  FurniturePreset,
  ImportedModelItem,
  OpeningItem,
  OpeningPreset,
  Point2D,
  Shape2DItem,
  ShapeType,
  VerticalItem,
  WallSettings,
} from '../types/scene';
import {
  drawAnnotationShape,
  drawImportedModelTopView,
  formatDimensionLabel,
} from '../utils/canvasAnnotations';
import { translateLabel, type AppLanguage } from '../utils/i18n';
import { drawFurnitureSymbol, getFurnitureFootprint } from '../utils/furniture2d';
import {
  generateArcPoints,
  generateCirclePoints,
  generateRectanglePoints,
  generateRegularPolygonPoints,
  generateSemicirclePoints,
  generateStarPoints,
  getPolygonBounds,
  hasValidBounds,
  isPointInPolygon,
  rotatePolygon,
  scalePolygon,
  simplifyFreehandPoints,
  snapPoint,
} from '../utils/geometry2d';
import {
  computeClosedWallRings,
  computeCornerAngleDeg,
  computeOffsetContour,
  computeOpenWallOutline,
  isPointNearPolyline,
} from '../utils/wallGeometry';
import {
  findNearestWallSnap,
  getOpeningWorldPose,
  isOpeningHost,
  type WallSnapResult,
} from '../utils/openingPlacement';
import {
  detectCurvedWallArc,
  pointOnCurvedArc,
} from '../utils/curvedWallMapping';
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
  traceUnderlay?: {
    dataUrl: string;
    widthM: number;
    heightM: number;
    opacity: number;
    visible: boolean;
    offsetX?: number;
    offsetY?: number;
    rotationDeg?: number;
  } | null;
  onUpdateTraceUnderlay?: (patch: {
    opacity?: number;
    visible?: boolean;
    offsetX?: number;
    offsetY?: number;
    rotationDeg?: number;
  }) => void;
  onClearTraceUnderlay?: () => void;
  onChangeWallSettings?: (patch: Partial<WallSettings>) => void;
  wallSettings: WallSettings;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  importedModels: ImportedModelItem[];
  selectedId: string | null;
  selectedIds: string[];
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
  selectedFurnitureId: string | null;
  selectedModelId: string | null;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  pendingFurniturePreset: FurniturePreset | null;
  pendingCustomComponent?: CustomComponentItem | null;
  activeTool: DrawTool;
  showCompass: boolean;
  northAngleDeg?: number;
  onChangeNorthAngle?: (deg: number) => void;
  snapEnabled: boolean;
  snapStep?: number;
  dimensionUnit?: DimensionUnit;
  resolvedTheme?: 'light' | 'dark';
  language?: AppLanguage;
  viewCommand?: { type: 'origin' | 'fit'; nonce: number } | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectShape: (id: string | null) => void;
  onSelectShapes: (ids: string[]) => void;
  onToggleCompass: () => void;
  onSelectOpening: (id: string | null) => void;
  onSelectCirculation: (id: string | null) => void;
  onSelectFurniture: (id: string | null) => void;
  onSelectModel: (id: string | null) => void;
  onCancelPendingOpening: () => void;
  onCancelPendingCirculation: () => void;
  onCancelPendingFurniture: () => void;
  pendingMaterialPaint?: PendingMaterialPaint | null;
  onPaintShape?: (shapeId: string) => void;
  onCancelMaterialPaint?: () => void;
  onPlaceCustomComponent?: (
    item: CustomComponentItem,
    position: Point2D,
    rotationDeg: number
  ) => void;
  onCancelPendingCustomComponent?: () => void;
  onPlaceOpening: (preset: OpeningPreset, snap: WallSnapResult) => void;
  onPlaceCirculation: (
    preset: CirculationPreset,
    position: Point2D,
    rotationDeg: number
  ) => void;
  onPlaceFurniture: (
    preset: FurniturePreset,
    position: Point2D,
    rotationDeg: number
  ) => void;
  onMoveOpening: (id: string, snap: WallSnapResult) => void;
  onMoveCirculation: (id: string, position: Point2D, rotationDeg?: number) => void;
  onMoveFurniture: (id: string, position: Point2D, rotationDeg?: number) => void;
  onMoveModel: (id: string, position: Point2D) => void;
  onAddSlabCutout: (floorId: string, polygon: Point2D[]) => void;
  onChangeTool: (tool: DrawTool) => void;
  onToggleSnap: () => void;
  onCreateShape: (
    type: ShapeType,
    points: Point2D[],
    options?: { isWall?: boolean; isOpenPath?: boolean; isFloorZone?: boolean }
  ) => void;
  onCreateAnnotation: (
    kind: 'text' | 'dimension' | 'leader' | 'compass',
    points: Point2D[],
    text?: string
  ) => void;
  onImportFileClick?: () => void;
  onMoveShape: (id: string, deltaX: number, deltaY: number, commit: boolean) => void;
  onUpdateShapePoints: (id: string, nextPoints: Point2D[], commit: boolean) => void;
  onPushPullShape?: (id: string, depth: number, commit: boolean) => void;
  onFollowMeShape?: (id: string, profile: FollowMeProfile) => void;
  onOffsetShape?: (id: string, offsetMeters: number) => void;
  onFlipShape?: (axis: 'horizontal' | 'vertical', mirrorCopy: boolean) => void;
  onDuplicateSelected: () => void;
  onCopySelected?: () => void;
  onPasteSelected?: () => void;
  onHideSelected?: () => void;
  onUnhideLast?: () => void;
  onShowAll?: () => void;
  hiddenCount?: number;
  onDeleteSelected: () => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  onSolidBoolean?: (op: SolidBooleanOp) => void;
  onMoveToFront?: () => void;
  onMoveToBack?: () => void;
  onConvertShapeToWall?: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
}

const PIXELS_PER_METER = 50;
const SNAP_RADIUS_PX = 14;

const PolylineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polyline points="4 18 9 7 15 15 20 6" />
    <circle cx="4" cy="18" r="1.6" fill="currentColor" />
    <circle cx="9" cy="7" r="1.6" fill="currentColor" />
    <circle cx="15" cy="15" r="1.6" fill="currentColor" />
    <circle cx="20" cy="6" r="1.6" fill="currentColor" />
  </svg>
);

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

const SolidUnionIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <path
      d="M4 5h10v4h6v10H10v-4H4V5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M7 9l4-4M7 13l8-8M11 15l6-6M14 19l6-6"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

const SolidSubtractIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <path
      d="M4 5h10v4H9v6H4V5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M6.5 9.5L11 5M6.5 13.5L9 11"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <rect
      x="9"
      y="9"
      width="11"
      height="10"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeDasharray="2.2 2"
      strokeLinejoin="round"
    />
  </svg>
);

const SolidTrimIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <path
      d="M4 5h10v4H9v6H4V5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <rect
      x="9"
      y="9"
      width="11"
      height="10"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M11 15l6-6M14 19l6-6"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

const SolidIntersectIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <rect
      x="4"
      y="5"
      width="11"
      height="10"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeDasharray="2.2 2"
      strokeLinejoin="round"
    />
    <rect
      x="9"
      y="9"
      width="11"
      height="10"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeDasharray="2.2 2"
      strokeLinejoin="round"
    />
    <rect
      x="9"
      y="9"
      width="6"
      height="6"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M9.5 14.5l5-5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

function isLightColor(hex: string): boolean {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 3 && clean.length !== 6) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.72;
}

function resolve2DStroke(color: string, isLightTheme: boolean): string {
  if (!isLightTheme) return color;
  return isLightColor(color) ? '#0f172a' : color;
}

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
  furnitures,
  importedModels,
  selectedId,
  selectedIds,
  selectedOpeningId,
  selectedCirculationId,
  selectedFurnitureId,
  selectedModelId,
  pendingOpeningPreset,
  pendingCirculationPreset,
  pendingFurniturePreset,
  pendingCustomComponent = null,
  traceUnderlay = null,
  onUpdateTraceUnderlay,
  onClearTraceUnderlay,
  onChangeWallSettings,
  activeTool,
  showCompass,
  northAngleDeg = 0,
  onChangeNorthAngle,
  snapEnabled,
  snapStep = 0.5,
  dimensionUnit = 'cm',
  resolvedTheme = 'dark',
  language = 'zh-TW',
  viewCommand = null,
  canUndo,
  canRedo,
  onSelectShape,
  onSelectShapes,
  onToggleCompass,
  onSelectOpening,
  onSelectCirculation,
  onSelectFurniture,
  onSelectModel,
  onCancelPendingOpening,
  onCancelPendingCirculation,
  onCancelPendingFurniture,
  pendingMaterialPaint = null,
  onPaintShape,
  onCancelMaterialPaint,
  onPlaceCustomComponent,
  onCancelPendingCustomComponent,
  onPlaceOpening,
  onPlaceCirculation,
  onPlaceFurniture,
  onMoveOpening,
  onMoveCirculation,
  onMoveFurniture,
  onMoveModel,
  onAddSlabCutout,
  onChangeTool,
  onToggleSnap: _onToggleSnap,
  onCreateShape,
  onCreateAnnotation,
  onImportFileClick: _onImportFileClick,
  onMoveShape,
  onUpdateShapePoints,
  onPushPullShape,
  onFollowMeShape,
  onOffsetShape,
  onFlipShape,
  onDuplicateSelected,
  onCopySelected,
  onPasteSelected,
  onHideSelected,
  onUnhideLast,
  onShowAll,
  hiddenCount = 0,
  onDeleteSelected,
  onGroupSelected,
  onUngroupSelected,
  onSolidBoolean,
  onMoveToFront,
  onMoveToBack,
  onConvertShapeToWall,
  onUndo,
  onRedo,
  onClearAll: _onClearAll,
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
  const [pendingFurniturePreview, setPendingFurniturePreview] = useState<{
    position: Point2D;
    rotationDeg: number;
  } | null>(null);

  const [isDrawingDrag, setIsDrawingDrag] = useState(false);
  const [dragStartWorld, setDragStartWorld] = useState<Point2D | null>(null);
  const [previewPoints, setPreviewPoints] = useState<Point2D[]>([]);
  const [freehandAutoClose, setFreehandAutoClose] = useState(false);
  const [showGeoMenu, setShowGeoMenu] = useState(false);
  const [userToolbarLayout, setUserToolbarLayout] = useState<
    'horizontal' | 'vertical' | null
  >(null);

  const [isMovingShape, setIsMovingShape] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    start: { x: number; y: number };
    end: { x: number; y: number };
    additive: boolean;
  } | null>(null);
  const [isMovingOpening, setIsMovingOpening] = useState(false);
  const [isMovingCirculation, setIsMovingCirculation] = useState(false);
  const [isMovingFurniture, setIsMovingFurniture] = useState(false);
  const [isMovingModel, setIsMovingModel] = useState(false);
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number } | null>(null);
  const toolbarDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // 專業描圖輔助工具狀態（有底圖時自動啟用，平時亦可透過右下角尺規鈕手動開關）
  const [showTraceHelpers, setShowTraceHelpers] = useState(false);
  const [showRulerCrosshair, setShowRulerCrosshair] = useState(true);
  const [orthoMode, setOrthoMode] = useState(false);
  const [guideLines, setGuideLines] = useState<
    Array<{ id: string; axis: 'h' | 'v'; coord: number }>
  >([]);
  const [guidePlaceAxis, setGuidePlaceAxis] = useState<'h' | 'v' | null>(null);
  const [measureActive, setMeasureActive] = useState(false);
  const [measurePts, setMeasurePts] = useState<Point2D[]>([]);
  const [showUnderlayTune, setShowUnderlayTune] = useState(false);

  useEffect(() => {
    if (traceUnderlay) {
      setShowTraceHelpers(true);
      setShowRulerCrosshair(true);
      setOrthoMode(true);
    }
  }, [traceUnderlay?.dataUrl]);

  // F8 切換正交鎖定 / Esc 結束量測或參考線放置模式
  useEffect(() => {
    const onHelperKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setOrthoMode((v) => !v);
      } else if (e.key === 'Escape') {
        if (measureActive) {
          setMeasureActive(false);
          setMeasurePts([]);
        }
        if (guidePlaceAxis) {
          setGuidePlaceAxis(null);
        }
      }
    };
    window.addEventListener('keydown', onHelperKeyDown);
    return () => window.removeEventListener('keydown', onHelperKeyDown);
  }, [measureActive, guidePlaceAxis]);
  const toolbarElRef = useRef<HTMLDivElement>(null);
  const [modelImgTick, setModelImgTick] = useState(0);
  const moveLastWorldRef = useRef<Point2D | null>(null);
  const hasMovedRef = useRef(false);

  // 互動式控制點編輯狀態（頂點拖曳 / 包圍盒縮放 / 旋轉桿）
  const [activeEditHandle, setActiveEditHandle] = useState<
    | { kind: 'vertex'; index: number }
    | {
        kind: 'scale';
        handleId: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
        anchor: Point2D;
        origWidth: number;
        origHeight: number;
        origPoints: Point2D[];
      }
    | {
        kind: 'rotate';
        center: Point2D;
        startAngle: number;
        origPoints: Point2D[];
      }
    | null
  >(null);
  const [liveRotateDeg, setLiveRotateDeg] = useState<number | null>(null);
  const [show3DMenu, setShow3DMenu] = useState(false);
  const [show3DFlipSub, setShow3DFlipSub] = useState(false);
  const [menu3DPos, setMenu3DPos] = useState<{ left: number; top: number } | null>(null);
  const btn3DRef = useRef<HTMLButtonElement>(null);
  const [menuGeoPos, setMenuGeoPos] = useState<{ left: number; top: number } | null>(null);
  const btnGeoRef = useRef<HTMLButtonElement>(null);
  const [showSolidMenu, setShowSolidMenu] = useState(false);
  const [menuSolidPos, setMenuSolidPos] = useState<{ left: number; top: number } | null>(null);
  const btnSolidRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showSolidMenu && !show3DMenu && !showGeoMenu) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (showGeoMenu) {
        const inGeoBtn = btnGeoRef.current?.contains(target);
        const inGeoMenu = Boolean(target.closest('[data-geo-menu="true"]'));
        if (!inGeoBtn && !inGeoMenu) {
          setShowGeoMenu(false);
        }
      }
      if (showSolidMenu) {
        const inSolidBtn = btnSolidRef.current?.contains(target);
        const inSolidMenu = Boolean(target.closest('[data-solid-menu="true"]'));
        if (!inSolidBtn && !inSolidMenu) {
          setShowSolidMenu(false);
        }
      }
      if (show3DMenu) {
        const in3DBtn = btn3DRef.current?.contains(target);
        const in3DMenu = Boolean(target.closest('[data-menu-3d="true"]'));
        if (!in3DBtn && !in3DMenu) {
          setShow3DMenu(false);
          setShow3DFlipSub(false);
        }
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [showSolidMenu, show3DMenu, showGeoMenu]);
  const [followMeProfile, setFollowMeProfile] = useState<FollowMeProfile>({
    shape: 'round',
    widthCm: 15,
    heightCm: 15,
  });
  const pushPullDragRef = useRef<{
    id: string;
    startScreenY: number;
    origDepth: number;
    lastDepth: number;
  } | null>(null);
  const [livePushPullCm, setLivePushPullCm] = useState<{
    pos: Point2D;
    cm: number;
  } | null>(null);
  const offsetDragRef = useRef<{
    id: string;
    center: Point2D;
    startDist: number;
    shape: Shape2DItem;
    lastOffsetM: number;
  } | null>(null);
  const [offsetPreview, setOffsetPreview] = useState<{
    points: Point2D[];
    isOpenPath: boolean;
    offsetCm: number;
    center: Point2D;
  } | null>(null);

  // 2D 畫布縮放與平移狀態（預設 100%, 無位移）
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // 右鍵 / 平板長按功能選單狀態
  const [radialMenuOpen, setRadialMenuOpen] = useState(false);
  const underlayImgRef = useRef<HTMLImageElement | null>(null);
  const [underlayReadyUrl, setUnderlayReadyUrl] = useState<string>('');

  useEffect(() => {
    if (!traceUnderlay?.dataUrl) {
      underlayImgRef.current = null;
      setUnderlayReadyUrl('');
      return;
    }
    const img = new Image();
    img.onload = () => {
      underlayImgRef.current = img;
      setUnderlayReadyUrl(traceUnderlay.dataUrl);
    };
    img.src = traceUnderlay.dataUrl;
  }, [traceUnderlay?.dataUrl]);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    targetKind: 'shape' | 'opening' | 'circulation' | 'model' | 'canvas';
    targetId?: string;
  } | null>(null);

  // 多點觸控（iPad 雙指捏合縮放平移）與長按計時器
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    origZoom: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);

  const pixelsPerMeter = PIXELS_PER_METER * zoom;

  const isDirectWall = appMode === 'architecture' && wallSettings.directWallMode;

  const activeFloorShapes = useMemo(
    () =>
      shapes.filter(
        (s) => (s.floorId ?? floors[0]?.id ?? 'floor-1') === activeFloorId
      ),
    [shapes, floors, activeFloorId]
  );

  // 處理編輯選單「回到原點 (Ctrl+Alt+O)」與「全覽模式 (Ctrl+Alt+F)」
  useEffect(() => {
    if (!viewCommand) return;
    if (viewCommand.type === 'origin') {
      setZoom(1);
      setPanOffset({ x: 0, y: 0 });
      return;
    }
    if (viewCommand.type === 'fit') {
      const visible = activeFloorShapes.filter((s) => !s.hidden && s.points.length > 0);
      if (visible.length === 0) {
        setZoom(1);
        setPanOffset({ x: 0, y: 0 });
        return;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const s of visible) {
        for (const p of s.points) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
      const wM = Math.max(0.5, maxX - minX);
      const hM = Math.max(0.5, maxY - minY);
      const padPx = 80;
      const availW = Math.max(120, canvasSize.width - padPx * 2);
      const availH = Math.max(120, canvasSize.height - padPx * 2);
      const fitZoom = Math.max(
        0.25,
        Math.min(4, Math.min(availW / (wM * 50), availH / (hM * 50)))
      );
      const cxM = (minX + maxX) / 2;
      const cyM = (minY + maxY) / 2;
      setZoom(fitZoom);
      setPanOffset({
        x: -cxM * 50 * fitZoom,
        y: -cyM * 50 * fitZoom,
      });
    }
  }, [viewCommand, activeFloorShapes, canvasSize.width, canvasSize.height]);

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
      x: canvasSize.width / 2 + panOffset.x + pt.x * pixelsPerMeter,
      y: canvasSize.height / 2 + panOffset.y + pt.y * pixelsPerMeter,
    }),
    [canvasSize, panOffset, pixelsPerMeter]
  );

  const screenToWorld = useCallback(
    (sx: number, sy: number): Point2D => ({
      x: (sx - canvasSize.width / 2 - panOffset.x) / pixelsPerMeter,
      y: (sy - canvasSize.height / 2 - panOffset.y) / pixelsPerMeter,
    }),
    [canvasSize, panOffset, pixelsPerMeter]
  );

  /** 以指定螢幕座標為中心縮放畫布 */
  const zoomAtScreenPoint = useCallback(
    (nextZoomRaw: number, sx: number, sy: number) => {
      const nextZoom = Math.min(4, Math.max(0.25, nextZoomRaw));
      const worldX = (sx - canvasSize.width / 2 - panOffset.x) / pixelsPerMeter;
      const worldY = (sy - canvasSize.height / 2 - panOffset.y) / pixelsPerMeter;
      const nextPpm = PIXELS_PER_METER * nextZoom;
      setZoom(nextZoom);
      setPanOffset({
        x: sx - canvasSize.width / 2 - worldX * nextPpm,
        y: sy - canvasSize.height / 2 - worldY * nextPpm,
      });
    },
    [canvasSize, panOffset, pixelsPerMeter]
  );

  /** 監聽滑鼠滾輪縮放（使用 passive: false 防止頁面跟著捲動） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAtScreenPoint(zoom * factor, sx, sy);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [zoom, zoomAtScreenPoint]);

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
        if (pendingMaterialPaint) {
          onCancelMaterialPaint?.();
          return;
        }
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
        if (pendingFurniturePreset) {
          onCancelPendingFurniture();
          setPendingFurniturePreview(null);
          return;
        }
        if (pendingCustomComponent) {
          onCancelPendingCustomComponent?.();
          setPendingFurniturePreview(null);
          return;
        }
        onSelectShape(null);
        onSelectOpening(null);
        onSelectCirculation(null);
        onSelectFurniture(null);
      }
      if (e.key === 'Enter' && activeTool === 'polygon' && polyPoints.length >= 2) {
        onCreateShape('polygon', polyPoints, { isWall: isDirectWall, isOpenPath: true });
        setPolyPoints([]);
        setIsSnappingStart(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    polyPoints,
    isDirectWall,
    pendingMaterialPaint,
    onCancelMaterialPaint,
    pendingOpeningPreset,
    onCancelPendingOpening,
    pendingCirculationPreset,
    onCancelPendingCirculation,
    pendingFurniturePreset,
    onCancelPendingFurniture,
    pendingCustomComponent,
    onCancelPendingCustomComponent,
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

    const snappedWorld =
      cornerHit ?? snapPoint(rawWorld, snapEnabled, snapStep);

    // 正交 90° 鎖定：繪製牆體/折線時強制水平或垂直（Shift 亦可暫時切換）
    let finalSnapped = snappedWorld;
    if (
      activeTool === 'polygon' &&
      polyPoints.length > 0 &&
      (orthoMode || e.shiftKey) &&
      !cornerHit
    ) {
      const anchor = polyPoints[polyPoints.length - 1];
      const dx = Math.abs(snappedWorld.x - anchor.x);
      const dy = Math.abs(snappedWorld.y - anchor.y);
      finalSnapped =
        dx >= dy
          ? { x: snappedWorld.x, y: anchor.y }
          : { x: anchor.x, y: snappedWorld.y };
    }
    return { sx, sy, rawWorld, snappedWorld: finalSnapped, cornerHit };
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
      showDistLabel: boolean,
      wall?: Shape2DItem
    ) => {
      const curvedArc = wall
        ? detectCurvedWallArc(
            wall,
            pose.center,
            spec.widthCm / 100,
            pose.wallThickness
          )
        : null;

      if (curvedArc) {
        const scCenter = worldToScreen({ x: curvedArc.cx, y: curvedArc.cz });
        const rPx = curvedArc.radius * pixelsPerMeter;
        const halfTPx = (pose.wallThickness * pixelsPerMeter) / 2;
        const rInnerPx = Math.max(2, rPx - halfTPx - 1);
        const rOuterPx = rPx + halfTPx + 1;
        const a0 = curvedArc.startAngle;
        const a1 = curvedArc.endAngle;

        ctx.save();
        // 1. 沿圓弧清除牆體內部斜線，形成精準弧形開口底色
        ctx.fillStyle = '#0b1120';
        ctx.beginPath();
        ctx.arc(scCenter.x, scCenter.y, rOuterPx, a0, a1, false);
        ctx.arc(scCenter.x, scCenter.y, rInnerPx, a1, a0, true);
        ctx.closePath();
        ctx.fill();

        // 2. 兩側放射端框線
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#e2e8f0';
        ctx.lineWidth = isSelected ? 2.5 : 1.8;
        const p0In = worldToScreen(pointOnCurvedArc(curvedArc, a0, -pose.wallThickness / 2));
        const p0Out = worldToScreen(pointOnCurvedArc(curvedArc, a0, pose.wallThickness / 2));
        const p1In = worldToScreen(pointOnCurvedArc(curvedArc, a1, -pose.wallThickness / 2));
        const p1Out = worldToScreen(pointOnCurvedArc(curvedArc, a1, pose.wallThickness / 2));
        ctx.beginPath();
        ctx.moveTo(p0In.x, p0In.y);
        ctx.lineTo(p0Out.x, p0Out.y);
        ctx.moveTo(p1In.x, p1In.y);
        ctx.lineTo(p1Out.x, p1Out.y);
        ctx.stroke();

        // 3. 弧形玻璃／推拉門軌道／開口線條
        if (spec.type === 'sliding-door') {
          const midA = curvedArc.centerAngle;
          ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rPx - 2.5, a0, midA + curvedArc.spanAngle * 0.06, false);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rPx + 2.5, midA - curvedArc.spanAngle * 0.06, a1, false);
          ctx.stroke();
        } else if (
          spec.type === 'standard-window' ||
          spec.type === 'floor-window' ||
          spec.type === 'bay-window' ||
          spec.type === 'fixed-window'
        ) {
          ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rPx, a0, a1, false);
          ctx.stroke();
          ctx.strokeStyle = isSelected ? 'rgba(251,191,36,0.7)' : 'rgba(56,189,248,0.5)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rInnerPx + 1.5, a0, a1, false);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rOuterPx - 1.5, a0, a1, false);
          ctx.stroke();
        } else if (spec.type === 'folding-door') {
          ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rPx, a0, a1, false);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (spec.type === 'wall-opening') {
          ctx.strokeStyle = isSelected ? '#fbbf24' : 'rgba(226,232,240,0.65)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rInnerPx + 1, a0, a1, false);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rOuterPx - 1, a0, a1, false);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          // single-door / double-door 弧形框線示意
          ctx.strokeStyle = isSelected ? '#fbbf24' : '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(scCenter.x, scCenter.y, rPx, a0, a1, false);
          ctx.stroke();
        }

        if (showDistLabel) {
          const midPt = worldToScreen(
            pointOnCurvedArc(curvedArc, curvedArc.centerAngle, pose.wallThickness / 2 + 0.25)
          );
          const lbl = `${spec.widthCm} cm (弧形)`;
          ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
          const tw = ctx.measureText(lbl).width + 12;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(midPt.x - tw / 2, midPt.y - 10, tw, 20);
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, midPt.x, midPt.y);
        }

        ctx.restore();
        return;
      }

      const sc = worldToScreen(pose.center);
      const wPx = (spec.widthCm / 100) * pixelsPerMeter;
      const tPx = pose.wallThickness * pixelsPerMeter;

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
        // 雙開門對稱雙弧線
        const halfW = wPx / 2;
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-halfW, 0);
        ctx.lineTo(-halfW, halfW);
        ctx.moveTo(halfW, 0);
        ctx.lineTo(halfW, halfW);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(-halfW, 0, halfW, 0, Math.PI / 2, false);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(halfW, 0, halfW, Math.PI / 2, Math.PI, false);
        ctx.stroke();
        ctx.restore();
      } else if (spec.type === 'sliding-door') {
        // 推拉門雙軌交錯線條
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, -tPx * 0.22);
        ctx.lineTo(wPx * 0.08, -tPx * 0.22);
        ctx.moveTo(-wPx * 0.08, tPx * 0.22);
        ctx.lineTo(wPx / 2, tPx * 0.22);
        ctx.stroke();
      } else if (spec.type === 'folding-door') {
        // 摺疊門手風琴折線符號
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.8;
        const folds = 4;
        const stepX = wPx / folds;
        ctx.beginPath();
        for (let i = 0; i <= folds; i++) {
          const x = -wPx / 2 + i * stepX;
          const y = i % 2 === 0 ? -tPx * 0.25 : tPx * 0.45;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (spec.type === 'bay-window') {
        // 凸窗（向外突出梯形/矩形窗台）
        const out = Math.max(tPx * 1.4, 14);
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, 0);
        ctx.lineTo(-wPx / 2 + 6, -out);
        ctx.lineTo(wPx / 2 - 6, -out);
        ctx.lineTo(wPx / 2, 0);
        ctx.stroke();
        ctx.strokeRect(-wPx / 2, -tPx / 2, wPx, tPx);
      } else if (spec.type === 'fixed-window') {
        // 固定景觀窗（粗外框 + 單細玻璃線）
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-wPx / 2, -tPx / 2, wPx, tPx);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, 0);
        ctx.lineTo(wPx / 2, 0);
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
        const label =
          language === 'en-US'
            ? `L ${pose.leftDistCm} cm | R ${pose.rightDistCm} cm`
            : `左側 ${pose.leftDistCm} cm | 右側 ${pose.rightDistCm} cm`;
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
    [worldToScreen, pixelsPerMeter, dimensionUnit]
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

        const label = formatDimensionLabel(lenMeters, dimensionUnit);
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
            ctx.fillStyle = resolvedTheme === 'light' ? '#b45309' : '#fbbf24';
            ctx.fillText(`${angle}°`, sc.x + 14, sc.y - 12);
          }
        }
      }
      ctx.restore();
    },
    [worldToScreen, pixelsPerMeter, dimensionUnit, resolvedTheme]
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
      const wPx = metrics.widthM * pixelsPerMeter;
      const dPx = metrics.treadDepthM * pixelsPerMeter;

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
        ctx.fillText(language === 'en-US' ? 'Elevator' : '電梯', 0, -wPx / 2 - 8);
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
        const rPx = (metrics.widthM + 0.15) * pixelsPerMeter;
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
          item.type === 'l-stair'
            ? language === 'en-US'
              ? 'L-Stair UP'
              : 'L梯 UP'
            : language === 'en-US'
              ? 'U-Stair UP'
              : 'U梯 UP',
          sc.x,
          sc.y + 4
        );
        ctx.restore();
      }
    },
    [floors, worldToScreen, pixelsPerMeter]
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
    const cx = width / 2 + panOffset.x;
    const cy = height / 2 + panOffset.y;

    const isLight = resolvedTheme === 'light';
    ctx.fillStyle = isLight ? '#eceef0' : '#0b1120';
    ctx.fillRect(0, 0, width, height);

    const drawGrid = (step: number, stroke: string) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      const startX = ((cx % step) + step) % step;
      const startY = ((cy % step) + step) % step;
      ctx.beginPath();
      for (let x = startX; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    };

    const minorGridPx = pixelsPerMeter * (snapEnabled ? snapStep : 0.25);
    if (minorGridPx >= 8) {
      drawGrid(
        minorGridPx,
        isLight ? 'rgba(100, 116, 139, 0.14)' : 'rgba(148, 163, 184, 0.08)'
      );
    }
    const majorGridPx = pixelsPerMeter * (snapEnabled && snapStep >= 1 ? snapStep : 1);
    if (majorGridPx >= 10) {
      drawGrid(
        majorGridPx,
        isLight ? 'rgba(71, 85, 105, 0.28)' : 'rgba(148, 163, 184, 0.18)'
      );
    }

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

    // 繪製 2D 描圖紙底圖（支援位移與微調旋轉，半透明墊在牆體底下方便對照描繪）
    if (
      traceUnderlay &&
      traceUnderlay.visible &&
      underlayImgRef.current &&
      underlayReadyUrl === traceUnderlay.dataUrl
    ) {
      const offX = traceUnderlay.offsetX || 0;
      const offY = traceUnderlay.offsetY || 0;
      const rotRad = ((traceUnderlay.rotationDeg || 0) * Math.PI) / 180;
      const centerSc = worldToScreen({ x: offX, y: offY });
      const topLeft = worldToScreen({
        x: offX - traceUnderlay.widthM / 2,
        y: offY - traceUnderlay.heightM / 2,
      });
      const bottomRight = worldToScreen({
        x: offX + traceUnderlay.widthM / 2,
        y: offY + traceUnderlay.heightM / 2,
      });
      const drawW = bottomRight.x - topLeft.x;
      const drawH = bottomRight.y - topLeft.y;
      ctx.save();
      ctx.globalAlpha = Math.max(0.08, Math.min(0.95, traceUnderlay.opacity));
      ctx.translate(centerSc.x, centerSc.y);
      if (rotRad !== 0) ctx.rotate(rotRad);
      ctx.drawImage(
        underlayImgRef.current,
        -drawW / 2,
        -drawH / 2,
        drawW,
        drawH
      );
      ctx.restore();
    }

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
        ctx.fillText(language === 'en-US' ? 'Slab Cutout' : '樓板開孔', avgX, avgY + 4);
        ctx.restore();
      });
    }

    // 繪製目前樓層的造型、牆體與樓板
    activeFloorShapes.forEach((shape) => {
      if (shape.hidden) return;
      const isSelected = shape.id === selectedId || selectedIds.includes(shape.id);
      if (shape.isAnnotation) {
        drawAnnotationShape(ctx, shape, isSelected, worldToScreen, dimensionUnit);
        return;
      }

      if (shape.isWall) {
        const thickness = shape.wallThickness ?? wallSettings.thicknessCm / 100;
        const wallStrokeColor = resolve2DStroke(shape.color, isLight);
        const wallSelectedStroke = isLight ? '#0f172a' : '#f8fafc';
        const wallFillColor =
          isLight && isLightColor(shape.color)
            ? 'rgba(15, 23, 42, 0.08)'
            : `${shape.color}30`;
        const hatch = createHatchPattern(ctx, wallStrokeColor);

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

          ctx.fillStyle = wallFillColor;
          ctx.fill();
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill();
          }

          ctx.lineWidth = isSelected ? 2.5 : 1.6;
          ctx.strokeStyle = isSelected ? wallSelectedStroke : wallStrokeColor;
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

          ctx.fillStyle = wallFillColor;
          ctx.fill('evenodd');
          if (hatch) {
            ctx.fillStyle = hatch;
            ctx.fill('evenodd');
          }

          ctx.lineWidth = isSelected ? 2.5 : 1.6;
          ctx.strokeStyle = isSelected ? wallSelectedStroke : wallStrokeColor;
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

      if (shape.isOpenPath || shape.points.length < 3) {
        if (shape.points.length < 2) return;
        const screenPts = shape.points.map(worldToScreen);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(screenPts[0].x, screenPts[0].y);
        for (let i = 1; i < screenPts.length; i++) {
          ctx.lineTo(screenPts[i].x, screenPts[i].y);
        }
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.strokeStyle = isSelected
          ? isLight
            ? '#0f172a'
            : '#f8fafc'
          : resolve2DStroke(shape.color, isLight);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const screenPts = shape.points.map(worldToScreen);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(screenPts[0].x, screenPts[0].y);
      for (let i = 1; i < screenPts.length; i++) {
        ctx.lineTo(screenPts[i].x, screenPts[i].y);
      }
      ctx.closePath();

      // 一般閉合圖形使用高飽和半實心填充，使「置前 / 置後」遮擋層級一目了然
      ctx.fillStyle = shape.isSlab ? `${shape.color}30` : `${shape.color}cc`;
      ctx.fill();

      ctx.lineWidth = isSelected ? 2.8 : 1.8;
      ctx.strokeStyle = isSelected
        ? isLight
          ? '#0f172a'
          : '#f8fafc'
        : resolve2DStroke(shape.color, isLight);
      ctx.stroke();
      ctx.restore();
    });

    // 繪製已放置的門窗符號（含正式牆體與已增高的薄牆/立體圖形）
    openings.forEach((op) => {
      const wall = activeFloorShapes.find((s) => s.id === op.wallId);
      if (!wall || !isOpeningHost(wall)) return;
      const pose = getOpeningWorldPose(op, wall);
      if (!pose) return;
      const isOpSelected = op.id === selectedOpeningId;
      drawOpeningSymbol(ctx, pose, op, isOpSelected, isOpSelected, wall);
    });

    // 繪製目前樓層的樓梯與電梯建築平面符號
    activeFloorCirculations.forEach((circ) => {
      drawCirculationSymbol(ctx, circ, circ.id === selectedCirculationId, false);
    });

    // 繪製匯入的外部 3D 模型之 2D 自動正交上視圖
    importedModels
      .filter((m) => m.floorId === activeFloorId)
      .forEach((model) => {
        drawImportedModelTopView(
          ctx,
          model,
          model.id === selectedModelId,
          worldToScreen,
          PIXELS_PER_METER * zoom,
          () => setModelImgTick((v) => v + 1)
        );
      });

    // 繪製目前樓層的室內家具平面圖例
    furnitures
      .filter((f) => f.floorId === activeFloorId)
      .forEach((fur) => {
        drawFurnitureSymbol(
          ctx,
          fur,
          fur.id === selectedFurnitureId,
          false,
          worldToScreen,
          PIXELS_PER_METER * zoom
        );
      });

    // 繪製正在放置預覽的室內家具
    if (pendingFurniturePreset && pendingFurniturePreview) {
      drawFurnitureSymbol(
        ctx,
        {
          id: 'preview-fur',
          name: pendingFurniturePreset.label,
          type: pendingFurniturePreset.type,
          category: pendingFurniturePreset.category,
          floorId: activeFloorId,
          position: pendingFurniturePreview.position,
          rotationDeg: pendingFurniturePreview.rotationDeg,
          widthCm: pendingFurniturePreset.widthCm,
          depthCm: pendingFurniturePreset.depthCm,
          heightCm: pendingFurniturePreset.heightCm,
          materialId: pendingFurniturePreset.defaultMaterialId,
        },
        true,
        true,
        worldToScreen,
        PIXELS_PER_METER * zoom
      );
    }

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
        ctx.fillText(
          language === 'en-US' ? 'Click start to close' : '點擊起點閉合',
          screenPts[0].x + 10,
          screenPts[0].y + 16
        );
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
        const isFreehandClosed =
          activeTool === 'freehand' &&
          (freehandAutoClose ||
            (previewPoints.length >= 3 &&
              Math.hypot(
                previewPoints[previewPoints.length - 1].x - previewPoints[0].x,
                previewPoints[previewPoints.length - 1].y - previewPoints[0].y
              ) <= 0.35));
        if (activeTool !== 'arc' && (activeTool !== 'freehand' || isFreehandClosed)) {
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
      ctx.fillText(language === 'en-US' ? 'Snap Corner' : '吸附端點', sc.x + 10, sc.y - 10);
      ctx.restore();
    }

    if (offsetPreview && offsetPreview.points.length >= 2) {
      const sPts = offsetPreview.points.map(worldToScreen);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(sPts[0].x, sPts[0].y);
      for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
      if (!offsetPreview.isOpenPath) ctx.closePath();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      const sc = worldToScreen(offsetPreview.center);
      const sign = offsetPreview.offsetCm >= 0 ? '+' : '';
      const label = `${language === 'en-US' ? 'Offset' : '偏移'} ${sign}${offsetPreview.offsetCm} cm`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(sc.x - 48, sc.y - 14, 96, 20);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, sc.x, sc.y);
      ctx.restore();
    }

    if (livePushPullCm) {
      const sc = worldToScreen(livePushPullCm.pos);
      const label = `${language === 'en-US' ? 'Height' : '推拉高度'} ${livePushPullCm.cm} cm`;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(sc.x - 56, sc.y - 26, 112, 22);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(sc.x - 56, sc.y - 26, 112, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, sc.x, sc.y - 11);
      ctx.restore();
    }

    // 7. 繪製多選與群組的所有選取高亮外框
    if (
      activeTool === 'select' &&
      !pendingOpeningPreset &&
      !pendingCirculationPreset
    ) {
      const selSet = new Set(
        selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      );
      activeFloorShapes.forEach((s) => {
        if (!selSet.has(s.id) || s.hidden || s.points.length < 2) return;
        const b = getPolygonBounds(s.points);
        const tl = worldToScreen({ x: b.minX, y: b.minY });
        const br = worldToScreen({ x: b.maxX, y: b.maxY });
        const pad = 6;
        ctx.save();
        ctx.strokeStyle = s.groupId ? '#c084fc' : '#38bdf8';
        ctx.lineWidth = s.id === selectedId ? 1.8 : 1.4;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(
          tl.x - pad,
          tl.y - pad,
          Math.max(12, br.x - tl.x + pad * 2),
          Math.max(12, br.y - tl.y + pad * 2)
        );
        if (s.groupId) {
          ctx.fillStyle = '#c084fc';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(language === 'en-US' ? 'Group' : '群組', tl.x - pad, tl.y - pad - 4);
        }
        ctx.restore();
      });
    }

    // 7b. 繪製主要選取圖形的互動式控制點（8 縮放方塊、旋轉控制桿、頂點與中點 +）
    const selectedShape = activeFloorShapes.find((s) => s.id === selectedId);
    if (
      activeTool === 'select' &&
      selectedShape &&
      selectedShape.points.length >= 2 &&
      !pendingOpeningPreset &&
      !pendingCirculationPreset
    ) {
      const bounds = getPolygonBounds(selectedShape.points);
      const tl = worldToScreen({ x: bounds.minX, y: bounds.minY });
      const br = worldToScreen({ x: bounds.maxX, y: bounds.maxY });
      const pad = 6;
      const bx = tl.x - pad;
      const by = tl.y - pad;
      const bw = Math.max(12, br.x - tl.x + pad * 2);
      const bh = Math.max(12, br.y - tl.y + pad * 2);

      // 藍色高亮包圍盒
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();

      // 正上方旋轉控制桿
      const rotAnchorX = bx + bw / 2;
      const rotHandleY = by - 24;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rotAnchorX, by);
      ctx.lineTo(rotAnchorX, rotHandleY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rotAnchorX, rotHandleY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0ea5e9';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isLight ? '#0f172a' : '#ffffff';
      ctx.stroke();

      if (liveRotateDeg !== null) {
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${liveRotateDeg}°`, rotAnchorX + 10, rotHandleY + 4);
      }
      ctx.restore();

      // 8 個縮放白色小方塊
      const scaleHandles = [
        { x: bx, y: by },
        { x: bx + bw / 2, y: by },
        { x: bx + bw, y: by },
        { x: bx + bw, y: by + bh / 2 },
        { x: bx + bw, y: by + bh },
        { x: bx + bw / 2, y: by + bh },
        { x: bx, y: by + bh },
        { x: bx, y: by + bh / 2 },
      ];
      ctx.save();
      scaleHandles.forEach((h) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.5;
        ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
        ctx.strokeRect(h.x - 4, h.y - 4, 8, 8);
      });
      ctx.restore();

      // 頂點圓形控制點與邊線中點 '+' 號（僅於頂點數 <= 36 顯示以維持清晰）
      if (selectedShape.points.length <= 36) {
        const sPts = selectedShape.points.map(worldToScreen);
        const segCount = selectedShape.isOpenPath
          ? sPts.length - 1
          : sPts.length;

        ctx.save();
        for (let i = 0; i < segCount; i++) {
          const a = sPts[i];
          const b = sPts[(i + 1) % sPts.length];
          if (Math.hypot(b.x - a.x, b.y - a.y) < 26) continue;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.beginPath();
          ctx.arc(mx, my, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', mx, my + 0.5);
        }

        sPts.forEach((pt) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#6366f1';
          ctx.stroke();
        });
        ctx.restore();
      }
    }

    // 繪製滑鼠拖曳的矩形虛線框選區域
    if (marqueeBox) {
      const mx = Math.min(marqueeBox.start.x, marqueeBox.end.x);
      const my = Math.min(marqueeBox.start.y, marqueeBox.end.y);
      const mw = Math.abs(marqueeBox.end.x - marqueeBox.start.x);
      const mh = Math.abs(marqueeBox.end.y - marqueeBox.start.y);
      if (mw > 3 || mh > 3) {
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(mx, my, mw, mh);
        ctx.restore();
      }
    }

    // 繪製參考輔助線（水平 / 垂直無限長虛線）
    if (guideLines.length > 0) {
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 1.25;
      for (const g of guideLines) {
        const sc = worldToScreen(
          g.axis === 'h' ? { x: 0, y: g.coord } : { x: g.coord, y: 0 }
        );
        ctx.strokeStyle = g.axis === 'h' ? '#f59e0b' : '#10b981';
        ctx.beginPath();
        if (g.axis === 'h') {
          ctx.moveTo(0, sc.y);
          ctx.lineTo(canvasSize.width, sc.y);
        } else {
          ctx.moveTo(sc.x, 0);
          ctx.lineTo(sc.x, canvasSize.height);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 繪製即時量測尺（臨時兩點距離與角度）
    if (measureActive && measurePts.length >= 1) {
      const p1 = measurePts[0];
      const p2 = measurePts.length >= 2 ? measurePts[1] : hoverWorld;
      if (p2) {
        const s1 = worldToScreen(p1);
        const s2 = worldToScreen(p2);
        const dxM = p2.x - p1.x;
        const dyM = p2.y - p1.y;
        const distM = Math.hypot(dxM, dyM);
        const angleDeg = Math.round(
          ((Math.atan2(dyM, dxM) * 180) / Math.PI + 360) % 360
        );
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const pt of [s1, s2]) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = '#10b981';
          ctx.fill();
        }
        const label =
          dimensionUnit === 'cm'
            ? `${Math.round(distM * 100)} cm · ${angleDeg}°`
            : `${distM.toFixed(2)} m · ${angleDeg}°`;
        const mx = (s1.x + s2.x) / 2;
        const my = (s1.y + s2.y) / 2 - 14;
        ctx.font = 'bold 11px monospace';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(mx - tw / 2, my - 11, tw, 20);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1;
        ctx.strokeRect(mx - tw / 2, my - 11, tw, 20);
        ctx.fillStyle = '#6ee7b7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my - 1);
        ctx.restore();
      }
    }

    // 繪製全螢幕十字準心與上方/左側動態尺規
    if (showTraceHelpers && showRulerCrosshair) {
      const hoverSc = hoverWorld ? worldToScreen(hoverWorld) : null;
      if (hoverSc) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(hoverSc.x, 18);
        ctx.lineTo(hoverSc.x, canvasSize.height);
        ctx.moveTo(22, hoverSc.y);
        ctx.lineTo(canvasSize.width, hoverSc.y);
        ctx.stroke();
        ctx.restore();
      }

      // 頂部與左側半透明尺規
      const rulerBg =
        resolvedTheme === 'light'
          ? 'rgba(241, 245, 249, 0.9)'
          : 'rgba(15, 23, 42, 0.85)';
      const rulerFg = resolvedTheme === 'light' ? '#334155' : '#94a3b8';
      const rulerBorder = resolvedTheme === 'light' ? '#cbd5e1' : '#334155';
      const ppm = 42 * zoom;
      const stepM = ppm > 90 ? 0.5 : ppm > 35 ? 1 : 2;
      const originSc = worldToScreen({ x: 0, y: 0 });

      ctx.save();
      ctx.fillStyle = rulerBg;
      ctx.fillRect(0, 0, canvasSize.width, 18);
      ctx.fillRect(0, 18, 22, canvasSize.height - 18);
      ctx.strokeStyle = rulerBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(canvasSize.width, 18);
      ctx.moveTo(22, 0);
      ctx.lineTo(22, canvasSize.height);
      ctx.stroke();

      ctx.fillStyle = rulerFg;
      ctx.strokeStyle = rulerFg;
      ctx.font = '9px monospace';

      const minWorldX = Math.floor(((22 - originSc.x) / ppm) / stepM) * stepM;
      const maxWorldX = Math.ceil(((canvasSize.width - originSc.x) / ppm) / stepM) * stepM;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let wx = minWorldX; wx <= maxWorldX; wx += stepM) {
        const x = originSc.x + wx * ppm;
        if (x < 24 || x > canvasSize.width) continue;
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, 18);
        ctx.stroke();
        const lbl = dimensionUnit === 'cm' ? `${Math.round(wx * 100)}` : `${wx}`;
        ctx.fillText(lbl, x, 2);
      }

      const minWorldY = Math.floor(((18 - originSc.y) / ppm) / stepM) * stepM;
      const maxWorldY = Math.ceil(((canvasSize.height - originSc.y) / ppm) / stepM) * stepM;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let wy = minWorldY; wy <= maxWorldY; wy += stepM) {
        const y = originSc.y + wy * ppm;
        if (y < 22 || y > canvasSize.height) continue;
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(22, y);
        ctx.stroke();
        const lbl = dimensionUnit === 'cm' ? `${Math.round(wy * 100)}` : `${wy}`;
        ctx.fillText(lbl, 15, y);
      }

      if (hoverSc) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(hoverSc.x - 1, 0, 2, 18);
        ctx.fillRect(0, hoverSc.y - 1, 22, 2);
      }
      ctx.restore();
    }
  }, [
    canvasSize,
    floors,
    activeFloor,
    lowerFloor,
    activeFloorId,
    activeFloorIndex,
    snapEnabled,
    snapStep,
    dimensionUnit,
    resolvedTheme,
    shapes,
    activeFloorShapes,
    openings,
    importedModels,
    selectedModelId,
    modelImgTick,
    activeFloorCirculations,
    furnitures,
    selectedId,
    selectedIds,
    selectedOpeningId,
    selectedCirculationId,
    selectedFurnitureId,
    pendingOpeningPreset,
    pendingWallSnap,
    pendingCirculationPreset,
    pendingCircPreview,
    pendingFurniturePreset,
    pendingFurniturePreview,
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
    liveRotateDeg,
    marqueeBox,
    offsetPreview,
    livePushPullCm,
    traceUnderlay,
    underlayReadyUrl,
    showTraceHelpers,
    showRulerCrosshair,
    guideLines,
    measureActive,
    measurePts,
    zoom,
  ]);

  const finishPolyline = (pts: Point2D[], forceClosed: boolean) => {
    if (!forceClosed) {
      if (pts.length >= 2) {
        onCreateShape('polygon', pts, { isWall: isDirectWall, isOpenPath: true });
      }
    } else if (pts.length >= 3 && hasValidBounds(pts)) {
      onCreateShape('polygon', pts, {
        isWall: isDirectWall,
        isOpenPath: false,
      });
    }
    setPolyPoints([]);
    setIsSnappingStart(false);
  };

  /** 清除長按計時器 */
  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  /** 檢查點擊座標是否命中當前樓層的匯入 3D 模型（支援旋轉角度與舒適命中容差） */
  const findHitModel = useCallback(
    (rawWorld: Point2D) => {
      const activeFloorModels = importedModels.filter(
        (m) => m.floorId === activeFloorId && !m.hidden
      );
      for (const m of [...activeFloorModels].reverse()) {
        const baseScale = m.baseScale ?? 1;
        const rx = (m.scaleX ?? m.scale ?? baseScale) / baseScale;
        const rz = (m.scaleZ ?? m.scale ?? baseScale) / baseScale;
        const rad = -((m.rotationDeg || 0) * Math.PI) / 180;
        const dx = rawWorld.x - m.position.x;
        const dy = rawWorld.y - m.position.y;
        const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
        const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
        const halfW = Math.max(0.25, (m.widthM * rx) / 2 + 0.16);
        const halfD = Math.max(0.25, (m.depthM * rz) / 2 + 0.16);
        if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfD) {
          return m;
        }
      }
      return null;
    },
    [importedModels, activeFloorId]
  );

  /** 在指定畫布位置彈出功能選單（同時選取命中的物件） */
  const openContextMenuAt = useCallback(
    (sx: number, sy: number, rawWorld: Point2D) => {
      for (const op of [...openings].reverse()) {
        const wall = activeFloorShapes.find((s) => s.id === op.wallId);
        if (!wall) continue;
        const pose = getOpeningWorldPose(op, wall);
        if (!pose) continue;
        const hitRadius = Math.max(0.25, op.widthCm / 200);
        if (Math.hypot(rawWorld.x - pose.center.x, rawWorld.y - pose.center.y) <= hitRadius) {
          onSelectShape(null);
          onSelectCirculation(null);
          onSelectModel(null);
          onSelectOpening(op.id);
          setContextMenu({ x: sx, y: sy, targetKind: 'opening', targetId: op.id });
          return;
        }
      }

      for (const circ of [...activeFloorCirculations].reverse()) {
        const climb = getFloorClimbInfo(floors, circ.floorId);
        const fp = getCirculationWorldFootprint(circ, climb.totalRiseM, 0.12);
        if (isPointInPolygon(rawWorld, fp)) {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectModel(null);
          onSelectCirculation(circ.id);
          setContextMenu({ x: sx, y: sy, targetKind: 'circulation', targetId: circ.id });
          return;
        }
      }

      const hitModel = findHitModel(rawWorld);
      if (hitModel) {
        onSelectOpening(null);
        onSelectCirculation(null);
        onSelectFurniture(null);
        if (hitModel.groupId) {
          const groupedShapeIds = activeFloorShapes
            .filter((s) => s.groupId === hitModel.groupId && !s.hidden)
            .map((s) => s.id);
          onSelectShapes(groupedShapeIds);
        } else {
          onSelectShape(null);
        }
        onSelectModel(hitModel.id);
        setContextMenu({ x: sx, y: sy, targetKind: 'model', targetId: hitModel.id });
        return;
      }

      const hit = [...activeFloorShapes].reverse().find((s) => {
        if (s.isWall && s.isOpenPath) {
          const tol = Math.max(0.18, (s.wallThickness ?? 0.15) / 2 + 0.1);
          return isPointNearPolyline(rawWorld, s.points, tol);
        }
        return isPointInPolygon(rawWorld, s.points);
      });

      if (hit) {
        onSelectOpening(null);
        onSelectCirculation(null);
        onSelectModel(null);
        if (!(selectedIds.includes(hit.id) && selectedIds.length > 1)) {
          const targetIds = hit.groupId
            ? activeFloorShapes
                .filter((s) => s.groupId === hit.groupId && !s.hidden)
                .map((s) => s.id)
            : [hit.id];
          onSelectShapes(targetIds);
        }
        setContextMenu({ x: sx, y: sy, targetKind: 'shape', targetId: hit.id });
        return;
      }

      setContextMenu({ x: sx, y: sy, targetKind: 'canvas' });
    },
    [
      openings,
      activeFloorShapes,
      findHitModel,
      activeFloorCirculations,
      floors,
      onSelectShape,
      onSelectShapes,
      selectedIds,
      onSelectOpening,
      onSelectCirculation,
      onSelectFurniture,
      onSelectModel,
    ]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setContextMenu(null);
    setShowGeoMenu(false);
    setShow3DMenu(false);
    setShow3DFlipSub(false);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // 記錄活躍指標（支援多點觸控）
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // 雙指觸控（iPad 雙指捏合縮放與平移）
    if (activePointersRef.current.size === 2) {
      clearLongPress();
      setIsDrawingDrag(false);
      setIsMovingShape(false);
      setIsMovingOpening(false);
      setIsMovingCirculation(false);
      setActiveEditHandle(null);

      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        midX,
        midY,
        origZoom: zoom,
        origPanX: panOffset.x,
        origPanY: panOffset.y,
      };
      return;
    }

    // 滑鼠中鍵拖曳平移畫布
    if (e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origPanX: panOffset.x,
        origPanY: panOffset.y,
      };
      return;
    }

    if (e.button !== 0) return;

    const { rawWorld, snappedWorld } = getCoords(e);

    // iPad 單指觸控長按 500ms 彈出右鍵功能選單
    if (e.pointerType === 'touch') {
      clearLongPress();
      touchOriginRef.current = { x: sx, y: sy };
      longPressTimerRef.current = window.setTimeout(() => {
        setIsDrawingDrag(false);
        setIsMovingShape(false);
        setIsMovingOpening(false);
        setIsMovingCirculation(false);
        setActiveEditHandle(null);
        openContextMenuAt(sx, sy, rawWorld);
      }, 500);
    }

    // 0. 參考線放置模式：點擊畫布放一條無限長水平/垂直參考虛線
    if (guidePlaceAxis) {
      const coord = guidePlaceAxis === 'h' ? snappedWorld.y : snappedWorld.x;
      setGuideLines((prev) => [
        ...prev,
        { id: `guide_${Date.now()}`, axis: guidePlaceAxis, coord },
      ]);
      setGuidePlaceAxis(null);
      return;
    }

    // 0.1 即時量測尺模式：點擊兩點量測距離與角度
    if (measureActive) {
      setMeasurePts((prev) => (prev.length >= 2 ? [snappedWorld] : [...prev, snappedWorld]));
      return;
    }

    // 0.2 油漆刷上色／更換材質模式：點選 2D 物件直接套用（不移動物件，未取消前可連續點擊）
    if (pendingMaterialPaint && onPaintShape) {
      const hit = [...activeFloorShapes].reverse().find((s) => {
        if (s.isWall && s.isOpenPath) {
          const tol = Math.max(0.18, (s.wallThickness ?? 0.15) / 2 + 0.1);
          return isPointNearPolyline(rawWorld, s.points, tol);
        }
        return isPointInPolygon(rawWorld, s.points);
      });
      if (hit) {
        onPaintShape(hit.id);
      }
      return;
    }

    // 1. 門窗放置模式：按下當下即時計算吸附位置（支援 iPad 無 hover 直接點擊牆體放置）
    if (pendingOpeningPreset) {
      const immediateSnap =
        pendingWallSnap ??
        findNearestWallSnap(
          rawWorld,
          activeFloorShapes,
          pendingOpeningPreset.widthCm / 100,
          1.5
        );
      if (immediateSnap) {
        onPlaceOpening(pendingOpeningPreset, immediateSnap);
        setPendingWallSnap(null);
      }
      return;
    }

    // 1.5 樓梯/電梯放置模式：按下當下即時計算牆體平行吸附（支援 iPad 直接點擊放置）
    if (pendingCirculationPreset) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.9);
      const pos = pendingCircPreview?.position ?? snappedWorld;
      const rot =
        pendingCircPreview?.rotationDeg ??
        (wallSnap ? Math.round((wallSnap.angleRad * 180) / Math.PI) : 0);
      onPlaceCirculation(pendingCirculationPreset, pos, rot);
      setPendingCircPreview(null);
      return;
    }

    // 1.6 室內家具放置模式：靠近牆體時自動平行貼牆旋轉
    if (pendingFurniturePreset) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.9);
      const pos = pendingFurniturePreview?.position ?? snappedWorld;
      const rot =
        pendingFurniturePreview?.rotationDeg ??
        (wallSnap ? Math.round((wallSnap.angleRad * 180) / Math.PI) : 0);
      onPlaceFurniture(pendingFurniturePreset, pos, rot);
      setPendingFurniturePreview(null);
      return;
    }

    // 1.7 自製元件放置模式：點擊畫布位置即可擺放（套用自訂預設方向角度）
    if (pendingCustomComponent && onPlaceCustomComponent) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.9);
      const pos = pendingFurniturePreview?.position ?? snappedWorld;
      const baseDeg = pendingCustomComponent.defaultRotationDeg ?? 0;
      const rot =
        pendingFurniturePreview?.rotationDeg ??
        (wallSnap
          ? Math.round(((wallSnap.angleRad * 180) / Math.PI + baseDeg) % 360)
          : baseDeg);
      onPlaceCustomComponent(pendingCustomComponent, pos, rot);
      setPendingFurniturePreview(null);
      return;
    }

    // 2. 選取工具：優先檢查是否命中已選取圖形的互動控制點（旋轉桿 / 縮放方塊 / 頂點 / 中點+）
    if (activeTool === 'select') {
      const currentSelected = activeFloorShapes.find((s) => s.id === selectedId);
      if (currentSelected && currentSelected.points.length >= 2) {
        // 2a. 檢查頂點與中點 '+'（<= 36 頂點時）
        if (currentSelected.points.length <= 36) {
          const sPts = currentSelected.points.map(worldToScreen);
          for (let i = 0; i < sPts.length; i++) {
            if (Math.hypot(sx - sPts[i].x, sy - sPts[i].y) <= 9) {
              // Alt + Click 刪除節點
              if (e.altKey) {
                const minPts = currentSelected.isOpenPath ? 2 : 3;
                if (currentSelected.points.length > minPts) {
                  const nextPts = currentSelected.points.filter(
                    (_, idx) => idx !== i
                  );
                  onUpdateShapePoints(currentSelected.id, nextPts, true);
                }
                return;
              }
              setActiveEditHandle({ kind: 'vertex', index: i });
              hasMovedRef.current = false;
              return;
            }
          }

          const segCount = currentSelected.isOpenPath
            ? sPts.length - 1
            : sPts.length;
          for (let i = 0; i < segCount; i++) {
            const a = sPts[i];
            const b = sPts[(i + 1) % sPts.length];
            if (Math.hypot(b.x - a.x, b.y - a.y) < 26) continue;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            if (Math.hypot(sx - mx, sy - my) <= 9) {
              const pa = currentSelected.points[i];
              const pb =
                currentSelected.points[(i + 1) % currentSelected.points.length];
              const midWorld = {
                x: Number(((pa.x + pb.x) / 2).toFixed(3)),
                y: Number(((pa.y + pb.y) / 2).toFixed(3)),
              };
              const nextPts = [
                ...currentSelected.points.slice(0, i + 1),
                midWorld,
                ...currentSelected.points.slice(i + 1),
              ];
              onUpdateShapePoints(currentSelected.id, nextPts, false);
              setActiveEditHandle({ kind: 'vertex', index: i + 1 });
              hasMovedRef.current = true;
              return;
            }
          }
        }

        // 2b. 檢查旋轉控制桿與 8 個縮放方塊
        const bounds = getPolygonBounds(currentSelected.points);
        const tl = worldToScreen({ x: bounds.minX, y: bounds.minY });
        const br = worldToScreen({ x: bounds.maxX, y: bounds.maxY });
        const pad = 6;
        const bx = tl.x - pad;
        const by = tl.y - pad;
        const bw = Math.max(12, br.x - tl.x + pad * 2);
        const bh = Math.max(12, br.y - tl.y + pad * 2);

        const rotAnchorX = bx + bw / 2;
        const rotHandleY = by - 24;
        if (Math.hypot(sx - rotAnchorX, sy - rotHandleY) <= 10) {
          const center = { x: bounds.cx, y: bounds.cy };
          const startAngle = Math.atan2(
            rawWorld.y - center.y,
            rawWorld.x - center.x
          );
          setActiveEditHandle({
            kind: 'rotate',
            center,
            startAngle,
            origPoints: currentSelected.points,
          });
          setLiveRotateDeg(0);
          hasMovedRef.current = false;
          return;
        }

        const scaleSpecs: Array<{
          id: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
          sx: number;
          sy: number;
          anchor: Point2D;
        }> = [
          { id: 'nw', sx: bx, sy: by, anchor: { x: bounds.maxX, y: bounds.maxY } },
          { id: 'n', sx: bx + bw / 2, sy: by, anchor: { x: bounds.cx, y: bounds.maxY } },
          { id: 'ne', sx: bx + bw, sy: by, anchor: { x: bounds.minX, y: bounds.maxY } },
          { id: 'e', sx: bx + bw, sy: by + bh / 2, anchor: { x: bounds.minX, y: bounds.cy } },
          { id: 'se', sx: bx + bw, sy: by + bh, anchor: { x: bounds.minX, y: bounds.minY } },
          { id: 's', sx: bx + bw / 2, sy: by + bh, anchor: { x: bounds.cx, y: bounds.minY } },
          { id: 'sw', sx: bx, sy: by + bh, anchor: { x: bounds.maxX, y: bounds.minY } },
          { id: 'w', sx: bx, sy: by + bh / 2, anchor: { x: bounds.maxX, y: bounds.cy } },
        ];

        for (const h of scaleSpecs) {
          if (Math.abs(sx - h.sx) <= 7 && Math.abs(sy - h.sy) <= 7) {
            setActiveEditHandle({
              kind: 'scale',
              handleId: h.id,
              anchor: h.anchor,
              origWidth: bounds.width,
              origHeight: bounds.height,
              origPoints: currentSelected.points,
            });
            hasMovedRef.current = false;
            return;
          }
        }
      }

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
          onSelectFurniture(null);
          onSelectCirculation(circ.id);
          setIsMovingCirculation(true);
          return;
        }
      }

      const activeFloorFurnitures = furnitures.filter(
        (f) => f.floorId === activeFloorId
      );
      for (const fur of [...activeFloorFurnitures].reverse()) {
        const fp = getFurnitureFootprint(fur);
        if (isPointInPolygon(rawWorld, fp)) {
          onSelectShape(null);
          onSelectOpening(null);
          onSelectCirculation(null);
          onSelectFurniture(fur.id);
          setIsMovingFurniture(true);
          return;
        }
      }

      const isToggleKey = e.shiftKey || e.ctrlKey || e.metaKey;

      const hitModel = findHitModel(rawWorld);
      if (hitModel) {
        onSelectOpening(null);
        onSelectCirculation(null);
        onSelectFurniture(null);
        if (isToggleKey) {
          // Shift+點擊（或 Ctrl）：再點一次放掉，未選則加進多選並保留已選圖形
          if (selectedModelId === hitModel.id) {
            onSelectModel(null);
          } else {
            onSelectModel(hitModel.id);
          }
        } else if (selectedModelId === hitModel.id && selectedIds.length > 0) {
          // 已在框選多選集合內，保留 selectedIds 與 selectedModelId 以便一起拖曳移動
        } else if (hitModel.groupId) {
          const groupedShapeIds = activeFloorShapes
            .filter((s) => s.groupId === hitModel.groupId && !s.hidden)
            .map((s) => s.id);
          onSelectShapes(groupedShapeIds);
          onSelectModel(hitModel.id);
        } else {
          onSelectShape(null);
          onSelectModel(hitModel.id);
        }
        moveLastWorldRef.current = snappedWorld;
        hasMovedRef.current = false;
        setIsMovingModel(true);
        return;
      }

      const hitFilter = (s: Shape2DItem) => {
        if (s.hidden) return false;
        if (s.isAnnotation && s.points.length > 0) {
          return Math.hypot(rawWorld.x - s.points[0].x, rawWorld.y - s.points[0].y) <= 0.45;
        }
        if ((s.isWall && s.isOpenPath) || s.isOpenPath || s.points.length === 2) {
          const tol = Math.max(0.18, (s.wallThickness ?? 0.15) / 2 + 0.1);
          return isPointNearPolyline(rawWorld, s.points, tol);
        }
        return isPointInPolygon(rawWorld, s.points);
      };

      const nonSlabHit = [...activeFloorShapes]
        .reverse()
        .find((s) => !s.isSlab && hitFilter(s));
      const hit =
        nonSlabHit ??
        [...activeFloorShapes].reverse().find((s) => s.isSlab && hitFilter(s));

      onSelectOpening(null);
      onSelectCirculation(null);
      onSelectFurniture(null);
      const keepMultiSelection = Boolean(
        hit &&
          ((hit.groupId && selectedModelId) ||
            (selectedIds.includes(hit.id) &&
              (selectedIds.length > 1 || selectedModelId)))
      );
      if (!isToggleKey && !keepMultiSelection) {
        onSelectModel(null);
      }
      if (hit) {
        const targetIds = hit.groupId
          ? activeFloorShapes
              .filter((s) => s.groupId === hit.groupId && !s.hidden)
              .map((s) => s.id)
          : [hit.id];

        if (hit.groupId) {
          const groupedModel = importedModels.find(
            (m) => m.groupId === hit.groupId && !m.hidden
          );
          if (groupedModel) onSelectModel(groupedModel.id);
        }

        if (isToggleKey) {
          const currentSet = new Set(
            selectedIds.length ? selectedIds : selectedId ? [selectedId] : []
          );
          const allIncluded = targetIds.every((tid) => currentSet.has(tid));
          if (allIncluded) {
            targetIds.forEach((tid) => currentSet.delete(tid));
          } else {
            targetIds.forEach((tid) => currentSet.add(tid));
          }
          onSelectShapes(Array.from(currentSet));
        } else if (
          selectedIds.includes(hit.id) &&
          (selectedIds.length > 1 || Boolean(selectedModelId))
        ) {
          // 已在多選集合內，直接拖曳整批選取物件（含同時框選的 GLB 模型）
        } else {
          onSelectShapes(targetIds);
        }
        setIsMovingShape(true);
        moveLastWorldRef.current = snappedWorld;
        hasMovedRef.current = false;
      } else {
        // 在空白處按下滑鼠：啟動矩形虛線框選
        setMarqueeBox({
          start: { x: sx, y: sy },
          end: { x: sx, y: sy },
          additive: e.shiftKey,
        });
      }
      return;
    }

    if (activeTool === 'text') {
      const txt = window.prompt(
        language === 'en-US' ? 'Enter text annotation:' : '輸入文字註解：',
        language === 'en-US' ? 'Living Room' : '客廳 Living Room'
      );
      if (txt !== null && txt.trim()) {
        onCreateAnnotation('text', [snappedWorld], txt.trim());
      }
      return;
    }

    if (activeTool === 'compass') {
      onCreateAnnotation('compass', [snappedWorld], 'N');
      return;
    }

    // 推拉 / 路徑跟隨 / 偏移：命中圖形執行對應 3D 建模操作
    if (
      activeTool === 'push-pull' ||
      activeTool === 'follow-me' ||
      activeTool === 'offset'
    ) {
      const hitFilter = (s: Shape2DItem) => {
        if (s.hidden || s.isAnnotation) return false;
        if ((s.isWall && s.isOpenPath) || s.isOpenPath || s.points.length === 2) {
          const tol = Math.max(0.22, (s.wallThickness ?? 0.15) / 2 + 0.12);
          return isPointNearPolyline(rawWorld, s.points, tol);
        }
        return isPointInPolygon(rawWorld, s.points);
      };
      const hit = [...activeFloorShapes].reverse().find(hitFilter);
      if (hit) {
        onSelectShapes([hit.id]);
        if (activeTool === 'follow-me') {
          onFollowMeShape?.(hit.id, followMeProfile);
          onChangeTool('select');
          return;
        }
        const b = getPolygonBounds(hit.points);
        const center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
        if (activeTool === 'push-pull') {
          pushPullDragRef.current = {
            id: hit.id,
            startScreenY: sy,
            origDepth: hit.depth,
            lastDepth: hit.depth,
          };
          setLivePushPullCm({ pos: center, cm: Math.round(hit.depth * 100) });
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          return;
        }
        if (activeTool === 'offset') {
          const startDist = Math.hypot(rawWorld.x - center.x, rawWorld.y - center.y);
          offsetDragRef.current = {
            id: hit.id,
            center,
            startDist,
            shape: hit,
            lastOffsetM: 0,
          };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          return;
        }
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

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    // 若觸控移動超過 8px，取消長按計時器
    if (
      e.pointerType === 'touch' &&
      touchOriginRef.current &&
      Math.hypot(sx - touchOriginRef.current.x, sy - touchOriginRef.current.y) > 8
    ) {
      clearLongPress();
    }

    // iPad 雙指捏合縮放與平移
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const ps = pinchStartRef.current;
      const nextZoom = Math.min(4, Math.max(0.25, ps.origZoom * (dist / ps.dist)));
      const worldMidX =
        (ps.midX - canvasSize.width / 2 - ps.origPanX) /
        (PIXELS_PER_METER * ps.origZoom);
      const worldMidY =
        (ps.midY - canvasSize.height / 2 - ps.origPanY) /
        (PIXELS_PER_METER * ps.origZoom);
      const nextPpm = PIXELS_PER_METER * nextZoom;

      setZoom(nextZoom);
      setPanOffset({
        x: midX - canvasSize.width / 2 - worldMidX * nextPpm,
        y: midY - canvasSize.height / 2 - worldMidY * nextPpm,
      });
      return;
    }

    // 滑鼠中鍵平移畫布
    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPanOffset({
        x: panStartRef.current.origPanX + dx,
        y: panStartRef.current.origPanY + dy,
      });
      return;
    }

    const { rawWorld, snappedWorld, cornerHit } = getCoords(e);
    setHoverWorld(snappedWorld);
    setSnappedCornerTarget(cornerHit);

    // 處理互動控制點拖曳（頂點移動 / 外框縮放 / 旋轉桿）
    if (activeTool === 'select' && activeEditHandle && selectedId) {
      const currentSelected = activeFloorShapes.find((s) => s.id === selectedId);
      if (!currentSelected) return;

      if (activeEditHandle.kind === 'vertex') {
        const nextPts = currentSelected.points.map((pt, idx) =>
          idx === activeEditHandle.index ? snappedWorld : pt
        );
        onUpdateShapePoints(selectedId, nextPts, false);
        hasMovedRef.current = true;
        return;
      }

      if (activeEditHandle.kind === 'rotate') {
        let delta =
          Math.atan2(
            rawWorld.y - activeEditHandle.center.y,
            rawWorld.x - activeEditHandle.center.x
          ) - activeEditHandle.startAngle;
        if (e.shiftKey) {
          const step = (15 * Math.PI) / 180;
          delta = Math.round(delta / step) * step;
        }
        setLiveRotateDeg(Math.round((delta * 180) / Math.PI));
        const nextPts = rotatePolygon(
          activeEditHandle.origPoints,
          activeEditHandle.center,
          delta
        );
        onUpdateShapePoints(selectedId, nextPts, false);
        hasMovedRef.current = true;
        return;
      }

      if (activeEditHandle.kind === 'scale') {
        const { handleId, anchor, origWidth, origHeight, origPoints } =
          activeEditHandle;
        let sxScale = 1;
        let syScale = 1;
        if (handleId.includes('e') || handleId.includes('w')) {
          sxScale = Math.max(
            0.08,
            Math.abs(snappedWorld.x - anchor.x) / Math.max(0.05, origWidth)
          );
        }
        if (handleId.includes('n') || handleId.includes('s')) {
          syScale = Math.max(
            0.08,
            Math.abs(snappedWorld.y - anchor.y) / Math.max(0.05, origHeight)
          );
        }
        if (
          e.shiftKey &&
          handleId.length === 2
        ) {
          const uni = Math.max(sxScale, syScale);
          sxScale = uni;
          syScale = uni;
        }
        const nextPts = scalePolygon(origPoints, anchor, sxScale, syScale);
        onUpdateShapePoints(selectedId, nextPts, false);
        hasMovedRef.current = true;
        return;
      }
    }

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

    // 家具或自製元件放置預覽（靠近牆體時自動平行吸附角度）
    if (pendingFurniturePreset || pendingCustomComponent) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.9);
      const baseDeg = pendingCustomComponent?.defaultRotationDeg ?? 0;
      const rot = wallSnap
        ? Math.round(((wallSnap.angleRad * 180) / Math.PI + baseDeg) % 360)
        : baseDeg;
      setPendingFurniturePreview({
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

    // 拖曳移動已放置的家具（靠近牆體自動平行對齊）
    if (activeTool === 'select' && isMovingFurniture && selectedFurnitureId) {
      const wallSnap = findNearestWallSnap(rawWorld, activeFloorShapes, 0.8, 0.55);
      const rot = wallSnap ? Math.round((wallSnap.angleRad * 180) / Math.PI) : undefined;
      onMoveFurniture(selectedFurnitureId, snappedWorld, rot);
      return;
    }

    // 拖曳移動外部 3D 模型之 2D 上視圖（若同時框選了 2D 圖形則同步整批移動）
    if (activeTool === 'select' && isMovingModel && selectedModelId) {
      if (selectedIds.length > 0 && moveLastWorldRef.current) {
        const dx = snappedWorld.x - moveLastWorldRef.current.x;
        const dy = snappedWorld.y - moveLastWorldRef.current.y;
        if (dx !== 0 || dy !== 0) {
          onMoveShape(selectedIds[0], dx, dy, false);
          moveLastWorldRef.current = snappedWorld;
          hasMovedRef.current = true;
        }
      } else {
        onMoveModel(selectedModelId, snappedWorld);
      }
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

    if (activeTool === 'select' && marqueeBox) {
      setMarqueeBox((prev) =>
        prev ? { ...prev, end: { x: sx, y: sy } } : null
      );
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

    if (pushPullDragRef.current) {
      const drag = pushPullDragRef.current;
      const deltaM = (drag.startScreenY - sy) / 60;
      const nextDepth = Math.max(0, Number((drag.origDepth + deltaM).toFixed(2)));
      drag.lastDepth = nextDepth;
      onPushPullShape?.(drag.id, nextDepth, false);
      const b = getPolygonBounds(
        activeFloorShapes.find((s) => s.id === drag.id)?.points ?? [{ x: 0, y: 0 }]
      );
      setLivePushPullCm({
        pos: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
        cm: Math.round(nextDepth * 100),
      });
      return;
    }

    if (offsetDragRef.current) {
      const drag = offsetDragRef.current;
      const currDist = Math.hypot(rawWorld.x - drag.center.x, rawWorld.y - drag.center.y);
      const offsetM = Number((currDist - drag.startDist).toFixed(2));
      drag.lastOffsetM = offsetM;
      const previewPts = computeOffsetContour(
        drag.shape.points,
        offsetM,
        Boolean(drag.shape.isOpenPath)
      );
      setOffsetPreview({
        points: previewPts,
        isOpenPath: Boolean(drag.shape.isOpenPath),
        offsetCm: Math.round(offsetM * 100),
        center: drag.center,
      });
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
      case 'dimension':
      case 'leader':
        setPreviewPoints([dragStartWorld, snappedWorld]);
        break;
      case 'rectangle':
      case 'primitive-box':
      case 'slab-cutout':
      case 'floor-zone':
        setPreviewPoints(
          generateRectanglePoints(dragStartWorld, snappedWorld, e.shiftKey)
        );
        break;
      case 'circle':
      case 'primitive-sphere':
      case 'primitive-cylinder':
      case 'primitive-cone':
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

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    clearLongPress();
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      return;
    }

    if (pushPullDragRef.current) {
      const drag = pushPullDragRef.current;
      const draggedDist = Math.abs(drag.lastDepth - drag.origDepth);
      const finalDepth =
        draggedDist < 0.03 && drag.origDepth < 0.02 ? 1.0 : drag.lastDepth;
      onPushPullShape?.(drag.id, finalDepth, true);
      pushPullDragRef.current = null;
      setLivePushPullCm(null);
      onChangeTool('select');
      return;
    }

    if (offsetDragRef.current) {
      const drag = offsetDragRef.current;
      const finalOffset =
        Math.abs(drag.lastOffsetM) < 0.03 ? 0.15 : drag.lastOffsetM;
      onOffsetShape?.(drag.id, finalOffset);
      offsetDragRef.current = null;
      setOffsetPreview(null);
      onChangeTool('select');
      return;
    }

    if (activeEditHandle && selectedId) {
      const currentSelected = activeFloorShapes.find((s) => s.id === selectedId);
      if (hasMovedRef.current && currentSelected) {
        onUpdateShapePoints(selectedId, currentSelected.points, true);
      }
      setActiveEditHandle(null);
      setLiveRotateDeg(null);
      hasMovedRef.current = false;
      return;
    }

    if (isMovingOpening) {
      setIsMovingOpening(false);
      return;
    }
    if (isMovingCirculation) {
      setIsMovingCirculation(false);
      return;
    }
    if (isMovingFurniture) {
      setIsMovingFurniture(false);
      return;
    }
    if (isMovingModel) {
      if (hasMovedRef.current && selectedIds.length > 0) {
        onMoveShape(selectedIds[0], 0, 0, true);
      }
      setIsMovingModel(false);
      moveLastWorldRef.current = null;
      hasMovedRef.current = false;
      return;
    }

    if (marqueeBox) {
      const box = marqueeBox;
      setMarqueeBox(null);
      const dragDist = Math.hypot(
        box.end.x - box.start.x,
        box.end.y - box.start.y
      );
      if (dragDist <= 5) {
        if (!box.additive) {
          onSelectShapes([]);
        }
      } else {
        const w1 = screenToWorld(box.start.x, box.start.y);
        const w2 = screenToWorld(box.end.x, box.end.y);
        const minX = Math.min(w1.x, w2.x);
        const maxX = Math.max(w1.x, w2.x);
        const minY = Math.min(w1.y, w2.y);
        const maxY = Math.max(w1.y, w2.y);

        const matched = activeFloorShapes
          .filter((s) => {
            if (s.hidden || s.isSlab || s.points.length === 0) return false;
            const b = getPolygonBounds(s.points);
            return !(
              b.maxX < minX ||
              b.minX > maxX ||
              b.maxY < minY ||
              b.minY > maxY
            );
          })
          .map((s) => s.id);

        const matchedModel = importedModels.find((m) => {
          if (m.floorId !== activeFloorId || m.hidden) return false;
          const baseScale = m.baseScale ?? 1;
          const rx = (m.scaleX ?? m.scale ?? baseScale) / baseScale;
          const rz = (m.scaleZ ?? m.scale ?? baseScale) / baseScale;
          const hw = (m.widthM * rx) / 2;
          const hd = (m.depthM * rz) / 2;
          return !(
            m.position.x + hw < minX ||
            m.position.x - hw > maxX ||
            m.position.y + hd < minY ||
            m.position.y - hd > maxY
          );
        });

        if (box.additive) {
          const merged = new Set([...selectedIds, ...matched]);
          onSelectShapes(Array.from(merged));
          if (matchedModel) onSelectModel(matchedModel.id);
        } else {
          onSelectShapes(matched);
          onSelectModel(matchedModel ? matchedModel.id : null);
        }
      }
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
      } else if (simplified.length >= 2) {
        const first = simplified[0];
        const last = simplified[simplified.length - 1];
        const endpointClosed =
          simplified.length >= 3 &&
          Math.hypot(last.x - first.x, last.y - first.y) <= 0.35;
        const shouldClose =
          (freehandAutoClose || endpointClosed) &&
          simplified.length >= 3 &&
          hasValidBounds(simplified);
        onCreateShape('freehand', simplified, {
          isWall: false,
          isOpenPath: !shouldClose,
        });
      }
      setPreviewPoints([]);
      return;
    }

    if (activeTool === 'arc') {
      if (previewPoints.length >= 3) {
        onCreateShape('arc', previewPoints, { isWall: false, isOpenPath: true });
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

    if (activeTool === 'floor-zone') {
      if (hasValidBounds(previewPoints)) {
        onCreateShape('rectangle', previewPoints, { isFloorZone: true });
      }
      setPreviewPoints([]);
      return;
    }

    if (activeTool === 'dimension' || activeTool === 'leader') {
      if (previewPoints.length >= 2) {
        const len = Math.hypot(
          previewPoints[1].x - previewPoints[0].x,
          previewPoints[1].y - previewPoints[0].y
        );
        if (len >= 0.15) {
          let labelText: string | undefined;
          if (activeTool === 'leader') {
            labelText =
              window.prompt(
                language === 'en-US' ? 'Enter leader callout text:' : '輸入引線說明文字：',
                language === 'en-US' ? 'Material Note' : '材質說明'
              ) ?? (language === 'en-US' ? 'Material Note' : '引線說明');
          }
          onCreateAnnotation(activeTool, previewPoints, labelText);
        }
      }
      setPreviewPoints([]);
      return;
    }

    if (
      activeTool !== 'select' &&
      activeTool !== 'polygon' &&
      activeTool !== 'text' &&
      activeTool !== 'compass' &&
      activeTool !== 'push-pull' &&
      activeTool !== 'follow-me' &&
      activeTool !== 'offset'
    ) {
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
    if (activeTool === 'polygon' && polyPoints.length >= 2) {
      finishPolyline(polyPoints, false);
    }
  };

  /** 滑鼠右鍵：若正處於油漆刷或連續放置模式則先取消；否則檢查删點或彈出選單 */
  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (pendingMaterialPaint) {
      onCancelMaterialPaint?.();
      return;
    }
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
    if (pendingFurniturePreset) {
      onCancelPendingFurniture();
      setPendingFurniturePreview(null);
      return;
    }
    if (pendingCustomComponent) {
      onCancelPendingCustomComponent?.();
      setPendingFurniturePreview(null);
      return;
    }
    const { sx, sy, rawWorld } = getCoords(e);

    if (activeTool === 'select' && selectedId) {
      const currentSelected = activeFloorShapes.find((s) => s.id === selectedId);
      if (currentSelected && currentSelected.points.length <= 36) {
        const sPts = currentSelected.points.map(worldToScreen);
        for (let i = 0; i < sPts.length; i++) {
          if (Math.hypot(sx - sPts[i].x, sy - sPts[i].y) <= 9) {
            const minPts = currentSelected.isOpenPath ? 2 : 3;
            if (currentSelected.points.length > minPts) {
              const nextPts = currentSelected.points.filter((_, idx) => idx !== i);
              onUpdateShapePoints(currentSelected.id, nextPts, true);
            }
            return;
          }
        }
      }
    }

    openContextMenuAt(sx, sy, rawWorld);
  };

  const isGeoToolActive =
    activeTool === 'pentagon' || activeTool === 'hexagon' || activeTool === 'star';

  const isNarrowCanvas = canvasSize.width > 0 && canvasSize.width < 760;
  const toolbarLayout: 'horizontal' | 'vertical' =
    userToolbarLayout ?? (isNarrowCanvas ? 'vertical' : 'horizontal');

  // 當 2D 畫布縮小時，確保自訂拖曳的工具列位置不會超出畫布可視範圍
  const clampedToolbarPos = toolbarPos
    ? {
        x: Math.max(4, Math.min(Math.max(4, canvasSize.width - 56), toolbarPos.x)),
        y: Math.max(4, Math.min(Math.max(4, canvasSize.height - 56), toolbarPos.y)),
      }
    : null;

  const toolButtonClass = (active: boolean) =>
    `relative flex h-8 w-8 items-center justify-center rounded-lg transition ${
      active
        ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-slate-950"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          setHoverWorld(null);
          setSnappedCornerTarget(null);
          setPendingWallSnap(null);
        }}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        style={{
          cursor: isPanning
            ? 'grabbing'
            : pendingMaterialPaint
              ? getPaintBrushCursor(pendingMaterialPaint.color)
              : pendingOpeningPreset
                ? getOpeningCursor()
                : pendingCirculationPreset
                  ? getCirculationCursor(pendingCirculationPreset.type === 'elevator')
                  : pendingFurniturePreset || pendingCustomComponent
                    ? getFurnitureCursor()
                    : undefined,
        }}
        className={`block h-full w-full touch-none ${
          isPanning
            ? 'cursor-grabbing'
            : pendingMaterialPaint ||
                pendingOpeningPreset ||
                pendingCirculationPreset ||
                pendingFurniturePreset ||
                pendingCustomComponent
              ? ''
              : activeTool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
        }`}
      />

      {/* 半透明毛玻璃浮動式工具選單（附 6 點拖曳手把，畫面縮小時自動直立，支援橫直切換） */}
      {!hideToolbar && (
      <div
        ref={toolbarElRef}
        style={
          clampedToolbarPos
            ? { left: `${clampedToolbarPos.x}px`, top: `${clampedToolbarPos.y}px` }
            : undefined
        }
        className={`absolute z-20 flex items-center gap-1 rounded-xl border border-slate-700/70 bg-slate-900/75 shadow-xl backdrop-blur-md ${
          toolbarLayout === 'horizontal'
            ? `${clampedToolbarPos ? '' : 'left-1 top-2.5'} max-w-[calc(100%-8px)] flex-row flex-wrap justify-start px-2 py-1.5`
            : `${clampedToolbarPos ? '' : 'left-1 top-1/2 -translate-y-1/2'} ipad-scroll max-h-[calc(100%-24px)] flex-col overflow-y-auto px-1.5 py-2`
        }`}
      >
        {/* 6 點拖曳手把 (⋮⋮)，雙擊恢復預設位置 */}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            const el = toolbarElRef.current;
            const parent = containerRef.current;
            if (!el || !parent) return;
            const elRect = el.getBoundingClientRect();
            const parentRect = parent.getBoundingClientRect();
            const curX = elRect.left - parentRect.left;
            const curY = elRect.top - parentRect.top;
            toolbarDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: curX,
              origY: curY,
            };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!toolbarDragRef.current || !containerRef.current || !toolbarElRef.current) return;
            const pRect = containerRef.current.getBoundingClientRect();
            const eRect = toolbarElRef.current.getBoundingClientRect();
            const nx = Math.max(
              4,
              Math.min(
                pRect.width - eRect.width - 4,
                toolbarDragRef.current.origX + (e.clientX - toolbarDragRef.current.startX)
              )
            );
            const ny = Math.max(
              4,
              Math.min(
                pRect.height - eRect.height - 4,
                toolbarDragRef.current.origY + (e.clientY - toolbarDragRef.current.startY)
              )
            );
            setToolbarPos({ x: nx, y: ny });
          }}
          onPointerUp={() => {
            toolbarDragRef.current = null;
          }}
          onDoubleClick={() => setToolbarPos(null)}
          className="flex cursor-grab items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 active:cursor-grabbing"
          title={
            language === 'en-US'
              ? 'Drag to move toolbar (Double-click to reset)'
              : '拖曳移動工具列（雙擊恢復居中）'
          }
        >
          <GripVertical className="h-4 w-4" />
        </div>

        <button
          type="button"
          onClick={() => onChangeTool('select')}
          className={toolButtonClass(activeTool === 'select' && !pendingOpeningPreset)}
          title={
            language === 'en-US'
              ? 'Select / Move shapes, walls & openings'
              : '選取 / 移動圖形、牆體與門窗'
          }
        >
          <MousePointer2 className="h-4 w-4" />
        </button>

        <div
          className={
            toolbarLayout === 'horizontal'
              ? 'mx-0.5 h-5 w-px bg-slate-700/70'
              : 'my-0.5 h-px w-5 bg-slate-700/70'
          }
        />

        <button
          type="button"
          onClick={() => onChangeTool('polygon')}
          className={toolButtonClass(activeTool === 'polygon' && !pendingOpeningPreset)}
          title={
            language === 'en-US'
              ? isDirectWall
                ? 'Line / Polyline Wall Tool (Double-click or Enter to finish)'
                : 'Polygon / Polyline Tool'
              : isDirectWall
                ? '直線 / 折線牆工具（雙擊或 Enter 完成牆段）'
                : '多邊形 / 折線工具'
          }
        >
          <PolylineIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('freehand')}
          className={toolButtonClass(activeTool === 'freehand' && !pendingOpeningPreset)}
          title={
            language === 'en-US'
              ? isDirectWall
                ? 'Freehand Wall Tool'
                : 'Freehand Curve Tool'
              : isDirectWall
                ? '自由曲線牆工具'
                : '自由曲線工具'
          }
        >
          <PenTool className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('arc')}
          className={toolButtonClass(activeTool === 'arc' && !pendingOpeningPreset)}
          title={
            language === 'en-US'
              ? 'Arc Tool (Draw arc line; convert to wall anytime via menu)'
              : '圓弧線工具（先繪製弧線，可隨時於選單轉為牆體）'
          }
        >
          <ArcIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('rectangle')}
          className={toolButtonClass(activeTool === 'rectangle' && !pendingOpeningPreset)}
          title={
            language === 'en-US'
              ? 'Rectangle Tool (Hold Shift for square)'
              : '矩形工具（按住 Shift 鎖定正方形）'
          }
        >
          <Square className="h-4 w-4" />
        </button>

        {appMode === 'architecture' && (activeFloor?.levelIndex ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => onChangeTool('slab-cutout')}
            className={toolButtonClass(activeTool === 'slab-cutout' && !pendingOpeningPreset)}
            title={
              language === 'en-US'
                ? 'Slab Cutout Tool (Create stairwells or voids on 2F+)'
                : '樓板挖洞工具（於 2F 以上拉出樓梯口或挑高天井開孔）'
            }
          >
            <Scissors className="h-4 w-4 text-rose-400" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeTool('circle')}
          className={toolButtonClass(activeTool === 'circle' && !pendingOpeningPreset)}
          title={language === 'en-US' ? 'Circle Tool' : '圓形工具'}
        >
          <Circle className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeTool('semicircle')}
          className={toolButtonClass(activeTool === 'semicircle' && !pendingOpeningPreset)}
          title={language === 'en-US' ? 'Semicircle Tool' : '半圓形工具'}
        >
          <SemicircleIcon className="h-4 w-4" />
        </button>

        <button
          ref={btnGeoRef}
          type="button"
          onClick={() => {
            setShow3DMenu(false);
            setShow3DFlipSub(false);
            setShowSolidMenu(false);
            if (!showGeoMenu && btnGeoRef.current && containerRef.current) {
              const bRect = btnGeoRef.current.getBoundingClientRect();
              const cRect = containerRef.current.getBoundingClientRect();
              if (toolbarLayout === 'horizontal') {
                setMenuGeoPos({
                  left: Math.max(8, Math.min(cRect.width - 150, bRect.left - cRect.left)),
                  top: bRect.bottom - cRect.top + 8,
                });
              } else {
                setMenuGeoPos({
                  left: bRect.right - cRect.left + 10,
                  top: Math.max(8, Math.min(cRect.height - 130, bRect.top - cRect.top - 4)),
                });
              }
            }
            setShowGeoMenu((v) => !v);
          }}
          className={toolButtonClass(showGeoMenu || (isGeoToolActive && !pendingOpeningPreset))}
          title={
            language === 'en-US'
              ? 'Geometry Shapes (Pentagon / Hexagon / Star)'
              : '常用幾何（正五邊形 / 正六邊形 / 五角星）'
          }
        >
          {activeTool === 'pentagon' ? (
            <Pentagon className="h-4 w-4" />
          ) : activeTool === 'hexagon' ? (
            <Hexagon className="h-4 w-4" />
          ) : (
            <Star className="h-4 w-4" />
          )}
        </button>

        {/* 3D 工具組入口（僅單一 3D 圖示按鈕；點擊由左向右滑出「上4繪製 / 下4編輯」雙排選單） */}
        <button
          ref={btn3DRef}
          type="button"
          onClick={() => {
            setShowGeoMenu(false);
            setShowSolidMenu(false);
            setShow3DFlipSub(false);
            if (!show3DMenu && btn3DRef.current && containerRef.current) {
              const bRect = btn3DRef.current.getBoundingClientRect();
              const cRect = containerRef.current.getBoundingClientRect();
              if (toolbarLayout === 'horizontal') {
                setMenu3DPos({
                  left: Math.max(8, Math.min(cRect.width - 260, bRect.left - cRect.left)),
                  top: bRect.bottom - cRect.top + 8,
                });
              } else {
                setMenu3DPos({
                  left: bRect.right - cRect.left + 10,
                  top: Math.max(8, Math.min(cRect.height - 180, bRect.top - cRect.top - 8)),
                });
              }
            }
            setShow3DMenu((v) => !v);
          }}
          className={toolButtonClass(
            show3DMenu ||
              ((activeTool === 'primitive-box' ||
                activeTool === 'primitive-sphere' ||
                activeTool === 'primitive-cylinder' ||
                activeTool === 'primitive-cone' ||
                activeTool === 'push-pull' ||
                activeTool === 'follow-me' ||
                activeTool === 'offset') &&
                !pendingOpeningPreset)
          )}
          title={
            language === 'en-US'
              ? '3D Modeling Tools (Click to slide out Draw & Edit)'
              : '3D 繪製與編輯工具（點擊向右展開雙排選單）'
          }
        >
          <span className="font-mono text-[11px] font-bold tracking-tight text-sky-400">
            3D
          </span>
        </button>

        {/* 3D 實體布林運算入口（聯集 / 差集 / 修剪 / 交集；點擊跳出畫布上四圖示選單） */}
        {onSolidBoolean && (
          <button
            ref={btnSolidRef}
            type="button"
            onClick={() => {
              setShowGeoMenu(false);
              setShow3DMenu(false);
              setShow3DFlipSub(false);
              if (!showSolidMenu && btnSolidRef.current && containerRef.current) {
                const bRect = btnSolidRef.current.getBoundingClientRect();
                const cRect = containerRef.current.getBoundingClientRect();
                if (toolbarLayout === 'horizontal') {
                  setMenuSolidPos({
                    left: Math.max(8, Math.min(cRect.width - 210, bRect.left - cRect.left)),
                    top: bRect.bottom - cRect.top + 8,
                  });
                } else {
                  setMenuSolidPos({
                    left: bRect.right - cRect.left + 10,
                    top: Math.max(8, Math.min(cRect.height - 90, bRect.top - cRect.top - 4)),
                  });
                }
              }
              setShowSolidMenu((v) => !v);
            }}
            className={toolButtonClass(showSolidMenu)}
            title={
              language === 'en-US'
                ? 'Solid Tools (Union / Subtract / Trim / Intersect)'
                : '實體編輯工具（聯集 / 差集 / 修剪 / 交集）'
            }
          >
            <SolidIntersectIcon className="h-4 w-4 text-sky-400" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCompass}
          className={toolButtonClass(showCompass)}
          title={
            language === 'en-US'
              ? showCompass
                ? 'Hide Top-Right Compass'
                : 'Show Top-Right Compass'
              : showCompass
                ? '隱藏右上角指南針'
                : '顯示右上角指南針'
          }
        >
          <Compass className="h-4 w-4" />
        </button>

        <div
          className={
            toolbarLayout === 'horizontal'
              ? 'mx-0.5 h-5 w-px bg-slate-700/70'
              : 'my-0.5 h-px w-5 bg-slate-700/70'
          }
        />

        <button
          type="button"
          onClick={() =>
            setUserToolbarLayout(
              toolbarLayout === 'horizontal' ? 'vertical' : 'horizontal'
            )
          }
          className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-300 transition hover:bg-slate-800 hover:text-white"
          title={
            language === 'en-US'
              ? toolbarLayout === 'horizontal'
                ? 'Switch to Vertical Left Toolbar'
                : 'Switch to Horizontal Top Toolbar'
              : toolbarLayout === 'horizontal'
                ? '切換為左側直立工具列'
                : '切換為頂部橫式工具列'
          }
        >
          {toolbarLayout === 'horizontal' ? (
            <ArrowLeftRight className="h-4 w-4" />
          ) : (
            <ArrowUpDown className="h-4 w-4" />
          )}
        </button>
      </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 門窗或樓梯/電梯放置模式提示條 */}
      {pendingOpeningPreset && (
        <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/50 bg-slate-900/90 px-3 py-1.5 text-xs text-amber-200 shadow-lg backdrop-blur-md">
          <span>
            {language === 'en-US'
              ? `Placing "${translateLabel(pendingOpeningPreset.label, language)}": Hover & click any wall to place`
              : `正在放置「${pendingOpeningPreset.label}」：將滑鼠移至任意牆體上點擊放置`}
          </span>
          <button
            type="button"
            onClick={() => {
              onCancelPendingOpening();
              setPendingWallSnap(null);
            }}
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
            title={language === 'en-US' ? 'Cancel (Esc)' : '取消放置 (Esc)'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {pendingCirculationPreset && (
        <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-sky-500/50 bg-slate-900/90 px-3 py-1.5 text-xs text-sky-200 shadow-lg backdrop-blur-md">
          <span>
            {language === 'en-US'
              ? `Placing "${translateLabel(pendingCirculationPreset.label, language)}": Click canvas to place (auto-aligns near walls)`
              : `正在放置「${pendingCirculationPreset.label}」：點擊畫布放置（靠近牆體自動平行對齊）`}
          </span>
          <button
            type="button"
            onClick={() => {
              onCancelPendingCirculation();
              setPendingCircPreview(null);
            }}
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
            title={language === 'en-US' ? 'Cancel (Esc)' : '取消放置 (Esc)'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {pendingFurniturePreset && (
        <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-emerald-500/50 bg-slate-900/90 px-3 py-1.5 text-xs text-emerald-200 shadow-lg backdrop-blur-md">
          <span>
            {language === 'en-US'
              ? `Placing "${translateLabel(pendingFurniturePreset.label, language)}": Click canvas to place (auto-snaps to walls)`
              : `正在放置「${pendingFurniturePreset.label}」：點擊畫布放置（靠近牆體自動平行吸附）`}
          </span>
          <button
            type="button"
            onClick={() => {
              onCancelPendingFurniture();
              setPendingFurniturePreview(null);
            }}
            className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
            title={language === 'en-US' ? 'Cancel (Esc)' : '取消放置 (Esc)'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {!pendingOpeningPreset && activeTool === 'polygon' && polyPoints.length >= 2 && (
        <div className="absolute left-3 top-16 z-10 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-slate-900/85 px-3 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
          <span>
            {isDirectWall
              ? language === 'en-US'
                ? `Drawing walls (${polyPoints.length} pts)`
                : `繪製牆體中（${polyPoints.length} 點）`
              : language === 'en-US'
                ? `Drawing line (${polyPoints.length} pts)`
                : `繪製線段中（${polyPoints.length} 點）`}
          </span>
          <button
            type="button"
            onClick={() => finishPolyline(polyPoints, false)}
            className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-white hover:bg-emerald-500"
          >
            <Check className="h-3.5 w-3.5" />
            {isDirectWall
              ? language === 'en-US'
                ? 'Finish Wall'
                : '完成牆段'
              : language === 'en-US'
                ? 'Finish Line'
                : '完成線段'}
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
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
            <span>
              {language === 'en-US'
                ? 'Auto-close freehand curve on release'
                : '自由曲線放開自動閉合'}
            </span>
          </label>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {!pendingOpeningPreset && activeTool === 'follow-me' && (
        <div className="absolute left-3 top-16 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-sky-500/40 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-200 shadow-lg backdrop-blur-md">
          <span className="font-medium text-sky-300">
            {language === 'en-US' ? 'Follow Me Profile:' : '路徑跟隨截面：'}
          </span>
          {(
            [
              ['round', language === 'en-US' ? 'Round' : '圓管'],
              ['rect', language === 'en-US' ? 'Rect' : '方管'],
              ['molding', language === 'en-US' ? 'Molding' : '線板'],
            ] as const
          ).map(([shapeId, lbl]) => (
            <button
              key={shapeId}
              type="button"
              onClick={() =>
                setFollowMeProfile((p) => ({ ...p, shape: shapeId }))
              }
              className={`rounded px-2 py-0.5 text-[11px] transition ${
                followMeProfile.shape === shapeId
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {lbl}
            </button>
          ))}
          <label className="flex items-center gap-1 text-[11px] text-slate-400">
            <span>{language === 'en-US' ? 'Size(cm)' : '尺寸(cm)'}</span>
            <input
              type="number"
              min={2}
              max={100}
              value={followMeProfile.widthCm}
              onChange={(e) => {
                const v = Math.max(2, Number(e.target.value) || 15);
                setFollowMeProfile((p) => ({ ...p, widthCm: v, heightCm: v }));
              }}
              className="w-12 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-100"
            />
          </label>
          <span className="text-[11px] text-slate-400">
            {language === 'en-US'
              ? 'Click any line/shape to sweep'
              : '點擊任意線段或圖形即可掃掠生成'}
          </span>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {!pendingOpeningPreset &&
        (activeTool === 'push-pull' || activeTool === 'offset') && (
          <div className="pointer-events-none absolute left-3 top-16 z-10 rounded-lg border border-indigo-500/40 bg-slate-900/85 px-3 py-1.5 text-xs text-indigo-200 shadow-lg backdrop-blur-md">
            {activeTool === 'push-pull'
              ? language === 'en-US'
                ? 'Push/Pull: Click & drag up/down on any shape to extrude 3D height'
                : '推拉工具：在圖形上按住並上下拖曳，即可即時延伸 3D 高度'
              : language === 'en-US'
                ? 'Offset: Click & drag inward/outward on any shape to copy edge contour'
                : '偏移工具：在圖形上按住向內/外拖曳（或點擊），即可複製輪廓或建立內凹'}
          </div>
        )}

      {activeTool === 'select' &&
        (selectedId || selectedIds.length > 0 || selectedOpeningId || selectedCirculationId) &&
        !pendingOpeningPreset &&
        !pendingCirculationPreset && (
        <div className="absolute bottom-12 left-3 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/85 px-2 py-1 text-xs backdrop-blur-md">
          {selectedIds.length > 1 && (
            <span className="rounded bg-indigo-600/30 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
              {language === 'en-US'
                ? `${selectedIds.length} selected`
                : `已選 ${selectedIds.length} 項`}
            </span>
          )}
          {selectedId && (
            <button
              type="button"
              onClick={onDuplicateSelected}
              className="flex items-center gap-1 rounded px-2 py-1 text-slate-200 transition hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5 text-sky-400" />
              {language === 'en-US' ? 'Dup' : '複製'}
            </button>
          )}
          {selectedId && onMoveToFront && (
            <button
              type="button"
              onClick={onMoveToFront}
              className="flex items-center gap-1 rounded px-2 py-1 text-slate-200 transition hover:bg-slate-800"
              title={language === 'en-US' ? 'Bring to Front (Ctrl+])' : '置於最上層 (Ctrl+])'}
            >
              <ArrowUpToLine className="h-3.5 w-3.5 text-emerald-400" />
              {language === 'en-US' ? 'Front' : '置前'}
            </button>
          )}
          {selectedId && onMoveToBack && (
            <button
              type="button"
              onClick={onMoveToBack}
              className="flex items-center gap-1 rounded px-2 py-1 text-slate-200 transition hover:bg-slate-800"
              title={language === 'en-US' ? 'Send to Back (Ctrl+[)' : '置於最底層 (Ctrl+[)'}
            >
              <ArrowDownToLine className="h-3.5 w-3.5 text-amber-400" />
              {language === 'en-US' ? 'Back' : '置後'}
            </button>
          )}
          {(selectedIds.length + (selectedModelId ? 1 : 0) >= 2 ||
            (selectedId && selectedModelId)) &&
            onGroupSelected && (
            <button
              type="button"
              onClick={onGroupSelected}
              className="flex items-center gap-1 rounded bg-indigo-600/30 px-2 py-1 text-indigo-200 transition hover:bg-indigo-600/50"
              title={language === 'en-US' ? 'Group (Ctrl+G)' : '建立群組 (Ctrl+G)'}
            >
              <Group className="h-3.5 w-3.5" />
              {language === 'en-US' ? 'Group' : '群組'}
            </button>
          )}
          {(activeFloorShapes.some(
            (s) => (s.id === selectedId || selectedIds.includes(s.id)) && s.groupId
          ) ||
            Boolean(
              selectedModelId &&
                importedModels.some((m) => m.id === selectedModelId && m.groupId)
            )) &&
            onUngroupSelected && (
              <button
                type="button"
                onClick={onUngroupSelected}
                className="flex items-center gap-1 rounded bg-purple-600/30 px-2 py-1 text-purple-200 transition hover:bg-purple-600/50"
                title={language === 'en-US' ? 'Ungroup (Ctrl+U)' : '解散群組 (Ctrl+U)'}
              >
                <Ungroup className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Ungroup' : '解組'}
              </button>
            )}
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex items-center gap-1 rounded px-2 py-1 text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {language === 'en-US' ? 'Delete' : '刪除'}
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 物件選取浮動「選單」與環形編輯選單（參照 MazyDesign，iPad 免鍵盤專用） */}
      {(() => {
        const hasAnySelection = Boolean(
          selectedId ||
            selectedOpeningId ||
            selectedCirculationId ||
            selectedFurnitureId ||
            selectedModelId
        );
        if (!hasAnySelection || activeTool !== 'select' || contextMenu) return null;

        let worldPoints: Point2D[] = [];
        if (selectedId) {
          const shape = shapes.find((s) => s.id === selectedId);
          if (shape && shape.points.length > 0) {
            worldPoints = shape.points;
          }
        } else if (selectedFurnitureId) {
          const furn = furnitures.find((f) => f.id === selectedFurnitureId);
          if (furn) {
            const hw = furn.widthCm / 200;
            const hd = furn.depthCm / 200;
            worldPoints = [
              { x: furn.position.x - hw, y: furn.position.y - hd },
              { x: furn.position.x + hw, y: furn.position.y + hd },
            ];
          }
        } else if (selectedCirculationId) {
          const circ = circulations.find((c) => c.id === selectedCirculationId);
          if (circ) {
            const hw = (circ.widthCm || 120) / 200;
            const hd = Math.max(0.6, hw);
            worldPoints = [
              { x: circ.position.x - hw, y: circ.position.y - hd },
              { x: circ.position.x + hw, y: circ.position.y + hd },
            ];
          }
        } else if (selectedModelId) {
          const mod = importedModels.find((m) => m.id === selectedModelId && !m.hidden);
          if (mod) {
            const baseScale = mod.baseScale ?? 1;
            const rx = (mod.scaleX ?? mod.scale ?? baseScale) / baseScale;
            const rz = (mod.scaleZ ?? mod.scale ?? baseScale) / baseScale;
            const hw = (mod.widthM * rx) / 2;
            const hd = (mod.depthM * rz) / 2;
            worldPoints = [
              { x: mod.position.x - hw, y: mod.position.y - hd },
              { x: mod.position.x + hw, y: mod.position.y + hd },
            ];
          }
        } else if (selectedOpeningId) {
          const op = openings.find((o) => o.id === selectedOpeningId);
          const wall = op ? shapes.find((s) => s.id === op.wallId) : undefined;
          if (op && wall && wall.points.length >= 2) {
            const a = wall.points[Math.min(op.segmentIndex, wall.points.length - 1)];
            const b = wall.points[(Math.min(op.segmentIndex, wall.points.length - 1) + 1) % wall.points.length];
            const px = a.x + (b.x - a.x) * op.t;
            const py = a.y + (b.y - a.y) * op.t;
            worldPoints = [{ x: px - 0.3, y: py - 0.3 }, { x: px + 0.3, y: py + 0.3 }];
          }
        }

        if (worldPoints.length === 0) return null;

        let maxX = -Infinity;
        let minY = Infinity;
        for (const p of worldPoints) {
          const sp = worldToScreen(p);
          if (sp.x > maxX) maxX = sp.x;
          if (sp.y < minY) minY = sp.y;
        }

        const padX = radialMenuOpen ? 82 : 42;
        const padY = radialMenuOpen ? 84 : 36;
        const anchorX = Math.max(
          padX,
          Math.min(canvasSize.width - padX, maxX + 42)
        );
        const anchorY = Math.max(
          padY,
          Math.min(canvasSize.height - padY, minY - 18)
        );

        const enMode = language === 'en-US';
        const effectiveShapeCount =
          selectedIds.length > 0 ? selectedIds.length : selectedId ? 1 : 0;
        const canGroupHere =
          effectiveShapeCount + (selectedModelId ? 1 : 0) >= 2 && Boolean(onGroupSelected);
        const canUngroupHere =
          (activeFloorShapes.some(
            (s) => (s.id === selectedId || selectedIds.includes(s.id)) && s.groupId
          ) ||
            Boolean(
              selectedModelId &&
                importedModels.some((m) => m.id === selectedModelId && m.groupId)
            )) &&
          Boolean(onUngroupSelected);

        const baseActions: {
          key: string;
          label: string;
          onClick: () => void;
          highlight?: 'indigo' | 'purple';
        }[] = [
          { key: 'undo', label: enMode ? 'Undo' : '復原', onClick: onUndo },
          { key: 'redo', label: enMode ? 'Redo' : '重做', onClick: onRedo },
          {
            key: 'hide',
            label: enMode ? 'Hide' : '隱藏',
            onClick: () => onHideSelected?.(),
          },
          {
            key: 'copy',
            label: enMode ? 'Copy' : '複製',
            onClick: () => onCopySelected?.(),
          },
          {
            key: 'paste',
            label: enMode ? 'Paste' : '貼上',
            onClick: () => onPasteSelected?.(),
          },
          {
            key: 'dup',
            label: enMode ? 'Dup' : '再製',
            onClick: onDuplicateSelected,
          },
          {
            key: 'front',
            label: enMode ? 'Front' : '置前',
            onClick: () => onMoveToFront?.(),
          },
          {
            key: 'back',
            label: enMode ? 'Back' : '置後',
            onClick: () => onMoveToBack?.(),
          },
          {
            key: 'del',
            label: enMode ? 'Del' : '刪除',
            onClick: onDeleteSelected,
          },
        ];

        if (hiddenCount > 0 && onUnhideLast) {
          baseActions.push({
            key: 'unhide',
            label: enMode ? 'Unhide' : '顯隱',
            onClick: onUnhideLast,
          });
        }

        if (canUngroupHere && onUngroupSelected) {
          baseActions.push({
            key: 'ungroup',
            label: enMode ? 'Ungrp' : '解組',
            onClick: onUngroupSelected,
            highlight: 'purple',
          });
        } else if (canGroupHere && onGroupSelected) {
          baseActions.push({
            key: 'group',
            label: enMode ? 'Group' : '群組',
            onClick: onGroupSelected,
            highlight: 'indigo',
          });
        }

        const radiusPx = baseActions.length >= 10 ? 52 : 46;

        return (
          <div
            style={{ left: `${anchorX}px`, top: `${anchorY}px` }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="relative flex items-center justify-center">
              {radialMenuOpen &&
                baseActions.map((act, idx) => {
                  const angleDeg = -90 + (360 / baseActions.length) * idx;
                  const rad = (angleDeg * Math.PI) / 180;
                  const ox = Math.cos(rad) * radiusPx;
                  const oy = Math.sin(rad) * radiusPx;
                  const colorCls =
                    act.highlight === 'indigo'
                      ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                      : act.highlight === 'purple'
                        ? 'bg-purple-500 text-white hover:bg-purple-400'
                        : 'bg-[#f48c3e] text-slate-900 hover:bg-[#f7a05d]';
                  return (
                    <button
                      key={act.key}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        act.onClick();
                        setRadialMenuOpen(false);
                      }}
                      style={{
                        transform: `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`,
                      }}
                      className={`pointer-events-auto absolute flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold leading-none shadow-md transition hover:scale-105 active:scale-95 ${colorCls}`}
                      title={act.label}
                    >
                      {act.label}
                    </button>
                  );
                })}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setRadialMenuOpen((v) => !v);
                }}
                className="pointer-events-auto flex h-6 items-center justify-center rounded-full border-2 border-white bg-[#f48c3e] px-3 text-[10px] font-semibold tracking-wide text-slate-900 shadow-md transition hover:bg-[#f7a05d] active:scale-95"
                title={enMode ? 'Object Quick Menu' : '物件編輯選單'}
              >
                {enMode ? 'Menu' : '選單'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* 當場上有隱藏物件時，於 2D 畫布右上角顯示快速恢復浮動條（支援觸控一鍵還原） */}
      {hiddenCount > 0 && (onUnhideLast || onShowAll) && (
        <div className="absolute right-3 top-2.5 z-20 flex items-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          <Eye className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-medium">
            {language === 'en-US' ? `${hiddenCount} hidden` : `${hiddenCount} 個已隱藏`}
          </span>
          {onUnhideLast && (
            <button
              type="button"
              onClick={onUnhideLast}
              className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300 transition hover:bg-sky-500/35"
            >
              {language === 'en-US' ? 'Restore Last' : '恢復上一個'}
            </button>
          )}
          {onShowAll && (
            <button
              type="button"
              onClick={onShowAll}
              className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/35"
            >
              {language === 'en-US' ? 'Show All' : '全部顯示'}
            </button>
          )}
        </div>
      )}

      {/* 右鍵 / 平板長按彈出功能選單 */}
      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.x, Math.max(12, canvasSize.width - 175)),
            top: Math.min(contextMenu.y, Math.max(12, canvasSize.height - 310)),
          }}
          className="absolute z-30 w-44 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 p-1 text-xs shadow-2xl backdrop-blur-md"
        >
          {(contextMenu.targetKind === 'shape' || contextMenu.targetKind === 'model') &&
            contextMenu.targetId && (
            <>
              <button
                type="button"
                onClick={() => {
                  onDuplicateSelected();
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5 text-sky-400" />
                {language === 'en-US' ? 'Duplicate' : '複製物件'}
              </button>
              {selectedIds.length + (selectedModelId ? 1 : 0) >= 2 &&
                onGroupSelected && (
                <button
                  type="button"
                  onClick={() => {
                    onGroupSelected();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-indigo-300 hover:bg-indigo-500/20"
                >
                  <Group className="h-3.5 w-3.5" />
                  {language === 'en-US'
                    ? `Group (${selectedIds.length + (selectedModelId ? 1 : 0)})`
                    : `建立群組 (${selectedIds.length + (selectedModelId ? 1 : 0)})`}
                </button>
              )}
              {(activeFloorShapes.some(
                (s) =>
                  (s.id === contextMenu.targetId || selectedIds.includes(s.id)) &&
                  s.groupId
              ) ||
                Boolean(
                  selectedModelId &&
                    importedModels.some((m) => m.id === selectedModelId && m.groupId)
                )) &&
                onUngroupSelected && (
                  <button
                    type="button"
                    onClick={() => {
                      onUngroupSelected();
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-purple-300 hover:bg-purple-500/20"
                  >
                    <Ungroup className="h-3.5 w-3.5" />
                    {language === 'en-US' ? 'Ungroup' : '解除群組'}
                  </button>
                )}
              {onMoveToFront && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveToFront();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800"
                >
                  <ArrowUpToLine className="h-3.5 w-3.5 text-emerald-400" />
                  {language === 'en-US' ? 'Bring to Front' : '置於最上層'}
                </button>
              )}
              {onMoveToBack && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveToBack();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5 text-amber-400" />
                  {language === 'en-US' ? 'Send to Back' : '置於最底層'}
                </button>
              )}
              {contextMenu.targetKind === 'shape' &&
                onConvertShapeToWall &&
                !activeFloorShapes.find((s) => s.id === contextMenu.targetId)
                  ?.isWall && (
                  <button
                    type="button"
                    onClick={() => {
                      onConvertShapeToWall(contextMenu.targetId!);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-amber-300 hover:bg-slate-800"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {language === 'en-US' ? 'Convert to Wall' : '轉為建築牆體'}
                  </button>
                )}
            </>
          )}

          {contextMenu.targetKind !== 'canvas' && (
            <button
              type="button"
              onClick={() => {
                onDeleteSelected();
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {language === 'en-US' ? 'Delete Selected' : '刪除選取項目'}
            </button>
          )}

          {contextMenu.targetKind !== 'canvas' && (
            <div className="my-1 h-px bg-slate-800" />
          )}

          <button
            type="button"
            disabled={!canUndo}
            onClick={() => {
              onUndo();
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5 text-indigo-400" />
            {language === 'en-US' ? 'Undo' : '回復上一步'}
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={() => {
              onRedo();
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5 text-indigo-400" />
            {language === 'en-US' ? 'Redo' : '重做下一步'}
          </button>

          {hiddenCount > 0 && (onUnhideLast || onShowAll) && (
            <>
              <div className="my-1 h-px bg-slate-800" />
              {onUnhideLast && (
                <button
                  type="button"
                  onClick={() => {
                    onUnhideLast();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sky-300 hover:bg-sky-500/15"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {language === 'en-US' ? 'Restore Last Hidden' : '恢復上一個隱藏'}
                </button>
              )}
              {onShowAll && (
                <button
                  type="button"
                  onClick={() => {
                    onShowAll();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-emerald-300 hover:bg-emerald-500/15"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {language === 'en-US'
                    ? `Show All Hidden (${hiddenCount})`
                    : `恢復全部顯示 (${hiddenCount})`}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPanOffset({ x: 0, y: 0 });
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
            {language === 'en-US' ? 'Reset View' : '重設畫布視角'}
          </button>
        </div>
      )}

      {/* 點擊「星形」按鈕後於畫布上彈出的幾何圖形選單（橫排純圖示，滑過顯示提示） */}
      {!hideToolbar && showGeoMenu && menuGeoPos && (
        <div
          data-geo-menu="true"
          style={{ left: `${menuGeoPos.left}px`, top: `${menuGeoPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onChangeTool('pentagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'pentagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-indigo-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Pentagon' : '正五邊形'}
          >
            <Pentagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('hexagon');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'hexagon'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-sky-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Hexagon' : '正六邊形'}
          >
            <Hexagon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTool('star');
              setShowGeoMenu(false);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activeTool === 'star'
                ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                : 'text-amber-400 hover:bg-slate-800'
            }`}
            title={language === 'en-US' ? 'Star' : '五角星'}
          >
            <Star className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 點擊「實體工具」按鈕後於畫布上彈出的四圖示功能選單（Union / Subtract / Trim / Intersect） */}
      {!hideToolbar && showSolidMenu && menuSolidPos && onSolidBoolean && (
        <div
          data-solid-menu="true"
          style={{ left: `${menuSolidPos.left}px`, top: `${menuSolidPos.top}px` }}
          className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {(
            [
              {
                op: 'union' as const,
                Icon: SolidUnionIcon,
                title:
                  language === 'en-US'
                    ? 'Union — Unite solid groups/components to larger ones'
                    : '聯集 (Union) — 將選取的兩個以上實體合併成單一圖形',
              },
              {
                op: 'subtract' as const,
                Icon: SolidSubtractIcon,
                title:
                  language === 'en-US'
                    ? 'Subtract — Subtract solid groups/components'
                    : '差集 (Subtract) — 以第一個物件從第二個物件減去切割',
              },
              {
                op: 'trim' as const,
                Icon: SolidTrimIcon,
                title:
                  language === 'en-US'
                    ? 'Trim — Trim solid groups/components to other solids'
                    : '修剪 (Trim) — 以第一個物件修剪第二個物件（保留第一個物件）',
              },
              {
                op: 'intersect' as const,
                Icon: SolidIntersectIcon,
                title:
                  language === 'en-US'
                    ? 'Intersect — Find overlap between solid groups/components'
                    : '交集 (Intersect) — 僅保留物件重疊的交集區域',
              },
            ] as const
          ).map(({ op, Icon, title }) => (
            <button
              key={op}
              type="button"
              onClick={() => {
                onSolidBoolean(op);
                setShowSolidMenu(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-400 transition hover:bg-slate-800"
              title={title}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* 點擊「3D」按鈕後由左向右滑出的極簡圖示選單（上排 4 個 3D 繪製 / 下排 4 個 3D 編輯） */}
      {!hideToolbar && show3DMenu && menu3DPos && (
        <div
          data-menu-3d="true"
          style={{ left: `${menu3DPos.left}px`, top: `${menu3DPos.top}px` }}
          className="absolute z-30 flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          {/* 上排：3D 圖形繪製（4 個純圖示，無框無字） */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['primitive-box', Box, language === 'en-US' ? '3D Box' : '3D 立方體'],
                ['primitive-sphere', Globe, language === 'en-US' ? '3D Sphere' : '3D 球體'],
                ['primitive-cylinder', Cylinder, language === 'en-US' ? '3D Cylinder' : '3D 圓柱體'],
                ['primitive-cone', Cone, language === 'en-US' ? '3D Cone' : '3D 圓錐體'],
              ] as const
            ).map(([toolId, IconComp, label]) => (
              <button
                key={toolId}
                type="button"
                onClick={() => {
                  onChangeTool(toolId);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  activeTool === toolId
                    ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                    : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
                }`}
                title={label}
              >
                <IconComp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700/40" />

          {/* 下排：3D 圖形編輯（4 個純圖示：推拉 / 路徑跟隨 / 偏移 / 翻轉） */}
          <div className="grid grid-cols-4 gap-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeTool('push-pull');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'push-pull'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-rose-500 hover:bg-black/5 dark:text-rose-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Push/Pull — Extrude surface to create 3D height'
                  : '推拉（延伸表面，建立 3D 格式）'
              }
            >
              <ArrowUpFromLine className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('follow-me');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'follow-me'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-sky-500 hover:bg-black/5 dark:text-sky-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Follow Me — Extrude profile along edge path'
                  : '路徑跟隨（沿邊線路徑延伸表面）'
              }
            >
              <Route className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeTool('offset');
                setShow3DMenu(false);
                setShow3DFlipSub(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                activeTool === 'offset'
                  ? 'bg-slate-700/75 text-slate-100 ring-1 ring-slate-600/70'
                  : 'text-emerald-500 hover:bg-black/5 dark:text-emerald-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Offset — Copy edges to create outline or recess'
                  : '偏移（複製邊線，以建立輪廓或內凹）'
              }
            >
              <SquareDashedBottomCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!selectedId && selectedIds.length === 0}
              onClick={() => setShow3DFlipSub((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
                show3DFlipSub
                  ? 'bg-amber-600/90 text-white'
                  : 'text-amber-500 hover:bg-black/5 dark:text-amber-400 dark:hover:bg-white/10'
              }`}
              title={
                language === 'en-US'
                  ? 'Flip / Mirror Copy selected object'
                  : '翻轉（將選取的物體翻轉或鏡像複製）'
              }
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
          </div>

          {/* 翻轉子選項（選取物體後點擊「翻轉」展開） */}
          {show3DFlipSub && (selectedId || selectedIds.length > 0) && (
            <div className="grid grid-cols-2 gap-1 border-t border-slate-700/70 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip H' : '水平翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', false);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
                {language === 'en-US' ? 'Flip V' : '垂直翻轉'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('horizontal', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror H' : '水平鏡像複製'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlipShape?.('vertical', true);
                  setShow3DMenu(false);
                  setShow3DFlipSub(false);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {language === 'en-US' ? 'Mirror V' : '垂直鏡像複製'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 右上角 2D 互動式指北針（按住拖曳旋轉正北方向，同步至 3D 羅盤與日照） */}
      {showCompass && (
        <Compass2DOverlay
          northAngleDeg={northAngleDeg}
          onChangeNorthAngle={(deg) => onChangeNorthAngle?.(deg)}
          offsetTop={toolbarLayout === 'horizontal'}
        />
      )}

      {/* 右下角 2D 縮放與重設視角控制列 */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/80 px-1.5 py-1 text-xs text-slate-200 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() =>
            zoomAtScreenPoint(
              zoom * 0.85,
              canvasSize.width / 2,
              canvasSize.height / 2
            )
          }
          className="rounded p-1 hover:bg-slate-800"
          title={language === 'en-US' ? 'Zoom Out 2D' : '縮小 2D 畫布'}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPanOffset({ x: 0, y: 0 });
          }}
          className="min-w-[44px] rounded px-1.5 py-0.5 text-center font-mono text-[11px] hover:bg-slate-800"
          title={
            language === 'en-US'
              ? 'Click to reset to 100% & center'
              : '點擊重設為 100% 並置中'
          }
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() =>
            zoomAtScreenPoint(
              zoom * 1.18,
              canvasSize.width / 2,
              canvasSize.height / 2
            )
          }
          className="rounded p-1 hover:bg-slate-800"
          title={language === 'en-US' ? 'Zoom In 2D' : '放大 2D 畫布'}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5 h-3.5 w-px bg-slate-700" />
        <button
          type="button"
          onClick={() => setShowTraceHelpers((v) => !v)}
          className={`rounded p-1 transition ${
            showTraceHelpers
              ? 'bg-sky-500/25 text-sky-300'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
          title={
            language === 'en-US'
              ? 'Toggle CAD Tracing Helpers (Ruler / Ortho / Guides / Measure)'
              : '開啟／收合 描圖專業輔助工具（尺規・正交・參考線・量測尺）'
          }
        >
          <Ruler className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 描圖專業輔助工具列（載入底圖時自動顯示，或點擊右下角尺規鈕手動開啟） */}
      {showTraceHelpers && (
        <div className="absolute left-1/2 top-6 z-20 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200 shadow-xl backdrop-blur">
          <button
            type="button"
            onClick={() => setShowRulerCrosshair((v) => !v)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              showRulerCrosshair
                ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Toggle Rulers & Full Crosshair'
                : '顯示／隱藏 畫布尺規與全螢幕十字準心'
            }
          >
            <Crosshair className="h-3 w-3" />
            <span>{language === 'en-US' ? 'Ruler' : '尺規準心'}</span>
          </button>

          <button
            type="button"
            onClick={() => setOrthoMode((v) => !v)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
              orthoMode
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Ortho 90° Lock (F8)'
                : '正交 90° 鎖定（快捷鍵 F8，拉牆保持筆直）'
            }
          >
            <span>∟</span>
            <span>{language === 'en-US' ? 'Ortho F8' : '正交 F8'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMeasureActive(false);
              setGuidePlaceAxis((a) => (a === 'h' ? null : 'h'));
            }}
            className={`rounded-md px-2 py-1 transition ${
              guidePlaceAxis === 'h'
                ? 'bg-amber-500/30 text-amber-200 border border-amber-400/50'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Place Horizontal Guide Line'
                : '點擊畫布放置水平參考虛線'
            }
          >
            {language === 'en-US' ? '+ H-Guide' : '+ 水平線'}
          </button>

          <button
            type="button"
            onClick={() => {
              setMeasureActive(false);
              setGuidePlaceAxis((a) => (a === 'v' ? null : 'v'));
            }}
            className={`rounded-md px-2 py-1 transition ${
              guidePlaceAxis === 'v'
                ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/50'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Place Vertical Guide Line'
                : '點擊畫布放置垂直參考虛線'
            }
          >
            {language === 'en-US' ? '+ V-Guide' : '+ 垂直線'}
          </button>

          {guideLines.length > 0 && (
            <button
              type="button"
              onClick={() => setGuideLines([])}
              className="rounded-md px-1.5 py-1 text-rose-300 hover:bg-rose-500/20"
              title={
                language === 'en-US' ? 'Clear All Guides' : '清除所有參考線'
              }
            >
              {language === 'en-US' ? `Clear (${guideLines.length})` : `清線 (${guideLines.length})`}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setGuidePlaceAxis(null);
              setMeasurePts([]);
              setMeasureActive((v) => !v);
            }}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              measureActive
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Measure Distance & Angle (Esc to exit)'
                : '即時量測尺（點擊兩點量測長度與角度，Esc 退出）'
            }
          >
            <Ruler className="h-3 w-3" />
            <span>{language === 'en-US' ? 'Measure' : '量測尺'}</span>
          </button>
        </div>
      )}

      {/* 2D 描圖紙底圖控制條（僅在已載入墨線底圖時顯示；可直接設定描圖牆厚與牆高） */}
      {traceUnderlay && (
        <div className="absolute bottom-12 right-3 z-20 flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-500/40 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200 shadow-lg backdrop-blur">
          {onChangeWallSettings && (
            <div className="flex items-center gap-1 border-r border-slate-700/80 pr-1.5">
              <span className="text-slate-400">
                {language === 'en-US' ? 'W:' : '厚'}
              </span>
              <input
                type="number"
                min={5}
                max={60}
                step={1}
                value={Math.round(wallSettings.thicknessCm)}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(60, Number(e.target.value) || 15));
                  onChangeWallSettings({ thicknessCm: val });
                }}
                className="w-10 rounded border border-slate-600 bg-slate-800 px-1 py-0.5 text-center font-mono text-[10px] text-sky-200"
                title={language === 'en-US' ? 'Default wall thickness (cm) for tracing' : '描圖預設牆厚 (cm)'}
              />
              <span className="text-slate-400">
                {language === 'en-US' ? 'H:' : '高'}
              </span>
              <input
                type="number"
                min={50}
                max={600}
                step={10}
                value={Math.round(wallSettings.heightCm)}
                onChange={(e) => {
                  const val = Math.max(50, Math.min(600, Number(e.target.value) || 280));
                  onChangeWallSettings({ heightCm: val });
                }}
                className="w-12 rounded border border-slate-600 bg-slate-800 px-1 py-0.5 text-center font-mono text-[10px] text-sky-200"
                title={language === 'en-US' ? 'Default wall height (cm) for tracing' : '描圖預設牆高 (cm)'}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({ visible: !traceUnderlay.visible })
            }
            className={`rounded px-1.5 py-0.5 font-medium transition ${
              traceUnderlay.visible
                ? 'bg-sky-500/25 text-sky-300'
                : 'bg-slate-800 text-slate-400'
            }`}
            title={language === 'en-US' ? 'Toggle tracing underlay' : '顯示／隱藏描圖底圖'}
          >
            {language === 'en-US'
              ? traceUnderlay.visible
                ? 'Underlay On'
                : 'Underlay Off'
              : traceUnderlay.visible
                ? '底圖開'
                : '底圖關'}
          </button>
          <button
            type="button"
            onClick={() => {
              const nextOp =
                traceUnderlay.opacity < 0.35
                  ? 0.45
                  : traceUnderlay.opacity < 0.6
                    ? 0.72
                    : 0.22;
              onUpdateTraceUnderlay?.({ opacity: nextOp, visible: true });
            }}
            className="rounded px-1.5 py-0.5 font-mono text-slate-300 hover:bg-slate-800"
            title={language === 'en-US' ? 'Cycle opacity' : '切換底圖透明度'}
          >
            {Math.round(traceUnderlay.opacity * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setShowUnderlayTune((v) => !v)}
            className={`rounded px-1.5 py-0.5 font-medium transition ${
              showUnderlayTune
                ? 'bg-amber-500/25 text-amber-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={
              language === 'en-US'
                ? 'Fine-tune underlay position & rotation'
                : '微調底圖位移與旋轉角度'
            }
          >
            {language === 'en-US' ? 'Align' : '微調'}
          </button>
          <button
            type="button"
            onClick={() => onClearTraceUnderlay?.()}
            className="rounded px-1 py-0.5 text-rose-300 hover:bg-rose-500/20"
            title={language === 'en-US' ? 'Remove tracing underlay' : '移除描圖底圖'}
          >
            ×
          </button>
        </div>
      )}

      {/* 描圖底圖微調小面板（位移 X/Y 與旋轉角度） */}
      {traceUnderlay && showUnderlayTune && (
        <div className="absolute bottom-20 right-3 z-20 flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-slate-900/95 px-2.5 py-1.5 text-[10px] text-slate-200 shadow-xl backdrop-blur">
          <span className="text-slate-400">X</span>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                offsetX: Number(((traceUnderlay.offsetX || 0) - 0.1).toFixed(2)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            -
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                offsetX: Number(((traceUnderlay.offsetX || 0) + 0.1).toFixed(2)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            +
          </button>
          <span className="ml-1 text-slate-400">Y</span>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                offsetY: Number(((traceUnderlay.offsetY || 0) - 0.1).toFixed(2)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            -
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                offsetY: Number(((traceUnderlay.offsetY || 0) + 0.1).toFixed(2)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            +
          </button>
          <span className="ml-1 text-slate-400">
            {language === 'en-US' ? 'Rot' : '旋'}
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                rotationDeg: Number(((traceUnderlay.rotationDeg || 0) - 0.5).toFixed(1)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            -0.5°
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({
                rotationDeg: Number(((traceUnderlay.rotationDeg || 0) + 0.5).toFixed(1)),
              })
            }
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-slate-700"
          >
            +0.5°
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTraceUnderlay?.({ offsetX: 0, offsetY: 0, rotationDeg: 0 })
            }
            className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-amber-300 hover:bg-slate-700"
          >
            {language === 'en-US' ? 'Reset' : '歸零'}
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-156px)] truncate rounded-md bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
        {pendingOpeningPreset
          ? language === 'en-US'
            ? 'Click on any wall to snap and place door/window'
            : '點擊牆體即可自動吸附放置門窗（支援 iPad 觸控）'
          : isDirectWall
            ? language === 'en-US'
              ? 'Scroll/Pinch to zoom · Right-click/Hold for menu · Draw walls then place openings'
              : '滾輪/雙指縮放 · 右鍵/長按開啟功能選單 · 繪製牆體後可放置門窗與樓梯'
            : language === 'en-US'
              ? 'Scroll/Pinch to zoom · Right-click/Hold object for Edit/Duplicate/Undo'
              : '滾輪/雙指縮放 · 右鍵/長按物件可開啟刪除/複製/回復選單'}
      </div>
    </div>
  );
};
