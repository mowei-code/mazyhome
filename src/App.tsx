import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas2DEditor } from './components/Canvas2DEditor';
import { RightSidebar, type SidebarTab } from './components/RightSidebar';
import { SceneCanvas } from './components/SceneCanvas';
import type { TourConfig } from './components/TourController';
import type { PendingMaterialPaint } from './utils/toolCursors';
import { TopMenuBar, type AlignAction } from './components/TopMenuBar';
import { AboutModal } from './components/modals/AboutModal';
import { ARViewerPage } from './components/modals/ARViewerPage';
import { Export3DModal } from './components/modals/Export3DModal';
import { BlueprintExportModal } from './components/modals/BlueprintExportModal';
import { UserGuideModal } from './components/modals/UserGuideModal';
import { ScreenRecorderPill } from './components/ScreenRecorderPill';
import { FloorplanImportModal } from './components/modals/FloorplanImportModal';
import { AdminConsoleModal } from './components/modals/AdminConsoleModal';
import { LandingAuthPage } from './components/landing/LandingAuthPage';
import { DesktopLicenseGate } from './components/landing/DesktopLicenseGate';
import { IntroThreeSplash } from './components/landing/IntroThreeSplash';
import {
  isDesktopApp,
  isTrialLicense,
  loadDesktopActivation,
  saveDesktopActivation,
  sendLicenseActivatedEmail,
  sendLicenseStatusEmail,
  verifyDesktopLicenseKey,
  type LicenseRecord,
} from './utils/licenseStore';
import {
  consumeSupabaseOAuthCallback,
  fetchRemoteFeatureFlags,
  isAccountAccessExpired,
  loadCurrentSession,
  loadFeatureFlags,
  saveCurrentSession,
  saveFeatureFlags,
  type FeatureFlags,
  type UserAccount,
} from './utils/authStore';
import { ApiKeySettingsModal } from './components/modals/ApiKeySettingsModal';
import { RenderModal } from './components/modals/RenderModal';
import { WebARModal } from './components/modals/WebARModal';
import { CustomComponentModal } from './components/modals/CustomComponentModal';
import {
  getCustomComponentObjectUrl,
  loadCustomCategories,
  loadCustomComponents,
  type CustomComponentCategory,
  type CustomComponentItem,
} from './utils/customComponentsStore';
import {
  AnthropicProvider,
  GoogleProvider,
  OpenAIProvider,
  loadStoredAiConfig,
  loadStoredApiKeys,
  type AIResponse,
  type AiProviderConfig,
  type RefImageData,
} from './services/aiService';
import {
  I18N,
  LANG_STORAGE_KEY,
  LanguageContext,
  THEME_STORAGE_KEY,
  getSystemPrefersDark,
  loadStoredLanguage,
  loadStoredThemeMode,
  resolveTheme,
  translateFloorName,
  translateItemName,
  translateLabel,
  translateStatusMessage,
  type AppLanguage,
  type ThemeMode,
} from './utils/i18n';
import { DimensionUnitContext } from './utils/dimensionUnit';
import { computeOffsetContour } from './utils/wallGeometry';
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
  type DimensionUnit,
  type DrawTool,
  type FloorLevel,
  type FollowMeProfile,
  type FurnitureItem,
  type FurniturePreset,
  type ImportedModelItem,
  type LightConfig,
  type MaterialKind,
  type OpeningItem,
  type OpeningPreset,
  type Point2D,
  type Primitive3DKind,
  type ProjectSnapshot,
  type SceneLightItem,
  type SceneLightType,
  type Shape2DItem,
  type ShapeType,
  type VerticalItem,
  type ViewMode,
  type WallMaterialPreset,
  type WallSettings,
} from './types/scene';
import {
  exportShapesToDxf,
  exportShapesToSvg,
  import3DModelWithTopView,
  parseDxfToShapes,
  parseSvgToShapes,
} from './utils/cadIo';
import { getPolygonBounds, translatePolygonToCenter } from './utils/geometry2d';
import { applySolidBoolean, type SolidBooleanOp } from './utils/solidBoolean';
import versionInfo from './version.json';
import type { WallSnapResult } from './utils/openingPlacement';
import {
  exportSceneToGLB,
  exportSceneToOBJ,
  exportSceneToUSDZ,
  type Export3DFormat,
  type Export3DOptions,
} from './utils/exporters';
import { isArViewerMode } from './utils/arShare';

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

  // 動作級歷史紀錄堆疊（涵蓋造型/牆體、門窗、樓梯電梯、家具與匯入模型，支援完整 Undo / Redo）
  type SceneHistoryEntry = {
    shapes: Shape2DItem[];
    openings: OpeningItem[];
    circulations: VerticalItem[];
    furnitures: FurnitureItem[];
    importedModels: ImportedModelItem[];
  };
  const [historyState, setHistoryState] = useState<{
    entries: SceneHistoryEntry[];
    index: number;
  }>({
    entries: [
      {
        shapes: [],
        openings: [],
        circulations: [],
        furnitures: [],
        importedModels: [],
      },
    ],
    index: 0,
  });
  const safeHistoryIndex = Math.max(
    0,
    Math.min(historyState.index, historyState.entries.length - 1)
  );
  const currentEntry = historyState.entries[safeHistoryIndex] ?? historyState.entries[0];
  const shapes = currentEntry.shapes;
  const openings = currentEntry.openings;
  const circulations = currentEntry.circulations;
  const furnitures = currentEntry.furnitures;
  const importedModels = currentEntry.importedModels;

  const commitEntryUpdater = useCallback(
    (updater: (curr: SceneHistoryEntry) => SceneHistoryEntry) => {
      setHistoryState((prev) => {
        const safeIdx = Math.max(0, Math.min(prev.index, prev.entries.length - 1));
        const curr = prev.entries[safeIdx] ?? prev.entries[0];
        const next = updater(curr);
        const sliced = prev.entries.slice(0, safeIdx + 1);
        const nextEntries = [...sliced, next];
        if (nextEntries.length > 100) {
          const drop = nextEntries.length - 100;
          return {
            entries: nextEntries.slice(drop),
            index: nextEntries.length - 1 - drop,
          };
        }
        return {
          entries: nextEntries,
          index: nextEntries.length - 1,
        };
      });
    },
    []
  );

  const setOpenings = useCallback(
    (
      action: OpeningItem[] | ((prev: OpeningItem[]) => OpeningItem[])
    ) => {
      commitEntryUpdater((curr) => ({
        ...curr,
        openings:
          typeof action === 'function' ? action(curr.openings) : action,
      }));
    },
    [commitEntryUpdater]
  );

  const setCirculations = useCallback(
    (
      action: VerticalItem[] | ((prev: VerticalItem[]) => VerticalItem[])
    ) => {
      commitEntryUpdater((curr) => ({
        ...curr,
        circulations:
          typeof action === 'function' ? action(curr.circulations) : action,
      }));
    },
    [commitEntryUpdater]
  );

  const setFurnitures = useCallback(
    (
      action: FurnitureItem[] | ((prev: FurnitureItem[]) => FurnitureItem[])
    ) => {
      commitEntryUpdater((curr) => ({
        ...curr,
        furnitures:
          typeof action === 'function' ? action(curr.furnitures) : action,
      }));
    },
    [commitEntryUpdater]
  );

  const setImportedModels = useCallback(
    (
      action:
        | ImportedModelItem[]
        | ((prev: ImportedModelItem[]) => ImportedModelItem[])
    ) => {
      commitEntryUpdater((curr) => ({
        ...curr,
        importedModels:
          typeof action === 'function' ? action(curr.importedModels) : action,
      }));
    },
    [commitEntryUpdater]
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [selectedCirculationId, setSelectedCirculationId] = useState<
    string | null
  >(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(
    null
  );
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [sceneLights, setSceneLights] = useState<SceneLightItem[]>([]);
  const [selectedLightId, setSelectedLightId] = useState<string | null>(null);
  const [showLightHelpers, setShowLightHelpers] = useState(true);
  const [gizmoModeSignal, setGizmoModeSignal] = useState<{
    mode: 'none' | 'translate' | 'rotate' | 'scale';
    nonce: number;
  } | null>(null);
  const [tourConfig, setTourConfig] = useState<TourConfig>({
    active: false,
    perspective: 'third-person',
    motionMode: 'walk',
    resetNonce: 0,
  });

  const handleChangeTourConfig = useCallback(
    (patch: Partial<TourConfig>) => {
      setTourConfig((prev) => {
        const next = { ...prev, ...patch };
        if (next.active && viewMode === '2d') {
          setViewMode('split');
        }
        return next;
      });
    },
    [viewMode]
  );
  const [copiedShape, setCopiedShape] = useState<Shape2DItem | null>(null);
  const [copiedModel, setCopiedModel] = useState<ImportedModelItem | null>(null);
  const [viewCommand, setViewCommand] = useState<{
    type: 'origin' | 'fit';
    nonce: number;
  } | null>(null);
  const [pendingOpeningPreset, setPendingOpeningPreset] =
    useState<OpeningPreset | null>(null);
  const [pendingCirculationPreset, setPendingCirculationPreset] =
    useState<CirculationPreset | null>(null);
  const [pendingFurniturePreset, setPendingFurniturePreset] =
    useState<FurniturePreset | null>(null);
  const [pendingMaterialPaint, setPendingMaterialPaint] =
    useState<PendingMaterialPaint | null>(null);
  const [isCustomComponentOpen, setIsCustomComponentOpen] = useState(false);
  const [customCategories, setCustomCategories] = useState<CustomComponentCategory[]>(() =>
    loadCustomCategories()
  );
  const [customComponents, setCustomComponents] = useState<CustomComponentItem[]>(() =>
    loadCustomComponents()
  );
  const [pendingCustomComponent, setPendingCustomComponent] =
    useState<CustomComponentItem | null>(null);

  const [activeTool, setActiveTool] = useState<DrawTool>('select');
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [snapStep, setSnapStep] = useState<number>(0.5);
  const [dimensionUnit, setDimensionUnit] = useState<DimensionUnit>('cm');

  // 左右分割比例（預設 50% / 50%）
  const [splitPercent, setSplitPercent] = useState(50);
  const isResizingRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement>(null);

  // 3D 檢視與匯出狀態
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showCompass, setShowCompass] = useState(false);
  const [northAngleDeg, setNorthAngleDeg] = useState(0);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    loadStoredThemeMode()
  );
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );
  const [language, setLanguage] = useState<AppLanguage>(() =>
    loadStoredLanguage()
  );
  const isEnRef = useRef(language === 'en-US');
  isEnRef.current = language === 'en-US';
  const resolvedTheme = resolveTheme(themeMode, systemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [themeMode, resolvedTheme]);

  useEffect(() => {
    localStorage.setItem(LANG_STORAGE_KEY, language);
    document.title = I18N[language].docTitle;
    document.documentElement.lang = language === 'en-US' ? 'en' : 'zh-Hant';
  }, [language]);

  // 側邊面板起始關閉；一旦畫布由空變為有物件（繪製圖形/放置設備/匯入模型）時自動展開
  useEffect(() => {
    const hasObjects =
      shapes.length > 0 ||
      circulations.length > 0 ||
      furnitures.length > 0 ||
      importedModels.length > 0;
    if (hasObjects && !prevHasObjectsRef.current) {
      setIsPanelOpen(true);
    } else if (!hasObjects && prevHasObjectsRef.current) {
      setIsPanelOpen(false);
    }
    prevHasObjectsRef.current = hasObjects;
  }, [shapes.length, circulations.length, furnitures.length, importedModels.length]);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const prevHasObjectsRef = useRef(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('structure');
  const [isExporting, setIsExporting] = useState<'glb' | 'usdz' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState(false);
  const [isWebAROpen, setIsWebAROpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isBlueprintExportOpen, setIsBlueprintExportOpen] = useState(false);
  const [isFloorplanImportOpen, setIsFloorplanImportOpen] = useState(false);
  const [floorplanResetNonce, setFloorplanResetNonce] = useState(0);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const sess = loadCurrentSession();
    if (sess && isAccountAccessExpired(sess).blocked) {
      saveCurrentSession(null);
      return null;
    }
    return sess;
  });
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(() =>
    loadFeatureFlags()
  );
  const isDesktop = useMemo(() => isDesktopApp(), []);
  const [showDesktopIntro, setShowDesktopIntro] = useState<boolean>(
    () => isDesktopApp() && !isArViewerMode()
  );
  const [desktopLicense, setDesktopLicense] = useState<LicenseRecord | null>(() =>
    isDesktopApp() ? loadDesktopActivation() : null
  );
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (isArViewerMode()) return false;
    if (isDesktopApp()) {
      return !loadDesktopActivation();
    }
    const sess = loadCurrentSession();
    return !sess || isAccountAccessExpired(sess).blocked;
  });
  const [isAdminConsoleOpen, setIsAdminConsoleOpen] = useState<boolean>(false);
  // 安全機制：桌面安裝版（.exe）嚴格禁止進入管理員控制台與管理員私人工具，
  // 且 7 天試用金鑰（validDays <= 7）視為試用會員，受功能開關管制，不自動享有 Pro 全權限。
  const isAdmin = !isDesktop && currentUser?.role === 'admin';
  const isProMember = isDesktop
    ? Boolean(desktopLicense) && !isTrialLicense(desktopLicense)
    : currentUser?.tier === 'pro';
  const canUseArExport = isAdmin || isProMember || featureFlags.freeArExport;
  const canUseFloorplanTo3d = isAdmin || isProMember || featureFlags.freeFloorplanTo3d;
  const canUseBlueprintExport = isAdmin || isProMember || featureFlags.freeBlueprintExport;
  const canUseScreenRecorder = isAdmin;

  // 桌面版啟動與定時（每 10 分鐘）重新向雲端 Supabase 核驗金鑰狀態，
  // 確保管理員停用／刪除／到期後，已開啟的桌面版立即鎖回金鑰啟用畫面。
  useEffect(() => {
    if (!isDesktop || !desktopLicense) return;
    let cancelled = false;
    const revalidate = async () => {
      const res = await verifyDesktopLicenseKey(desktopLicense.key);
      if (cancelled) return;
      if (!res.ok || !res.record) {
        if (res.expired && desktopLicense.holderEmail) {
          void sendLicenseStatusEmail(desktopLicense, 'expired');
        }
        saveDesktopActivation(null);
        setDesktopLicense(null);
        saveCurrentSession(null);
        setCurrentUser(null);
        setShowLanding(true);
        setStatusMessage(
          res.error || '授權金鑰已失效或被停用，請重新輸入有效金鑰。'
        );
      } else {
        setDesktopLicense(res.record);
      }
    };
    void revalidate();
    const timer = window.setInterval(() => void revalidate(), 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isDesktop, desktopLicense?.key]);

  useEffect(() => {
    if (!currentUser) return;
    const access = isAccountAccessExpired(currentUser);
    if (access.blocked) {
      saveCurrentSession(null);
      setCurrentUser(null);
      setShowLanding(true);
      setStatusMessage(access.reason || '您的帳號試用期已到期或已停用。');
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    fetchRemoteFeatureFlags().then((remote) => {
      if (active && remote) setFeatureFlags(remote);
    });
    consumeSupabaseOAuthCallback().then((res) => {
      if (!active) return;
      if (res.user) {
        setCurrentUser(res.user);
        setShowLanding(false);
        setStatusMessage(
          isEnRef.current
            ? `Welcome, ${res.user.displayName}`
            : `歡迎回來，${res.user.displayName}`
        );
      } else if (res.error) {
        setStatusMessage(res.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const [traceUnderlay, setTraceUnderlay] = useState<{
    dataUrl: string;
    widthM: number;
    heightM: number;
    opacity: number;
    visible: boolean;
    offsetX?: number;
    offsetY?: number;
    rotationDeg?: number;
  } | null>(null);
  const [arViewerActive, setArViewerActive] = useState<{
    open: boolean;
    direct: boolean;
  }>(() => ({ open: isArViewerMode(), direct: false }));
  const [isApiSettingsOpen, setIsApiSettingsOpen] = useState(false);
  const [isRenderModalOpen, setIsRenderModalOpen] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isAiImageLoading, setIsAiImageLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AIResponse | null>(null);
  const [aiImageUrl, setAiImageUrl] = useState<string | null>(null);
  const [aiBlueprintUrl, setAiBlueprintUrl] = useState<string | null>(null);
  const [aiImageError, setAiImageError] = useState<string | null>(null);
  const [aiAnalysisError, setAiAnalysisError] = useState<string | null>(null);
  const [aiProviderConfig, setAiProviderConfig] = useState<AiProviderConfig>(() =>
    loadStoredAiConfig()
  );
  const [hasAiKey, setHasAiKey] = useState(() => {
    const k = loadStoredApiKeys();
    return Boolean(k.gemini || k.openai || k.anthropic);
  });

  const projectInputRef = useRef<HTMLInputElement>(null);
  const import2DInputRef = useRef<HTMLInputElement>(null);
  const import3DInputRef = useRef<HTMLInputElement>(null);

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

  const canUndo = safeHistoryIndex > 0;
  const canRedo = safeHistoryIndex < historyState.entries.length - 1;

  const commitShapes = useCallback(
    (nextShapes: Shape2DItem[]) => {
      commitEntryUpdater((curr) => ({ ...curr, shapes: nextShapes }));
    },
    [commitEntryUpdater]
  );

  const replaceCurrentShapes = useCallback(
    (updater: (curr: Shape2DItem[]) => Shape2DItem[]) => {
      setHistoryState((prev) => {
        const safeIdx = Math.max(0, Math.min(prev.index, prev.entries.length - 1));
        const copy = [...prev.entries];
        const curr = copy[safeIdx] ?? copy[0];
        copy[safeIdx] = { ...curr, shapes: updater(curr.shapes) };
        return { ...prev, entries: copy };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    moveStartSnapshotRef.current = null;
    setHistoryState((prev) => {
      if (prev.index <= 0) return prev;
      return { ...prev, index: prev.index - 1 };
    });
    setStatusMessage(isEnRef.current ? 'Undid last action' : '已復原上一個動作');
  }, []);

  const handleRedo = useCallback(() => {
    moveStartSnapshotRef.current = null;
    setHistoryState((prev) => {
      if (prev.index >= prev.entries.length - 1) return prev;
      return { ...prev, index: prev.index + 1 };
    });
    setStatusMessage(isEnRef.current ? 'Redid last action' : '已重做上一個動作');
  }, []);

  const handleSwitchMode = (mode: AppMode) => {
    setAppMode(mode);
    setPendingOpeningPreset(null);
    setPendingCirculationPreset(null);
    setPendingFurniturePreset(null);
    setActiveTool('select');
    if (mode === 'architecture') {
      setSidebarTab('structure');
      setIsPanelOpen(true);
      setStatusMessage(
        isEnRef.current
          ? 'Switched to Architecture Mode: select wall tool to draw'
          : '已切換至「建築格局模式」：工具列點選牆體工具即可繪製'
      );
    } else {
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setSelectedFurnitureId(null);
      setSidebarTab('structure');
      setStatusMessage(
        isEnRef.current ? 'Switched to Shape Mode' : '已切換至「一般造型模式」'
      );
    }
  };

  /** 切換 2D / 3D 畫布視圖模式並自動聯動對應浮動面板 */
  const handleSwitchViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    if (mode === '3d') {
      setIsPanelOpen(true);
      setStatusMessage(
        isEnRef.current ? 'Switched to 3D Only View' : '已切換至「僅顯示 3D」立體檢視模式'
      );
    } else if (mode === '2d') {
      setStatusMessage(
        isEnRef.current ? 'Switched to 2D Only View' : '已切換至「僅顯示 2D」平面繪圖模式'
      );
    } else {
      setStatusMessage(
        isEnRef.current ? 'Switched to 2D / 3D Split View' : '已切換至「2D / 3D 雙分割」模式'
      );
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

      const primitiveMap: Record<string, Primitive3DKind> = {
        'primitive-box': 'box',
        'primitive-sphere': 'sphere',
        'primitive-cylinder': 'cylinder',
        'primitive-cone': 'cone',
      };
      const primitive3D = primitiveMap[type];

      let defaultDepth = 0;
      if (primitive3D && points.length >= 2) {
        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        const w = Math.max(...xs) - Math.min(...xs);
        const h = Math.max(...ys) - Math.min(...ys);
        defaultDepth = Number(Math.max(0.5, Math.min(3.0, (w + h) / 2)).toFixed(2));
      }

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
        : isWall && !primitive3D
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
              depth: defaultDepth,
              color: SHAPE_PALETTE[shapes.length % SHAPE_PALETTE.length],
              materialKind: 'standard',
              roughness: 0.45,
              metalness: 0.1,
              floorId: activeFloorId,
              isWall: false,
              isOpenPath: primitive3D ? false : isOpenPath,
              ...(primitive3D ? { primitive3D } : {}),
            };

      commitShapes([...shapes, newItem]);
      setSelectedId(newItem.id);
      setSelectedIds([newItem.id]);
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setActiveTool('select');
      setStatusMessage(
        isEnRef.current
          ? isFloorZone
            ? `Created "${translateItemName(newItem.name, 'en-US')}"`
            : primitive3D
              ? `Created 3D primitive "${translateItemName(newItem.name, 'en-US')}"`
              : isWall
                ? `Created "${translateItemName(newItem.name, 'en-US')}" with 3D wall`
                : `Created "${translateItemName(newItem.name, 'en-US')}" (flat 2D)`
          : isFloorZone
            ? `已建立「${newItem.name}」`
            : primitive3D
              ? `已建立 3D 基本幾何「${newItem.name}」`
              : isWall
                ? `已建立「${newItem.name}」並即時生成 3D 實體牆壁`
                : `已建立「${newItem.name}」平面圖形（可於右側面板或 3D 軸桿拉出厚度）`
      );
    },
    [shapes, wallSettings, floors, activeFloorId, commitShapes]
  );

  const handleMoveShape = useCallback(
    (id: string, deltaX: number, deltaY: number, commit: boolean) => {
      const moveSet = new Set(
        selectedIds.includes(id) && selectedIds.length > 1 ? selectedIds : [id]
      );
      const movedGroupIds = new Set(
        shapes
          .filter((s) => moveSet.has(s.id) && s.groupId)
          .map((s) => s.groupId!)
      );
      if (
        (movedGroupIds.size > 0 || selectedModelId) &&
        (deltaX !== 0 || deltaY !== 0)
      ) {
        setImportedModels((prev) =>
          prev.map((m) =>
            m.id === selectedModelId ||
            (m.groupId && movedGroupIds.has(m.groupId))
              ? {
                  ...m,
                  position: {
                    x: Number((m.position.x + deltaX).toFixed(3)),
                    y: Number((m.position.y + deltaY).toFixed(3)),
                  },
                }
              : m
          )
        );
      }
      if (!commit) {
        if (!moveStartSnapshotRef.current) {
          moveStartSnapshotRef.current = shapes;
        }
        replaceCurrentShapes((curr) =>
          curr.map((item) =>
            moveSet.has(item.id)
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
        moveStartSnapshotRef.current = null;
        setHistoryState((prev) => {
          const safeIdx = Math.max(0, Math.min(prev.index, prev.entries.length - 1));
          const currEntry = prev.entries[safeIdx] ?? prev.entries[0];
          const sliced = prev.entries.slice(0, safeIdx);
          const nextEntries = [
            ...sliced,
            { ...currEntry, shapes: snapshotBefore },
            currEntry,
          ];
          return {
            entries: nextEntries,
            index: nextEntries.length - 1,
          };
        });
      }
    },
    [shapes, selectedIds, selectedModelId, replaceCurrentShapes]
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
          setHistoryState((prev) => {
            const safeIdx = Math.max(0, Math.min(prev.index, prev.entries.length - 1));
            const currEntry = prev.entries[safeIdx] ?? prev.entries[0];
            const updatedShapes = currEntry.shapes.map((item) =>
              item.id === id ? { ...item, points: nextPoints } : item
            );
            const sliced = prev.entries.slice(0, safeIdx);
            const nextEntries = [
              ...sliced,
              { ...currEntry, shapes: snapshotBefore },
              { ...currEntry, shapes: updatedShapes },
            ];
            return {
              entries: nextEntries,
              index: nextEntries.length - 1,
            };
          });
        } else {
          commitShapes(
            shapes.map((item) =>
              item.id === id ? { ...item, points: nextPoints } : item
            )
          );
        }
      }
    },
    [shapes, replaceCurrentShapes, commitShapes]
  );

  /** 更新指定造型/牆體屬性（寫入歷史紀錄以支援動作級 Undo/Redo） */
  const handleUpdateShapeById = useCallback(
    (id: string, patch: Partial<Shape2DItem>) => {
      commitShapes(
        shapes.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    [shapes, commitShapes]
  );

  const handleUpdateShapesBatch = useCallback(
    (updates: Array<{ id: string; patch: Partial<Shape2DItem> }>) => {
      if (updates.length === 0) return;
      const updateMap = new Map(updates.map((u) => [u.id, u.patch]));
      commitShapes(
        shapes.map((item) => {
          const patch = updateMap.get(item.id);
          return patch ? { ...item, ...patch } : item;
        })
      );
    },
    [shapes, commitShapes]
  );

  /** 推拉工具：即時或提交更新圖形 3D 擠出高度 */
  const handlePushPullShape = useCallback(
    (id: string, depth: number, commit: boolean) => {
      const safeDepth = Math.max(0, Number(depth.toFixed(3)));
      const updater = (curr: Shape2DItem[]) =>
        curr.map((item) =>
          item.id === id ? { ...item, depth: safeDepth } : item
        );
      if (commit) {
        commitShapes(updater(shapes));
        setStatusMessage(
          isEnRef.current
            ? `Extruded height to ${Math.round(safeDepth * 100)} cm`
            : `已推拉延伸高度至 ${Math.round(safeDepth * 100)} cm`
        );
      } else {
        replaceCurrentShapes(updater);
      }
    },
    [shapes, commitShapes, replaceCurrentShapes]
  );

  /** 路徑跟隨工具：沿選取圖形邊線路徑掃掠截面建立 3D 表面 */
  const handleFollowMeShape = useCallback(
    (id: string, profile: FollowMeProfile) => {
      const target = shapes.find((s) => s.id === id);
      if (!target) return;
      commitShapes(
        shapes.map((item) =>
          item.id === id
            ? {
                ...item,
                isWall: false,
                primitive3D: undefined,
                followMeProfile: profile,
                depth: Number((profile.heightCm / 100).toFixed(3)),
              }
            : item
        )
      );
      setSelectedId(id);
      setSelectedIds([id]);
      setStatusMessage(
        isEnRef.current
          ? `Applied Follow Me sweep (${profile.widthCm}×${profile.heightCm} cm) to "${translateItemName(target.name, 'en-US')}"`
          : `已對「${target.name}」套用路徑跟隨掃掠（${profile.widthCm}×${profile.heightCm} cm）`
      );
    },
    [shapes, commitShapes]
  );

  /** 偏移工具：依指定距離複製外擴或內凹輪廓邊線 */
  const handleOffsetShape = useCallback(
    (id: string, offsetMeters: number) => {
      const target = shapes.find((s) => s.id === id);
      if (!target || Math.abs(offsetMeters) < 0.01) return;
      const offsetPts = computeOffsetContour(
        target.points,
        offsetMeters,
        Boolean(target.isOpenPath)
      );
      if (offsetPts.length < (target.isOpenPath ? 2 : 3)) return;
      const newItem: Shape2DItem = {
        ...target,
        id: `${target.type}-offset-${Date.now()}`,
        name: `${target.name} (偏移)`,
        points: offsetPts,
        groupId: undefined,
        isWall: false,
        primitive3D: undefined,
        followMeProfile: undefined,
      };
      commitShapes([...shapes, newItem]);
      setSelectedId(newItem.id);
      setSelectedIds([newItem.id]);
      setStatusMessage(
        isEnRef.current
          ? `Created offset contour (${offsetMeters > 0 ? '+' : ''}${Math.round(offsetMeters * 100)} cm)`
          : `已建立偏移輪廓（${offsetMeters > 0 ? '+' : ''}${Math.round(offsetMeters * 100)} cm）`
      );
    },
    [shapes, commitShapes]
  );

  /** 翻轉 / 鏡像複製工具 */
  const handleFlipShape = useCallback(
    (axis: 'horizontal' | 'vertical', mirrorCopy: boolean) => {
      const targetIds =
        selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
      if (targetIds.length === 0) return;
      const targets = shapes.filter((s) => targetIds.includes(s.id));
      if (targets.length === 0) return;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const s of targets) {
        for (const p of s.points) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      // If mirrorCopy, mirror across the far edge with a small 20cm gap so it doesn't overlap completely
      const gap = 0.2;
      const pivotX = mirrorCopy ? maxX + gap / 2 : cx;
      const pivotY = mirrorCopy ? maxY + gap / 2 : cy;

      const flipPoints = (pts: Point2D[]) =>
        pts.map((p) => ({
          x: axis === 'horizontal' ? Number((2 * pivotX - p.x).toFixed(4)) : p.x,
          y: axis === 'vertical' ? Number((2 * pivotY - p.y).toFixed(4)) : p.y,
        }));

      if (mirrorCopy) {
        const copies: Shape2DItem[] = targets.map((s, idx) => ({
          ...s,
          id: `${s.type}-mirror-${Date.now()}-${idx}`,
          name: `${s.name} (鏡像)`,
          points: flipPoints(s.points),
          groupId: undefined,
        }));
        commitShapes([...shapes, ...copies]);
        setSelectedId(copies[0].id);
        setSelectedIds(copies.map((c) => c.id));
        setStatusMessage(
          isEnRef.current
            ? `Created ${axis} mirror copy`
            : `已建立${axis === 'horizontal' ? '水平' : '垂直'}鏡像複製物件`
        );
      } else {
        commitShapes(
          shapes.map((s) =>
            targetIds.includes(s.id) ? { ...s, points: flipPoints(s.points) } : s
          )
        );
        setStatusMessage(
          isEnRef.current
            ? `Flipped selected ${axis === 'horizontal' ? 'horizontally' : 'vertically'}`
            : `已將選取物件${axis === 'horizontal' ? '水平' : '垂直'}翻轉`
        );
      }
    },
    [selectedId, selectedIds, shapes, commitShapes]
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
      // 保留 pendingOpeningPreset，讓使用者可持續在牆上點選放置，直到右鍵或 Esc 取消
      setStatusMessage(
        isEnRef.current
          ? `Placed "${translateLabel(preset.label, 'en-US')}" (Click next wall or Right-click/Esc to stop)`
          : `已放置「${newOpening.name}」（可繼續點擊其他牆體放置，按右鍵或 Esc 取消）`
      );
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
      setStatusMessage(
        isEnRef.current ? 'Removed opening and restored wall' : '已移除門窗並還原牆面'
      );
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
    setStatusMessage(
      isEnRef.current
        ? `Added "${translateFloorName(newFloor.name, 'en-US')}" and switched to it`
        : `已新增「${newFloor.name}」並切換至此樓層`
    );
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
      isEnRef.current
        ? `Cloned "${translateFloorName(sourceFloor.name, 'en-US')}" up to "${translateFloorName(newFloor.name, 'en-US')}"`
        : `已複製「${sourceFloor.name}」並向上增建「${newFloor.name}」`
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
    setStatusMessage(
      isEnRef.current
        ? `Added basement "${translateFloorName(newBasement.name, 'en-US')}" and switched to it`
        : `已新增地下室「${newBasement.name}」並切換至此樓層`
    );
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
      setStatusMessage(
        isEnRef.current
          ? `Deleted floor "${translateFloorName(target.name, 'en-US')}"`
          : `已刪除樓層「${target.name}」`
      );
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
      setActiveTool('select');
      setStatusMessage(
        isEnRef.current ? 'Created slab cutout on active floor' : '已於目前樓層樓板建立開孔'
      );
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
      setStatusMessage(
        isEnRef.current ? 'Active floor already has a slab' : '目前樓層已存在樓板'
      );
      return;
    }
    const slab = buildSlabForFloor(activeFloorId, shapes);
    commitShapes([...shapes, slab]);
    setStatusMessage(
      isEnRef.current ? `Generated slab "${translateItemName(slab.name, 'en-US')}"` : `已生成「${slab.name}」`
    );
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
      // 保留 pendingCirculationPreset，讓使用者可持續放置，直到右鍵或 Esc 取消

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
        isEnRef.current
          ? `Placed "${translateLabel(preset.label, 'en-US')}" and auto-cut upper slab`
          : `已放置「${newItem.name}」並自動在上層樓板建立樓梯/電梯井開口`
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
      setStatusMessage(
        isEnRef.current
          ? 'Removed stair/elevator and restored upper slab'
          : '已移除樓梯/電梯並自動補平上層樓板'
      );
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
      // 保留 pendingFurniturePreset，讓使用者可持續擺放，直到右鍵或 Esc 取消
      setStatusMessage(
        isEnRef.current
          ? `Placed "${translateLabel(preset.label, 'en-US')}" (Click to place more, Right-click/Esc to stop)`
          : `已擺放「${newFur.name}」（可繼續點擊擺放，按右鍵或 Esc 取消）`
      );
    },
    [activeFloorId, furnitures]
  );

  const handlePlaceCustomComponent = useCallback(
    async (item: CustomComponentItem, position: Point2D, rotationDeg: number) => {
      const objectUrl = await getCustomComponentObjectUrl(item.id);
      if (!objectUrl) {
        setStatusMessage(
          isEnRef.current
            ? `Model data for "${item.name}" is unavailable; please re-import it.`
            : `找不到「${item.name}」的模型檔資料，請重新匯入。`
        );
        return;
      }
      const targetW = Math.max(0.05, item.widthCm / 100);
      const targetD = Math.max(0.05, item.depthCm / 100);
      const targetH = Math.max(0.05, item.heightCm / 100);
      const baseScale = item.baseScale || 1;
      const sx = Number(((targetW / Math.max(0.05, item.rawWidthM)) * baseScale).toFixed(4));
      const sy = Number(((targetH / Math.max(0.05, item.rawHeightM)) * baseScale).toFixed(4));
      const sz = Number(((targetD / Math.max(0.05, item.rawDepthM)) * baseScale).toFixed(4));
      const avgScale = Number(((sx + sy + sz) / 3).toFixed(4));

      const placed: ImportedModelItem = {
        id: `model-${Date.now()}`,
        name: item.name,
        format: item.format,
        objectUrl,
        floorId: activeFloorId,
        position,
        rotationDeg,
        scale: avgScale,
        baseScale,
        scaleX: sx,
        scaleY: sy,
        scaleZ: sz,
        widthM: item.rawWidthM,
        depthM: item.rawDepthM,
        heightM: item.rawHeightM,
        topViewDataUrl: item.topViewDataUrl,
        availableAnimations: [],
        activeAnimation: null,
        isPlaying: false,
        loopMode: 'repeat',
        playbackSpeed: 1,
        currentTime: 0,
        duration: 0,
        parts: item.parts,
        partOverrides: {},
      };
      setImportedModels((prev) => [...prev, placed]);
      setSelectedId(null);
      setSelectedOpeningId(null);
      setSelectedCirculationId(null);
      setSelectedFurnitureId(null);
      setSelectedModelId(placed.id);
      setSelectedPartId(null);
      setStatusMessage(
        isEnRef.current
          ? `Placed custom component "${item.name}" (Click to place more, Right-click/Esc to stop)`
          : `已擺放自製元件「${item.name}」（可繼續點擊擺放，按右鍵或 Esc 取消）`
      );
    },
    [activeFloorId, setImportedModels]
  );

  const handlePaintShape = useCallback(
    (shapeId: string) => {
      if (!pendingMaterialPaint) return;
      const paint = pendingMaterialPaint;
      const applyPatch = (s: Shape2DItem): Partial<Shape2DItem> => {
        if (paint.materialId) {
          return {
            materialId: paint.materialId,
            color: paint.color ?? s.color,
            roughness: paint.roughness ?? s.roughness,
            metalness: paint.metalness ?? s.metalness,
            bumpScale: paint.bumpScale ?? s.bumpScale,
            materialKind: paint.materialKind ?? s.materialKind,
          };
        }
        return { color: paint.color ?? s.color };
      };

      // 若目前為多選／全選狀態，且點擊到的物件屬於已選取集合，則全部已選取物件一起同步變色／換材質
      const multiSet = new Set(selectedIds);
      const isBatchTarget = multiSet.size > 1 && multiSet.has(shapeId);
      const targetIds = isBatchTarget ? multiSet : new Set([shapeId]);

      replaceCurrentShapes((curr) =>
        curr.map((s) => (targetIds.has(s.id) ? { ...s, ...applyPatch(s) } : s))
      );

      setStatusMessage(
        isEnRef.current
          ? isBatchTarget
            ? `Applied "${paint.label}" to ${targetIds.size} selected objects`
            : `Applied "${paint.label}"`
          : isBatchTarget
            ? `已將「${paint.label}」統一套用至 ${targetIds.size} 個已選取物件`
            : `已將「${paint.label}」套用至物件（可繼續點選其他物件，右鍵/Esc 取消）`
      );
    },
    [pendingMaterialPaint, selectedIds, replaceCurrentShapes]
  );

  const handlePaintFloorSurface = useCallback(
    (floorId: string, kind: 'flooring' | 'ceiling') => {
      if (!pendingMaterialPaint) return;
      const paint = pendingMaterialPaint;
      const targetFloor = floors.find((f) => f.id === floorId);
      if (!targetFloor) return;

      if (kind === 'flooring') {
        handleUpdateFloor(floorId, {
          flooring: {
            ...targetFloor.flooring,
            enabled: true,
            ...(paint.materialId
              ? {
                  materialId: paint.materialId,
                  tintColor: paint.color ?? '#ffffff',
                  roughness: paint.roughness ?? targetFloor.flooring.roughness,
                }
              : {
                  materialId: 'solid',
                  tintColor: paint.color ?? targetFloor.flooring.tintColor,
                }),
          },
        });
      } else {
        handleUpdateFloor(floorId, {
          ceiling: {
            ...targetFloor.ceiling,
            enabled: true,
            ...(paint.materialId
              ? {
                  materialId: paint.materialId,
                  tintColor: paint.color ?? '#ffffff',
                  roughness: paint.roughness ?? targetFloor.ceiling.roughness,
                }
              : {
                  materialId: 'solid',
                  tintColor: paint.color ?? targetFloor.ceiling.tintColor,
                }),
          },
        });
      }

      const targetLabel =
        kind === 'flooring'
          ? isEnRef.current
            ? 'floor'
            : '自動生成地板'
          : isEnRef.current
            ? 'ceiling'
            : '天花板';
      setStatusMessage(
        isEnRef.current
          ? `Applied "${paint.label}" to ${targetFloor.name} ${targetLabel}`
          : `已將「${paint.label}」套用至 ${targetFloor.name} ${targetLabel}（右鍵/Esc 取消油漆刷）`
      );
    },
    [pendingMaterialPaint, floors, handleUpdateFloor]
  );

  const handlePaintOpening = useCallback(
    (openingId: string) => {
      if (!pendingMaterialPaint) return;
      const paint = pendingMaterialPaint;
      const target = openings.find((o) => o.id === openingId);
      if (!target) return;
      setOpenings((prev) =>
        prev.map((o) =>
          o.id === openingId
            ? {
                ...o,
                ...(paint.materialId
                  ? {
                      materialId: paint.materialId,
                      color: paint.color ?? o.color,
                      roughness: paint.roughness ?? o.roughness,
                      metalness: paint.metalness ?? o.metalness,
                    }
                  : { color: paint.color ?? o.color }),
              }
            : o
        )
      );
      setStatusMessage(
        isEnRef.current
          ? `Applied "${paint.label}" to "${target.name}"`
          : `已將「${paint.label}」套用至門窗「${target.name}」（右鍵/Esc 取消油漆刷）`
      );
    },
    [pendingMaterialPaint, openings, setOpenings]
  );

  const handlePaintFurniture = useCallback(
    (furnitureId: string) => {
      if (!pendingMaterialPaint) return;
      const paint = pendingMaterialPaint;
      const target = furnitures.find((f) => f.id === furnitureId);
      if (!target) return;
      setFurnitures((prev) =>
        prev.map((f) =>
          f.id === furnitureId
            ? {
                ...f,
                ...(paint.materialId
                  ? {
                      textureId: paint.materialId,
                      customColor: paint.color ?? f.customColor,
                      roughness: paint.roughness ?? f.roughness,
                      metalness: paint.metalness ?? f.metalness,
                    }
                  : { customColor: paint.color ?? f.customColor }),
              }
            : f
        )
      );
      setStatusMessage(
        isEnRef.current
          ? `Applied "${paint.label}" to "${target.name}"`
          : `已將「${paint.label}」套用至家具「${target.name}」（右鍵/Esc 取消油漆刷）`
      );
    },
    [pendingMaterialPaint, furnitures, setFurnitures]
  );

  const handlePaintModelPart = useCallback(
    (modelId: string, partId: string | null) => {
      if (!pendingMaterialPaint) return;
      const paint = pendingMaterialPaint;
      const model = importedModels.find((m) => m.id === modelId);
      if (!model) return;
      const targetPartIds = partId
        ? [partId]
        : (model.parts ?? []).map((p) => p.id);
      if (targetPartIds.length === 0) return;

      const prevAll = model.partOverrides ?? {};
      const nextOverrides = { ...prevAll };
      for (const pid of targetPartIds) {
        const prevPart = nextOverrides[pid] ?? {};
        nextOverrides[pid] = {
          ...prevPart,
          materialId: paint.materialId ?? '',
          ...(paint.color ? { color: paint.color } : {}),
          ...(paint.roughness !== undefined ? { roughness: paint.roughness } : {}),
          ...(paint.metalness !== undefined ? { metalness: paint.metalness } : {}),
          ...(paint.bumpScale !== undefined ? { bumpScale: paint.bumpScale } : {}),
        };
      }
      setImportedModels((prev) =>
        prev.map((m) =>
          m.id === modelId ? { ...m, partOverrides: nextOverrides } : m
        )
      );
      setStatusMessage(
        isEnRef.current
          ? `Applied "${paint.label}" to ${model.name}`
          : `已將「${paint.label}」套用至「${model.name}」`
      );
    },
    [pendingMaterialPaint, importedModels, setImportedModels]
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
      setStatusMessage(isEnRef.current ? 'Deleted furniture' : '已刪除家具');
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

    const delShapeIds = new Set(
      selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
    );
    const hasShapesToDelete = delShapeIds.size > 0;
    const hasModelToDelete = Boolean(selectedModelId);

    if (!hasShapesToDelete && !hasModelToDelete) return;

    if (hasModelToDelete) {
      setImportedModels((prev) => prev.filter((m) => m.id !== selectedModelId));
      setSelectedModelId(null);
    }

    if (hasShapesToDelete) {
      const next = shapes.filter((s) => !delShapeIds.has(s.id));
      commitShapes(next);
      setOpenings((prev) => prev.filter((o) => !delShapeIds.has(o.wallId)));
      setSelectedId(null);
      setSelectedIds([]);
    }

    setStatusMessage(
      isEnRef.current
        ? `Deleted ${delShapeIds.size + (hasModelToDelete ? 1 : 0)} selected item(s)`
        : `已刪除 ${delShapeIds.size + (hasModelToDelete ? 1 : 0)} 個選取項目`
    );
  }, [
    selectedId,
    selectedIds,
    selectedOpeningId,
    selectedCirculationId,
    selectedFurnitureId,
    selectedModelId,
    shapes,
    commitShapes,
    handleDeleteOpening,
    handleDeleteCirculation,
    handleDeleteFurniture,
  ]);

  /** 2D 標註與文字工具建立 */
  const handleCreateAnnotation = useCallback(
    (
      kind: 'text' | 'dimension' | 'leader' | 'compass',
      points: Point2D[],
      text?: string
    ) => {
      const labelMap = {
        text: text || '文字註解',
        dimension: '尺寸標註',
        leader: text || '引線說明',
        compass: '指北針',
      };
      const item: Shape2DItem = {
        id: `anno-${Date.now()}`,
        name: labelMap[kind],
        type: 'polygon',
        points,
        depth: 0.05,
        color: '#f8fafc',
        materialKind: 'standard',
        roughness: 0.5,
        metalness: 0,
        floorId: activeFloorId,
        isAnnotation: true,
        annotationKind: kind,
        text,
        fontSize: 14,
      };
      commitShapes([...shapes, item]);
      setSelectedId(item.id);
      setActiveTool('select');
      setStatusMessage(
        isEnRef.current ? `Added "${translateItemName(item.name, 'en-US')}"` : `已新增「${item.name}」`
      );
    },
    [activeFloorId, shapes, commitShapes]
  );

  /** 自動儲存草稿至 localStorage */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const snapshot: ProjectSnapshot = {
          version: versionInfo.version,
          savedAt: new Date().toISOString(),
          appMode,
          floors,
          activeFloorId,
          shapes,
          openings,
          circulations,
          furnitures,
          wallSettings,
          lightConfig,
        };
        localStorage.setItem('mazyhome_autosave_draft', JSON.stringify(snapshot));
      } catch {
        // 忽略容量限制
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    appMode,
    floors,
    activeFloorId,
    shapes,
    openings,
    circulations,
    furnitures,
    wallSettings,
    lightConfig,
  ]);

  const applyProjectSnapshot = useCallback((snap: ProjectSnapshot) => {
    if (snap.floors?.length) setFloors(snap.floors);
    if (snap.activeFloorId) setActiveFloorId(snap.activeFloorId);
    if (snap.appMode) setAppMode(snap.appMode);
    setHistoryState({
      entries: [
        {
          shapes: Array.isArray(snap.shapes) ? snap.shapes : [],
          openings: Array.isArray(snap.openings) ? snap.openings : [],
          circulations: Array.isArray(snap.circulations) ? snap.circulations : [],
          furnitures: Array.isArray(snap.furnitures) ? snap.furnitures : [],
          importedModels: [],
        },
      ],
      index: 0,
    });
    if (snap.wallSettings) setWallSettings(snap.wallSettings);
    if (snap.lightConfig) setLightConfig(snap.lightConfig);
    setSelectedId(null);
    setSelectedOpeningId(null);
    setSelectedCirculationId(null);
    setSelectedFurnitureId(null);
    setSelectedModelId(null);
  }, []);

  const handleRestoreDraft = useCallback(() => {
    try {
      const raw = localStorage.getItem('mazyhome_autosave_draft');
      if (!raw) {
        setStatusMessage(
          isEnRef.current ? 'No auto-saved draft available' : '目前無可用的自動草稿'
        );
        return;
      }
      const snap = JSON.parse(raw) as ProjectSnapshot;
      applyProjectSnapshot(snap);
      setStatusMessage(
        isEnRef.current ? 'Restored last auto-saved draft' : '已恢復上次自動草稿'
      );
    } catch {
      setStatusMessage(
        isEnRef.current ? 'Draft data is corrupted' : '草稿資料已損壞，無法恢復'
      );
    }
  }, [applyProjectSnapshot]);

  const handleSaveProject = useCallback(() => {
    const snapshot: ProjectSnapshot = {
      version: versionInfo.version,
      savedAt: new Date().toISOString(),
      appMode,
      floors,
      activeFloorId,
      shapes,
      openings,
      circulations,
      furnitures,
      wallSettings,
      lightConfig,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mazyhome-project-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(
      isEnRef.current ? 'Saved project file (.json)' : '已儲存專案檔案 (.json)'
    );
  }, [
    appMode,
    floors,
    activeFloorId,
    shapes,
    openings,
    circulations,
    furnitures,
    wallSettings,
    lightConfig,
  ]);

  const handleNewProject = useCallback(() => {
    setFloors(DEFAULT_FLOORS);
    setActiveFloorId(DEFAULT_FLOORS[0].id);
    setHistoryState({
      entries: [
        {
          shapes: [],
          openings: [],
          circulations: [],
          furnitures: [],
          importedModels: [],
        },
      ],
      index: 0,
    });
    setSelectedId(null);
    setSelectedOpeningId(null);
    setSelectedCirculationId(null);
    setSelectedFurnitureId(null);
    setSelectedModelId(null);
    setTraceUnderlay(null);
    setFloorplanResetNonce((n) => n + 1);
    setStatusMessage(isEnRef.current ? 'Created new project' : '已建立全新專案');
  }, []);

  /** 編輯選單進階功能：群組、置前/置後、對齊、隱藏/顯示（支援繪製圖形與所有匯入 3D 模型 .glb/.gltf/.fbx/.usdz 共同編組） */
  const handleGroupSelected = useCallback(() => {
    const shapeIdSet = new Set(
      selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
    );
    const hasModelInSel = Boolean(selectedModelId);
    const totalCount = shapeIdSet.size + (hasModelInSel ? 1 : 0);
    if (totalCount < 2) {
      setStatusMessage(
        isEnRef.current
          ? 'Hold Shift and select 2+ objects (or shape + imported 3D model) to group'
          : '請先按住 Shift 點擊選取 2 個以上物件（含匯入 GLB/GLTF/FBX/USDZ 模型）再建立群組'
      );
      return;
    }
    const gid = `grp-${Date.now()}`;
    commitEntryUpdater((curr) => ({
      ...curr,
      shapes: curr.shapes.map((s) =>
        shapeIdSet.has(s.id) ? { ...s, groupId: gid } : s
      ),
      importedModels: selectedModelId
        ? curr.importedModels.map((m) =>
            m.id === selectedModelId ? { ...m, groupId: gid } : m
          )
        : curr.importedModels,
    }));
    setStatusMessage(
      isEnRef.current
        ? `Grouped ${totalCount} objects`
        : `已將 ${totalCount} 個物件建立群組`
    );
  }, [selectedIds, selectedId, selectedModelId, commitEntryUpdater]);

  const handleUngroupSelected = useCallback(() => {
    const gids = new Set(
      shapes
        .filter((s) => selectedIds.includes(s.id) && s.groupId)
        .map((s) => s.groupId!)
    );
    if (gids.size === 0 && selectedShape?.groupId) {
      gids.add(selectedShape.groupId);
    }
    if (selectedModelId) {
      const m = importedModels.find((item) => item.id === selectedModelId);
      if (m?.groupId) gids.add(m.groupId);
    }
    if (gids.size === 0) return;
    commitEntryUpdater((curr) => ({
      ...curr,
      shapes: curr.shapes.map((s) =>
        s.groupId && gids.has(s.groupId) ? { ...s, groupId: undefined } : s
      ),
      importedModels: curr.importedModels.map((m) =>
        m.groupId && gids.has(m.groupId) ? { ...m, groupId: undefined } : m
      ),
    }));
    setStatusMessage(isEnRef.current ? 'Ungrouped objects' : '已解散群組');
  }, [selectedIds, selectedShape, selectedModelId, importedModels, shapes, commitEntryUpdater]);

  const handleSolidBoolean = useCallback(
    (op: SolidBooleanOp) => {
      const targetIds =
        selectedIds.length >= 2
          ? selectedIds
          : selectedId
            ? [selectedId]
            : [];
      const res = applySolidBoolean(op, shapes, targetIds, isEnRef.current);
      if (res.error) {
        setStatusMessage(res.error);
        return;
      }
      commitShapes(res.nextShapes);
      setSelectedIds(res.resultIds);
      setSelectedId(res.resultIds[res.resultIds.length - 1] ?? null);
      const labelMap: Record<SolidBooleanOp, string> = isEnRef.current
        ? {
            union: 'Solid Union complete',
            subtract: 'Solid Subtract complete',
            trim: 'Solid Trim complete',
            intersect: 'Solid Intersect complete',
          }
        : {
            union: '已完成實體聯集 (Union)',
            subtract: '已完成實體差集切割 (Subtract)',
            trim: '已完成實體修剪 (Trim)',
            intersect: '已完成實體交集 (Intersect)',
          };
      setStatusMessage(labelMap[op]);
    },
    [selectedIds, selectedId, shapes, commitShapes]
  );

  const handleMoveLayer = useCallback(
    (dir: 'front' | 'back') => {
      if (selectedModelId) {
        setImportedModels((prev) => {
          const target = prev.find((m) => m.id === selectedModelId);
          if (!target) return prev;
          const others = prev.filter((m) => m.id !== selectedModelId);
          return dir === 'front' ? [...others, target] : [target, ...others];
        });
        setStatusMessage(
          isEnRef.current
            ? dir === 'front'
              ? 'Brought 3D model to front'
              : 'Sent 3D model to back'
            : dir === 'front'
              ? '已將匯入模型置於最上層'
              : '已將匯入模型置於最底層'
        );
        return;
      }

      if (selectedFurnitureId) {
        setFurnitures((prev) => {
          const target = prev.find((f) => f.id === selectedFurnitureId);
          if (!target) return prev;
          const others = prev.filter((f) => f.id !== selectedFurnitureId);
          return dir === 'front' ? [...others, target] : [target, ...others];
        });
        setStatusMessage(
          isEnRef.current
            ? dir === 'front'
              ? 'Brought furniture to front'
              : 'Sent furniture to back'
            : dir === 'front'
              ? '已將家具置於最上層'
              : '已將家具置於最底層'
        );
        return;
      }

      const activeIds = new Set(
        selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      );
      if (activeIds.size === 0) return;

      // 若選取項目屬於群組，自動展開整個群組一起置前/置後
      const activeGroupIds = new Set(
        shapes
          .filter((s) => activeIds.has(s.id) && s.groupId)
          .map((s) => s.groupId!)
      );
      if (activeGroupIds.size > 0) {
        shapes.forEach((s) => {
          if (s.groupId && activeGroupIds.has(s.groupId)) {
            activeIds.add(s.id);
          }
        });
      }

      // 保持樓板（isSlab）永遠位於最底層，避免物件置後時被樓板遮擋
      const slabs = shapes.filter((s) => s.isSlab);
      const nonSlabs = shapes.filter((s) => !s.isSlab);
      const targets = nonSlabs.filter((s) => activeIds.has(s.id));
      if (targets.length === 0) return;
      const others = nonSlabs.filter((s) => !activeIds.has(s.id));

      commitShapes(
        dir === 'front'
          ? [...slabs, ...others, ...targets]
          : [...slabs, ...targets, ...others]
      );
      const label = activeGroupIds.size > 0 ? '群組物件' : '物件';
      setStatusMessage(
        isEnRef.current
          ? dir === 'front'
            ? `Brought ${targets.length} item(s) to front`
            : `Sent ${targets.length} item(s) to back`
          : dir === 'front'
            ? `已將${label}置於最上層（共 ${targets.length} 個）`
            : `已將${label}置於最底層（共 ${targets.length} 個）`
      );
    },
    [selectedId, selectedIds, selectedFurnitureId, shapes, commitShapes]
  );

  const handleAlignShapes = useCallback(
    (action: AlignAction) => {
      const targetShapes =
        selectedIds.length >= 2
          ? shapes.filter((s) => selectedIds.includes(s.id) && !s.hidden)
          : shapes.filter(
              (s) =>
                (s.floorId ?? floors[0]?.id) === activeFloorId &&
                !s.isSlab &&
                !s.hidden
            );
      if (targetShapes.length < 2) return;

      const allBounds = targetShapes.map((s) => ({
        s,
        b: getPolygonBounds(s.points),
      }));
      const minX = Math.min(...allBounds.map((i) => i.b.minX));
      const maxX = Math.max(...allBounds.map((i) => i.b.maxX));
      const minY = Math.min(...allBounds.map((i) => i.b.minY));
      const maxY = Math.max(...allBounds.map((i) => i.b.maxY));
      const avgCx = (minX + maxX) / 2;
      const avgCy = (minY + maxY) / 2;

      const sortedH = [...allBounds].sort((a, b) => a.b.cx - b.b.cx);
      const sortedV = [...allBounds].sort((a, b) => a.b.cy - b.b.cy);

      const updatedMap = new Map<string, Point2D[]>();
      allBounds.forEach(({ s, b }) => {
        let nx = b.cx;
        let ny = b.cy;
        if (action === 'left') nx = minX + b.width / 2;
        else if (action === 'right') nx = maxX - b.width / 2;
        else if (action === 'centerH') nx = avgCx;
        else if (action === 'top') ny = minY + b.height / 2;
        else if (action === 'bottom') ny = maxY - b.height / 2;
        else if (action === 'centerV') ny = avgCy;
        else if (action === 'distributeH' && sortedH.length >= 3) {
          const idx = sortedH.findIndex((x) => x.s.id === s.id);
          const first = sortedH[0].b.cx;
          const last = sortedH[sortedH.length - 1].b.cx;
          nx = first + ((last - first) * idx) / (sortedH.length - 1);
        } else if (action === 'distributeV' && sortedV.length >= 3) {
          const idx = sortedV.findIndex((x) => x.s.id === s.id);
          const first = sortedV[0].b.cy;
          const last = sortedV[sortedV.length - 1].b.cy;
          ny = first + ((last - first) * idx) / (sortedV.length - 1);
        }
        updatedMap.set(s.id, translatePolygonToCenter(s.points, nx, ny));
      });

      commitShapes(
        shapes.map((s) =>
          updatedMap.has(s.id) ? { ...s, points: updatedMap.get(s.id)! } : s
        )
      );
      setStatusMessage(
        isEnRef.current ? 'Aligned / distributed shapes' : '已執行圖元對齊 / 等距分佈'
      );
    },
    [shapes, selectedIds, floors, activeFloorId, commitShapes]
  );

  const hiddenHistoryRef = useRef<
    {
      shapeIds: string[];
      modelIds: string[];
      parts: { modelId: string; partId: string }[];
    }[]
  >([]);

  const hiddenItemCount = useMemo(() => {
    const shapeHidden = shapes.filter((s) => s.hidden).length;
    const modelHidden = importedModels.filter((m) => m.hidden).length;
    const partHidden = importedModels.reduce((acc, m) => {
      if (!m.partOverrides) return acc;
      return (
        acc +
        Object.values(m.partOverrides).filter((ov) => ov?.visible === false)
          .length
      );
    }, 0);
    return shapeHidden + modelHidden + partHidden;
  }, [shapes, importedModels]);

  const handleHideSelected = useCallback(() => {
    const hiddenShapeIds: string[] = [];
    const hiddenModelIds: string[] = [];
    const hiddenParts: { modelId: string; partId: string }[] = [];

    // 若已選取單一 GLB 子零件，優先只隱藏該子零件（不隱藏整個模型）
    if (selectedModelId && selectedPartId) {
      const targetModel = importedModels.find((m) => m.id === selectedModelId);
      if (targetModel) {
        hiddenParts.push({ modelId: selectedModelId, partId: selectedPartId });
        setImportedModels((prev) =>
          prev.map((m) => {
            if (m.id !== selectedModelId) return m;
            const prevAll = m.partOverrides ?? {};
            const prevPart = prevAll[selectedPartId] ?? {};
            return {
              ...m,
              partOverrides: {
                ...prevAll,
                [selectedPartId]: { ...prevPart, visible: false },
              },
            };
          })
        );
        setSelectedPartId(null);
      }
    } else {
      const ids = new Set(
        selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
      );
      if (ids.size > 0) {
        shapes.forEach((s) => {
          if (ids.has(s.id) && !s.hidden) hiddenShapeIds.push(s.id);
        });
        commitShapes(
          shapes.map((s) => (ids.has(s.id) ? { ...s, hidden: true } : s))
        );
        setSelectedId(null);
        setSelectedIds([]);
      }

      if (selectedModelId) {
        hiddenModelIds.push(selectedModelId);
        setImportedModels((prev) =>
          prev.map((m) =>
            m.id === selectedModelId ? { ...m, hidden: true } : m
          )
        );
        setSelectedModelId(null);
      }
    }

    const hiddenCount =
      hiddenShapeIds.length + hiddenModelIds.length + hiddenParts.length;
    if (hiddenCount === 0) return;

    hiddenHistoryRef.current.push({
      shapeIds: hiddenShapeIds,
      modelIds: hiddenModelIds,
      parts: hiddenParts,
    });

    setStatusMessage(
      isEnRef.current
        ? `Hid ${hiddenCount} item(s) — Right-click or Alt+H to restore`
        : `已隱藏 ${hiddenCount} 個物件 — 按滑鼠右鍵或 Alt+H 可恢復顯示`
    );
  }, [
    selectedId,
    selectedIds,
    selectedModelId,
    selectedPartId,
    shapes,
    importedModels,
    commitShapes,
  ]);

  const handleUnhideLast = useCallback(() => {
    const lastBatch = hiddenHistoryRef.current.pop();
    if (lastBatch) {
      const sSet = new Set(lastBatch.shapeIds);
      const mSet = new Set(lastBatch.modelIds);
      const partList = lastBatch.parts ?? [];

      if (sSet.size > 0) {
        commitShapes(
          shapes.map((s) => (sSet.has(s.id) ? { ...s, hidden: false } : s))
        );
        setSelectedIds(lastBatch.shapeIds);
        setSelectedId(lastBatch.shapeIds[0] ?? null);
      }
      if (mSet.size > 0 || partList.length > 0) {
        setImportedModels((prev) =>
          prev.map((m) => {
            const unhideModel = mSet.has(m.id);
            const matchingParts = partList.filter((p) => p.modelId === m.id);
            if (!unhideModel && matchingParts.length === 0) return m;
            const nextOverrides = m.partOverrides ? { ...m.partOverrides } : undefined;
            if (nextOverrides && matchingParts.length > 0) {
              for (const p of matchingParts) {
                nextOverrides[p.partId] = {
                  ...(nextOverrides[p.partId] ?? {}),
                  visible: true,
                };
              }
            }
            return {
              ...m,
              ...(unhideModel ? { hidden: false } : {}),
              ...(nextOverrides ? { partOverrides: nextOverrides } : {}),
            };
          })
        );
        if (partList.length > 0) {
          setSelectedModelId(partList[0].modelId);
          setSelectedPartId(partList[0].partId);
        } else if (lastBatch.modelIds.length > 0) {
          setSelectedModelId(lastBatch.modelIds[0]);
        }
      }
      const restoredCount = sSet.size + mSet.size + partList.length;
      setStatusMessage(
        isEnRef.current
          ? `Restored last ${restoredCount} hidden item(s)`
          : `已恢復上一個隱藏項目（${restoredCount} 個）`
      );
      return;
    }

    // 若堆疊為空（例如跨重載），自動還原最後一筆隱藏的子零件／模型／圖形
    for (let i = importedModels.length - 1; i >= 0; i--) {
      const m = importedModels[i];
      if (m.partOverrides) {
        const hiddenEntry = Object.entries(m.partOverrides)
          .reverse()
          .find(([, ov]) => ov?.visible === false);
        if (hiddenEntry) {
          const [pid] = hiddenEntry;
          setImportedModels((prev) =>
            prev.map((item) => {
              if (item.id !== m.id) return item;
              return {
                ...item,
                partOverrides: {
                  ...(item.partOverrides ?? {}),
                  [pid]: { ...(item.partOverrides?.[pid] ?? {}), visible: true },
                },
              };
            })
          );
          setSelectedModelId(m.id);
          setSelectedPartId(pid);
          setStatusMessage(
            isEnRef.current ? 'Restored hidden part' : '已恢復隱藏的組件零件'
          );
          return;
        }
      }
      if (m.hidden) {
        setImportedModels((prev) =>
          prev.map((item) =>
            item.id === m.id ? { ...item, hidden: false } : item
          )
        );
        setSelectedModelId(m.id);
        setStatusMessage(
          isEnRef.current ? 'Restored hidden 3D model' : '已恢復隱藏的 3D 模型'
        );
        return;
      }
    }

    const lastHiddenShape = [...shapes].reverse().find((s) => s.hidden);
    if (lastHiddenShape) {
      commitShapes(
        shapes.map((s) =>
          s.id === lastHiddenShape.id ? { ...s, hidden: false } : s
        )
      );
      setSelectedId(lastHiddenShape.id);
      setSelectedIds([lastHiddenShape.id]);
      setStatusMessage(
        isEnRef.current ? 'Restored hidden shape' : '已恢復隱藏的圖形'
      );
    }
  }, [shapes, importedModels, commitShapes]);

  const handleShowAll = useCallback(() => {
    hiddenHistoryRef.current = [];
    commitShapes(shapes.map((s) => ({ ...s, hidden: false })));
    setImportedModels((prev) =>
      prev.map((m) => {
        if (!m.partOverrides) return { ...m, hidden: false };
        const nextOverrides: Record<string, typeof m.partOverrides[string]> = {};
        for (const [pid, ov] of Object.entries(m.partOverrides)) {
          nextOverrides[pid] = { ...ov, visible: true };
        }
        return { ...m, hidden: false, partOverrides: nextOverrides };
      })
    );
    setStatusMessage(
      isEnRef.current ? 'Showed all hidden items' : '已恢復顯示所有隱藏物件與零件'
    );
  }, [shapes, commitShapes, setImportedModels]);

  const handleSelectAll = useCallback(() => {
    const allIds = shapes
      .filter(
        (s) =>
          (s.floorId ?? floors[0]?.id) === activeFloorId &&
          !s.isSlab &&
          !s.hidden
      )
      .map((s) => s.id);
    setSelectedIds(allIds);
    setSelectedId(allIds[allIds.length - 1] ?? null);
    if (allIds.length > 0) {
      setStatusMessage(
        isEnRef.current
          ? `Selected all ${allIds.length} items`
          : `已全選 ${allIds.length} 個圖元`
      );
    }
  }, [shapes, floors, activeFloorId]);

  const handleCopy = useCallback(() => {
    if (selectedModelId) {
      const mod = importedModels.find((m) => m.id === selectedModelId);
      if (!mod) return;
      setCopiedModel(mod);
      setCopiedShape(null);
      setStatusMessage(
        isEnRef.current ? 'Copied imported 3D model' : '已複製匯入的 3D 模型'
      );
      return;
    }
    if (!selectedShape) return;
    setCopiedShape(selectedShape);
    setCopiedModel(null);
    setStatusMessage(
      isEnRef.current ? 'Copied selected shape' : '已複製選取圖元'
    );
  }, [selectedShape, selectedModelId, importedModels]);

  const handleCut = useCallback(() => {
    if (!selectedShape) return;
    setCopiedShape(selectedShape);
    const next = shapes.filter((s) => s.id !== selectedShape.id);
    commitShapes(next);
    setSelectedId(null);
    setSelectedIds([]);
    setStatusMessage(
      isEnRef.current ? 'Cut selected shape' : '已剪下選取圖元'
    );
  }, [selectedShape, shapes, commitShapes]);

  const handlePaste = useCallback(() => {
    if (copiedModel) {
      const pasted: ImportedModelItem = {
        ...copiedModel,
        id: `model-${Date.now()}`,
        name: `${copiedModel.name} (${isEnRef.current ? 'Copy' : '貼上'})`,
        groupId: undefined,
        position: {
          x: Number((copiedModel.position.x + 0.5).toFixed(3)),
          y: Number((copiedModel.position.y + 0.5).toFixed(3)),
        },
      };
      setImportedModels((prev) => [...prev, pasted]);
      setSelectedModelId(pasted.id);
      setSelectedId(null);
      setSelectedIds([]);
      setStatusMessage(
        isEnRef.current ? 'Pasted 3D model' : '已貼上匯入的 3D 模型'
      );
      return;
    }
    if (!copiedShape) return;
    const pasted: Shape2DItem = {
      ...copiedShape,
      id: `${copiedShape.type}-${Date.now()}`,
      name: `${copiedShape.name} (${isEnRef.current ? 'Copy' : '貼上'})`,
      points: copiedShape.points.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 })),
    };
    commitShapes([...shapes, pasted]);
    setSelectedId(pasted.id);
    setSelectedIds([pasted.id]);
    setStatusMessage(isEnRef.current ? 'Pasted shape' : '已貼上圖元');
  }, [copiedShape, copiedModel, shapes, commitShapes]);

  const handleResetOrigin = useCallback(() => {
    setViewCommand({ type: 'origin', nonce: Date.now() });
    setStatusMessage(
      isEnRef.current ? 'Reset view to origin' : '已回到畫布原點 (100%)'
    );
  }, []);

  const handleFitAll = useCallback(() => {
    setViewCommand({ type: 'fit', nonce: Date.now() });
    setStatusMessage(
      isEnRef.current ? 'Zoomed to fit all shapes' : '已切換為全覽模式'
    );
  }, []);

  const handleExport2D = useCallback(
    (fmt: 'dxf' | 'svg' | 'png') => {
      if (fmt === 'png') {
        const canvas = workspaceRef.current?.querySelector('canvas');
        if (canvas) {
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `mazyhome-plan-${Date.now()}.png`;
          a.click();
          setStatusMessage(
            isEnRef.current ? 'Exported 2D floorplan (.png)' : '已匯出 2D 平面圖 (.png)'
          );
        }
        return;
      }
      const content =
        fmt === 'dxf' ? exportShapesToDxf(shapes) : exportShapesToSvg(shapes);
      const blob = new Blob([content], {
        type: fmt === 'dxf' ? 'application/dxf' : 'image/svg+xml',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mazyhome-plan-${Date.now()}.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(
        isEnRef.current
          ? `Exported ${fmt.toUpperCase()} file`
          : `已匯出 ${fmt.toUpperCase()} 檔案`
      );
    },
    [shapes]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedModelId) {
      const mod = importedModels.find((m) => m.id === selectedModelId);
      if (!mod) return;
      const copy: ImportedModelItem = {
        ...mod,
        id: `model-${Date.now()}`,
        name: `${mod.name} (${isEnRef.current ? 'Copy' : '複製'})`,
        groupId: undefined,
        position: {
          x: Number((mod.position.x + 0.5).toFixed(3)),
          y: Number((mod.position.y + 0.5).toFixed(3)),
        },
      };
      setImportedModels((prev) => [...prev, copy]);
      setSelectedModelId(copy.id);
      setStatusMessage(
        isEnRef.current
          ? `Duplicated "${mod.name}"`
          : `已複製「${mod.name}」`
      );
      return;
    }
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
    setStatusMessage(
      isEnRef.current
        ? `Duplicated "${translateItemName(selectedShape.name, 'en-US')}"`
        : `已複製「${selectedShape.name}」`
    );
  }, [selectedShape, selectedModelId, importedModels, shapes, commitShapes]);

  const handleClearAll = useCallback(() => {
    if (
      shapes.length === 0 &&
      openings.length === 0 &&
      circulations.length === 0 &&
      !traceUnderlay &&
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
    setTraceUnderlay(null);
    setFloorplanResetNonce((n) => n + 1);
    setStatusMessage(
      isEnRef.current ? 'Cleared canvas & 3D scene' : '已清空畫布與 3D 模型'
    );
  }, [shapes.length, openings.length, circulations.length, traceUnderlay, floors, commitShapes]);

  const handleConvertToWall = useCallback(() => {
    if (!selectedShape || selectedShape.isWall) return;
    const next = shapes.map((item) =>
      item.id === selectedShape.id
        ? {
            ...item,
            name: `${item.name} (牆體)`,
            isWall: true,
            isOpenPath: Boolean(item.isOpenPath),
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
    setStatusMessage(
      isEnRef.current
        ? `Converted "${translateItemName(selectedShape.name, 'en-US')}" to ${selectedShape.isOpenPath ? '3D wall' : '3D hollow wall'}`
        : `已將「${selectedShape.name}」轉換為${selectedShape.isOpenPath ? ' 3D 牆體' : '中空環形 3D 牆體'}`
    );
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
    setStatusMessage(
      isEnRef.current
        ? `Applied wall material: ${translateLabel(preset.label, 'en-US')}`
        : `已套用牆體材質：${preset.label}`
    );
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
      const lowerKey = e.key.toLowerCase();

      // 檔案選單快捷鍵 (Ctrl/Cmd + N / O / S / I / E)
      if (mod && !e.altKey && !e.shiftKey) {
        if (lowerKey === 'n') {
          e.preventDefault();
          handleNewProject();
          return;
        }
        if (lowerKey === 'o') {
          e.preventDefault();
          projectInputRef.current?.click();
          return;
        }
        if (lowerKey === 's') {
          e.preventDefault();
          handleSaveProject();
          return;
        }
        if (lowerKey === 'i') {
          e.preventDefault();
          import2DInputRef.current?.click();
          return;
        }
        if (lowerKey === 'e') {
          e.preventDefault();
          handleExport2D('dxf');
          return;
        }
      }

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
        // 3D 導覽快速開關熱鍵 (N)
        if (!e.shiftKey && lowerKey === 'n') {
          e.preventDefault();
          setTourConfig((prev) => {
            const nextActive = !prev.active;
            if (nextActive && viewMode === '2d') {
              setViewMode('split');
            }
            return { ...prev, active: nextActive };
          });
          return;
        }

        // 2D 繪圖工具單鍵快捷鍵（僅在未按 Shift/Alt/Ctrl 且非純 3D 模式時觸發）
        if (!e.shiftKey && viewMode !== '3d') {
          const toolKeyMap: Record<string, DrawTool> = {
            v: 'select',
            w: 'polygon',
            l: 'polygon',
            f: 'freehand',
            a: 'arc',
            r: 'rectangle',
            c: 'circle',
            p: 'pentagon',
            t: 'text',
            d: 'dimension',
            m: 'leader',
          };
          const mappedTool = toolKeyMap[lowerKey];
          if (mappedTool) {
            e.preventDefault();
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setActiveTool(mappedTool);
            return;
          }
          if (lowerKey === 'g') {
            e.preventDefault();
            setSnapEnabled((v) => !v);
            return;
          }
        }
      }

      if (mod && e.altKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleResetOrigin();
        return;
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleFitAll();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleSelectAll();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCut();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePaste();
        return;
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
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleGroupSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        handleUngroupSelected();
        return;
      }
      if (mod && e.key === ']') {
        e.preventDefault();
        handleMoveLayer('front');
        return;
      }
      if (mod && e.key === '[') {
        e.preventDefault();
        handleMoveLayer('back');
        return;
      }
      if (e.altKey && !mod && lowerKey === 'h') {
        e.preventDefault();
        if (selectedId || selectedIds.length > 0 || selectedModelId) {
          handleHideSelected();
        } else {
          handleUnhideLast();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        if (e.shiftKey) handleShowAll();
        else handleHideSelected();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    handleSwitchViewMode,
    handleNewProject,
    handleSaveProject,
    handleExport2D,
    handleSelectAll,
    handleCopy,
    handleCut,
    handlePaste,
    handleResetOrigin,
    handleFitAll,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteSelected,
    handleGroupSelected,
    handleUngroupSelected,
    handleMoveLayer,
    handleHideSelected,
    handleUnhideLast,
    handleShowAll,
    selectedId,
    selectedIds,
    selectedModelId,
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

  const handleExport = async (
    format: Export3DFormat,
    options: Export3DOptions = {}
  ) => {
    if (!exportRootRef.current) {
      setStatusMessage(
        isEnRef.current
          ? 'export-root not found, cannot export.'
          : '找不到 export-root 節點，無法匯出。'
      );
      return;
    }

    const mappedFormat: 'glb' | 'usdz' = format === 'usdz' ? 'usdz' : 'glb';
    setIsExporting(mappedFormat);
    setStatusMessage(
      isEnRef.current
        ? `Exporting .${format} model...`
        : `正在匯出 .${format} 模型...`
    );

    try {
      if (format === 'glb' || format === 'fbx' || format === 'gltf') {
        await exportSceneToGLB(
          exportRootRef.current,
          'mazyhome-model.glb',
          options
        );
        setStatusMessage(
          isEnRef.current
            ? format === 'fbx'
              ? 'Exported mazyhome-model.glb (compatible for FBX workflows)'
              : 'Successfully exported mazyhome-model.glb'
            : format === 'fbx'
              ? '已匯出高相容性 mazyhome-model.glb（可匯入 FBX 工作流）'
              : '已成功匯出 mazyhome-model.glb'
        );
      } else if (format === 'obj' || format === 'dae') {
        await exportSceneToOBJ(
          exportRootRef.current,
          'mazyhome-model.obj',
          options
        );
        setStatusMessage(
          isEnRef.current
            ? format === 'dae'
              ? 'Exported mazyhome-model.obj (compatible for DAE/SketchUp workflows)'
              : 'Successfully exported mazyhome-model.obj'
            : format === 'dae'
              ? '已匯出高相容性 mazyhome-model.obj（可匯入 SketchUp / DAE 工作流）'
              : '已成功匯出 mazyhome-model.obj'
        );
      } else {
        await exportSceneToUSDZ(
          exportRootRef.current,
          'mazyhome-model.usdz',
          options
        );
        setStatusMessage(
          isEnRef.current
            ? 'Successfully exported mazyhome-model.usdz'
            : '已成功匯出 mazyhome-model.usdz'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEnRef.current
            ? 'Unknown export error'
            : '匯出過程發生未知錯誤';
      setStatusMessage(
        isEnRef.current ? `Export failed: ${msg}` : `匯出失敗：${msg}`
      );
    } finally {
      setIsExporting(null);
    }
  };

  if (arViewerActive.open && !arViewerActive.direct) {
    return (
      <LanguageContext.Provider value={language}>
        <DimensionUnitContext.Provider value={dimensionUnit}>
          <ARViewerPage
            onExit={() => {
              setArViewerActive({ open: false, direct: false });
              setShowLanding(true);
              if (
                window.location.search.includes('mode=ar') ||
                window.location.hash.includes('ar=')
              ) {
                window.history.replaceState(null, '', window.location.pathname);
              }
            }}
          />
        </DimensionUnitContext.Provider>
      </LanguageContext.Provider>
    );
  }

  return (
    <LanguageContext.Provider value={language}>
    <DimensionUnitContext.Provider value={dimensionUnit}>
    <div className="flex h-dvh w-screen flex-col overflow-hidden overscroll-none bg-slate-950 text-slate-100">
      {/* 頂部 CAD 下拉式主選單 */}
      <TopMenuBar
        appMode={appMode}
        viewMode={viewMode}
        showGrid={showGrid}
        showAxes={showAxes}
        showCompass={showCompass}
        snapEnabled={snapEnabled}
        snapStep={snapStep}
        dimensionUnit={dimensionUnit}
        themeMode={themeMode}
        language={language}
        wallSettings={wallSettings}
        canUndo={canUndo}
        canRedo={canRedo}
        hasSelection={Boolean(
          selectedId ||
            selectedIds.length > 0 ||
            selectedOpeningId ||
            selectedCirculationId ||
            selectedFurnitureId ||
            selectedModelId
        )}
        hasCopied={Boolean(copiedShape || copiedModel)}
        selectedCount={
          (selectedIds.length > 0 ? selectedIds.length : selectedId ? 1 : 0) +
          (selectedModelId ? 1 : 0)
        }
        hasModel={
          shapes.length > 0 || circulations.length > 0 || importedModels.length > 0
        }
        isExporting={isExporting}
        onSwitchMode={handleSwitchMode}
        onSwitchViewMode={handleSwitchViewMode}
        onNewProject={handleNewProject}
        onOpenProject={() => projectInputRef.current?.click()}
        onRestoreDraft={handleRestoreDraft}
        onSaveProject={handleSaveProject}
        onImport2D={() => import2DInputRef.current?.click()}
        onImport3D={() => import3DInputRef.current?.click()}
        onExportDXF={() => handleExport2D('dxf')}
        onExportSVG={() => handleExport2D('svg')}
        onExportPNG={() => handleExport2D('png')}
        onExportGLB={() => handleExport('glb')}
        onExportUSDZ={() => handleExport('usdz')}
        onResetCanvas={handleNewProject}
        onSelectAll={handleSelectAll}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onCopy={handleCopy}
        onCut={handleCut}
        onPaste={handlePaste}
        onDuplicate={handleDuplicateSelected}
        onGroup={handleGroupSelected}
        onUngroup={handleUngroupSelected}
        onResetOrigin={handleResetOrigin}
        onFitAll={handleFitAll}
        onMoveToFront={() => handleMoveLayer('front')}
        onMoveToBack={() => handleMoveLayer('back')}
        onAlign={handleAlignShapes}
        onHideSelected={handleHideSelected}
        onUnhideLast={handleUnhideLast}
        onShowAll={handleShowAll}
        hiddenCount={hiddenItemCount}
        onDeleteSelected={handleDeleteSelected}
        onSelectTool={(tool) => {
          setPendingOpeningPreset(null);
          setPendingCirculationPreset(null);
          setPendingFurniturePreset(null);
          setActiveTool(tool);
        }}
        onToggleCompass={() => setShowCompass((v) => !v)}
        onToggleSnap={() => setSnapEnabled((v) => !v)}
        onChangeSnapStep={setSnapStep}
        onChangeDimensionUnit={setDimensionUnit}
        onChangeThemeMode={setThemeMode}
        onToggleLanguage={() =>
          setLanguage((l) => (l === 'zh-TW' ? 'en-US' : 'zh-TW'))
        }
        onOpenSidebarTab={(tab) => {
          setSidebarTab(tab);
          setIsPanelOpen(true);
        }}
        onToggleGrid={() => setShowGrid((v) => !v)}
        onToggleAxes={() => setShowAxes((v) => !v)}
        onChangeWallSettings={handleChangeWallSettings}
        tourConfig={tourConfig}
        onChangeTourConfig={handleChangeTourConfig}
        onRunAiRender={async ({ prompt, refImage1, refImage2 }) => {
          const keys = loadStoredApiKeys();
          const cfg = loadStoredAiConfig();
          setAiProviderConfig(cfg);

          // 擷取當前可見且尺寸 > 0 的 3D 或 2D 畫布影像作為空間底圖
          const allCanvases = Array.from(
            document.querySelectorAll<HTMLCanvasElement>('canvas')
          ).filter((c) => c.width > 10 && c.height > 10);
          const targetCanvas =
            viewMode === '2d'
              ? allCanvases[0]
              : allCanvases[allCanvases.length - 1] || allCanvases[0];
          let layoutImg: string | undefined;
          try {
            const rawUrl = targetCanvas?.toDataURL('image/png');
            if (rawUrl && rawUrl.includes('base64,') && rawUrl.length > 100) {
              layoutImg = rawUrl;
            }
          } catch {
            layoutImg = undefined;
          }

          setIsRenderModalOpen(true);
          setAiResult(null);
          setAiImageUrl(null);
          setAiImageError(null);
          setAiAnalysisError(null);
          setAiBlueprintUrl(layoutImg ?? null);
          setIsAiLoading(true);
          setIsAiImageLoading(true);

          const wallCount = shapes.filter((s) => s.isWall).length;
          const summaryText = `共 ${floors.length} 個樓層、${wallCount} 段牆體、${shapes.length} 個 2D/3D 造型、${openings.length} 個門窗、${furnitures.length} 件設備家具、${importedModels.length} 個匯入 3D 模型。`;

          try {
            const analysisKey =
              cfg.analysisProvider === 'gemini' ? keys.gemini : keys.anthropic;
            if (!analysisKey) {
              throw new Error(
                `尚未設定 ${
                  cfg.analysisProvider === 'gemini' ? 'Google Gemini' : 'Anthropic Claude'
                } API Key，請點擊頂部齒輪按鈕設定金鑰。`
              );
            }

            const analysisPayload = {
              projectName: 'MazyHome',
              summaryText,
              entities: {
                floors: floors.map((f) => ({
                  name: f.name,
                  floorHeightCm: f.floorHeightCm,
                })),
                shapes: shapes.slice(0, 40).map((s) => ({
                  name: s.name,
                  type: s.type,
                  isWall: s.isWall,
                  depthM: s.depth,
                  points: s.points,
                })),
                furnitures: furnitures.map((f) => ({
                  name: f.name,
                  type: f.type,
                  position: f.position,
                })),
                importedModels: importedModels.map((m) => ({
                  name: m.name,
                  position: m.position,
                })),
              },
              aiRequest: prompt,
              directionDeg: northAngleDeg,
              layoutImage: layoutImg,
              referenceImage: refImage1,
              referenceImage2: refImage2,
            };

            const res =
              cfg.analysisProvider === 'anthropic'
                ? await new AnthropicProvider().analyzeSpace(analysisPayload, {
                    apiKey: keys.anthropic,
                    modelId: cfg.anthropicAnalysisModel,
                  })
                : await new GoogleProvider().analyzeSpace(analysisPayload, {
                    apiKey: keys.gemini,
                    modelId: cfg.geminiAnalysisModel,
                  });

            setAiResult(res);
            setIsAiLoading(false);

            // 2. 產生渲染影像
            const renderKey =
              cfg.renderProvider === 'gemini' ? keys.gemini : keys.openai;
            if (!renderKey) {
              setAiImageError(
                `未設定 ${
                  cfg.renderProvider === 'gemini' ? 'Google Imagen' : 'OpenAI'
                } 產圖 API Key，僅顯示文字空間分析。`
              );
              setIsAiImageLoading(false);
              return;
            }

            try {
              const refs = [refImage1, refImage2].filter(
                (x): x is RefImageData => Boolean(x)
              );
              const url =
                cfg.renderProvider === 'openai'
                  ? await new OpenAIProvider().generateImage(res.prompt, {
                      apiKey: keys.openai,
                      modelId: cfg.openaiRenderModel,
                    })
                  : await new GoogleProvider().generateImage(
                      res.prompt,
                      refs,
                      layoutImg,
                      {
                        apiKey: keys.gemini,
                        modelId: cfg.geminiRenderModel,
                      }
                    );
              setAiImageUrl(url);
            } catch (imgErr) {
              setAiImageError(
                imgErr instanceof Error
                  ? imgErr.message
                  : '影像生成失敗，請確認產圖模型權限與 API Key。'
              );
            } finally {
              setIsAiImageLoading(false);
            }
          } catch (err) {
            setIsAiLoading(false);
            setIsAiImageLoading(false);
            setAiAnalysisError(
              err instanceof Error ? err.message : 'AI 空間分析失敗。'
            );
          }
        }}
        onOpenApiSettings={() => setIsApiSettingsOpen(true)}
        hasAiKey={hasAiKey}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenWebAR={() => setIsWebAROpen(true)}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        isExportModalOpen={isExportModalOpen}
        onOpenBlueprintExport={() => setIsBlueprintExportOpen(true)}
        onOpenUserGuide={() => setIsUserGuideOpen(true)}
        desktopLicense={desktopLicense}
        onOpenFloorplanImport={() => setIsFloorplanImportOpen(true)}
        isFloorplanImportOpen={isFloorplanImportOpen}
        canUseArExport={canUseArExport}
        canUseFloorplanTo3d={canUseFloorplanTo3d}
        canUseBlueprintExport={canUseBlueprintExport}
        isAdmin={isAdmin}
        currentUserLabel={currentUser?.email}
        onOpenAdminConsole={() => setIsAdminConsoleOpen(true)}
        onOpenLanding={() => {
          if (isDesktop && desktopLicense) {
            setShowDesktopIntro(true);
            return;
          }
          setShowLanding(true);
        }}
        onOpenCustomComponent={() => setIsCustomComponentOpen(true)}
        onLogout={() => {
          saveCurrentSession(null);
          setCurrentUser(null);
          setIsAdminConsoleOpen(false);
          setShowLanding(true);
        }}
      />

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
            traceUnderlay={traceUnderlay}
            onUpdateTraceUnderlay={(patch) =>
              setTraceUnderlay((prev) => (prev ? { ...prev, ...patch } : prev))
            }
            onClearTraceUnderlay={() => setTraceUnderlay(null)}
            onChangeWallSettings={(patch) =>
              setWallSettings((prev) => ({ ...prev, ...patch }))
            }
            wallSettings={wallSettings}
            shapes={shapes}
            openings={openings}
            circulations={circulations}
            furnitures={furnitures}
            importedModels={importedModels}
            selectedId={selectedId}
            selectedIds={selectedIds}
            selectedOpeningId={selectedOpeningId}
            selectedCirculationId={selectedCirculationId}
            selectedFurnitureId={selectedFurnitureId}
            selectedModelId={selectedModelId}
            pendingOpeningPreset={pendingOpeningPreset}
            pendingCirculationPreset={pendingCirculationPreset}
            pendingFurniturePreset={pendingFurniturePreset}
            pendingCustomComponent={pendingCustomComponent}
            activeTool={activeTool}
            showCompass={showCompass}
            northAngleDeg={northAngleDeg}
            onChangeNorthAngle={setNorthAngleDeg}
            snapEnabled={snapEnabled}
            snapStep={snapStep}
            dimensionUnit={dimensionUnit}
            resolvedTheme={resolvedTheme}
            language={language}
            viewCommand={viewCommand}
            canUndo={canUndo}
            canRedo={canRedo}
            onSelectShape={(id) => {
              setSelectedId(id);
              setSelectedIds(id ? [id] : []);
              if (id) {
                setSidebarTab('structure');
                setIsPanelOpen(true);
              }
            }}
            onSelectShapes={(ids) => {
              setSelectedIds(ids);
              setSelectedId(ids[ids.length - 1] ?? null);
              if (ids.length > 0) {
                setSidebarTab('structure');
                setIsPanelOpen(true);
              }
            }}
            onToggleCompass={() => setShowCompass((v) => !v)}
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
            onSelectModel={(id) => setSelectedModelId(id)}
            onCancelPendingOpening={() => setPendingOpeningPreset(null)}
            onCancelPendingCirculation={() => setPendingCirculationPreset(null)}
            onCancelPendingFurniture={() => setPendingFurniturePreset(null)}
            pendingMaterialPaint={pendingMaterialPaint}
            onPaintShape={handlePaintShape}
            onCancelMaterialPaint={() => setPendingMaterialPaint(null)}
            onPlaceCustomComponent={handlePlaceCustomComponent}
            onCancelPendingCustomComponent={() => setPendingCustomComponent(null)}
            onPlaceOpening={handlePlaceOpening}
            onPlaceCirculation={handlePlaceCirculation}
            onPlaceFurniture={handlePlaceFurniture}
            onMoveOpening={handleMoveOpening}
            onMoveCirculation={handleMoveCirculation}
            onMoveFurniture={handleMoveFurniture}
            onMoveModel={(id, position) => {
              const target = importedModels.find((m) => m.id === id);
              if (target) {
                const dx = position.x - target.position.x;
                const dy = position.y - target.position.y;
                if (target.groupId && (dx !== 0 || dy !== 0)) {
                  replaceCurrentShapes((curr) =>
                    curr.map((s) =>
                      s.groupId === target.groupId
                        ? {
                            ...s,
                            points: s.points.map((pt) => ({
                              x: Number((pt.x + dx).toFixed(3)),
                              y: Number((pt.y + dy).toFixed(3)),
                            })),
                          }
                        : s
                    )
                  );
                }
              }
              setImportedModels((prev) =>
                prev.map((m) => (m.id === id ? { ...m, position } : m))
              );
            }}
            onAddSlabCutout={handleAddSlabCutout}
            onChangeTool={(tool) => {
              setPendingOpeningPreset(null);
              setPendingCirculationPreset(null);
              setPendingFurniturePreset(null);
              setActiveTool(tool);
            }}
            onToggleSnap={() => setSnapEnabled((v) => !v)}
            onCreateShape={handleCreateShape}
            onCreateAnnotation={handleCreateAnnotation}
            onImportFileClick={() => import2DInputRef.current?.click()}
            onMoveShape={handleMoveShape}
            onUpdateShapePoints={handleUpdateShapePoints}
            onPushPullShape={handlePushPullShape}
            onFollowMeShape={handleFollowMeShape}
            onOffsetShape={handleOffsetShape}
            onFlipShape={handleFlipShape}
            onDuplicateSelected={handleDuplicateSelected}
            onCopySelected={handleCopy}
            onPasteSelected={handlePaste}
            onHideSelected={handleHideSelected}
            onUnhideLast={handleUnhideLast}
            onShowAll={handleShowAll}
            hiddenCount={hiddenItemCount}
            onDeleteSelected={handleDeleteSelected}
            onGroupSelected={handleGroupSelected}
            onUngroupSelected={handleUngroupSelected}
            onSolidBoolean={handleSolidBoolean}
            onMoveToFront={() => handleMoveLayer('front')}
            onMoveToBack={() => handleMoveLayer('back')}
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
                        isOpenPath: Boolean(item.isOpenPath),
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
                setStatusMessage(
                  isEnRef.current
                    ? `Converted "${translateItemName(target.name, 'en-US')}" to ${target.isOpenPath ? '3D wall' : '3D hollow wall'}`
                    : `已將「${target.name}」轉換為${target.isOpenPath ? ' 3D 牆體' : '中空環形 3D 牆體'}`
                );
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
            title={
              language === 'en-US'
                ? 'Drag to resize 2D / 3D split'
                : '左右拖曳調整分割視窗比例'
            }
          >
            <div className="h-12 w-1 rounded-full bg-slate-500 group-hover:bg-white" />
            {Math.abs(splitPercent - 50) > 1 && (
              <button
                type="button"
                onClick={() => setSplitPercent(50)}
                className="absolute top-1/2 z-20 -translate-y-1/2 rounded-full border border-slate-600 bg-slate-900 px-1.5 py-0.5 text-[10px] font-mono text-slate-200 shadow-md transition hover:border-indigo-400 hover:bg-indigo-600 hover:text-white"
                title={
                  language === 'en-US'
                    ? 'Reset to 50% / 50% split'
                    : '一鍵重設為 50% / 50% 分割比例'
                }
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
            importedModels={importedModels}
            sceneLights={sceneLights}
            selectedId={selectedId}
            selectedOpeningId={selectedOpeningId}
            selectedCirculationId={selectedCirculationId}
            selectedFurnitureId={selectedFurnitureId}
            selectedModelId={selectedModelId}
            selectedPartId={selectedPartId}
            selectedLightId={selectedLightId}
            showLightHelpers={showLightHelpers}
            gizmoModeSignal={gizmoModeSignal}
            tourConfig={tourConfig}
            onExitTour={() => handleChangeTourConfig({ active: false })}
            pendingMaterialPaint={pendingMaterialPaint}
            onPaintShape={handlePaintShape}
            onPaintOpening={handlePaintOpening}
            onPaintFurniture={handlePaintFurniture}
            onPaintModelPart={handlePaintModelPart}
            onPaintFloorSurface={handlePaintFloorSurface}
            onCancelMaterialPaint={() => setPendingMaterialPaint(null)}
            showGrid={showGrid}
            showAxes={showAxes}
            lightConfig={lightConfig}
            northAngleDeg={northAngleDeg}
            resolvedTheme={resolvedTheme}
            language={language}
            selectedIds={selectedIds}
            exportRootRef={exportRootRef}
            onHideSelected={handleHideSelected}
            onUnhideLast={handleUnhideLast}
            onShowAll={handleShowAll}
            hiddenCount={hiddenItemCount}
            onSelectShapes={(ids) => {
              setSelectedIds(ids);
              setSelectedId(ids[ids.length - 1] ?? null);
              if (ids.length > 0) {
                setSidebarTab('structure');
                setIsPanelOpen(true);
              }
            }}
            onSelectShape={(id) => {
              setSelectedId(id);
              if (id) {
                const target = shapes.find((s) => s.id === id);
                if (target?.groupId) {
                  setSelectedIds(
                    shapes
                      .filter((s) => s.groupId === target.groupId)
                      .map((s) => s.id)
                  );
                } else {
                  setSelectedIds([id]);
                }
                setSidebarTab('structure');
                setIsPanelOpen(true);
              } else {
                setSelectedIds([]);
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
            onSelectModel={(id, partId) => {
              setSelectedModelId(id);
              setSelectedPartId(partId ?? null);
              if (id) {
                setSidebarTab('furniture');
                setIsPanelOpen(true);
              }
            }}
            onUpdateModel={(id, patch) => {
              const keys = Object.keys(patch);
              const isRuntimeOnly = keys.every(
                (k) =>
                  k === 'currentTime' ||
                  k === 'duration' ||
                  k === 'parts' ||
                  k === 'isPlaying'
              );
              if (isRuntimeOnly) {
                setHistoryState((prev) => {
                  const safeIdx = Math.max(0, Math.min(prev.index, prev.entries.length - 1));
                  const copy = [...prev.entries];
                  const curr = copy[safeIdx] ?? copy[0];
                  copy[safeIdx] = {
                    ...curr,
                    importedModels: curr.importedModels.map((m) =>
                      m.id === id ? { ...m, ...patch } : m
                    ),
                  };
                  return { ...prev, entries: copy };
                });
              } else {
                setImportedModels((prev) =>
                  prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
                );
              }
            }}
            onUpdateFurniture={handleUpdateFurniture}
            onUpdateShape={handleUpdateShapeById}
            onUpdateShapesBatch={handleUpdateShapesBatch}
            onUpdateCirculation={handleUpdateCirculation}
            onSelectLight={(id) => {
              setSelectedLightId(id);
              if (id) {
                setSidebarTab('lighting');
                setIsPanelOpen(true);
              }
            }}
            onUpdateLight={(id, patch) => {
              setSceneLights((prev) =>
                prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
              );
            }}
          />
        </section>

        {/* 最右側極簡四分頁次目錄控制板 */}
        <RightSidebar
          language={language}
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
          importedModels={importedModels}
          selectedModelId={selectedModelId}
          selectedPartId={selectedPartId}
          wallSettings={wallSettings}
          lightConfig={lightConfig}
          sceneLights={sceneLights}
          selectedLightId={selectedLightId}
          showLightHelpers={showLightHelpers}
          onToggleLightHelpers={() => setShowLightHelpers((v) => !v)}
          pendingOpeningPreset={pendingOpeningPreset}
          pendingCirculationPreset={pendingCirculationPreset}
          pendingFurniturePreset={pendingFurniturePreset}
          onChangeLightConfig={(patch) =>
            setLightConfig((prev) => ({ ...prev, ...patch }))
          }
          onAddLight={(type: SceneLightType) => {
            const count = sceneLights.filter((l) => l.type === type).length + 1;
            const labelMap: Record<SceneLightType, string> = {
              point: isEnRef.current ? `Point Light ${count}` : `點光源 ${count}`,
              spot: isEnRef.current ? `Spot Light ${count}` : `聚光燈 ${count}`,
              area: isEnRef.current ? `Fill Light ${count}` : `補光燈 ${count}`,
            };
            const newLight: SceneLightItem = {
              id: `light-${Date.now()}`,
              name: labelMap[type],
              type,
              enabled: true,
              position: [0, 2.4, 0],
              rotation: [0, 0, 0],
              color: type === 'spot' ? '#fff3d6' : '#ffd8a8',
              intensity: type === 'spot' ? 4.5 : 3.0,
              distance: 8,
              angleDeg: 36,
              penumbra: 0.45,
              castShadow: type === 'spot',
            };
            setSceneLights((prev) => [...prev, newLight]);
            setSelectedId(null);
            setSelectedOpeningId(null);
            setSelectedCirculationId(null);
            setSelectedFurnitureId(null);
            setSelectedModelId(null);
            setSelectedLightId(newLight.id);
            setGizmoModeSignal({ mode: 'translate', nonce: Date.now() });
            setStatusMessage(
              isEnRef.current
                ? `Added "${newLight.name}" in 3D`
                : `已於 3D 場景新增「${newLight.name}」`
            );
          }}
          onSelectLight={(id, gizmo) => {
            setSelectedId(null);
            setSelectedOpeningId(null);
            setSelectedCirculationId(null);
            setSelectedFurnitureId(null);
            setSelectedModelId(null);
            setSelectedLightId(id);
            if (gizmo) {
              setGizmoModeSignal({ mode: gizmo, nonce: Date.now() });
            }
          }}
          onUpdateLight={(id, patch) => {
            setSceneLights((prev) =>
              prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
            );
          }}
          onDeleteLight={(id) => {
            setSceneLights((prev) => prev.filter((l) => l.id !== id));
            if (selectedLightId === id) setSelectedLightId(null);
            setStatusMessage(isEnRef.current ? 'Deleted scene light' : '已刪除場景光點');
          }}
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
          onImport3D={() => import3DInputRef.current?.click()}
          onSelectModel={(id, partId) => {
            setSelectedId(null);
            setSelectedOpeningId(null);
            setSelectedCirculationId(null);
            setSelectedFurnitureId(null);
            setSelectedModelId(id);
            setSelectedPartId(partId ?? null);
          }}
          onUpdateModel={(id, patch) =>
            setImportedModels((prev) =>
              prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
            )
          }
          onDeleteModel={(id) => {
            setImportedModels((prev) => prev.filter((m) => m.id !== id));
            if (selectedModelId === id) {
              setSelectedModelId(null);
              setSelectedPartId(null);
            }
            setStatusMessage(isEnRef.current ? 'Deleted imported 3D model' : '已刪除匯入的 3D 模型');
          }}
          onChangeWallSettings={handleChangeWallSettings}
          onApplyWallPreset={handleApplyWallPreset}
          onSelectOpeningPreset={(preset) => {
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setPendingCustomComponent(null);
            setPendingMaterialPaint(null);
            setPendingOpeningPreset(preset);
            if (preset) {
              setStatusMessage(
                isEnRef.current
                  ? `Selected "${translateLabel(preset.label, 'en-US')}": click any wall on the left to place`
                  : `已選擇「${preset.label}」，請點擊左側牆體放置`
              );
            }
          }}
          onSelectCirculationPreset={(preset) => {
            setPendingOpeningPreset(null);
            setPendingFurniturePreset(null);
            setPendingCustomComponent(null);
            setPendingMaterialPaint(null);
            setPendingCirculationPreset(preset);
            if (preset) {
              setStatusMessage(
                isEnRef.current
                  ? `Selected "${translateLabel(preset.label, 'en-US')}": click left canvas to place`
                  : `已選擇「${preset.label}」，請點擊左側畫布放置`
              );
            }
          }}
          onSelectFurniturePreset={(preset) => {
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingCustomComponent(null);
            setPendingMaterialPaint(null);
            setPendingFurniturePreset(preset);
            if (preset) {
              setStatusMessage(
                isEnRef.current
                  ? `Selected "${translateLabel(preset.label, 'en-US')}": click left canvas to place (auto-aligns to walls)`
                  : `已選擇「${preset.label}」，請點擊左側畫布擺放（靠近牆體自動對齊）`
              );
            }
          }}
          customCategories={customCategories}
          customComponents={customComponents}
          pendingCustomComponent={pendingCustomComponent}
          onSelectCustomComponent={(cItem) => {
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setPendingMaterialPaint(null);
            setPendingCustomComponent(cItem);
            if (cItem) {
              setStatusMessage(
                isEnRef.current
                  ? `Selected "${cItem.name}": click left canvas to place`
                  : `已選擇自製元件「${cItem.name}」，請點擊左側畫布擺放`
              );
            }
          }}
          onOpenCustomComponent={() => setIsCustomComponentOpen(true)}
          pendingMaterialPaint={pendingMaterialPaint}
          onSelectMaterialPaint={(paint) => {
            setPendingOpeningPreset(null);
            setPendingCirculationPreset(null);
            setPendingFurniturePreset(null);
            setPendingMaterialPaint(paint);
            if (paint) {
              // 若已在右側樹狀清單選中單一子零件（如 Leg_FL_1），立即套用該顏色或材質至該零件
              if (selectedModelId && selectedPartId) {
                const targetModel = importedModels.find((m) => m.id === selectedModelId);
                if (targetModel) {
                  const prevAll = targetModel.partOverrides ?? {};
                  const prevPart = prevAll[selectedPartId] ?? {};
                  setImportedModels((prev) =>
                    prev.map((m) =>
                      m.id === selectedModelId
                        ? {
                            ...m,
                            partOverrides: {
                              ...prevAll,
                              [selectedPartId]: {
                                ...prevPart,
                                materialId: paint.materialId ?? '',
                                ...(paint.color ? { color: paint.color } : {}),
                                ...(paint.roughness !== undefined
                                  ? { roughness: paint.roughness }
                                  : {}),
                                ...(paint.metalness !== undefined
                                  ? { metalness: paint.metalness }
                                  : {}),
                                ...(paint.bumpScale !== undefined
                                  ? { bumpScale: paint.bumpScale }
                                  : {}),
                              },
                            },
                          }
                        : m
                    )
                  );
                }
              }
              setStatusMessage(
                isEnRef.current
                  ? `Paint brush "${paint.label}": click 2D/3D objects or GLB parts to apply (Right-click or Esc to cancel)`
                  : `油漆刷「${paint.label}」：可直接點選 2D / 3D 物件或模型零件上色（右鍵或 Esc 取消）`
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
            setStatusMessage(
              isEnRef.current
                ? 'Drag on the 2D canvas to draw a floor zone'
                : '請在左側 2D 畫布拖曳框選繪製分區地板'
            );
          }}
          tourConfig={tourConfig}
          onChangeTourConfig={handleChangeTourConfig}
        />
      </div>

      {/* 狀態通知浮條 */}
      {statusMessage && (
        <div className="pointer-events-none fixed bottom-3 right-4 z-30 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          {translateStatusMessage(statusMessage, language)}
        </div>
      )}

      {/* 隱藏檔案輸入框：開啟專案 / 匯入 2D / 匯入 3D */}
      <input
        ref={projectInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            const text = await file.text();
            applyProjectSnapshot(JSON.parse(text) as ProjectSnapshot);
            setStatusMessage(
              isEnRef.current
                ? `Opened project: ${file.name}`
                : `已開啟專案：${file.name}`
            );
          } catch {
            setStatusMessage(
              isEnRef.current
                ? 'Invalid project file format'
                : '專案檔案格式錯誤，無法開啟'
            );
          }
        }}
      />
      <input
        ref={import2DInputRef}
        type="file"
        accept=".dxf,.svg,.dwg"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const ext = file.name.split('.').pop()?.toLowerCase();
          if (ext === 'dwg') {
            alert(
              isEnRef.current
                ? 'DWG file detected. Since DWG is a proprietary binary format, please export it as DXF or SVG before importing.'
                : '偵測到 DWG 檔案。由於 DWG 為加密二進位格式，請先將其另存為 DXF 或 SVG 格式後匯入。'
            );
            return;
          }
          const text = await file.text();
          const imported =
            ext === 'svg'
              ? parseSvgToShapes(text, activeFloorId, appMode === 'architecture')
              : parseDxfToShapes(text, activeFloorId, appMode === 'architecture');
          if (imported.length === 0) {
            setStatusMessage(
              isEnRef.current
                ? 'No valid geometry lines found in file'
                : '檔案中未解析出有效幾何線條'
            );
            return;
          }
          commitShapes([...shapes, ...imported]);
          setStatusMessage(
            isEnRef.current
              ? `Imported ${imported.length} 2D vector shape(s)`
              : `已匯入 ${imported.length} 個 2D 向量圖元`
          );
        }}
      />
      <input
        ref={import3DInputRef}
        type="file"
        accept=".glb,.gltf,.fbx,.usdz"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            setStatusMessage(
              isEnRef.current
                ? `Loading ${file.name} and generating 2D top view...`
                : `正在載入 ${file.name} 並生成 2D 上視圖...`
            );
            const model = await import3DModelWithTopView(file, activeFloorId);
            setImportedModels((prev) => [...prev, model]);
            setSelectedModelId(model.id);
            setSelectedPartId(null);
            setSidebarTab('furniture');
            setIsPanelOpen(true);
            setStatusMessage(
              isEnRef.current
                ? `Imported 3D model "${model.name}"${model.availableAnimations.length > 0 ? ` (${model.availableAnimations.length} animation clip(s))` : ''}`
                : `已匯入 3D 模型「${model.name}」${model.availableAnimations.length > 0 ? `（含 ${model.availableAnimations.length} 組動畫）` : ''}`
            );
          } catch {
            setStatusMessage(
              isEnRef.current
                ? 'Failed to import 3D model, please verify file format'
                : '匯入 3D 模型失敗，請確認檔案格式正確'
            );
          }
        }}
      />

      {/* 彈窗模組：關於 / WebAR / AI 渲染 */}
      <AboutModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        desktopLicense={desktopLicense}
      />
      <UserGuideModal
        isOpen={isUserGuideOpen}
        onClose={() => setIsUserGuideOpen(false)}
      />
      <Export3DModal
        isOpen={isExportModalOpen && canUseArExport}
        isExporting={isExporting !== null}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
        onOpenWebAR={() => setIsWebAROpen(true)}
      />
      <BlueprintExportModal
        isOpen={isBlueprintExportOpen && canUseBlueprintExport}
        onClose={() => setIsBlueprintExportOpen(false)}
        language={language}
        unit={dimensionUnit}
        northAngleDeg={northAngleDeg}
        floors={floors}
        activeFloorId={activeFloorId}
        shapes={shapes}
        openings={openings}
        circulations={circulations}
        furnitures={furnitures}
        importedModels={importedModels}
      />
      <FloorplanImportModal
        isOpen={isFloorplanImportOpen && canUseFloorplanTo3d}
        resetNonce={floorplanResetNonce}
        activeFloorId={activeFloorId}
        defaultWallHeightCm={wallSettings.heightCm}
        defaultWallThicknessCm={wallSettings.thicknessCm}
        hasAiKey={hasAiKey}
        onClose={() => setIsFloorplanImportOpen(false)}
        onOpenApiSettings={() => setIsApiSettingsOpen(true)}
        onApply={(result, replaceCurrentFloor, underlay) => {
          commitEntryUpdater((curr) => {
            const keepShapes = replaceCurrentFloor
              ? curr.shapes.filter((s) => (s.floorId || 'floor-1') !== activeFloorId)
              : curr.shapes;
            const removedWallIds = new Set(
              replaceCurrentFloor
                ? curr.shapes
                    .filter((s) => (s.floorId || 'floor-1') === activeFloorId)
                    .map((s) => s.id)
                : []
            );
            const keepOpenings = replaceCurrentFloor
              ? curr.openings.filter((o) => !removedWallIds.has(o.wallId))
              : curr.openings;
            const keepFurnitures = replaceCurrentFloor
              ? curr.furnitures.filter((f) => f.floorId !== activeFloorId)
              : curr.furnitures;
            const keepCirculations = replaceCurrentFloor
              ? curr.circulations.filter((c) => c.floorId !== activeFloorId)
              : curr.circulations;
            const activeFloorIndex = Math.max(
              0,
              floors.findIndex((f) => f.id === activeFloorId)
            );
            const nextStairs = (result.circulations ?? []).map((st) => ({
              ...st,
              startFloorIndex: activeFloorIndex,
              endFloorIndex: Math.max(activeFloorIndex + 1, floors.length - 1),
            }));
            return {
              ...curr,
              shapes: [...keepShapes, ...result.shapes],
              openings: [...keepOpenings, ...result.openings],
              furnitures: [...keepFurnitures, ...result.furnitures],
              circulations: [...keepCirculations, ...nextStairs],
            };
          });
          if (underlay) {
            if (underlay.wallHeightCm || underlay.wallThicknessCm) {
              setWallSettings((prev) => ({
                ...prev,
                heightCm: underlay.wallHeightCm ?? prev.heightCm,
                thicknessCm: underlay.wallThicknessCm ?? prev.thicknessCm,
              }));
            }
            setTraceUnderlay({
              dataUrl: underlay.dataUrl,
              widthM: underlay.widthM,
              heightM: underlay.heightM,
              opacity: 0.42,
              visible: true,
            });
          }
          setAppMode('architecture');
          if (viewMode === '2d') setViewMode('split');
          setStatusMessage(
            result.circulations?.length
              ? `已從平面墨線圖生成 ${result.shapes.length} 道牆體、${result.openings.length} 個門窗、${result.furnitures.length} 件家具、${result.circulations.length} 座樓梯（可用 Ctrl+Z 復原）`
              : `已從平面墨線圖生成 ${result.shapes.length} 道牆體、${result.openings.length} 個門窗、${result.furnitures.length} 件家具（可用 Ctrl+Z 復原）`
          );
        }}
        onApplyUnderlayOnly={(underlay) => {
          if (underlay.wallHeightCm || underlay.wallThicknessCm) {
            setWallSettings((prev) => ({
              ...prev,
              heightCm: underlay.wallHeightCm ?? prev.heightCm,
              thicknessCm: underlay.wallThicknessCm ?? prev.thicknessCm,
            }));
          }
          setTraceUnderlay({
            dataUrl: underlay.dataUrl,
            widthM: underlay.widthM,
            heightM: underlay.heightM,
            opacity: 0.45,
            visible: true,
          });
          setAppMode('architecture');
          setStatusMessage(
            isEnRef.current
              ? `Loaded 2D tracing underlay (${underlay.widthM.toFixed(1)}m × ${underlay.heightM.toFixed(1)}m)`
              : `已載入 2D 描圖底圖（${underlay.widthM.toFixed(1)}m × ${underlay.heightM.toFixed(1)}m），可直接對照原稿繪製牆體`
          );
        }}
      />
      <CustomComponentModal
        isOpen={isCustomComponentOpen}
        customCategories={customCategories}
        customComponents={customComponents}
        onClose={() => setIsCustomComponentOpen(false)}
        onUpdated={(nextItems, nextCats) => {
          setCustomComponents(nextItems);
          setCustomCategories(nextCats);
          setSidebarTab('furniture');
          setIsPanelOpen(true);
        }}
        onPlaceCustomComponent={(item) => {
          setPendingOpeningPreset(null);
          setPendingCirculationPreset(null);
          setPendingFurniturePreset(null);
          setPendingMaterialPaint(null);
          setPendingCustomComponent(item);
          setSidebarTab('furniture');
          setIsPanelOpen(true);
          setStatusMessage(
            isEnRef.current
              ? `Selected "${item.name}": click left canvas to place`
              : `已選擇自製元件「${item.name}」，請點擊左側畫布擺放`
          );
        }}
      />
      <WebARModal
        isOpen={isWebAROpen && canUseArExport}
        exportRootRef={exportRootRef}
        scenePayload={{
          v: 1,
          shapes,
          openings,
          circulations,
          furnitures,
          floors,
          lightConfig,
          sceneLights,
        }}
        hasSceneContent={
          shapes.some((s) => !s.hidden && !s.isAnnotation) ||
          circulations.length > 0 ||
          furnitures.length > 0 ||
          importedModels.length > 0
        }
        hasImportedModels={importedModels.length > 0}
        onClose={() => setIsWebAROpen(false)}
        onOpenDirectPreview={() => {
          setIsWebAROpen(false);
          setArViewerActive({ open: true, direct: true });
        }}
        onExportGLB={() => handleExport('glb')}
        onExportUSDZ={() => handleExport('usdz')}
      />
      {arViewerActive.open && (
        <ARViewerPage
          directExportRoot={
            arViewerActive.direct ? exportRootRef.current : undefined
          }
          onExit={() => {
            setArViewerActive({ open: false, direct: false });
            if (window.location.search.includes('mode=ar') || window.location.hash.includes('ar=')) {
              window.history.replaceState(null, '', window.location.pathname);
            }
          }}
        />
      )}
      {!showLanding && !arViewerActive.open && canUseScreenRecorder && (
        <ScreenRecorderPill language={language} />
      )}
      <RenderModal
        isOpen={isRenderModalOpen}
        onClose={() => setIsRenderModalOpen(false)}
        onOpenSettings={() => setIsApiSettingsOpen(true)}
        isLoading={isAiLoading}
        isImageLoading={isAiImageLoading}
        result={aiResult}
        imageUrl={aiImageUrl}
        imageError={aiImageError}
        analysisError={aiAnalysisError}
        blueprintUrl={aiBlueprintUrl}
        analysisModel={
          aiProviderConfig.analysisProvider === 'gemini'
            ? aiProviderConfig.geminiAnalysisModel
            : aiProviderConfig.anthropicAnalysisModel
        }
        renderModel={
          aiProviderConfig.renderProvider === 'gemini'
            ? aiProviderConfig.geminiRenderModel
            : aiProviderConfig.openaiRenderModel
        }
      />
      <ApiKeySettingsModal
        isOpen={isApiSettingsOpen}
        onClose={() => setIsApiSettingsOpen(false)}
        onSaved={(keys, cfg) => {
          setAiProviderConfig(cfg);
          setHasAiKey(Boolean(keys.gemini || keys.openai || keys.anthropic));
          setStatusMessage(
            isEnRef.current
              ? 'Saved AI Render API Key & model settings'
              : '已儲存 AI 渲染 API Key 與模型設定'
          );
        }}
      />
      <AdminConsoleModal
        isOpen={isAdminConsoleOpen && isAdmin}
        currentAdminId={currentUser?.id || ''}
        featureFlags={featureFlags}
        onChangeFeatureFlags={(next) => {
          setFeatureFlags(next);
          saveFeatureFlags(next);
          setStatusMessage(
            isEnRef.current
              ? 'Updated free-tier feature flags'
              : '已更新免費會員功能權限開關'
          );
        }}
        onClose={() => setIsAdminConsoleOpen(false)}
      />
      {showDesktopIntro && (
        <IntroThreeSplash
          isEn={language === 'en-US'}
          onComplete={() => setShowDesktopIntro(false)}
        />
      )}
      {showLanding && !arViewerActive.open && (
        <div className="fixed inset-0 z-[55] overflow-y-auto bg-white">
          {isDesktop ? (
            <DesktopLicenseGate
              onActivated={(rec) => {
                // 清除任何殘留的舊網頁版登入 session，確保桌面版權限嚴格以授權金鑰為準
                saveCurrentSession(null);
                setCurrentUser(null);
                setDesktopLicense(rec);
                setShowLanding(false);
                void sendLicenseActivatedEmail(rec);
                const isTrial = isTrialLicense(rec);
                setStatusMessage(
                  isEnRef.current
                    ? `License activated (${isTrial ? 'Trial' : 'Pro'}) for ${rec.holderName || 'user'}`
                    : `已啟用${isTrial ? '試用' : '專業版'}授權，歡迎 ${rec.holderName || '訂閱用戶'}！`
                );
              }}
            />
          ) : (
            <LandingAuthPage
              featureFlags={featureFlags}
              onAuthenticated={(user) => {
                setCurrentUser(user);
                setShowLanding(false);
                setStatusMessage(
                  isEnRef.current
                    ? `Welcome, ${user.displayName}`
                    : `歡迎回來，${user.displayName}`
                );
              }}
              onEnterAsGuest={() => {
                setShowLanding(false);
              }}
              onToggleLanguage={() =>
                setLanguage((l) => (l === 'zh-TW' ? 'en-US' : 'zh-TW'))
              }
            />
          )}
        </div>
      )}
    </div>
    </DimensionUnitContext.Provider>
    </LanguageContext.Provider>
  );
}

export default App;