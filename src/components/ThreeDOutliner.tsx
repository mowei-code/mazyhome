import React, { useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  ListTree,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  FurnitureItem,
  ImportedModelItem,
  ModelPartOverride,
} from '../types/scene';
import { useLanguage } from '../utils/i18n';

interface ThreeDOutlinerProps {
  importedModels: ImportedModelItem[];
  furnitures: FurnitureItem[];
  selectedModelId: string | null;
  selectedPartId: string | null;
  selectedFurnitureId: string | null;
  onSelectModel: (id: string | null, partId?: string | null) => void;
  onSelectFurniture: (id: string | null) => void;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
  onDeleteModel: (id: string) => void;
}

/**
 * 3D 物件與匯入 .GLB 組件清單欄（Outliner）：
 * - 顯示匯入模型並可展開查看內部子組件（Mesh）
 * - 支援單獨選取子組件，並搭配 3D Gizmo 進行位移/旋轉/縮放與獨立材質編輯
 */
export const ThreeDOutliner: React.FC<ThreeDOutlinerProps> = ({
  importedModels,
  furnitures,
  selectedModelId,
  selectedPartId,
  selectedFurnitureId,
  onSelectModel,
  onSelectFurniture,
  onUpdateModel,
  onDeleteModel,
}) => {
  const { tr, translateItemName } = useLanguage();
  const [isOpen, setIsOpen] = useState(true);
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});

  if (importedModels.length === 0 && furnitures.length === 0) {
    return null;
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="absolute left-3 top-14 z-20 flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 shadow-lg backdrop-blur-md hover:border-indigo-500"
        title={tr('展開 3D 物件與組件清單', 'Expand 3D Outliner')}
      >
        <ListTree className="h-3.5 w-3.5 text-indigo-400" />
        <span>
          {tr('組件清單', 'Outliner')} ({importedModels.length + furnitures.length})
        </span>
      </button>
    );
  }

  const activeModel = importedModels.find((m) => m.id === selectedModelId) ?? null;
  const activePartOverride: ModelPartOverride | undefined =
    activeModel && selectedPartId
      ? activeModel.partOverrides?.[selectedPartId]
      : undefined;

  const updatePartOverride = (
    model: ImportedModelItem,
    partId: string,
    patch: Partial<ModelPartOverride>
  ) => {
    const prevAll = model.partOverrides ?? {};
    const prevPart = prevAll[partId] ?? {};
    onUpdateModel(model.id, {
      partOverrides: {
        ...prevAll,
        [partId]: { ...prevPart, ...patch },
      },
    });
  };

  return (
    <div className="absolute left-3 top-14 z-20 flex max-h-[calc(100%-120px)] w-60 flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/90 text-xs shadow-2xl backdrop-blur-md">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-2.5 py-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <ListTree className="h-3.5 w-3.5 text-indigo-400" />
          <span>{tr('組件大綱清單', 'Component Outliner')}</span>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {tr('收合', 'Collapse')}
        </button>
      </div>

      <div className="ipad-scroll flex-1 space-y-1.5 overflow-y-auto p-2">
        {/* 匯入的 3D 模型與其子組件樹 */}
        {importedModels.map((model) => {
          const isModelSel = model.id === selectedModelId;
          const isExpanded = expandedModels[model.id] ?? isModelSel;
          const parts = model.parts ?? [];

          return (
            <div
              key={model.id}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-1.5"
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedModels((p) => ({
                      ...p,
                      [model.id]: !isExpanded,
                    }))
                  }
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title={tr('展開/收合子組件', 'Expand/Collapse Sub-parts')}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectModel(model.id, null)}
                  className={`flex flex-1 items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left font-medium ${
                    isModelSel && !selectedPartId
                      ? 'bg-indigo-600/30 text-indigo-100'
                      : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Box className="h-3 w-3 shrink-0 text-amber-400" />
                  <span className="truncate">{model.name}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateModel(model.id, { hidden: !model.hidden })
                  }
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title={
                    model.hidden
                      ? tr('顯示模型', 'Show Model')
                      : tr('隱藏模型', 'Hide Model')
                  }
                >
                  {model.hidden ? (
                    <EyeOff className="h-3 w-3 text-slate-500" />
                  ) : (
                    <Eye className="h-3 w-3 text-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteModel(model.id)}
                  className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                  title={tr('刪除模型', 'Delete Model')}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              {isExpanded && parts.length > 0 && (
                <div className="mt-1 space-y-0.5 border-l border-slate-800 pl-3">
                  {parts.map((part) => {
                    const isPartSel = isModelSel && selectedPartId === part.id;
                    const ov = model.partOverrides?.[part.id];
                    const partVisible = ov?.visible ?? true;
                    return (
                      <div
                        key={part.id}
                        className={`flex items-center justify-between gap-1 rounded px-1.5 py-0.5 text-[11px] ${
                          isPartSel
                            ? 'bg-indigo-600/35 text-indigo-100'
                            : 'text-slate-300 hover:bg-slate-800/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectModel(model.id, part.id)}
                          className="flex flex-1 items-center gap-1 truncate text-left"
                        >
                          <Layers className="h-2.5 w-2.5 shrink-0 text-sky-400" />
                          <span className="truncate">{part.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updatePartOverride(model, part.id, {
                              visible: !partVisible,
                            })
                          }
                          className="rounded p-0.5 text-slate-400 hover:text-white"
                          title={
                            partVisible
                              ? tr('隱藏此組件', 'Hide Part')
                              : tr('顯示此組件', 'Show Part')
                          }
                        >
                          {partVisible ? (
                            <Eye className="h-2.5 w-2.5 text-emerald-400" />
                          ) : (
                            <EyeOff className="h-2.5 w-2.5 text-slate-500" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* 單獨選取子組件時的即時編輯小卡 */}
        {activeModel && selectedPartId && (
          <div className="space-y-2 rounded-lg border border-indigo-500/40 bg-indigo-950/30 p-2">
            <div className="flex items-center justify-between">
              <span className="truncate text-[11px] font-semibold text-indigo-200">
                {tr('組件：', 'Part: ')}
                {activeModel.parts?.find((p) => p.id === selectedPartId)?.name ??
                  selectedPartId}
              </span>
              <button
                type="button"
                onClick={() =>
                  updatePartOverride(activeModel, selectedPartId, {
                    positionOffset: [0, 0, 0],
                    rotationOffset: [0, 0, 0],
                    scaleFactor: [1, 1, 1],
                    color: undefined,
                  })
                }
                className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                title={tr('重設此組件變形與顏色', 'Reset part transform & color')}
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {tr('重設', 'Reset')}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{tr('組件顏色', 'Part Color')}</span>
              <input
                type="color"
                value={activePartOverride?.color ?? '#cbd5e1'}
                onChange={(e) =>
                  updatePartOverride(activeModel, selectedPartId, {
                    color: e.target.value,
                  })
                }
                className="h-5 w-10 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div>
                <span className="text-slate-400">
                  {tr('粗糙', 'Rough')} {(activePartOverride?.roughness ?? 0.65).toFixed(2)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activePartOverride?.roughness ?? 0.65}
                  onChange={(e) =>
                    updatePartOverride(activeModel, selectedPartId, {
                      roughness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
              <div>
                <span className="text-slate-400">
                  {tr('金屬', 'Metal')} {(activePartOverride?.metalness ?? 0.1).toFixed(2)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activePartOverride?.metalness ?? 0.1}
                  onChange={(e) =>
                    updatePartOverride(activeModel, selectedPartId, {
                      metalness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* 家具快速清單 */}
        {furnitures.length > 0 && (
          <div className="space-y-1 border-t border-slate-800 pt-1.5">
            <div className="px-1 text-[10px] font-medium text-slate-400">
              {tr('室內家具', 'Furniture')} ({furnitures.length})
            </div>
            {furnitures.map((fur) => (
              <button
                key={fur.id}
                type="button"
                onClick={() => onSelectFurniture(fur.id)}
                className={`flex w-full items-center gap-1.5 truncate rounded px-2 py-1 text-left text-[11px] ${
                  fur.id === selectedFurnitureId
                    ? 'bg-emerald-600/25 text-emerald-200'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span className="truncate">{translateItemName(fur.name)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
