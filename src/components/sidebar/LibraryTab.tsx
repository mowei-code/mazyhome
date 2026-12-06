import React from 'react';
import {
  ArrowUpDown,
  DoorOpen,
  Layers,
  Magnet,
  Ruler,
} from 'lucide-react';
import {
  CIRCULATION_PRESETS,
  OPENING_PRESETS,
  WALL_MATERIAL_PRESETS,
  type CirculationPreset,
  type OpeningPreset,
  type WallMaterialPreset,
  type WallSettings,
} from '../../types/scene';

interface LibraryTabProps {
  wallSettings: WallSettings;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  onChangeSettings: (patch: Partial<WallSettings>) => void;
  onApplyPreset: (preset: WallMaterialPreset) => void;
  onSelectOpeningPreset: (preset: OpeningPreset | null) => void;
  onSelectCirculationPreset: (preset: CirculationPreset | null) => void;
}

/**
 * 元件庫分頁：
 * 集中管理門窗元件庫、樓梯/電梯垂直動線庫與牆體預設參數
 */
export const LibraryTab: React.FC<LibraryTabProps> = ({
  wallSettings,
  pendingOpeningPreset,
  pendingCirculationPreset,
  onChangeSettings,
  onApplyPreset,
  onSelectOpeningPreset,
  onSelectCirculationPreset,
}) => {
  return (
    <div className="space-y-4 text-xs">
      {/* 1. 門窗元件庫 */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-200">
          <DoorOpen className="h-3.5 w-3.5 text-amber-400" />
          門窗元件庫（點擊後放至牆體）
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {OPENING_PRESETS.map((preset) => {
            const active =
              pendingOpeningPreset?.type === preset.type &&
              pendingOpeningPreset?.archTop === preset.archTop;
            return (
              <button
                key={`${preset.type}-${preset.label}`}
                type="button"
                onClick={() => onSelectOpeningPreset(active ? null : preset)}
                className={`flex flex-col rounded-md border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700/80 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="font-medium">{preset.label}</span>
                <span className="text-[10px] text-slate-400">
                  {preset.widthCm}×{preset.heightCm} cm
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-slate-800" />

      {/* 2. 垂直動線元件庫（樓梯與電梯） */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-200">
          <ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />
          樓梯與電梯元件庫
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {CIRCULATION_PRESETS.map((preset) => {
            const active = pendingCirculationPreset?.type === preset.type;
            return (
              <button
                key={preset.type}
                type="button"
                onClick={() =>
                  onSelectCirculationPreset(active ? null : preset)
                }
                className={`flex flex-col rounded-md border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700/80 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="font-medium">{preset.label}</span>
                <span className="text-[10px] text-slate-400">
                  {preset.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-slate-800" />

      {/* 3. 新建牆體預設與輔助工具 */}
      <div className="space-y-2.5">
        <div className="font-semibold text-slate-200">新建牆體預設與輔助</div>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2">
          <div>
            <div className="font-medium text-slate-200">直接畫牆模式</div>
            <div className="text-[10px] text-slate-400">
              折線/曲線/圓弧直接生成雙線牆體
            </div>
          </div>
          <input
            type="checkbox"
            checked={wallSettings.directWallMode}
            onChange={(e) =>
              onChangeSettings({ directWallMode: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-amber-500"
          />
        </label>

        <div>
          <div className="mb-1 flex justify-between text-slate-300">
            <span>預設牆體厚度</span>
            <span className="font-mono text-amber-300">
              {wallSettings.thicknessCm} cm
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={50}
            step={1}
            value={wallSettings.thicknessCm}
            onChange={(e) =>
              onChangeSettings({ thicknessCm: parseInt(e.target.value, 10) })
            }
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between text-slate-300">
            <span>預設牆體高度</span>
            <span className="font-mono text-amber-300">
              {wallSettings.heightCm} cm
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={600}
            step={10}
            value={wallSettings.heightCm}
            onChange={(e) =>
              onChangeSettings({ heightCm: parseInt(e.target.value, 10) })
            }
            className="w-full accent-amber-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {WALL_MATERIAL_PRESETS.map((preset) => {
            const active =
              wallSettings.color.toLowerCase() === preset.color.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] transition ${
                  active
                    ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700/80 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: preset.color }}
                />
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 pt-1">
          <label className="flex cursor-pointer items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <Ruler className="h-3.5 w-3.5 text-sky-400" />
              尺寸標註顯示 (cm / °)
            </span>
            <input
              type="checkbox"
              checked={wallSettings.showDimensions}
              onChange={(e) =>
                onChangeSettings({ showDimensions: e.target.checked })
              }
              className="rounded border-slate-600 bg-slate-800 accent-sky-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <Magnet className="h-3.5 w-3.5 text-emerald-400" />
              端點自動吸附與跨層對齊
            </span>
            <input
              type="checkbox"
              checked={wallSettings.cornerSnap}
              onChange={(e) =>
                onChangeSettings({ cornerSnap: e.target.checked })
              }
              className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-slate-400" />
              顯示下層參考底圖 (25%)
            </span>
            <input
              type="checkbox"
              checked={wallSettings.showLowerFloorRef}
              onChange={(e) =>
                onChangeSettings({ showLowerFloorRef: e.target.checked })
              }
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
