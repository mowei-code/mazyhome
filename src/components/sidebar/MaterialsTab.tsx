import React, { useMemo, useState } from 'react';
import { Paintbrush, Palette, RotateCcw, Sliders, Sparkles, X } from 'lucide-react';
import type {
  FurnitureItem,
  ImportedModelItem,
  MaterialKind,
  OpeningItem,
  Shape2DItem,
  WallSettings,
} from '../../types/scene';
import { FURNITURE_MATERIAL_OPTIONS } from '../../types/scene';
import {
  ALL_ARCH_MATERIALS,
  findMaterialPreset,
  type ProceduralMaterialPreset,
} from '../../utils/proceduralMaterials';
import { useLanguage } from '../../utils/i18n';
import type { PendingMaterialPaint } from '../../utils/toolCursors';

interface MaterialsTabProps {
  selectedShape: Shape2DItem | null;
  selectedOpening?: OpeningItem | null;
  selectedFurniture?: FurnitureItem | null;
  selectedModel: ImportedModelItem | null;
  selectedPartId: string | null;
  wallSettings: WallSettings;
  pendingMaterialPaint?: PendingMaterialPaint | null;
  onSelectMaterialPaint?: (paint: PendingMaterialPaint | null) => void;
  onUpdateShape: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateOpening?: (id: string, patch: Partial<OpeningItem>) => void;
  onUpdateFurniture?: (id: string, patch: Partial<FurnitureItem>) => void;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
  onChangeWallSettings: (patch: Partial<WallSettings>) => void;
}

type MatFilter = 'all' | 'wood' | 'stone' | 'wall' | 'metal-fabric';

const QUICK_SWATCHES = [
  '#ffffff',
  '#f1f5f9',
  '#cbd5e1',
  '#64748b',
  '#1e293b',
  '#d6cfc2',
  '#c28f5c',
  '#7c5338',
  '#b84a39',
  '#c9a66b',
  '#38bdf8',
  '#1e3a5f',
];

function getMatFilterGroup(m: ProceduralMaterialPreset): MatFilter {
  if (
    m.id.includes('wood') ||
    m.id === 'wood-grille' ||
    m.id === 'wall-wood-partition'
  ) {
    return 'wood';
  }
  if (
    m.id.includes('marble') ||
    m.id.includes('terrazzo') ||
    m.id.includes('slate') ||
    m.id.includes('mosaic')
  ) {
    return 'stone';
  }
  if (
    m.category === 'metal' ||
    m.category === 'fabric' ||
    m.id.includes('metal') ||
    m.id.includes('glass')
  ) {
    return 'metal-fabric';
  }
  return 'wall';
}

export const MaterialsTab: React.FC<MaterialsTabProps> = ({
  selectedShape,
  selectedOpening = null,
  selectedFurniture = null,
  selectedModel,
  selectedPartId,
  wallSettings,
  pendingMaterialPaint = null,
  onSelectMaterialPaint,
  onUpdateShape,
  onUpdateOpening,
  onUpdateFurniture,
  onUpdateModel,
  onChangeWallSettings,
}) => {
  const { tr, translateLabel, translateItemName } = useLanguage();
  const [filter, setFilter] = useState<MatFilter>('all');

  const uniqueMaterials = useMemo(() => {
    const seen = new Set<string>();
    return ALL_ARCH_MATERIALS.filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, []);

  const filteredMaterials = useMemo(() => {
    if (filter === 'all') return uniqueMaterials;
    return uniqueMaterials.filter((m) => getMatFilterGroup(m) === filter);
  }, [uniqueMaterials, filter]);

  const activePartOverride =
    selectedModel && selectedPartId
      ? selectedModel.partOverrides?.[selectedPartId]
      : undefined;

  const targetMode: 'shape' | 'opening' | 'furniture' | 'part' | 'default' =
    selectedShape
      ? 'shape'
      : selectedOpening
        ? 'opening'
        : selectedFurniture
          ? 'furniture'
          : selectedModel && selectedPartId
            ? 'part'
            : 'default';

  const furSpec = selectedFurniture
    ? FURNITURE_MATERIAL_OPTIONS.find(
        (m) => m.id === selectedFurniture.materialId
      ) ?? FURNITURE_MATERIAL_OPTIONS[0]
    : null;

  const currentColor =
    targetMode === 'shape' && selectedShape
      ? selectedShape.color
      : targetMode === 'opening' && selectedOpening
        ? selectedOpening.color ?? '#334155'
        : targetMode === 'furniture' && selectedFurniture
          ? selectedFurniture.customColor ?? furSpec?.color ?? '#b88456'
          : targetMode === 'part'
            ? activePartOverride?.color ?? '#cbd5e1'
            : wallSettings.color;

  const currentMaterialId =
    targetMode === 'shape' && selectedShape
      ? selectedShape.materialId
      : targetMode === 'opening' && selectedOpening
        ? selectedOpening.materialId
        : targetMode === 'furniture' && selectedFurniture
          ? selectedFurniture.textureId
          : targetMode === 'default'
            ? wallSettings.materialId
            : undefined;

  const currentRoughness =
    targetMode === 'shape' && selectedShape
      ? selectedShape.roughness
      : targetMode === 'opening' && selectedOpening
        ? selectedOpening.roughness ?? 0.55
        : targetMode === 'furniture' && selectedFurniture
          ? selectedFurniture.roughness ?? furSpec?.roughness ?? 0.6
          : targetMode === 'part'
            ? activePartOverride?.roughness ?? 0.65
            : wallSettings.roughness;

  const currentMetalness =
    targetMode === 'shape' && selectedShape
      ? selectedShape.metalness
      : targetMode === 'opening' && selectedOpening
        ? selectedOpening.metalness ?? 0.15
        : targetMode === 'furniture' && selectedFurniture
          ? selectedFurniture.metalness ?? furSpec?.metalness ?? 0.05
          : targetMode === 'part'
            ? activePartOverride?.metalness ?? 0.1
            : wallSettings.metalness;

  const currentUvScale =
    targetMode === 'shape' && selectedShape
      ? selectedShape.uvScale ?? 1.0
      : targetMode === 'opening' && selectedOpening
        ? selectedOpening.uvScale ?? 1.0
        : targetMode === 'furniture' && selectedFurniture
          ? selectedFurniture.uvScale ?? 1.0
          : wallSettings.uvScale ?? 1.0;

  const currentBumpScale =
    targetMode === 'shape' && selectedShape
      ? selectedShape.bumpScale ??
        (selectedShape.materialId
          ? findMaterialPreset(selectedShape.materialId).bumpScale
          : 0.015)
      : 0.015;

  const applyColor = (color: string) => {
    if (onSelectMaterialPaint) {
      if (
        pendingMaterialPaint &&
        !pendingMaterialPaint.materialId &&
        pendingMaterialPaint.color?.toLowerCase() === color.toLowerCase()
      ) {
        onSelectMaterialPaint(null);
      } else {
        onSelectMaterialPaint({
          color,
          label: color.toUpperCase(),
        });
      }
      return;
    }
    if (targetMode === 'shape' && selectedShape) {
      onUpdateShape(selectedShape.id, { color });
    } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
      onUpdateOpening(selectedOpening.id, { color });
    } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
      onUpdateFurniture(selectedFurniture.id, { customColor: color });
    } else if (targetMode === 'part' && selectedModel && selectedPartId) {
      const prevAll = selectedModel.partOverrides ?? {};
      const prevPart = prevAll[selectedPartId] ?? {};
      onUpdateModel(selectedModel.id, {
        partOverrides: {
          ...prevAll,
          [selectedPartId]: { ...prevPart, color },
        },
      });
    } else {
      onChangeWallSettings({ color });
    }
  };

  const applyPreset = (preset: ProceduralMaterialPreset) => {
    if (onSelectMaterialPaint) {
      if (pendingMaterialPaint?.materialId === preset.id) {
        onSelectMaterialPaint(null);
      } else {
        onSelectMaterialPaint({
          materialId: preset.id,
          color: preset.baseColor,
          roughness: preset.defaultRoughness,
          metalness: preset.metalness,
          bumpScale: preset.bumpScale,
          materialKind:
            preset.id.includes('glass') || preset.metalness > 0.7
              ? 'physical'
              : 'standard',
          label: translateLabel(preset.label),
        });
      }
      return;
    }
    if (targetMode === 'shape' && selectedShape) {
      onUpdateShape(selectedShape.id, {
        materialId: preset.id,
        color: preset.baseColor,
        roughness: preset.defaultRoughness,
        metalness: preset.metalness,
        bumpScale: preset.bumpScale,
        materialKind:
          preset.id.includes('glass') || preset.metalness > 0.7
            ? 'physical'
            : selectedShape.materialKind,
      });
    } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
      onUpdateOpening(selectedOpening.id, {
        materialId: preset.id,
        color: preset.baseColor,
        roughness: preset.defaultRoughness,
        metalness: preset.metalness,
      });
    } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
      onUpdateFurniture(selectedFurniture.id, {
        textureId: preset.id,
        customColor: preset.baseColor,
        roughness: preset.defaultRoughness,
        metalness: preset.metalness,
      });
    } else if (targetMode === 'part' && selectedModel && selectedPartId) {
      const prevAll = selectedModel.partOverrides ?? {};
      const prevPart = prevAll[selectedPartId] ?? {};
      onUpdateModel(selectedModel.id, {
        partOverrides: {
          ...prevAll,
          [selectedPartId]: {
            ...prevPart,
            color: preset.baseColor,
            roughness: preset.defaultRoughness,
            metalness: preset.metalness,
          },
        },
      });
    } else {
      onChangeWallSettings({
        materialId: preset.id,
        color: preset.baseColor,
        roughness: preset.defaultRoughness,
        metalness: preset.metalness,
      });
    }
  };

  const clearTextureOnly = () => {
    if (targetMode === 'shape' && selectedShape) {
      onUpdateShape(selectedShape.id, { materialId: undefined });
    } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
      onUpdateOpening(selectedOpening.id, { materialId: undefined });
    } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
      onUpdateFurniture(selectedFurniture.id, {
        textureId: undefined,
        customColor: undefined,
        roughness: undefined,
        metalness: undefined,
      });
    } else if (targetMode === 'default') {
      onChangeWallSettings({ materialId: undefined });
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {/* 油漆刷上色模式提示列 */}
      {pendingMaterialPaint && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-2 text-sky-200">
          <div className="flex min-w-0 items-center gap-1.5">
            <Paintbrush className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold">
                {tr('油漆刷：', 'Brush: ')}
                {pendingMaterialPaint.label}
              </div>
              <div className="text-[10px] opacity-80">
                {tr('請點擊 2D / 3D 物件上色（右鍵/Esc 取消）', 'Click 2D/3D object to paint (Right-click/Esc cancel)')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectMaterialPaint?.(null)}
            className="shrink-0 rounded p-1 text-sky-200 hover:bg-sky-500/25"
            title={tr('取消油漆刷', 'Cancel Brush')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 目前著色目標指示 */}
      <div className="flex items-center justify-between rounded-lg border border-indigo-500/40 bg-indigo-950/25 px-2.5 py-2">
        <div className="min-w-0">
          <div className="text-[10px] text-slate-400">
            {tr('目前套用目標', 'Target Object')}
          </div>
          <div className="truncate font-semibold text-indigo-200">
            {targetMode === 'shape' && selectedShape
              ? translateItemName(selectedShape.name)
              : targetMode === 'opening' && selectedOpening
                ? translateItemName(selectedOpening.name)
                : targetMode === 'furniture' && selectedFurniture
                  ? translateItemName(selectedFurniture.name)
                  : targetMode === 'part' && selectedModel
                    ? `${selectedModel.name} / ${selectedPartId}`
                    : tr('預設牆體材質 (未選取物件)', 'Default Wall (No Selection)')}
          </div>
        </div>
        {(currentMaterialId ||
          (targetMode === 'furniture' && selectedFurniture?.customColor) ||
          (targetMode === 'opening' && selectedOpening?.color)) && (
          <button
            type="button"
            onClick={clearTextureOnly}
            className="flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
            title={tr('清除材質／恢復預設', 'Reset material / use default')}
          >
            <RotateCcw className="h-3 w-3" />
            {tr('預設', 'Reset')}
          </button>
        )}
      </div>

      {/* 色彩挑選與快捷色票 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Palette className="h-3.5 w-3.5 text-pink-400" />
            {tr('色彩與色調', 'Color & Tint')}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-slate-400">
              {currentColor.toUpperCase()}
            </span>
            <input
              type="color"
              value={currentColor}
              onChange={(e) => applyColor(e.target.value)}
              className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
            />
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {QUICK_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => applyColor(hex)}
              className={`h-5 rounded border transition ${
                currentColor.toLowerCase() === hex.toLowerCase()
                  ? 'scale-105 border-white ring-1 ring-indigo-400'
                  : 'border-slate-700 hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
              title={hex}
            />
          ))}
        </div>
      </div>

      {/* 分類篩選與紋理材質庫 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            {tr('高解析紋理材質庫', 'PBR Texture Library')}
          </span>
          <span className="text-[10px] text-slate-400">512px</span>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {(
            [
              ['all', tr('全部', 'All')],
              ['wood', tr('木質', 'Wood')],
              ['stone', tr('石磚', 'Stone')],
              ['wall', tr('牆面', 'Wall')],
              ['metal-fabric', tr('金織玻', 'Metal')],
            ] as [MatFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded py-1 text-[10px] font-medium transition ${
                filter === id
                  ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-500/60'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
          {filteredMaterials.map((preset) => {
            const isBrushSelected =
              pendingMaterialPaint?.materialId === preset.id;
            const isSelected = isBrushSelected || currentMaterialId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[10px] transition ${
                  isSelected
                    ? 'border-amber-500 bg-amber-500/20 text-amber-100'
                    : 'border-slate-700/80 bg-slate-800/90 text-slate-300 hover:border-slate-500 hover:bg-slate-800'
                }`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-white/30 shadow-inner"
                  style={{ backgroundColor: preset.baseColor }}
                />
                <span className="truncate">{translateLabel(preset.label)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 材質細緻度微調 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Sliders className="h-3.5 w-3.5 text-sky-400" />
            {tr('材質細節微調', 'Surface Fine-Tuning')}
          </span>
          {targetMode === 'shape' && selectedShape && (
            <select
              value={selectedShape.materialKind}
              onChange={(e) =>
                onUpdateShape(selectedShape.id, {
                  materialKind: e.target.value as MaterialKind,
                })
              }
              className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200"
            >
              <option value="standard">Standard PBR</option>
              <option value="physical">Physical PBR</option>
            </select>
          )}
        </div>

        <div>
          <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
            <span>{tr('粗糙度 (Roughness)', 'Roughness')}</span>
            <span className="font-mono text-sky-300">{currentRoughness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.02}
            max={1}
            step={0.02}
            value={currentRoughness}
            onChange={(e) => {
              const roughness = parseFloat(e.target.value);
              if (targetMode === 'shape' && selectedShape) {
                onUpdateShape(selectedShape.id, { roughness });
              } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
                onUpdateOpening(selectedOpening.id, { roughness });
              } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
                onUpdateFurniture(selectedFurniture.id, { roughness });
              } else if (targetMode === 'part' && selectedModel && selectedPartId) {
                const prevAll = selectedModel.partOverrides ?? {};
                const prevPart = prevAll[selectedPartId] ?? {};
                onUpdateModel(selectedModel.id, {
                  partOverrides: {
                    ...prevAll,
                    [selectedPartId]: { ...prevPart, roughness },
                  },
                });
              } else {
                onChangeWallSettings({ roughness });
              }
            }}
            className="w-full accent-sky-500"
          />
        </div>

        <div>
          <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
            <span>{tr('金屬感 (Metalness)', 'Metalness')}</span>
            <span className="font-mono text-sky-300">{currentMetalness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={currentMetalness}
            onChange={(e) => {
              const metalness = parseFloat(e.target.value);
              if (targetMode === 'shape' && selectedShape) {
                onUpdateShape(selectedShape.id, { metalness });
              } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
                onUpdateOpening(selectedOpening.id, { metalness });
              } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
                onUpdateFurniture(selectedFurniture.id, { metalness });
              } else if (targetMode === 'part' && selectedModel && selectedPartId) {
                const prevAll = selectedModel.partOverrides ?? {};
                const prevPart = prevAll[selectedPartId] ?? {};
                onUpdateModel(selectedModel.id, {
                  partOverrides: {
                    ...prevAll,
                    [selectedPartId]: { ...prevPart, metalness },
                  },
                });
              } else {
                onChangeWallSettings({ metalness });
              }
            }}
            className="w-full accent-sky-500"
          />
        </div>

        {targetMode !== 'part' && (
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('紋理密度縮放 (UV Scale)', 'Texture Scale (UV)')}</span>
              <span className="font-mono text-amber-300">{currentUvScale.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={5}
              step={0.1}
              value={currentUvScale}
              onChange={(e) => {
                const uvScale = parseFloat(e.target.value);
                if (targetMode === 'shape' && selectedShape) {
                  onUpdateShape(selectedShape.id, { uvScale });
                } else if (targetMode === 'opening' && selectedOpening && onUpdateOpening) {
                  onUpdateOpening(selectedOpening.id, { uvScale });
                } else if (targetMode === 'furniture' && selectedFurniture && onUpdateFurniture) {
                  onUpdateFurniture(selectedFurniture.id, { uvScale });
                } else {
                  onChangeWallSettings({ uvScale });
                }
              }}
              className="w-full accent-amber-500"
            />
          </div>
        )}

        {targetMode === 'shape' && selectedShape && (
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('凹凸立體深度 (Bump)', 'Bump Depth')}</span>
              <span className="font-mono text-emerald-300">
                {currentBumpScale.toFixed(3)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.08}
              step={0.002}
              value={currentBumpScale}
              onChange={(e) =>
                onUpdateShape(selectedShape.id, {
                  bumpScale: parseFloat(e.target.value),
                })
              }
              className="w-full accent-emerald-500"
            />
          </div>
        )}
      </div>
    </div>
  );
};
