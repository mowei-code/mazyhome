import React from 'react';
import {
  Building2,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  Sliders,
} from 'lucide-react';
import type {
  AppMode,
  CirculationPreset,
  FloorLevel,
  LightConfig,
  OpeningItem,
  OpeningPreset,
  Point2D,
  Shape2DItem,
  VerticalItem,
  WallMaterialPreset,
  WallSettings,
} from '../types/scene';
import { InspectorTab } from './sidebar/InspectorTab';
import { LibraryTab } from './sidebar/LibraryTab';
import { StructureTab } from './sidebar/StructureTab';

export type SidebarTab = 'inspector' | 'library' | 'structure';

interface RightSidebarProps {
  isOpen: boolean;
  activeTab: SidebarTab;
  appMode: AppMode;
  onToggleOpen: (open: boolean) => void;
  onChangeTab: (tab: SidebarTab) => void;
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  selectedShape: Shape2DItem | null;
  selectedOpening: OpeningItem | null;
  selectedCirculation: VerticalItem | null;
  wallSettings: WallSettings;
  lightConfig: LightConfig;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  onChangeLightConfig: (patch: Partial<LightConfig>) => void;
  onUpdateShape: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateShapePoints: (id: string, points: Point2D[], commit: boolean) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onConvertToWall: () => void;
  onClearWallOpenings: (wallId: string) => void;
  onUpdateOpening: (id: string, patch: Partial<OpeningItem>) => void;
  onDeleteOpening: (id: string) => void;
  onUpdateCirculation: (id: string, patch: Partial<VerticalItem>) => void;
  onDeleteCirculation: (id: string) => void;
  onChangeWallSettings: (patch: Partial<WallSettings>) => void;
  onApplyWallPreset: (preset: WallMaterialPreset) => void;
  onSelectOpeningPreset: (preset: OpeningPreset | null) => void;
  onSelectCirculationPreset: (preset: CirculationPreset | null) => void;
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
  onSelectOutlineShape: (id: string) => void;
  onSelectOutlineOpening: (id: string) => void;
  onSelectOutlineCirculation: (id: string) => void;
}

/**
 * 固定式右側專業檢查器與元件庫側邊欄（不遮擋 3D 畫布，支援一鍵收合與三分頁切換）
 */
export const RightSidebar: React.FC<RightSidebarProps> = ({
  isOpen,
  activeTab,
  appMode,
  onToggleOpen,
  onChangeTab,
  floors,
  activeFloorId,
  showAllFloors,
  shapes,
  openings,
  circulations,
  selectedShape,
  selectedOpening,
  selectedCirculation,
  wallSettings,
  lightConfig,
  pendingOpeningPreset,
  pendingCirculationPreset,
  onChangeLightConfig,
  onUpdateShape,
  onUpdateShapePoints,
  onDuplicateSelected,
  onDeleteSelected,
  onConvertToWall,
  onClearWallOpenings,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateCirculation,
  onDeleteCirculation,
  onChangeWallSettings,
  onApplyWallPreset,
  onSelectOpeningPreset,
  onSelectCirculationPreset,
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
  onSelectOutlineShape,
  onSelectOutlineOpening,
  onSelectOutlineCirculation,
}) => {
  if (!isOpen) {
    return (
      <div className="flex shrink-0 flex-col items-center border-l border-slate-800 bg-slate-900/90 px-1.5 py-2.5">
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-200 transition hover:border-indigo-500 hover:text-white"
          title="展開右側編輯與屬性側邊欄"
        >
          <PanelRightOpen className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const hasSelection = Boolean(
    selectedShape || selectedOpening || selectedCirculation
  );

  const wallOpenings = selectedShape
    ? openings.filter((o) => o.wallId === selectedShape.id)
    : [];

  return (
    <aside className="flex min-h-0 w-[300px] shrink-0 flex-col overflow-hidden border-l border-slate-800 bg-slate-900/95">
      {/* 頂部分頁切換列與收合按鈕 */}
      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-slate-800 px-2 py-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-lg bg-slate-950/80 p-1 text-[11px]">
          <button
            type="button"
            onClick={() => onChangeTab('inspector')}
            className={`relative flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition ${
              activeTab === 'inspector'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="h-3 w-3" />
            <span>屬性</span>
            {hasSelection && activeTab !== 'inspector' && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('library')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition ${
              activeTab === 'library'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3 w-3" />
            <span>元件庫</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('structure')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition ${
              activeTab === 'structure'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>樓層</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="收合側邊欄（加大畫布視野）"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      {/* 內容滾動區 */}
      <div className="ipad-scroll min-h-0 flex-1 overflow-y-auto p-3 pb-10">
        {activeTab === 'inspector' && (
          <InspectorTab
            selectedShape={selectedShape}
            selectedOpening={selectedOpening}
            selectedCirculation={selectedCirculation}
            floors={floors}
            wallOpenings={wallOpenings}
            lightConfig={lightConfig}
            onChangeLightConfig={onChangeLightConfig}
            onUpdateShape={onUpdateShape}
            onUpdateShapePoints={onUpdateShapePoints}
            onDuplicateSelected={onDuplicateSelected}
            onDeleteSelected={onDeleteSelected}
            onConvertToWall={onConvertToWall}
            onClearWallOpenings={onClearWallOpenings}
            onUpdateOpening={onUpdateOpening}
            onDeleteOpening={onDeleteOpening}
            onUpdateCirculation={onUpdateCirculation}
            onDeleteCirculation={onDeleteCirculation}
          />
        )}

        {activeTab === 'library' && (
          <>
            {appMode !== 'architecture' && (
              <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                提示：目前為「一般造型模式」，放置門窗或樓梯需先切換至「建築格局」或先建立牆體。
              </div>
            )}
            <LibraryTab
              wallSettings={wallSettings}
              pendingOpeningPreset={pendingOpeningPreset}
              pendingCirculationPreset={pendingCirculationPreset}
              onChangeSettings={onChangeWallSettings}
              onApplyPreset={onApplyWallPreset}
              onSelectOpeningPreset={onSelectOpeningPreset}
              onSelectCirculationPreset={onSelectCirculationPreset}
            />
          </>
        )}

        {activeTab === 'structure' && (
          <StructureTab
            floors={floors}
            activeFloorId={activeFloorId}
            showAllFloors={showAllFloors}
            shapes={shapes}
            openings={openings}
            circulations={circulations}
            selectedId={selectedShape?.id ?? null}
            selectedOpeningId={selectedOpening?.id ?? null}
            selectedCirculationId={selectedCirculation?.id ?? null}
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
            onSelectOutlineShape={onSelectOutlineShape}
            onSelectOutlineOpening={onSelectOutlineOpening}
            onSelectOutlineCirculation={onSelectOutlineCirculation}
          />
        )}
      </div>
    </aside>
  );
};
