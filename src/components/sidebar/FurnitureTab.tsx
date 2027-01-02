import React, { useEffect, useRef, useState } from 'react';
import {
  Armchair,
  Bath,
  BedDouble,
  BookOpen,
  Box,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderTree,
  Layers,
  PackagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import {
  FURNITURE_CATEGORIES,
  FURNITURE_MATERIAL_OPTIONS,
  FURNITURE_PRESETS,
  type FurnitureCategory,
  type FurnitureItem,
  type FurnitureMaterialId,
  type FurniturePreset,
  type ImportedModelItem,
  type ModelPartInfo,
  type ModelPartOverride,
} from '../../types/scene';
import { SubMenuCard } from './SubMenuCard';
import { ColorWheelPopover } from './ColorWheelPopover';
import { ALL_ARCH_MATERIALS } from '../../utils/proceduralMaterials';
import type {
  CustomComponentCategory,
  CustomComponentItem,
} from '../../utils/customComponentsStore';
import { translateItemName, translateLabel, type AppLanguage } from '../../utils/i18n';
import { useDimensionUnit } from '../../utils/dimensionUnit';

interface FurnitureTabProps {
  language?: AppLanguage;
  pendingFurniturePreset: FurniturePreset | null;
  selectedFurniture: FurnitureItem | null;
  importedModels: ImportedModelItem[];
  selectedModelId: string | null;
  selectedPartId: string | null;
  customCategories?: CustomComponentCategory[];
  customComponents?: CustomComponentItem[];
  pendingCustomComponent?: CustomComponentItem | null;
  onSelectCustomComponent?: (item: CustomComponentItem | null) => void;
  onOpenCustomComponent?: () => void;
  onSelectFurniturePreset: (preset: FurniturePreset | null) => void;
  onUpdateFurniture: (id: string, patch: Partial<FurnitureItem>) => void;
  onDeleteFurniture: (id: string) => void;
  onImport3D: () => void;
  onSelectModel: (id: string | null, partId?: string | null) => void;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
  onDeleteModel: (id: string) => void;
}

const CATEGORY_ICONS: Record<FurnitureCategory, React.ReactNode> = {
  living: <Armchair className="h-3.5 w-3.5 text-emerald-400" />,
  bedroom: <BedDouble className="h-3.5 w-3.5 text-indigo-400" />,
  dining: <UtensilsCrossed className="h-3.5 w-3.5 text-amber-400" />,
  study: <BookOpen className="h-3.5 w-3.5 text-violet-400" />,
  bathroom: <Bath className="h-3.5 w-3.5 text-sky-400" />,
};

function findPartById(parts: ModelPartInfo[], id: string): ModelPartInfo | null {
  for (const p of parts) {
    if (p.id === id) return p;
    if (p.children) {
      const hit = findPartById(p.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * 分頁 B：設備元件（整合匯入 .GLB 模型與父子組件清單 + 4 個空間設備次目錄）
 */
export const FurnitureTab: React.FC<FurnitureTabProps> = ({
  language = 'zh-TW',
  pendingFurniturePreset,
  selectedFurniture,
  importedModels,
  selectedModelId,
  selectedPartId,
  customCategories = [],
  customComponents = [],
  pendingCustomComponent = null,
  onSelectCustomComponent,
  onOpenCustomComponent,
  onSelectFurniturePreset,
  onUpdateFurniture,
  onDeleteFurniture,
  onImport3D,
  onSelectModel,
  onUpdateModel,
  onDeleteModel,
}) => {
  const isEn = language === 'en-US';
  const { unit, step, fromCm, toCm } = useDimensionUnit();
  const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
    living: isEn ? 'Living & Entry' : '客廳玄關',
    bedroom: isEn ? 'Bedroom' : '臥室家具',
    dining: isEn ? 'Dining, Kitchen & Laundry' : '餐廚陽台',
    study: isEn ? 'Study & Office' : '書房辦公',
    bathroom: isEn ? 'Bathroom' : '衛浴設備',
  };
  const [openCat, setOpenCat] = useState<string | null>('models');
  // 預設全部收合，點擊才展開父子節點
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [partColorOpen, setPartColorOpen] = useState(false);
  const partColorBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (selectedModelId) {
      setOpenCat('models');
    }
  }, [selectedModelId]);

  // 當使用者在 3D 畫面雙擊或點擊切換子零件時，自動展開所屬模型與所有上層父節點並捲動至該標籤
  useEffect(() => {
    if (!selectedModelId || !selectedPartId) return;
    const model = importedModels.find((m) => m.id === selectedModelId);
    if (!model) return;

    const findAncestorIds = (
      nodes: ModelPartInfo[],
      targetId: string,
      path: string[] = []
    ): string[] | null => {
      for (const node of nodes) {
        if (node.id === targetId) return path;
        if (node.children?.length) {
          const found = findAncestorIds(node.children, targetId, [...path, node.id]);
          if (found) return found;
        }
      }
      return null;
    };

    const ancestors = findAncestorIds(model.parts ?? [], selectedPartId) ?? [];
    setExpandedNodes((prev) => {
      const next: Record<string, boolean> = {
        ...prev,
        [model.id]: true,
      };
      for (const ancId of ancestors) {
        next[`${model.id}:${ancId}`] = true;
      }
      return next;
    });

    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-part-node-id="${selectedModelId}:${selectedPartId}"]`
      );
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 60);
  }, [selectedModelId, selectedPartId, importedModels]);

  const activeModel =
    importedModels.find((m) => m.id === selectedModelId) ?? null;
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

  const renderPartNode = (
    model: ImportedModelItem,
    part: ModelPartInfo,
    depth: number
  ) => {
    const hasChildren = Boolean(part.children && part.children.length > 0);
    const nodeKey = `${model.id}:${part.id}`;
    const isExpanded = expandedNodes[nodeKey] ?? false;
    const isSel = selectedModelId === model.id && selectedPartId === part.id;
    const ov = model.partOverrides?.[part.id];
    const partVisible = ov?.visible ?? true;

    return (
      <div key={part.id} data-part-node-id={`${model.id}:${part.id}`}>
        <div
          className={`flex items-center justify-between gap-1 rounded px-1 py-0.5 text-[11px] transition ${
            isSel
              ? 'border border-sky-400/70 bg-sky-500/25 font-semibold text-sky-100 shadow-sm'
              : 'border border-transparent text-slate-300 hover:bg-slate-800/80'
          }`}
          style={{ paddingLeft: `${depth * 10 + 4}px` }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() =>
                setExpandedNodes((prev) => ({
                  ...prev,
                  [nodeKey]: !isExpanded,
                }))
              }
              className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white"
              title={isEn ? 'Expand/Collapse Sub-parts' : '展開/收合子組件'}
            >
              {isExpanded ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => onSelectModel(model.id, part.id)}
            className="flex flex-1 items-center gap-1 truncate text-left"
          >
            {hasChildren ? (
              <FolderTree className="h-3 w-3 shrink-0 text-amber-400" />
            ) : (
              <Layers className="h-2.5 w-2.5 shrink-0 text-sky-400" />
            )}
            <span className="truncate">{part.name}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updatePartOverride(model, part.id, { visible: !partVisible })
            }
            className="rounded p-0.5 text-slate-400 hover:text-white"
            title={
              isEn
                ? partVisible
                  ? 'Hide Part'
                  : 'Show Part'
                : partVisible
                  ? '隱藏此組件'
                  : '顯示此組件'
            }
          >
            {partVisible ? (
              <Eye className="h-3 w-3 text-emerald-400" />
            ) : (
              <EyeOff className="h-3 w-3 text-slate-500" />
            )}
          </button>
        </div>

        {hasChildren &&
          isExpanded &&
          part.children!.map((child) => renderPartNode(model, child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-2 text-xs">
      {/* 已選取設備的精簡控制卡 */}
      {selectedFurniture && (
        <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-950/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="truncate font-semibold text-emerald-200">
              {translateItemName(selectedFurniture.name, language)}
            </span>
            <button
              type="button"
              onClick={() => onDeleteFurniture(selectedFurniture.id)}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
              title={isEn ? 'Delete Component' : '刪除設備'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `W (${unit})` : `寬(${unit})`}
              </span>
              <input
                type="number"
                min={fromCm(20)}
                max={fromCm(400)}
                step={step}
                value={fromCm(selectedFurniture.widthCm)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  const cm = Number.isFinite(val) ? toCm(val) : 20;
                  onUpdateFurniture(selectedFurniture.id, {
                    widthCm: Math.max(20, Math.round(cm)),
                  });
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `D (${unit})` : `長(${unit})`}
              </span>
              <input
                type="number"
                min={fromCm(20)}
                max={fromCm(400)}
                step={step}
                value={fromCm(selectedFurniture.depthCm)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  const cm = Number.isFinite(val) ? toCm(val) : 20;
                  onUpdateFurniture(selectedFurniture.id, {
                    depthCm: Math.max(20, Math.round(cm)),
                  });
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `H (${unit})` : `高(${unit})`}
              </span>
              <input
                type="number"
                min={fromCm(20)}
                max={fromCm(300)}
                step={step}
                value={fromCm(selectedFurniture.heightCm)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  const cm = Number.isFinite(val) ? toCm(val) : 20;
                  onUpdateFurniture(selectedFurniture.id, {
                    heightCm: Math.max(20, Math.round(cm)),
                  });
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {[0, 90, 180, 270].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() =>
                  onUpdateFurniture(selectedFurniture.id, { rotationDeg: deg })
                }
                className={`rounded border py-1 text-[10px] font-mono transition ${
                  ((selectedFurniture.rotationDeg % 360) + 360) % 360 === deg
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {deg}°
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1">
            {FURNITURE_MATERIAL_OPTIONS.map((mat) => (
              <button
                key={mat.id}
                type="button"
                onClick={() =>
                  onUpdateFurniture(selectedFurniture.id, {
                    materialId: mat.id as FurnitureMaterialId,
                  })
                }
                className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] ${
                  selectedFurniture.materialId === mat.id
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: mat.color }}
                />
                <span className="truncate">{translateLabel(mat.label, language)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 內建 5 個空間設備次目錄（含使用者分配到此分類的自製元件） */}
      {FURNITURE_CATEGORIES.map((cat) => {
        const items = FURNITURE_PRESETS.filter((p) => p.category === cat.id);
        const customItems = customComponents.filter((c) => c.categoryId === cat.id);
        return (
          <SubMenuCard
            key={cat.id}
            title={CATEGORY_LABELS[cat.id]}
            icon={CATEGORY_ICONS[cat.id]}
            badge={`${items.length + customItems.length}`}
            isOpen={openCat === cat.id}
            onToggle={() => setOpenCat((prev) => (prev === cat.id ? null : cat.id))}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {items.map((preset) => {
                const isActive = pendingFurniturePreset?.type === preset.type;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() =>
                      onSelectFurniturePreset(isActive ? null : preset)
                    }
                    className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-600/25 text-emerald-100'
                        : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-[11px] font-medium leading-tight">
                      {translateLabel(preset.label, language)}
                    </span>
                    <span className="text-[9px] text-slate-500">
                      {preset.widthCm}×{preset.depthCm}cm
                    </span>
                  </button>
                );
              })}
              {customItems.map((cItem) => {
                const isActive = pendingCustomComponent?.id === cItem.id;
                return (
                  <button
                    key={cItem.id}
                    type="button"
                    onClick={() =>
                      onSelectCustomComponent?.(isActive ? null : cItem)
                    }
                    className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                      isActive
                        ? 'border-sky-400 bg-sky-600/25 text-sky-100'
                        : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-sky-500/60 hover:bg-slate-800'
                    }`}
                  >
                    <span className="w-full truncate text-[11px] font-medium leading-tight">
                      {cItem.name}
                    </span>
                    <span className="text-[9px] text-sky-400/90">
                      {isEn ? 'Custom' : '自製'} · {cItem.widthCm}×{cItem.depthCm}cm
                    </span>
                  </button>
                );
              })}
            </div>
          </SubMenuCard>
        );
      })}

      {/* 使用者自創分類次目錄 */}
      {customCategories.map((cat) => {
        const customItems = customComponents.filter((c) => c.categoryId === cat.id);
        return (
          <SubMenuCard
            key={cat.id}
            title={cat.label}
            icon={<PackagePlus className="h-3.5 w-3.5 text-sky-400" />}
            badge={`${customItems.length}`}
            isOpen={openCat === cat.id}
            onToggle={() => setOpenCat((prev) => (prev === cat.id ? null : cat.id))}
          >
            {customItems.length === 0 ? (
              <div className="py-2 text-center text-[10px] text-slate-500">
                {isEn ? 'No components in this category' : '此分類尚無元件'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {customItems.map((cItem) => {
                  const isActive = pendingCustomComponent?.id === cItem.id;
                  return (
                    <button
                      key={cItem.id}
                      type="button"
                      onClick={() =>
                        onSelectCustomComponent?.(isActive ? null : cItem)
                      }
                      className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                        isActive
                          ? 'border-sky-400 bg-sky-600/25 text-sky-100'
                          : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-sky-500/60 hover:bg-slate-800'
                      }`}
                    >
                      <span className="w-full truncate text-[11px] font-medium leading-tight">
                        {cItem.name}
                      </span>
                      <span className="text-[9px] text-sky-400/90">
                        {cItem.widthCm}×{cItem.depthCm}×{cItem.heightCm}cm
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </SubMenuCard>
        );
      })}

      {/* 快速開啟自製元件視窗按鈕 */}
      {onOpenCustomComponent && (
        <button
          type="button"
          onClick={onOpenCustomComponent}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-emerald-500/50 bg-emerald-500/10 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <PackagePlus className="h-3.5 w-3.5" />
          {isEn ? '+ Create Custom Component' : '+ 自製元件（匯入並加入分類）'}
        </button>
      )}

      {/* 匯入 .GLB 模型與父子組件清單（置於設備元件下方） */}
      <SubMenuCard
        title={isEn ? 'Imported 3D Models & Parts' : '匯入 3D 模型與組件'}
        icon={<Box className="h-3.5 w-3.5 text-amber-400" />}
        badge={`${importedModels.length}`}
        isOpen={openCat === 'models'}
        onToggle={() => setOpenCat((prev) => (prev === 'models' ? null : 'models'))}
      >
        <button
          type="button"
          onClick={onImport3D}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-600/20 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-600/35"
        >
          <Upload className="h-3.5 w-3.5" />
          {isEn ? 'Import .GLB / .FBX / .USDZ' : '匯入 .GLB / .FBX / .USDZ'}
        </button>

        {importedModels.length === 0 ? (
          <div className="py-2 text-center text-[10px] text-slate-500">
            {isEn ? 'No external 3D models imported' : '尚未匯入外部 3D 模型'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {importedModels.map((model) => {
              const isModelSel = selectedModelId === model.id;
              const isModelOpen = expandedNodes[model.id] ?? false;
              const parts = model.parts ?? [];

              return (
                <div
                  key={model.id}
                  className="rounded-md border border-slate-800 bg-slate-900/90 p-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    {parts.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNodes((p) => ({
                            ...p,
                            [model.id]: !isModelOpen,
                          }))
                        }
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        title={isEn ? 'Expand/Collapse Part Tree' : '展開/收合組件樹'}
                      >
                        {isModelOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}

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
                        isEn
                          ? model.hidden
                            ? 'Show Model'
                            : 'Hide Model'
                          : model.hidden
                            ? '顯示模型'
                            : '隱藏模型'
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
                      title={isEn ? 'Delete Model' : '刪除模型'}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  {isModelOpen && parts.length > 0 && (
                    <div className="mt-1 max-h-48 space-y-0.5 overflow-y-auto border-l border-slate-800 pl-1.5">
                      {parts.map((part) => renderPartNode(model, part, 0))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 選取整個自製元件／匯入 3D 模型時的方向角度控制 */}
        {activeModel && !selectedPartId && (
          <div className="space-y-2 rounded-md border border-sky-500/40 bg-sky-950/25 p-2">
            <div className="flex items-center justify-between">
              <span className="truncate text-[11px] font-semibold text-sky-200">
                {activeModel.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateModel(activeModel.id, {
                      rotationDeg: ((activeModel.rotationDeg || 0) + 90) % 360,
                    })
                  }
                  className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-slate-700"
                  title={isEn ? 'Rotate +90°' : '順時針旋轉 90°'}
                >
                  <RotateCw className="h-2.5 w-2.5" />
                  +90°
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateModel(activeModel.id, { rotationDeg: 0 })
                  }
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                  title={isEn ? 'Reset 0°' : '歸零 0°'}
                >
                  0°
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                {isEn ? 'Direction Angle (°)' : '方向角度 (°)'}
              </span>
              <input
                type="number"
                min={-360}
                max={360}
                step={5}
                value={Math.round(activeModel.rotationDeg || 0)}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isFinite(v)) return;
                  onUpdateModel(activeModel.id, {
                    rotationDeg: Math.round(((v % 360) + 360) % 360),
                  });
                }}
                className="w-24 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
          </div>
        )}

        {/* 單獨選取父組件或子組件時的精簡屬性控制 */}
        {activeModel && selectedPartId && (
          <div className="space-y-2 rounded-md border border-indigo-500/40 bg-indigo-950/30 p-2">
            <div className="flex items-center justify-between">
              <span className="truncate text-[11px] font-semibold text-indigo-200">
                {isEn ? 'Part: ' : '組件：'}
                {findPartById(activeModel.parts ?? [], selectedPartId)?.name ??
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
                    materialId: undefined,
                    uvScale: undefined,
                    bumpScale: undefined,
                    roughness: undefined,
                    metalness: undefined,
                  })
                }
                className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {isEn ? 'Reset' : '重設'}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {isEn ? 'Part Color' : '組件顏色'}
              </span>
              <div className="flex items-center gap-1.5">
                {['#ffffff', '#d6cfc2', '#7c5338', '#1e293b'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      updatePartOverride(activeModel, selectedPartId, {
                        color: hex,
                        materialId: '',
                      })
                    }
                    className="h-4 w-4 rounded border border-slate-600 transition hover:scale-110"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
                <button
                  ref={partColorBtnRef}
                  type="button"
                  onClick={() => setPartColorOpen((v) => !v)}
                  className="h-5 w-8 cursor-pointer rounded border border-slate-600 p-0.5 shadow-inner transition hover:border-indigo-400"
                  style={{ backgroundColor: activePartOverride?.color ?? '#cbd5e1' }}
                  title={isEn ? 'Open Color Picker' : '開啟色盤'}
                />
              </div>
              {partColorOpen && (
                <ColorWheelPopover
                  color={activePartOverride?.color ?? '#cbd5e1'}
                  anchorEl={partColorBtnRef.current}
                  isEn={isEn}
                  onChange={(hex) =>
                    updatePartOverride(activeModel, selectedPartId, {
                      color: hex,
                      materialId: '',
                    })
                  }
                  onClose={() => setPartColorOpen(false)}
                />
              )}
            </div>

            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? 'Part Material' : '組件材質紋理'}
              </span>
              <select
                value={activePartOverride?.materialId ?? ''}
                onChange={(e) => {
                  const mid = e.target.value;
                  if (!mid) {
                    updatePartOverride(activeModel, selectedPartId, {
                      materialId: '',
                    });
                    return;
                  }
                  const preset = ALL_ARCH_MATERIALS.find((m) => m.id === mid);
                  if (preset) {
                    updatePartOverride(activeModel, selectedPartId, {
                      materialId: preset.id,
                      color: preset.baseColor,
                      roughness: preset.defaultRoughness,
                      metalness: preset.metalness,
                      bumpScale: preset.bumpScale,
                    });
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] text-slate-200"
              >
                <option value="">
                  {isEn ? 'Original / Solid Color' : '原始貼圖 / 純色'}
                </option>
                {ALL_ARCH_MATERIALS.map((mat) => (
                  <option key={mat.id} value={mat.id}>
                    {translateLabel(mat.label, language)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div>
                <span className="text-slate-400">
                  {isEn ? 'Roughness ' : '粗糙 '}
                  {(activePartOverride?.roughness ?? 0.65).toFixed(2)}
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
                  {isEn ? 'Metalness ' : '金屬 '}
                  {(activePartOverride?.metalness ?? 0.1).toFixed(2)}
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
      </SubMenuCard>
    </div>
  );
};
