import React, { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Compass,
  DoorOpen,
  Eye,
  FlipHorizontal2,
  Footprints,
  RotateCcw,
  RotateCw,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { TourConfig } from '../TourController';
import {
  CIRCULATION_MATERIALS,
  CIRCULATION_PRESETS,
  OPENING_PRESETS,
  type CirculationMaterialId,
  type CirculationPreset,
  type FloorLevel,
  type HandrailStyle,
  type OpeningItem,
  type OpeningPreset,
  type VerticalItem,
} from '../../types/scene';
import { SubMenuCard } from './SubMenuCard';
import { translateFloorName, translateItemName, translateLabel, type AppLanguage } from '../../utils/i18n';
import { useDimensionUnit } from '../../utils/dimensionUnit';

interface OpeningsCirculationTabProps {
  language?: AppLanguage;
  floors: FloorLevel[];
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  selectedOpening: OpeningItem | null;
  selectedCirculation: VerticalItem | null;
  onSelectOpeningPreset: (preset: OpeningPreset | null) => void;
  onSelectCirculationPreset: (preset: CirculationPreset | null) => void;
  onUpdateOpening: (id: string, patch: Partial<OpeningItem>) => void;
  onDeleteOpening: (id: string) => void;
  onUpdateCirculation: (id: string, patch: Partial<VerticalItem>) => void;
  onDeleteCirculation: (id: string) => void;
  tourConfig: TourConfig;
  onChangeTourConfig: (patch: Partial<TourConfig>) => void;
}

/**
 * 分頁 A：門窗與電梯（2 個可折疊次目錄，預設僅展開「門窗元件」）
 */
export const OpeningsCirculationTab: React.FC<OpeningsCirculationTabProps> = ({
  language = 'zh-TW',
  floors,
  pendingOpeningPreset,
  pendingCirculationPreset,
  selectedOpening,
  selectedCirculation,
  onSelectOpeningPreset,
  onSelectCirculationPreset,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateCirculation,
  onDeleteCirculation,
  tourConfig,
  onChangeTourConfig,
}) => {
  const isEn = language === 'en-US';
  const { unit, step, fineStep, fromCm, toCm } = useDimensionUnit();
  const [openSection, setOpenSection] = useState<'openings' | 'circulations' | 'tour' | null>('openings');

  // 選取特定物件時自動展開對應次目錄
  useEffect(() => {
    if (selectedOpening) setOpenSection('openings');
    else if (selectedCirculation) setOpenSection('circulations');
  }, [selectedOpening, selectedCirculation]);

  const elevatorPresets = CIRCULATION_PRESETS.filter((p) => p.type === 'elevator');
  const stairPresets = CIRCULATION_PRESETS.filter((p) => p.type !== 'elevator');
  const isElevator = selectedCirculation?.type === 'elevator';

  return (
    <div className="space-y-2 text-xs">
      {/* 次目錄 1：門窗元件 */}
      <SubMenuCard
        title={isEn ? 'Doors & Windows' : '門窗元件'}
        icon={<DoorOpen className="h-3.5 w-3.5 text-amber-400" />}
        badge={`${OPENING_PRESETS.length}`}
        isOpen={openSection === 'openings'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'openings' ? null : 'openings'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          {OPENING_PRESETS.map((preset) => {
            const isActive =
              pendingOpeningPreset?.type === preset.type &&
              pendingOpeningPreset?.label === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSelectOpeningPreset(isActive ? null : preset)}
                className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                  isActive
                    ? 'border-amber-500 bg-amber-600/25 text-amber-100'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                }`}
              >
                <span className="text-[11px] font-medium leading-tight">
                  {translateLabel(preset.label, language)}
                </span>
                <span className="text-[9px] text-slate-500">
                  {preset.widthCm}×{preset.heightCm}cm
                </span>
              </button>
            );
          })}
        </div>

        {/* 選取門窗後：僅顯示 寬度、高度、離地高、開門方向翻轉 4 個精簡欄位 */}
        {selectedOpening && (
          <div className="mt-2 space-y-2 rounded-md border border-amber-500/40 bg-amber-950/20 p-2">
            <div className="flex items-center justify-between">
              <span className="truncate font-semibold text-amber-200">
                {translateItemName(selectedOpening.name, language)}
              </span>
              <button
                type="button"
                onClick={() => onDeleteOpening(selectedOpening.id)}
                className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                title={isEn ? 'Delete Opening' : '刪除門窗'}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 洞口形式 / 加裝門窗轉換 */}
            <div>
              <span className="mb-1 block text-[10px] text-slate-400">
                {isEn
                  ? 'Convert Opening / Replace Door or Window'
                  : '洞口加裝門窗或切換開孔形式'}
              </span>
              <div className="grid grid-cols-3 gap-1">
                {OPENING_PRESETS.map((opt) => {
                  const isCurrent =
                    selectedOpening.type === opt.type &&
                    (opt.type !== 'wall-opening' ||
                      selectedOpening.archTop === opt.archTop);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        onUpdateOpening(selectedOpening.id, {
                          type: opt.type,
                          archTop: opt.archTop,
                          name: opt.label,
                        })
                      }
                      className={`rounded border py-1 text-[10px] transition ${
                        isCurrent
                          ? 'border-amber-500 bg-amber-500/25 text-amber-100'
                          : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {translateLabel(opt.label, language)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? `Width (${unit})` : `寬度 (${unit})`}
                </span>
                <input
                  type="number"
                  min={fromCm(40)}
                  max={fromCm(400)}
                  step={step}
                  value={fromCm(selectedOpening.widthCm)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const cm = Number.isFinite(val) ? toCm(val) : 40;
                    onUpdateOpening(selectedOpening.id, {
                      widthCm: Math.max(40, Math.round(cm)),
                    });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? `Height (${unit})` : `高度 (${unit})`}
                </span>
                <input
                  type="number"
                  min={fromCm(40)}
                  max={fromCm(360)}
                  step={step}
                  value={fromCm(selectedOpening.heightCm)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const cm = Number.isFinite(val) ? toCm(val) : 40;
                    onUpdateOpening(selectedOpening.id, {
                      heightCm: Math.max(40, Math.round(cm)),
                    });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? `Sill Height (${unit})` : `離地高 (${unit})`}
                </span>
                <input
                  type="number"
                  min={0}
                  max={fromCm(220)}
                  step={step}
                  value={fromCm(selectedOpening.sillHeightCm)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const cm = Number.isFinite(val) ? toCm(val) : 0;
                    onUpdateOpening(selectedOpening.id, {
                      sillHeightCm: Math.max(0, Math.round(cm)),
                    });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? 'Swing Direction' : '開門方向翻轉'}
                </span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOpening(selectedOpening.id, {
                        swingHinge:
                          selectedOpening.swingHinge === 'left' ? 'right' : 'left',
                      })
                    }
                    className="rounded border border-slate-700 bg-slate-800 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    {selectedOpening.swingHinge === 'left'
                      ? isEn
                        ? 'Left'
                        : '左開'
                      : isEn
                        ? 'Right'
                        : '右開'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOpening(selectedOpening.id, {
                        swingSide:
                          selectedOpening.swingSide === 'inward'
                            ? 'outward'
                            : 'inward',
                      })
                    }
                    className="rounded border border-slate-700 bg-slate-800 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    {selectedOpening.swingSide === 'inward'
                      ? isEn
                        ? 'Inward'
                        : '內推'
                      : isEn
                        ? 'Outward'
                        : '外拉'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </SubMenuCard>

      {/* 次目錄 2：電梯與樓梯 */}
      <SubMenuCard
        title={isEn ? 'Elevators & Stairs' : '電梯與樓梯'}
        icon={<ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />}
        badge={`${CIRCULATION_PRESETS.length}`}
        isOpen={openSection === 'circulations'}
        onToggle={() =>
          setOpenSection((prev) =>
            prev === 'circulations' ? null : 'circulations'
          )
        }
      >
        <div className="text-[10px] font-medium text-slate-400">
          {isEn ? 'Elevators' : '電梯模組'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {elevatorPresets.map((preset) => {
            const isActive =
              pendingCirculationPreset?.label === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onSelectCirculationPreset(isActive ? null : preset)
                }
                className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                  isActive
                    ? 'border-sky-500 bg-sky-600/25 text-sky-100'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                }`}
              >
                <span className="text-[11px] font-medium leading-tight">
                  {translateLabel(preset.label, language)}
                </span>
                <span className="text-[9px] text-slate-500">{preset.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-1 text-[10px] font-medium text-slate-400">
          {isEn ? 'Stairs' : '樓梯模組'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {stairPresets.map((preset) => {
            const isActive =
              pendingCirculationPreset?.type === preset.type;
            return (
              <button
                key={preset.type}
                type="button"
                onClick={() =>
                  onSelectCirculationPreset(isActive ? null : preset)
                }
                className={`flex min-h-[36px] touch-manipulation flex-col items-start justify-center rounded border px-2 py-1 text-left transition ${
                  isActive
                    ? 'border-sky-500 bg-sky-600/25 text-sky-100'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                }`}
              >
                <span className="text-[11px] font-medium leading-tight">
                  {translateLabel(preset.label, language)}
                </span>
                <span className="text-[9px] text-slate-500">{preset.desc}</span>
              </button>
            );
          })}
        </div>

        {/* 選取樓梯或電梯後的精簡控制區 */}
        {selectedCirculation && (
          <div className="mt-2 space-y-2 rounded-md border border-sky-500/40 bg-sky-950/20 p-2">
            <div className="flex items-center justify-between">
              <span className="truncate font-semibold text-sky-200">
                {translateItemName(selectedCirculation.name, language)}
              </span>
              <button
                type="button"
                onClick={() => onDeleteCirculation(selectedCirculation.id)}
                className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                title={isEn ? 'Delete' : '刪除'}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isElevator
                    ? isEn
                      ? `Shaft Width (${unit})`
                      : `井道寬 (${unit})`
                    : isEn
                      ? `Stair Width (${unit})`
                      : `梯寬 (${unit})`}
                </span>
                <input
                  type="number"
                  min={fromCm(75)}
                  max={fromCm(240)}
                  step={step}
                  value={fromCm(selectedCirculation.widthCm)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const cm = Number.isFinite(val) ? toCm(val) : 100;
                    onUpdateCirculation(selectedCirculation.id, {
                      widthCm: Math.max(75, Math.round(cm)),
                    });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>

              {!isElevator ? (
                <div>
                  <span className="mb-0.5 block text-[10px] text-slate-400">
                    {isEn ? `Tread Depth (${unit})` : `踏深 (${unit})`}
                  </span>
                  <input
                    type="number"
                    min={fromCm(20)}
                    max={fromCm(36)}
                    step={fineStep}
                    value={fromCm(selectedCirculation.treadDepthCm)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const cm = Number.isFinite(val) ? toCm(val) : 26;
                      onUpdateCirculation(selectedCirculation.id, {
                        treadDepthCm: Math.max(20, Math.round(cm)),
                      });
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                  />
                </div>
              ) : (
                <div>
                  <span className="mb-0.5 block text-[10px] text-slate-400">
                    {isEn ? 'Shaft Style' : '井道樣式'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCirculation(selectedCirculation.id, {
                        elevatorShaftType:
                          selectedCirculation.elevatorShaftType === 'glass'
                            ? 'solid'
                            : 'glass',
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 py-1 text-[11px] text-sky-200 hover:bg-slate-700"
                  >
                    {selectedCirculation.elevatorShaftType === 'glass'
                      ? isEn
                        ? 'Glass Shaft'
                        : '全景玻璃'
                      : isEn
                        ? 'Solid Shaft'
                        : '實心井道'}
                  </button>
                </div>
              )}
            </div>

            {isElevator && (
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">
                  {isEn
                    ? 'Floor Range (Auto Slab Cutout)'
                    : '貫穿樓層範圍（自動樓板開孔）'}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={selectedCirculation.startFloorIndex}
                    onChange={(e) =>
                      onUpdateCirculation(selectedCirculation.id, {
                        startFloorIndex: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-200"
                  >
                    {floors.map((f, idx) => (
                      <option key={f.id} value={idx}>
                        {isEn
                          ? `From: ${translateFloorName(f.name, language)}`
                          : `起：${f.name}`}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedCirculation.endFloorIndex}
                    onChange={(e) =>
                      onUpdateCirculation(selectedCirculation.id, {
                        endFloorIndex: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-200"
                  >
                    {floors.map((f, idx) => (
                      <option key={f.id} value={idx}>
                        {isEn
                          ? `To: ${translateFloorName(f.name, language)}`
                          : `迄：${f.name}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateCirculation(selectedCirculation.id, {
                    rotationDeg: (selectedCirculation.rotationDeg + 90) % 360,
                  })
                }
                className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
              >
                <RotateCw className="h-3 w-3 text-sky-400" />
                {isEn
                  ? `Rotate ${selectedCirculation.rotationDeg}°`
                  : `旋轉 ${selectedCirculation.rotationDeg}°`}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateCirculation(selectedCirculation.id, {
                    mirror: !selectedCirculation.mirror,
                  })
                }
                className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
              >
                <FlipHorizontal2 className="h-3 w-3" />
                {selectedCirculation.mirror
                  ? isEn
                    ? 'Mirrored'
                    : '已鏡像'
                  : isEn
                    ? 'Mirror'
                    : '鏡像翻轉'}
              </button>
            </div>

            {!isElevator && (
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={selectedCirculation.handrailStyle}
                  onChange={(e) =>
                    onUpdateCirculation(selectedCirculation.id, {
                      handrailStyle: e.target.value as HandrailStyle,
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] text-slate-200"
                >
                  <option value="none">{isEn ? 'No Handrail' : '無扶手'}</option>
                  <option value="single">{isEn ? 'Single Rail' : '單側扶手'}</option>
                  <option value="double">{isEn ? 'Double Rail' : '雙側扶手'}</option>
                  <option value="glass">{isEn ? 'Glass Guard' : '玻璃護欄'}</option>
                </select>
                <select
                  value={selectedCirculation.materialId}
                  onChange={(e) =>
                    onUpdateCirculation(selectedCirculation.id, {
                      materialId: e.target.value as CirculationMaterialId,
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] text-slate-200"
                >
                  {CIRCULATION_MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {translateLabel(m.label, language)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </SubMenuCard>

      {/* 次目錄 3：3D 導覽（第一／第三人稱、走路／環視、WASD 控制透明人體模型互動） */}
      <SubMenuCard
        title={isEn ? '3D Tour' : '導覽'}
        icon={<Footprints className="h-3.5 w-3.5 text-sky-400" />}
        badge={tourConfig.active ? (isEn ? 'ON' : '進行中') : undefined}
        isOpen={openSection === 'tour'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'tour' ? null : 'tour'))
        }
      >
        <div className="space-y-2.5">
          {/* 導覽功能開關與重置站位 */}
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-2.5 py-2">
            <span className="text-[11px] font-medium text-slate-200">
              {isEn ? 'Enable 3D Tour (N)' : '開啟導覽模式 (N)'}
            </span>
            <div className="flex items-center gap-1.5">
              {tourConfig.active && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeTourConfig({ resetNonce: tourConfig.resetNonce + 1 })
                  }
                  className="flex items-center justify-center rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:border-sky-400 hover:text-sky-300"
                  title={isEn ? 'Reset to Front' : '回到作品前方'}
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={tourConfig.active}
                onClick={() =>
                  onChangeTourConfig({ active: !tourConfig.active })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition ${
                  tourConfig.active
                    ? 'border-sky-400 bg-sky-500'
                    : 'border-slate-600 bg-slate-700'
                }`}
                title={
                  tourConfig.active
                    ? isEn
                      ? 'Turn Off Tour'
                      : '關閉導覽'
                    : isEn
                      ? 'Turn On Tour'
                      : '開啟導覽'
                }
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                    tourConfig.active ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 視角切換：第一人稱 / 第三人稱 */}
          <div className="space-y-1">
            <span className="block text-[10px] font-medium text-slate-400">
              {isEn ? 'Camera View' : '視角切換'}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeTourConfig({
                    active: true,
                    perspective: 'first-person',
                  })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  tourConfig.perspective === 'first-person'
                    ? 'border-sky-400 bg-sky-600/25 text-sky-200'
                    : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <User className="h-3.5 w-3.5" />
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
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  tourConfig.perspective === 'third-person'
                    ? 'border-sky-400 bg-sky-600/25 text-sky-200'
                    : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                {isEn ? '3rd Person' : '第三人稱'}
              </button>
            </div>
          </div>

          {/* 操作模式：走路 / 環視 */}
          <div className="space-y-1">
            <span className="block text-[10px] font-medium text-slate-400">
              {isEn ? 'Control Mode' : '操作模式'}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeTourConfig({
                    active: true,
                    motionMode: 'walk',
                  })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  tourConfig.motionMode === 'walk'
                    ? 'border-emerald-400 bg-emerald-600/25 text-emerald-200'
                    : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                {isEn ? 'Walk (WASD)' : '走路'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeTourConfig({
                    active: true,
                    motionMode: 'look',
                  })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  tourConfig.motionMode === 'look'
                    ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                    : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                {isEn ? 'Look Around' : '環視'}
              </button>
            </div>
          </div>

          <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
            {isEn
              ? tourConfig.motionMode === 'look'
                ? 'Look Mode: Drag mouse or press A/D (turn left/right) & W/S (look up/down) to inspect 360°.'
                : 'Walk Mode: WASD to move · Drag mouse to turn. Doors open automatically; elevators show floor buttons; stairs climb up/down.'
              : tourConfig.motionMode === 'look'
                ? '環視模式：滑鼠拖曳，或按鍵盤 A/D 左右轉頭、W/S 上下抬頭低頭環視四周。'
                : '走路模式：鍵盤 WASD 前後左右行走 · 滑鼠拖曳轉向。靠近門自動打開；進電梯可選樓層；走上樓梯可上下樓。'}
          </p>
        </div>
      </SubMenuCard>
    </div>
  );
};
