import React, { useRef, useState } from 'react';
import {
  Armchair,
  Building2,
  DoorOpen,
  Home,
  Lightbulb,
  Palette,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import type {
  CirculationPreset,
  FloorLevel,
  FurnitureItem,
  FurniturePreset,
  ImportedModelItem,
  LightConfig,
  OpeningItem,
  OpeningPreset,
  Point2D,
  SceneLightItem,
  SceneLightType,
  Shape2DItem,
  VerticalItem,
  WallMaterialPreset,
  WallSettings,
} from '../types/scene';
import { FurnitureTab } from './sidebar/FurnitureTab';
import { LightingTab } from './sidebar/LightingTab';
import { MaterialsTab } from './sidebar/MaterialsTab';
import { OpeningsCirculationTab } from './sidebar/OpeningsCirculationTab';
import { RoofCeilingTab } from './sidebar/RoofCeilingTab';
import { StructureWallTab } from './sidebar/StructureWallTab';
import { I18N, type AppLanguage } from '../utils/i18n';
import type { TourConfig } from './TourController';
import type { PendingMaterialPaint } from '../utils/toolCursors';
import type {
  CustomComponentCategory,
  CustomComponentItem,
} from '../utils/customComponentsStore';

export type SidebarTab =
  | 'structure'
  | 'openings'
  | 'furniture'
  | 'roof-ceiling'
  | 'materials'
  | 'lighting';

interface RightSidebarProps {
  language?: AppLanguage;
  isOpen: boolean;
  activeTab: SidebarTab;
  onToggleOpen: (open: boolean) => void;
  onChangeTab: (tab: SidebarTab) => void;
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  selectedShape: Shape2DItem | null;
  selectedOpening: OpeningItem | null;
  selectedCirculation: VerticalItem | null;
  selectedFurniture: FurnitureItem | null;
  importedModels: ImportedModelItem[];
  selectedModelId: string | null;
  selectedPartId: string | null;
  wallSettings: WallSettings;
  lightConfig: LightConfig;
  sceneLights: SceneLightItem[];
  selectedLightId: string | null;
  showLightHelpers?: boolean;
  onToggleLightHelpers?: () => void;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  pendingFurniturePreset: FurniturePreset | null;
  onChangeLightConfig: (patch: Partial<LightConfig>) => void;
  onAddLight: (type: SceneLightType) => void;
  onSelectLight: (id: string | null, gizmo?: 'translate' | 'rotate' | 'scale') => void;
  onUpdateLight: (id: string, patch: Partial<SceneLightItem>) => void;
  onDeleteLight: (id: string) => void;
  onUpdateShape: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateShapePoints: (id: string, points: Point2D[], commit: boolean) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onConvertToWall: () => void;
  onUpdateOpening: (id: string, patch: Partial<OpeningItem>) => void;
  onDeleteOpening: (id: string) => void;
  onUpdateCirculation: (id: string, patch: Partial<VerticalItem>) => void;
  onDeleteCirculation: (id: string) => void;
  onUpdateFurniture: (id: string, patch: Partial<FurnitureItem>) => void;
  onDeleteFurniture: (id: string) => void;
  onImport3D: () => void;
  onSelectModel: (id: string | null, partId?: string | null) => void;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
  onDeleteModel: (id: string) => void;
  onChangeWallSettings: (patch: Partial<WallSettings>) => void;
  onApplyWallPreset: (preset: WallMaterialPreset) => void;
  onSelectOpeningPreset: (preset: OpeningPreset | null) => void;
  onSelectCirculationPreset: (preset: CirculationPreset | null) => void;
  onSelectFurniturePreset: (preset: FurniturePreset | null) => void;
  onSelectFloor: (id: string) => void;
  onAddFloor: () => void;
  onDuplicateFloorUp: () => void;
  onAddBasement: () => void;
  onToggleFloorVisible: (id: string) => void;
  onDeleteFloor: (id: string) => void;
  onUpdateFloor: (id: string, patch: Partial<FloorLevel>) => void;
  onToggleShowAllFloors: () => void;
  onGenerateSlabForActiveFloor: () => void;
  onStartDrawFloorZone: () => void;
  tourConfig: TourConfig;
  onChangeTourConfig: (patch: Partial<TourConfig>) => void;
  pendingMaterialPaint?: PendingMaterialPaint | null;
  onSelectMaterialPaint?: (paint: PendingMaterialPaint | null) => void;
  customCategories?: CustomComponentCategory[];
  customComponents?: CustomComponentItem[];
  pendingCustomComponent?: CustomComponentItem | null;
  onSelectCustomComponent?: (item: CustomComponentItem | null) => void;
  onOpenCustomComponent?: () => void;
}

/**
 * 極簡化固定式右側控制板（292px 緊湊寬度 + 4 大核心分類分頁 + 可折疊次目錄）
 */
export const RightSidebar: React.FC<RightSidebarProps> = ({
  language = 'zh-TW',
  isOpen,
  activeTab,
  onToggleOpen,
  onChangeTab,
  floors,
  activeFloorId,
  showAllFloors,
  selectedShape,
  selectedOpening,
  selectedCirculation,
  selectedFurniture,
  importedModels,
  selectedModelId,
  selectedPartId,
  wallSettings,
  lightConfig,
  sceneLights,
  selectedLightId,
  showLightHelpers = true,
  onToggleLightHelpers,
  pendingOpeningPreset,
  pendingCirculationPreset,
  pendingFurniturePreset,
  onChangeLightConfig,
  onAddLight,
  onSelectLight,
  onUpdateLight,
  onDeleteLight,
  onUpdateShape,
  onUpdateShapePoints,
  onDuplicateSelected,
  onDeleteSelected,
  onConvertToWall,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateCirculation,
  onDeleteCirculation,
  onUpdateFurniture,
  onDeleteFurniture,
  onImport3D,
  onSelectModel,
  onUpdateModel,
  onDeleteModel,
  onChangeWallSettings,
  onApplyWallPreset,
  onSelectOpeningPreset,
  onSelectCirculationPreset,
  onSelectFurniturePreset,
  onSelectFloor,
  onAddFloor,
  onDuplicateFloorUp,
  onAddBasement,
  onToggleFloorVisible,
  onDeleteFloor,
  onUpdateFloor,
  onToggleShowAllFloors,
  onGenerateSlabForActiveFloor,
  onStartDrawFloorZone,
  tourConfig,
  onChangeTourConfig,
  pendingMaterialPaint = null,
  onSelectMaterialPaint,
  customCategories = [],
  customComponents = [],
  pendingCustomComponent = null,
  onSelectCustomComponent,
  onOpenCustomComponent,
}) => {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const swipeStartRef = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);

  if (!isOpen) {
    return (
      <div className="relative flex shrink-0 flex-col items-center border-l border-slate-800 bg-slate-900/90 px-1.5 py-2.5">
        <div
          role="button"
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            swipeStartRef.current = { pointerId: e.pointerId, startX: e.clientX, moved: false };
          }}
          onPointerMove={(e) => {
            if (!swipeStartRef.current || swipeStartRef.current.pointerId !== e.pointerId) return;
            const dx = e.clientX - swipeStartRef.current.startX;
            if (Math.abs(dx) > 6) swipeStartRef.current.moved = true;
            if (dx < -45) {
              swipeStartRef.current = null;
              onToggleOpen(true);
            }
          }}
          onPointerUp={() => {
            if (swipeStartRef.current && !swipeStartRef.current.moved) {
              onToggleOpen(true);
            }
            swipeStartRef.current = null;
          }}
          onPointerCancel={() => {
            swipeStartRef.current = null;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onToggleOpen(true);
          }}
          className="group absolute -left-3.5 top-1/2 z-30 flex h-24 w-6 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center"
          title={
            language === 'en-US'
              ? 'Drag left or tap to expand panel'
              : '向左滑動或點擊展開控制板'
          }
        >
          <span className="h-14 w-1.5 rounded-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.45)] transition group-hover:w-2 group-hover:bg-white" />
        </div>
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-200 transition hover:border-indigo-500 hover:text-white"
          title={
            language === 'en-US'
              ? 'Expand Architecture & Component Panel'
              : '展開建築屬性與元件控制板'
          }
        >
          <PanelRightOpen className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const activeFloor = floors.find((f) => f.id === activeFloorId) ?? floors[0];
  const t = I18N[language];

  const tabs: {
    id: SidebarTab;
    label: string;
    icon: React.ReactNode;
    activeClass: string;
  }[] = [
    {
      id: 'structure',
      label: t.tabStructure,
      icon: <Building2 className="h-3.5 w-3.5" />,
      activeClass: 'bg-sky-600 text-white shadow-sm',
    },
    {
      id: 'openings',
      label: t.tabOpenings,
      icon: <DoorOpen className="h-3.5 w-3.5" />,
      activeClass: 'bg-amber-600 text-white shadow-sm',
    },
    {
      id: 'furniture',
      label: t.tabFurniture,
      icon: <Armchair className="h-3.5 w-3.5" />,
      activeClass: 'bg-emerald-600 text-white shadow-sm',
    },
    {
      id: 'roof-ceiling',
      label: t.tabRoof,
      icon: <Home className="h-3.5 w-3.5" />,
      activeClass: 'bg-indigo-600 text-white shadow-sm',
    },
    {
      id: 'materials',
      label: language === 'en-US' ? 'Materials' : '材質紋理',
      icon: <Palette className="h-3.5 w-3.5" />,
      activeClass: 'bg-pink-600 text-white shadow-sm',
    },
    {
      id: 'lighting',
      label: language === 'en-US' ? 'Lighting' : '光線燈源',
      icon: <Lightbulb className="h-3.5 w-3.5" />,
      activeClass: 'bg-yellow-600 text-white shadow-sm',
    },
  ];

  return (
    <aside
      style={{
        transform: dragOffsetX > 0 ? `translateX(${dragOffsetX}px)` : undefined,
        transition: dragOffsetX === 0 ? 'transform 160ms ease-out' : 'none',
      }}
      className="relative flex min-h-0 w-[292px] shrink-0 flex-col overflow-visible border-l border-slate-800 bg-slate-900/95"
    >
      {/* 左側白色拉把：滑鼠或手指觸控向右滑動即可收合面板 */}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          swipeStartRef.current = { pointerId: e.pointerId, startX: e.clientX, moved: false };
        }}
        onPointerMove={(e) => {
          if (!swipeStartRef.current || swipeStartRef.current.pointerId !== e.pointerId) return;
          const dx = Math.max(0, e.clientX - swipeStartRef.current.startX);
          if (dx > 5) swipeStartRef.current.moved = true;
          setDragOffsetX(Math.min(240, dx));
        }}
        onPointerUp={(e) => {
          if (!swipeStartRef.current || swipeStartRef.current.pointerId !== e.pointerId) return;
          const dx = e.clientX - swipeStartRef.current.startX;
          swipeStartRef.current = null;
          setDragOffsetX(0);
          if (dx > 60) {
            onToggleOpen(false);
          }
        }}
        onPointerCancel={() => {
          swipeStartRef.current = null;
          setDragOffsetX(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onToggleOpen(false);
        }}
        className="group absolute -left-3.5 top-1/2 z-30 flex h-24 w-6 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center"
        title={
          language === 'en-US'
            ? 'Swipe right to collapse panel'
            : '向右滑動即可收合右側屬性面板'
        }
      >
        <span className="h-14 w-1.5 rounded-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.45)] transition group-hover:w-2 group-hover:bg-white" />
      </div>
      {/* 第一層：6 個核心圖示分類分頁（3x2 整齊排列）+ 右上角收合按鈕 */}
      <div className="flex shrink-0 items-center gap-1 border-b border-slate-800 px-1.5 py-1.5">
        <div className="grid flex-1 grid-cols-3 gap-0.5 rounded-lg bg-slate-950/90 p-0.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-md py-1 text-[10px] font-medium transition ${
                activeTab === tab.id
                  ? tab.activeClass
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span className="leading-none">{tab.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title={language === 'en-US' ? 'Collapse Panel' : '收合控制板'}
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      {/* 第二層：可折疊次目錄內容滾動區（支援 iPad 觸控順暢滑動） */}
      <div className="ipad-scroll min-h-0 flex-1 overflow-y-auto p-2.5 pb-10">
        {activeTab === 'structure' && (
          <StructureWallTab
            language={language}
            floors={floors}
            activeFloorId={activeFloorId}
            showAllFloors={showAllFloors}
            selectedShape={selectedShape}
            wallSettings={wallSettings}
            lightConfig={lightConfig}
            onSelectFloor={onSelectFloor}
            onAddFloor={onAddFloor}
            onDuplicateFloorUp={onDuplicateFloorUp}
            onAddBasement={onAddBasement}
            onToggleFloorVisible={onToggleFloorVisible}
            onDeleteFloor={onDeleteFloor}
            onUpdateFloor={onUpdateFloor}
            onToggleShowAllFloors={onToggleShowAllFloors}
            onGenerateSlabForActiveFloor={onGenerateSlabForActiveFloor}
            onStartDrawFloorZone={onStartDrawFloorZone}
            onChangeWallSettings={onChangeWallSettings}
            onApplyWallPreset={onApplyWallPreset}
            onUpdateShape={onUpdateShape}
            onUpdateShapePoints={onUpdateShapePoints}
            onDuplicateSelected={onDuplicateSelected}
            onDeleteSelected={onDeleteSelected}
            onConvertToWall={onConvertToWall}
            onChangeLightConfig={onChangeLightConfig}
          />
        )}

        {activeTab === 'openings' && (
          <OpeningsCirculationTab
            language={language}
            floors={floors}
            pendingOpeningPreset={pendingOpeningPreset}
            pendingCirculationPreset={pendingCirculationPreset}
            selectedOpening={selectedOpening}
            selectedCirculation={selectedCirculation}
            onSelectOpeningPreset={onSelectOpeningPreset}
            onSelectCirculationPreset={onSelectCirculationPreset}
            onUpdateOpening={onUpdateOpening}
            onDeleteOpening={onDeleteOpening}
            onUpdateCirculation={onUpdateCirculation}
            onDeleteCirculation={onDeleteCirculation}
            tourConfig={tourConfig}
            onChangeTourConfig={onChangeTourConfig}
          />
        )}

        {activeTab === 'furniture' && (
          <FurnitureTab
            language={language}
            pendingFurniturePreset={pendingFurniturePreset}
            selectedFurniture={selectedFurniture}
            importedModels={importedModels}
            selectedModelId={selectedModelId}
            selectedPartId={selectedPartId}
            customCategories={customCategories}
            customComponents={customComponents}
            pendingCustomComponent={pendingCustomComponent}
            onSelectCustomComponent={onSelectCustomComponent}
            onOpenCustomComponent={onOpenCustomComponent}
            onSelectFurniturePreset={onSelectFurniturePreset}
            onUpdateFurniture={onUpdateFurniture}
            onDeleteFurniture={onDeleteFurniture}
            onImport3D={onImport3D}
            onSelectModel={onSelectModel}
            onUpdateModel={onUpdateModel}
            onDeleteModel={onDeleteModel}
          />
        )}

        {activeTab === 'roof-ceiling' && activeFloor && (
          <RoofCeilingTab
            language={language}
            floors={floors}
            activeFloor={activeFloor}
            onUpdateFloor={onUpdateFloor}
          />
        )}

        {activeTab === 'materials' && (
          <MaterialsTab
            selectedShape={selectedShape}
            selectedOpening={selectedOpening}
            selectedFurniture={selectedFurniture}
            selectedModel={
              importedModels.find((m) => m.id === selectedModelId) ?? null
            }
            selectedPartId={selectedPartId}
            wallSettings={wallSettings}
            pendingMaterialPaint={pendingMaterialPaint}
            onSelectMaterialPaint={onSelectMaterialPaint}
            onUpdateShape={onUpdateShape}
            onUpdateOpening={onUpdateOpening}
            onUpdateFurniture={onUpdateFurniture}
            onUpdateModel={onUpdateModel}
            onChangeWallSettings={onChangeWallSettings}
          />
        )}

        {activeTab === 'lighting' && (
          <LightingTab
            lightConfig={lightConfig}
            sceneLights={sceneLights}
            selectedLightId={selectedLightId}
            showLightHelpers={showLightHelpers}
            onToggleLightHelpers={onToggleLightHelpers}
            onChangeLightConfig={onChangeLightConfig}
            onAddLight={onAddLight}
            onSelectLight={onSelectLight}
            onUpdateLight={onUpdateLight}
            onDeleteLight={onDeleteLight}
          />
        )}
      </div>
    </aside>
  );
};
