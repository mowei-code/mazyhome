import React from 'react';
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
}) => {
  if (!isOpen) {
    return (
      <div className="flex shrink-0 flex-col items-center border-l border-slate-800 bg-slate-900/90 px-1.5 py-2.5">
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
    <aside className="flex min-h-0 w-[292px] shrink-0 flex-col overflow-hidden border-l border-slate-800 bg-slate-900/95">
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
            selectedModel={
              importedModels.find((m) => m.id === selectedModelId) ?? null
            }
            selectedPartId={selectedPartId}
            wallSettings={wallSettings}
            onUpdateShape={onUpdateShape}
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
