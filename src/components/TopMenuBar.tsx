import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  BookOpen,
  Box,
  Building2,
  ChevronDown,
  ChevronRight,
  Columns2,
  Compass,
  Copy,
  Download,
  DraftingCompass,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Footprints,
  Globe,
  Group,
  History,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Info,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  Moon,
  PenTool,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Scan,
  Scissors,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  AppMode,
  DimensionUnit,
  DrawTool,
  ViewMode,
  WallSettings,
} from '../types/scene';
import type { SidebarTab } from './RightSidebar';
import type { RefImageData } from '../services/aiService';
import type { TourConfig } from './TourController';
import {
  isTrialLicense,
  maskLicenseKey,
  type LicenseRecord,
} from '../utils/licenseStore';
import {
  I18N,
  type AppLanguage,
  type ThemeMode,
} from '../utils/i18n';
import versionInfo from '../version.json';

export type AlignAction =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'centerH'
  | 'centerV'
  | 'distributeH'
  | 'distributeV';

interface TopMenuBarProps {
  appMode: AppMode;
  viewMode: ViewMode;
  showGrid: boolean;
  showAxes: boolean;
  showCompass: boolean;
  snapEnabled: boolean;
  snapStep: number;
  dimensionUnit: DimensionUnit;
  themeMode: ThemeMode;
  language: AppLanguage;
  wallSettings: WallSettings;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasCopied?: boolean;
  selectedCount: number;
  hasModel: boolean;
  isExporting: 'glb' | 'usdz' | null;
  onSwitchMode: (mode: AppMode) => void;
  onSwitchViewMode: (mode: ViewMode) => void;
  onNewProject: () => void;
  onOpenProject: () => void;
  onRestoreDraft: () => void;
  onSaveProject: () => void;
  onImport2D: () => void;
  onImport3D: () => void;
  onExportDXF: () => void;
  onExportSVG: () => void;
  onExportPNG: () => void;
  onExportGLB: () => void;
  onExportUSDZ: () => void;
  onResetCanvas: () => void;
  onSelectAll: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onResetOrigin: () => void;
  onFitAll: () => void;
  onMoveToFront: () => void;
  onMoveToBack: () => void;
  onAlign: (action: AlignAction) => void;
  onHideSelected: () => void;
  onUnhideLast?: () => void;
  onShowAll: () => void;
  hiddenCount?: number;
  onDeleteSelected: () => void;
  onSelectTool: (tool: DrawTool) => void;
  onToggleCompass: () => void;
  onToggleSnap: () => void;
  onChangeSnapStep: (step: number) => void;
  onChangeDimensionUnit: (unit: DimensionUnit) => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onToggleLanguage: () => void;
  onOpenSidebarTab: (tab: SidebarTab) => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onChangeWallSettings: (patch: Partial<WallSettings>) => void;
  onRunAiRender: (params: {
    prompt: string;
    refImage1: RefImageData | null;
    refImage2: RefImageData | null;
  }) => void;
  onOpenApiSettings: () => void;
  hasAiKey?: boolean;
  onOpenAbout: () => void;
  onOpenUserGuide?: () => void;
  desktopLicense?: LicenseRecord | null;
  onOpenWebAR: () => void;
  onOpenExportModal: () => void;
  isExportModalOpen?: boolean;
  onOpenBlueprintExport?: () => void;
  onOpenFloorplanImport: () => void;
  isFloorplanImportOpen?: boolean;
  canUseArExport?: boolean;
  canUseFloorplanTo3d?: boolean;
  canUseBlueprintExport?: boolean;
  isAdmin?: boolean;
  currentUserLabel?: string;
  onOpenAdminConsole?: () => void;
  onOpenLanding?: () => void;
  onLogout?: () => void;
  onOpenCustomComponent?: () => void;
  tourConfig?: TourConfig;
  onChangeTourConfig?: (patch: Partial<TourConfig>) => void;
}

type OpenMenu = 'file' | 'edit' | 'tools' | 'library' | 'ai' | 'settings' | 'about' | null;

/**
 * 頂部 CAD 下拉式主選單（參考 D:\Gemini\mazydesign 導覽配置，整合檔案/編輯/工具/家具庫/AI渲染/環境設定/關於）
 */
export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  appMode,
  viewMode,
  showGrid,
  showAxes,
  showCompass,
  snapEnabled,
  snapStep,
  dimensionUnit,
  themeMode,
  language,
  wallSettings,
  canUndo,
  canRedo,
  hasSelection,
  hasCopied = false,
  selectedCount,
  hasModel,
  isExporting,
  onSwitchMode,
  onSwitchViewMode,
  onNewProject,
  onOpenProject,
  onRestoreDraft,
  onSaveProject,
  onImport2D,
  onImport3D,
  onExportDXF,
  onExportSVG,
  onExportPNG,
  onExportGLB,
  onExportUSDZ,
  onResetCanvas,
  onSelectAll,
  onUndo,
  onRedo,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onGroup,
  onUngroup,
  onResetOrigin,
  onFitAll,
  onMoveToFront,
  onMoveToBack,
  onAlign,
  onHideSelected,
  onUnhideLast,
  onShowAll,
  hiddenCount = 0,
  onDeleteSelected,
  onSelectTool,
  onToggleCompass,
  onToggleSnap,
  onChangeSnapStep,
  onChangeDimensionUnit,
  onChangeThemeMode,
  onToggleLanguage,
  onOpenSidebarTab,
  onToggleGrid,
  onToggleAxes,
  onChangeWallSettings,
  onRunAiRender,
  onOpenApiSettings,
  hasAiKey = false,
  onOpenAbout: _onOpenAbout,
  onOpenUserGuide,
  desktopLicense = null,
  onOpenWebAR,
  onOpenExportModal,
  isExportModalOpen = false,
  onOpenBlueprintExport,
  onOpenFloorplanImport,
  isFloorplanImportOpen = false,
  canUseArExport = true,
  canUseFloorplanTo3d = true,
  canUseBlueprintExport = true,
  isAdmin = false,
  currentUserLabel,
  onOpenAdminConsole,
  onOpenLanding,
  onLogout,
  onOpenCustomComponent,
  tourConfig,
  onChangeTourConfig,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [toolsSubmenu, setToolsSubmenu] = useState<'tour' | null>(null);
  const [settingsSubmenu, setSettingsSubmenu] = useState<'snap' | 'unit' | null>(
    null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const t = I18N[language];
  const isEn = language === 'en-US';

  // AI 渲染下拉面板狀態（對照 D:\Gemini\mazydesign）
  const [aiPrompt, setAiPrompt] = useState('');
  const [refImage1, setRefImage1] = useState<RefImageData | null>(null);
  const [refImage2, setRefImage2] = useState<RefImageData | null>(null);
  const [isListening, setIsListening] = useState(false);
  const refInput1 = useRef<HTMLInputElement>(null);
  const refInput2 = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  const handleSelectRefImage = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<RefImageData | null>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const [meta, b64] = result.split(',');
      if (b64) {
        const mimeType = meta.match(/data:(.*?);/)?.[1] || file.type || 'image/png';
        setter({ data: b64, mimeType });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop?.();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(
        isEn
          ? 'Voice input is not supported in this browser.'
          : '目前瀏覽器不支援語音輸入功能。'
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'zh-TW';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setAiPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const menuBtnCls = (active: boolean) =>
    `flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition whitespace-nowrap ${
      active
        ? 'bg-indigo-600/30 text-indigo-200'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  const itemCls =
    'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <header className="relative z-40 flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-2.5 py-1 backdrop-blur-md">
      {/* 左側：品牌標誌 + 版號 + 模式切換 */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenLanding}
          className="flex items-center gap-2 rounded-lg transition hover:opacity-85"
          title={isEn ? 'Back to MazyHome Intro / Sign In' : '返回品牌 3D 首頁 / 登入頁'}
        >
          <img
            src="./mazylab-logo.png"
            alt="MazyHome"
            className="h-7 w-7 shrink-0 object-contain"
          />
          <div className="hidden xl:flex xl:items-center">
            <span className="text-xs font-semibold leading-none tracking-wide text-white">
              MazyHome
            </span>
          </div>
        </button>

        <div className="flex shrink-0 items-center rounded-lg border border-slate-700/80 bg-slate-950/70 p-0.5 text-[11px]">
          {canUseArExport && (
            <button
              type="button"
              onClick={onOpenExportModal}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-0.5 font-medium transition ${
                isExportModalOpen
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title={
                isEn
                  ? 'One-click Export 3D / AR Model (GLB, USDZ, OBJ, FBX, DAE)'
                  : '一鍵匯出 3D / AR 模型（GLB / USDZ / OBJ / FBX / DAE）'
              }
            >
              <Download className="h-3 w-3 shrink-0" />
              <span>{isEn ? 'AR Export' : 'AR 輸出'}</span>
            </button>
          )}
          {canUseFloorplanTo3d && (
            <button
              type="button"
              onClick={onOpenFloorplanImport}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-0.5 font-medium transition ${
                isFloorplanImportOpen
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title={
                isEn
                  ? 'Import Floor Plan Ink Line & Generate 3D Perspective'
                  : '匯入平面墨線圖，生成牆體、門窗與家具 3D 透視'
              }
            >
              <DraftingCompass className="h-3 w-3 shrink-0" />
              <span>{isEn ? 'Plan→3D' : '墨線轉3D'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onSwitchMode(appMode === 'architecture' ? 'shape' : 'architecture')
            }
            className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 font-medium transition ${
              appMode === 'architecture'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title={
              isEn
                ? 'Toggle Architecture Direct Wall Mode'
                : '切換建築格局直接畫牆模式'
            }
          >
            <Building2 className="h-3 w-3 shrink-0" />
            {t.modeArch}
          </button>
        </div>
      </div>

      {/* 中央：CAD 下拉式主選單 */}
      <nav ref={navRef} className="flex flex-wrap items-center gap-0.5">
        {/* 檔案 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
            className={menuBtnCls(openMenu === 'file')}
          >
            <span>{t.navFile}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'file' && (
            <div className="absolute left-0 top-8 z-50 w-64 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onNewProject();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'New Project' : '新增專案'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+N</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenProject();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'Open Project (.json)' : '開啟專案 (.json)'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+O</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreDraft();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <History className="h-3.5 w-3.5 text-emerald-400" />
                  {isEn ? 'Restore Last Draft' : '恢復上次草稿'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveProject();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Save className="h-3.5 w-3.5 text-indigo-400" />
                  {isEn ? 'Save Project (.json)' : '儲存專案 (.json)'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+S</span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              {canUseFloorplanTo3d && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenFloorplanImport();
                    setOpenMenu(null);
                  }}
                  className={itemCls}
                >
                  <span className="flex items-center gap-2">
                    <DraftingCompass className="h-3.5 w-3.5 text-sky-400" />
                    {isEn ? 'Floor Plan Ink Line → 3D' : '匯入平面墨線圖轉 3D'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onImport2D();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Upload className="h-3.5 w-3.5 text-amber-400" />
                  {isEn ? 'Import 2D (.dxf / .svg)' : '匯入 2D (.dxf / .svg)'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+I</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onImport3D();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Box className="h-3.5 w-3.5 text-amber-400" />
                  {isEn
                    ? 'Import 3D (.glb / .fbx / .usdz)'
                    : '匯入 3D (.glb / .fbx / .usdz)'}
                </span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              {onOpenBlueprintExport && canUseBlueprintExport && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenBlueprintExport();
                    setOpenMenu(null);
                  }}
                  className={itemCls}
                >
                  <span className="flex items-center gap-2 font-medium text-sky-300">
                    <Printer className="h-3.5 w-3.5 text-sky-400" />
                    {isEn
                      ? 'Export Blueprint Sheet (A3/A4 PDF)...'
                      : '專業工程圖紙輸出 (A3/A4 PDF)...'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onExportDXF();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-slate-400" />
                  {isEn ? 'Export 2D CAD (.dxf)' : '匯出 2D CAD (.dxf)'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+E</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportSVG();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-slate-400" />
                  {isEn ? 'Export 2D Vector (.svg)' : '匯出 2D 向量 (.svg)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportPNG();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                  {isEn ? 'Export Floorplan (.png)' : '匯出 2D 平面圖 (.png)'}
                </span>
              </button>
              <button
                type="button"
                disabled={!hasModel || isExporting !== null}
                onClick={() => {
                  onExportGLB();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-indigo-400" />
                  {isEn ? 'Export 3D Model (.glb)' : '匯出 3D 模型 (.glb)'}
                </span>
              </button>
              <button
                type="button"
                disabled={!hasModel || isExporting !== null}
                onClick={() => {
                  onExportUSDZ();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'Export AR Model (.usdz)' : '匯出 AR 模型 (.usdz)'}
                </span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                onClick={() => {
                  onResetCanvas();
                  setOpenMenu(null);
                }}
                className={`${itemCls} text-rose-300 hover:bg-rose-500/15`}
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isEn ? 'Reset Canvas' : '重置畫布'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 編輯 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
            className={menuBtnCls(openMenu === 'edit')}
          >
            <span>{t.navEdit}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'edit' && (
            <div className="absolute left-0 top-8 z-50 w-60 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onSelectAll();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Select All' : '全選'}</span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+A</span>
              </button>
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  onUndo();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Undo2 className="h-3.5 w-3.5" />
                  {isEn ? 'Undo' : '復原'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+Z</span>
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={() => {
                  onRedo();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Redo2 className="h-3.5 w-3.5" />
                  {isEn ? 'Redo' : '重做'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+Y</span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onCut();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Scissors className="h-3.5 w-3.5" />
                  {isEn ? 'Cut' : '剪下'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+X</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onCopy();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5" />
                  {isEn ? 'Copy' : '複製'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+C</span>
              </button>
              <button
                type="button"
                disabled={!hasCopied}
                onClick={() => {
                  onPaste();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'Paste' : '貼上'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+V</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onDuplicate();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-emerald-400" />
                  {isEn ? 'Duplicate' : '再製'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+D</span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                disabled={selectedCount < 2}
                onClick={() => {
                  onGroup();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Group className="h-3.5 w-3.5 text-indigo-400" />
                  {isEn ? 'Group' : '建立群組'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+G</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onUngroup();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Ungroup className="h-3.5 w-3.5 text-indigo-400" />
                  {isEn ? 'Ungroup' : '解散群組'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+U</span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                onClick={() => {
                  onResetOrigin();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Home className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'Reset to Origin' : '回到原點'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+Alt+O</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFitAll();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Scan className="h-3.5 w-3.5 text-emerald-400" />
                  {isEn ? 'Zoom to Fit' : '全覽模式'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+Alt+F</span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <div className="px-2 py-0.5 text-[10px] text-slate-400">
                {isEn ? 'Align & Distribute' : '對齊與等距分佈'}
              </div>
              <div className="grid grid-cols-4 gap-1 px-1 py-1">
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('left');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Left' : '靠左對齊'}
                >
                  <AlignStartVertical className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('centerH');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Center (H)' : '水平置中'}
                >
                  <AlignCenterVertical className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('right');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Right' : '靠右對齊'}
                >
                  <AlignEndVertical className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 3}
                  onClick={() => {
                    onAlign('distributeH');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Distribute Horizontally' : '水平等距分佈'}
                >
                  <AlignHorizontalDistributeCenter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('top');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Top' : '靠上對齊'}
                >
                  <AlignStartHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('centerV');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Middle (V)' : '垂直置中'}
                >
                  <AlignCenterHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 2}
                  onClick={() => {
                    onAlign('bottom');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Align Bottom' : '靠下對齊'}
                >
                  <AlignEndHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedCount < 3}
                  onClick={() => {
                    onAlign('distributeV');
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-center rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  title={isEn ? 'Distribute Vertically' : '垂直等距分佈'}
                >
                  <AlignVerticalDistributeCenter className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onMoveToFront();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                  {isEn ? 'Bring to Front' : '置前'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+]</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onMoveToBack();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  {isEn ? 'Send to Back' : '置後'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+[</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onHideSelected();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <EyeOff className="h-3.5 w-3.5" />
                  {isEn ? 'Hide' : '隱藏'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Ctrl+H</span>
              </button>
              {onUnhideLast && (
                <button
                  type="button"
                  disabled={hiddenCount === 0}
                  onClick={() => {
                    onUnhideLast();
                    setOpenMenu(null);
                  }}
                  className={itemCls}
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-3.5 w-3.5 text-sky-400" />
                    {isEn ? 'Restore Last Hidden' : '恢復上一個隱藏'}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={hiddenCount === 0}
                onClick={() => {
                  onShowAll();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Eye className="h-3.5 w-3.5" />
                  {isEn
                    ? `Show All Hidden${hiddenCount > 0 ? ` (${hiddenCount})` : ''}`
                    : `恢復全部顯示${hiddenCount > 0 ? ` (${hiddenCount})` : ''}`}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Shift+Ctrl+H
                </span>
              </button>

              <div className="my-1 h-px bg-slate-800" />

              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  onDeleteSelected();
                  setOpenMenu(null);
                }}
                className={`${itemCls} text-rose-300 hover:bg-rose-500/15`}
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  {isEn ? 'Delete' : '刪除'}
                </span>
                <span className="font-mono text-[10px]">Del</span>
              </button>
            </div>
          )}
        </div>

        {/* 工具 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setToolsSubmenu(null);
              setOpenMenu((m) => (m === 'tools' ? null : 'tools'));
            }}
            className={menuBtnCls(openMenu === 'tools')}
          >
            <span>{t.navTools}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'tools' && (
            <div className="absolute left-0 top-8 z-50 w-56 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
              {(
                [
                  ['select', isEn ? 'Select (Arrow)' : '選擇 (箭頭)', 'V'],
                  ['polygon', isEn ? 'Wall / Polyline' : '牆體 / 折線', 'W / L'],
                  ['freehand', isEn ? 'Freehand Curve' : '自由曲線', 'F'],
                  ['arc', isEn ? 'Arc' : '圓弧線', 'A'],
                  ['rectangle', isEn ? 'Rectangle' : '矩形', 'R'],
                  ['circle', isEn ? 'Circle' : '圓形', 'C'],
                  ['semicircle', isEn ? 'Semicircle' : '半圓形', ''],
                  ['pentagon', isEn ? 'Pentagon' : '正五邊形', 'P'],
                  ['hexagon', isEn ? 'Hexagon' : '正六邊形', ''],
                  ['star', isEn ? 'Star' : '五角星', ''],
                ] as [DrawTool, string, string][]
              ).map(([toolId, label, shortcut]) => (
                <button
                  key={toolId}
                  type="button"
                  onClick={() => {
                    onSelectTool(toolId);
                    setOpenMenu(null);
                  }}
                  className={itemCls}
                >
                  <span>{label}</span>
                  {shortcut && (
                    <span className="font-mono text-[10px] text-slate-400">
                      {shortcut}
                    </span>
                  )}
                </button>
              ))}
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  onSelectTool('text');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Type className="h-3.5 w-3.5 text-sky-400" />
                  {isEn ? 'Text Note' : '文字註解'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">T</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTool('dimension');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Dimension Line' : '尺寸標註線'}</span>
                <span className="font-mono text-[10px] text-slate-400">D</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTool('leader');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Leader Callout' : '引線標註'}</span>
                <span className="font-mono text-[10px] text-slate-400">M</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleCompass();
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span className="flex items-center gap-2">
                  <Compass className="h-3.5 w-3.5 text-amber-400" />
                  {showCompass
                    ? isEn
                      ? '✓ 2D Compass (On)'
                      : '✓ 右上角指南針 (開)'
                    : isEn
                      ? '2D Compass (Off)'
                      : '右上角指南針 (關)'}
                </span>
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  onToggleSnap();
                  setOpenMenu(null);
                }}
                onMouseEnter={() => setToolsSubmenu(null)}
                className={itemCls}
              >
                <span>
                  {snapEnabled
                    ? isEn
                      ? '✓ Grid Snap Enabled'
                      : '✓ 格線粘住已開啟'
                    : isEn
                      ? 'Enable Grid Snap'
                      : '開啟格線粘住'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">G</span>
              </button>
              {tourConfig && onChangeTourConfig && (
                <>
                  <div className="my-1 h-px bg-slate-800" />
                  <div
                    className="relative"
                    onMouseEnter={() => setToolsSubmenu('tour')}
                    onMouseLeave={() => setToolsSubmenu(null)}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setToolsSubmenu((s) => (s === 'tour' ? null : 'tour'))
                      }
                      className={itemCls}
                    >
                      <span className="flex items-center gap-2">
                        <Footprints className="h-3.5 w-3.5 text-sky-400" />
                        <span>
                          {tourConfig.active
                            ? isEn
                              ? '✓ 3D Tour (On)'
                              : '✓ 3D 導覽 (進行中)'
                            : isEn
                              ? '3D Tour'
                              : '3D 導覽'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="font-mono text-[10px] text-slate-400">
                          N
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      </span>
                    </button>

                    {toolsSubmenu === 'tour' && (
                      <div className="absolute left-full top-0 z-50 ml-1 w-60 rounded-xl border border-slate-700 bg-slate-900/95 p-2.5 shadow-2xl backdrop-blur-md">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                            <Footprints className="h-3.5 w-3.5 text-sky-400" />
                            {isEn ? '3D Tour Controls' : '3D 導覽控制'}
                          </span>
                          <div className="flex items-center gap-1">
                            {tourConfig.active && (
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeTourConfig({
                                    resetNonce: tourConfig.resetNonce + 1,
                                  })
                                }
                                className="flex items-center justify-center rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:border-sky-400 hover:text-sky-300"
                                title={
                                  isEn ? 'Reset to Front' : '回到作品前方'
                                }
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onChangeTourConfig({
                                  active: !tourConfig.active,
                                })
                              }
                              className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                                tourConfig.active
                                  ? 'bg-sky-500 text-white hover:bg-sky-400'
                                  : 'bg-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              {tourConfig.active
                                ? isEn
                                  ? 'On (N)'
                                  : '進行中 (N)'
                                : isEn
                                  ? 'Off (N)'
                                  : '已關閉 (N)'}
                            </button>
                          </div>
                        </div>

                        <div className="mb-2">
                          <span className="mb-1 block text-[10px] font-medium text-slate-400">
                            {isEn ? 'Camera View' : '視角切換'}
                          </span>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeTourConfig({
                                  active: true,
                                  perspective: 'first-person',
                                })
                              }
                              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                tourConfig.perspective === 'first-person'
                                  ? 'border-sky-400 bg-sky-600/25 text-sky-200'
                                  : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <User className="h-3 w-3" />
                              {isEn ? '1st Person' : '第一人稱'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeTourConfig({
                                  active: true,
                                  perspective: 'third-person',
                                })
                              }
                              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                tourConfig.perspective === 'third-person'
                                  ? 'border-sky-400 bg-sky-600/25 text-sky-200'
                                  : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <Users className="h-3 w-3" />
                              {isEn ? '3rd Person' : '第三人稱'}
                            </button>
                          </div>
                        </div>

                        <div className="mb-2">
                          <span className="mb-1 block text-[10px] font-medium text-slate-400">
                            {isEn ? 'Motion Mode' : '操作模式'}
                          </span>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeTourConfig({
                                  active: true,
                                  motionMode: 'walk',
                                })
                              }
                              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                tourConfig.motionMode === 'walk'
                                  ? 'border-emerald-400 bg-emerald-600/25 text-emerald-200'
                                  : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <Footprints className="h-3 w-3" />
                              {isEn ? 'Walk' : '走路'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeTourConfig({
                                  active: true,
                                  motionMode: 'look',
                                })
                              }
                              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                tourConfig.motionMode === 'look'
                                  ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                                  : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <Eye className="h-3 w-3" />
                              {isEn ? 'Look' : '環視'}
                            </button>
                          </div>
                        </div>

                        <div className="border-t border-slate-800 pt-1.5 text-[10px] leading-relaxed text-slate-400">
                          {isEn
                            ? 'Shortcut N: toggle tour · WASD to move · Drag to look'
                            : '熱鍵 N 開關導覽 · WASD 移動 · 滑鼠拖曳轉向'}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* 設備元件庫 */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((m) => (m === 'library' ? null : 'library'))
            }
            className={menuBtnCls(openMenu === 'library')}
          >
            <span>{t.navLibrary}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'library' && (
            <div className="absolute left-0 top-8 z-50 w-44 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('furniture');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Components & .GLB' : '設備元件與 .GLB'}</span>
              </button>
              {onOpenCustomComponent && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenCustomComponent();
                    setOpenMenu(null);
                  }}
                  className={itemCls}
                >
                  <span>{isEn ? 'Custom Component (.GLB/.USDZ)' : '自製元件'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('openings');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Doors, Windows & Stairs' : '門窗與電梯樓梯'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('structure');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Walls & Floors' : '結構牆體與樓層'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('roof-ceiling');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Ceiling & Roof' : '天花板與屋頂'}</span>
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('materials');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Materials & Textures' : '材質與紋理'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSidebarTab('lighting');
                  setOpenMenu(null);
                }}
                className={itemCls}
              >
                <span>{isEn ? 'Lighting & Spots' : '光線與燈源'}</span>
              </button>
            </div>
          )}
        </div>

        {/* AI 渲染（下拉式提示詞 + 語音 + 兩張參考圖面板） */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((m) => (m === 'ai' ? null : 'ai'))
            }
            className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition ${
              openMenu === 'ai'
                ? 'bg-amber-500/25 text-amber-200'
                : 'text-amber-300 hover:bg-amber-500/15'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.navAiRender}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {openMenu === 'ai' && (
            <div className="absolute left-0 top-8 z-50 w-80 space-y-3 rounded-2xl border border-slate-700 bg-slate-900/95 p-3.5 shadow-2xl backdrop-blur-md">
              {/* 提示詞輸入 + 語音按鈕 */}
              <div className="relative">
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={t.aiPlaceholder}
                  className="h-24 w-full resize-none rounded-xl border border-slate-700/80 bg-slate-950/90 p-2.5 pr-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleVoiceInput();
                  }}
                  className={`absolute right-2 top-2 rounded-full p-1.5 transition ${
                    isListening
                      ? 'animate-pulse bg-rose-500 text-white shadow'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-sky-300'
                  }`}
                  title={isEn ? 'Voice input design prompt' : '語音輸入設計需求'}
                >
                  {isListening ? (
                    <Mic className="h-4 w-4" />
                  ) : (
                    <MicOff className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* 參考圖 1（風格） */}
              <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
                <label className="block text-[10px] font-bold tracking-wider text-slate-400">
                  {t.aiRefStyle}
                </label>
                <div
                  onClick={() => refInput1.current?.click()}
                  className="group relative flex aspect-video cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/70 transition hover:border-sky-500/70"
                >
                  {refImage1 ? (
                    <>
                      <img
                        src={`data:${refImage1.mimeType};base64,${refImage1.data}`}
                        alt="參考圖 1"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRefImage1(null);
                        }}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/80 text-white opacity-0 transition group-hover:opacity-100"
                        title={isEn ? 'Remove reference image 1' : '移除參考圖 1'}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <ImagePlus className="h-6 w-6 text-slate-500 transition group-hover:text-sky-400" />
                  )}
                  <input
                    ref={refInput1}
                    type="file"
                    accept="image/png, image/jpeg, image/webp, image/heic, image/heif"
                    className="hidden"
                    onChange={(e) => handleSelectRefImage(e, setRefImage1)}
                  />
                </div>
              </div>

              {/* 參考圖 2（材質） */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold tracking-wider text-slate-400">
                  {t.aiRefMat}
                </label>
                <div
                  onClick={() => refInput2.current?.click()}
                  className="group relative flex aspect-video cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/70 transition hover:border-sky-500/70"
                >
                  {refImage2 ? (
                    <>
                      <img
                        src={`data:${refImage2.mimeType};base64,${refImage2.data}`}
                        alt="參考圖 2"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRefImage2(null);
                        }}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/80 text-white opacity-0 transition group-hover:opacity-100"
                        title={isEn ? 'Remove reference image 2' : '移除參考圖 2'}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <ImagePlus className="h-6 w-6 text-slate-500 transition group-hover:text-sky-400" />
                  )}
                  <input
                    ref={refInput2}
                    type="file"
                    accept="image/png, image/jpeg, image/webp, image/heic, image/heif"
                    className="hidden"
                    onChange={(e) => handleSelectRefImage(e, setRefImage2)}
                  />
                </div>
              </div>

              {/* 產生 AI 渲染按鈕 */}
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onRunAiRender({
                    prompt: aiPrompt,
                    refImage1,
                    refImage2,
                  });
                }}
                className="w-full rounded-xl bg-gradient-to-r from-sky-500 via-emerald-500 to-orange-500 py-2.5 text-xs font-bold tracking-wider text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"
              >
                {t.aiGenerate}
              </button>
            </div>
          )}
        </div>

        {/* 環境設定 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setSettingsSubmenu(null);
              setOpenMenu((m) => (m === 'settings' ? null : 'settings'));
            }}
            className={menuBtnCls(openMenu === 'settings')}
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.navSettings}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'settings' && (
            <div className="absolute right-0 top-8 z-50 w-56 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
              {/* 介面主題：白天 / 黑夜 / 跟隨系統 */}
              <div className="px-2 pb-1.5 pt-1">
                <div className="mb-1.5 text-[10px] font-semibold text-slate-400">
                  {t.themeLabel}
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-700/80 bg-slate-950/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode('light')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition ${
                      themeMode === 'light'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                    title={t.themeLight}
                  >
                    <Sun className="h-3 w-3" />
                    <span>{language === 'en-US' ? 'Light' : '白天'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode('dark')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition ${
                      themeMode === 'dark'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                    title={t.themeDark}
                  >
                    <Moon className="h-3 w-3" />
                    <span>{language === 'en-US' ? 'Dark' : '黑夜'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode('system')}
                    className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition ${
                      themeMode === 'system'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                    title={t.themeSystem}
                  >
                    <Monitor className="h-3 w-3" />
                    <span>{language === 'en-US' ? 'Auto' : '系統'}</span>
                  </button>
                </div>
              </div>

              <div className="my-1 border-t border-slate-800" />

              <button
                type="button"
                onClick={() => {
                  onToggleGrid();
                }}
                className={itemCls}
              >
                <span>{showGrid ? `✓ ${t.grid3d}` : t.grid3d}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleAxes();
                }}
                className={itemCls}
              >
                <span>{showAxes ? `✓ ${t.axes}` : t.axes}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeWallSettings({
                    showDimensions: !wallSettings.showDimensions,
                  })
                }
                className={itemCls}
              >
                <span>
                  {wallSettings.showDimensions
                    ? `✓ ${t.dimsAndAngles}`
                    : t.dimsAndAngles}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeWallSettings({
                    cornerSnap: !wallSettings.cornerSnap,
                  })
                }
                className={itemCls}
              >
                <span>
                  {wallSettings.cornerSnap ? `✓ ${t.cornerSnap}` : t.cornerSnap}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeWallSettings({
                    showLowerFloorRef: !wallSettings.showLowerFloorRef,
                  })
                }
                className={itemCls}
              >
                <span>
                  {wallSettings.showLowerFloorRef
                    ? `✓ ${t.lowerFloorRef}`
                    : t.lowerFloorRef}
                </span>
              </button>

              <div className="my-1 border-t border-slate-800" />

              {/* 格線黏住 + 格線單位次選單 */}
              <div
                className="relative"
                onMouseEnter={() => setSettingsSubmenu('snap')}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSettingsSubmenu((s) => (s === 'snap' ? null : 'snap'))
                  }
                  className={itemCls}
                >
                  <span>
                    {snapEnabled
                      ? `✓ ${t.snapGrid} (${snapStep}m)`
                      : t.snapGridOff}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {settingsSubmenu === 'snap' && (
                  <div className="absolute right-full top-0 z-50 mr-1 w-56 rounded-xl border border-slate-700 bg-slate-900/95 p-2.5 shadow-2xl backdrop-blur-md">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-200">
                        {isEn ? 'Grid Unit Settings' : '格線單位設定'}
                      </span>
                      <button
                        type="button"
                        onClick={onToggleSnap}
                        className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                          snapEnabled
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {snapEnabled ? (isEn ? 'On' : '已開啟') : isEn ? 'Off' : '已關閉'}
                      </button>
                    </div>

                    <div className="mb-2 grid grid-cols-3 gap-1">
                      {[0.1, 0.25, 0.5, 1, 5, 10].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => {
                            onChangeSnapStep(step);
                            if (!snapEnabled) onToggleSnap();
                          }}
                          className={`rounded border px-1.5 py-1 text-[10px] font-mono transition ${
                            Math.abs(snapStep - step) < 0.001
                              ? 'border-indigo-500 bg-indigo-600/30 text-indigo-100'
                              : 'border-slate-700/80 bg-slate-800/70 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {step} m
                        </button>
                      ))}
                    </div>

                    <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{isEn ? 'Custom Step' : '自訂間距'}</span>
                      <span className="font-mono text-sky-300">{snapStep} m</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(
                        ((Math.log10(Math.max(0.1, snapStep)) + 1) / 3) * 100
                      )}
                      onChange={(e) => {
                        const pct = parseInt(e.target.value, 10) / 100;
                        const raw = Math.pow(10, -1 + pct * 3);
                        const rounded =
                          raw < 1
                            ? Number(raw.toFixed(2))
                            : raw < 10
                              ? Number(raw.toFixed(1))
                              : Math.round(raw);
                        onChangeSnapStep(Math.min(100, Math.max(0.1, rounded)));
                        if (!snapEnabled) onToggleSnap();
                      }}
                      className="w-full accent-indigo-500"
                    />
                    <div className="mt-0.5 flex justify-between font-mono text-[9px] text-slate-500">
                      <span>0.1m</span>
                      <span>1m</span>
                      <span>10m</span>
                      <span>100m</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 尺寸標記線工具單位（公制 / 英制次選單） */}
              <div
                className="relative"
                onMouseEnter={() => setSettingsSubmenu('unit')}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSettingsSubmenu((s) => (s === 'unit' ? null : 'unit'))
                  }
                  className={itemCls}
                >
                  <span>
                    {t.dimUnit} (
                    {dimensionUnit === 'in' || dimensionUnit === 'ft'
                      ? `${t.imperial} ${dimensionUnit}`
                      : `${t.metric} ${dimensionUnit}`}
                    )
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {settingsSubmenu === 'unit' && (
                  <div className="absolute right-full top-0 z-50 mr-1 w-48 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md">
                    <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                      {isEn ? 'Metric' : '公制 (Metric)'}
                    </div>
                    {(
                      [
                        { id: 'cm', label: isEn ? 'Centimeters (cm)' : '公分 (cm)' },
                        { id: 'm', label: isEn ? 'Meters (m)' : '公尺 (m)' },
                        { id: 'mm', label: isEn ? 'Millimeters (mm)' : '公釐 (mm)' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => onChangeDimensionUnit(u.id)}
                        className={itemCls}
                      >
                        <span>
                          {dimensionUnit === u.id ? `✓ ${u.label}` : u.label}
                        </span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-800" />
                    <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                      {isEn ? 'Imperial' : '英制 (Imperial)'}
                    </div>
                    {(
                      [
                        { id: 'in', label: isEn ? 'Inches (in)' : '英吋 (in)' },
                        { id: 'ft', label: isEn ? 'Feet (ft)' : '英尺 (ft)' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => onChangeDimensionUnit(u.id)}
                        className={itemCls}
                      >
                        <span>
                          {dimensionUnit === u.id ? `✓ ${u.label}` : u.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isAdmin && onOpenAdminConsole && (
                <>
                  <div className="my-1 h-px bg-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAdminConsole();
                      setSettingsSubmenu(null);
                      setOpenMenu(null);
                    }}
                    className={`${itemCls} text-amber-300 hover:bg-amber-500/15`}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Shield className="h-3.5 w-3.5 text-amber-400" />
                      {isEn ? 'Admin Console' : '後台管理'}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* 關於（小巧下拉資訊卡片，點旁邊自動收合，對照 mazydesign 樣式） */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setSettingsSubmenu(null);
              setOpenMenu((m) => (m === 'about' ? null : 'about'));
            }}
            className={menuBtnCls(openMenu === 'about')}
          >
            <Info className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden md:inline">{t.navAbout}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {openMenu === 'about' && (
            <div className="absolute right-0 top-8 z-50 w-64 space-y-2.5 rounded-2xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <img
                  src="./mazylab-logo.png"
                  alt="MazyHome"
                  className="h-8 w-8 shrink-0 object-contain"
                />
                <div>
                  <h3 className="text-xs font-bold tracking-wide text-slate-100">
                    MazyHome
                  </h3>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    {language === 'en-US'
                      ? 'AI Powered 3D Space'
                      : 'AI 空間設計與建模'}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-800 pt-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">
                    {language === 'en-US' ? 'Developer' : '軟體開發'}
                  </span>
                  <span className="font-medium text-slate-200">
                    {versionInfo.studio}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">
                    {language === 'en-US' ? 'Build Date' : '開發日期'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-200">
                    {versionInfo.buildDate}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">
                    {language === 'en-US' ? 'Version' : '開發版本'}
                  </span>
                  <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                    v{versionInfo.version}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">
                    {language === 'en-US' ? 'Email' : '聯絡郵箱'}
                  </span>
                  <a
                    href={`mailto:${versionInfo.email}`}
                    className="truncate text-[10px] text-sky-400 hover:underline"
                  >
                    {versionInfo.email}
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-center text-[10px] text-slate-400">
                {versionInfo.copyright}
              </div>

              {desktopLicense && (
                <div className="space-y-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-2 text-[10px]">
                  <div className="flex items-center justify-between font-semibold text-emerald-300">
                    <span>
                      {language === 'en-US' ? 'License' : '授權狀態'}
                    </span>
                    <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] text-emerald-200">
                      {isTrialLicense(desktopLicense)
                        ? language === 'en-US'
                          ? 'Activated · Trial'
                          : '已啟用 · 試用'
                        : language === 'en-US'
                          ? 'Activated · Pro'
                          : '已啟用 · 專業版'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">
                      {language === 'en-US' ? 'Key' : '金鑰'}
                    </span>
                    <span className="font-mono text-sky-300">
                      {maskLicenseKey(desktopLicense.key)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">
                      {language === 'en-US' ? 'Exp' : '到期'}
                    </span>
                    <span className="font-mono">
                      {new Date(desktopLicense.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              )}

              {onOpenUserGuide && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenUserGuide();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-sky-500"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>
                    {language === 'en-US'
                      ? 'Visual User Guide'
                      : '完整圖文操作手冊'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* AI 渲染 API 設定齒輪按鈕 */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onOpenApiSettings();
          }}
          className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-300 transition hover:border-sky-500/70 hover:bg-slate-800 hover:text-white"
          title={t.apiSettingsTooltip}
        >
          <Settings className="h-3.5 w-3.5" />
          <span
            className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ${
              hasAiKey ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
        </button>

        {/* 地球儀圖示：切換中英文版（系統名稱、選單、瀏覽器標籤標題） */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onToggleLanguage();
          }}
          className="flex h-7 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-sky-500/70 hover:bg-slate-800 hover:text-white"
          title={t.langToggleTooltip}
        >
          <Globe className="h-3.5 w-3.5 text-sky-400" />
          <span>{language === 'zh-TW' ? 'EN' : '中'}</span>
        </button>
      </nav>

      {/* 右側：2D / 2D/3D / 3D 視圖切換膠囊 + WebAR + 全螢幕 */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div
          className="flex items-center rounded-full border border-slate-700/80 bg-slate-950/90 p-0.5 text-[11px]"
          role="group"
          aria-label="畫布視圖模式切換"
        >
          <button
            type="button"
            onClick={() => onSwitchViewMode('2d')}
            className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition ${
              viewMode === '2d'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PenTool className="h-3 w-3" />
            2D
          </button>
          <button
            type="button"
            onClick={() => onSwitchViewMode('split')}
            className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition ${
              viewMode === 'split'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Columns2 className="h-3 w-3" />
            2D/3D
          </button>
          <button
            type="button"
            onClick={() => onSwitchViewMode('3d')}
            className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition ${
              viewMode === '3d'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="h-3 w-3" />
            3D
          </button>
        </div>

        {currentUserLabel && onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex h-7 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 text-[10px] text-slate-300 transition hover:bg-slate-700 hover:text-white"
            title={
              isEn
                ? `Sign out (${currentUserLabel})`
                : `登出 (${currentUserLabel})`
            }
          >
            <LogOut className="h-3 w-3" />
          </button>
        )}

        {canUseArExport && (
          <button
            type="button"
            onClick={onOpenWebAR}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-600/20 text-sky-200 transition hover:bg-sky-600/35"
            title={
              isEn
                ? 'AR View — WebAR Mobile Preview / Export AR'
                : 'AR 預覽 — WebAR 手機預覽連線 / 匯出 AR'
            }
            aria-label={t.arPreview}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M2 10.5C2 9.1 3.1 8 4.5 8h15C20.9 8 22 9.1 22 10.5v4c0 1.4-1.1 2.5-2.5 2.5h-4.1c-.9 0-1.7-.5-2.1-1.3l-.6-1.2a.8.8 0 0 0-1.4 0l-.6 1.2c-.4.8-1.2 1.3-2.1 1.3H4.5C3.1 17 2 15.9 2 14.5v-4Z" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
          title={
            isEn
              ? isFullscreen
                ? 'Exit Fullscreen'
                : 'Fullscreen'
              : isFullscreen
                ? '退出全螢幕'
                : '全螢幕模式'
          }
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
};
