import React, { useState } from 'react';
import { Armchair, BedDouble, Bath, Trash2, UtensilsCrossed } from 'lucide-react';
import {
  FURNITURE_CATEGORIES,
  FURNITURE_MATERIAL_OPTIONS,
  FURNITURE_PRESETS,
  type FurnitureCategory,
  type FurnitureItem,
  type FurnitureMaterialId,
  type FurniturePreset,
} from '../../types/scene';
import { SubMenuCard } from './SubMenuCard';

interface FurnitureTabProps {
  pendingFurniturePreset: FurniturePreset | null;
  selectedFurniture: FurnitureItem | null;
  onSelectFurniturePreset: (preset: FurniturePreset | null) => void;
  onUpdateFurniture: (id: string, patch: Partial<FurnitureItem>) => void;
  onDeleteFurniture: (id: string) => void;
}

const CATEGORY_ICONS: Record<FurnitureCategory, React.ReactNode> = {
  living: <Armchair className="h-3.5 w-3.5 text-emerald-400" />,
  bedroom: <BedDouble className="h-3.5 w-3.5 text-indigo-400" />,
  dining: <UtensilsCrossed className="h-3.5 w-3.5 text-amber-400" />,
  bathroom: <Bath className="h-3.5 w-3.5 text-sky-400" />,
};

/**
 * 分頁 B：家具擺設（4 個空間次目錄，預設僅展開「客廳家具」）
 */
export const FurnitureTab: React.FC<FurnitureTabProps> = ({
  pendingFurniturePreset,
  selectedFurniture,
  onSelectFurniturePreset,
  onUpdateFurniture,
  onDeleteFurniture,
}) => {
  const [openCat, setOpenCat] = useState<FurnitureCategory | null>('living');

  return (
    <div className="space-y-2 text-xs">
      {/* 已選取家具的精簡控制卡 */}
      {selectedFurniture && (
        <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-950/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="truncate font-semibold text-emerald-200">
              {selectedFurniture.name}
            </span>
            <button
              type="button"
              onClick={() => onDeleteFurniture(selectedFurniture.id)}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
              title="刪除家具"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 長 / 寬 / 高（三欄緊湊輸入） */}
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">寬(cm)</span>
              <input
                type="number"
                min={20}
                max={400}
                step={5}
                value={selectedFurniture.widthCm}
                onChange={(e) =>
                  onUpdateFurniture(selectedFurniture.id, {
                    widthCm: Math.max(20, parseInt(e.target.value, 10) || 20),
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">長(cm)</span>
              <input
                type="number"
                min={20}
                max={400}
                step={5}
                value={selectedFurniture.depthCm}
                onChange={(e) =>
                  onUpdateFurniture(selectedFurniture.id, {
                    depthCm: Math.max(20, parseInt(e.target.value, 10) || 20),
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">高(cm)</span>
              <input
                type="number"
                min={20}
                max={300}
                step={5}
                value={selectedFurniture.heightCm}
                onChange={(e) =>
                  onUpdateFurniture(selectedFurniture.id, {
                    heightCm: Math.max(20, parseInt(e.target.value, 10) || 20),
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
          </div>

          {/* 0°/90°/180°/270° 一鍵旋轉 */}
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

          {/* 主要材質色票 */}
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
                <span className="truncate">{mat.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4 個空間次目錄（預設僅展開 1 項） */}
      {FURNITURE_CATEGORIES.map((cat) => {
        const items = FURNITURE_PRESETS.filter((p) => p.category === cat.id);
        return (
          <SubMenuCard
            key={cat.id}
            title={cat.label}
            icon={CATEGORY_ICONS[cat.id]}
            badge={`${items.length}`}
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
                      {preset.label}
                    </span>
                    <span className="text-[9px] text-slate-500">
                      {preset.widthCm}×{preset.depthCm}cm
                    </span>
                  </button>
                );
              })}
            </div>
          </SubMenuCard>
        );
      })}
    </div>
  );
};
