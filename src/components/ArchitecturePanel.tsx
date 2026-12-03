import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  DoorOpen,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Home,
  Layers,
  Magnet,
  PaintBucket,
  Plus,
  RotateCw,
  Ruler,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  CIRCULATION_MATERIALS,
  CIRCULATION_PRESETS,
  FLOOR_SPEC_PRESETS,
  OPENING_PRESETS,
  WALL_MATERIAL_PRESETS,
  type CirculationMaterialId,
  type CirculationPreset,
  type FloorLevel,
  type HandrailStyle,
  type OpeningItem,
  type OpeningPreset,
  type RoofType,
  type Shape2DItem,
  type VerticalItem,
  type WallMaterialPreset,
  type WallSettings,
} from '../types/scene';
import {
  CEILING_MATERIALS,
  FLOOR_MATERIALS,
  ROOF_MATERIALS,
  type ProceduralMaterialPreset,
} from '../utils/proceduralMaterials';
import {
  computeStairMetrics,
  getFloorClimbInfo,
} from '../utils/circulationGeometry';
import { FloatingPanel } from './FloatingPanel';

/** 共用的程式化材質設定控制元件（支援材質選擇、色調、粗糙度與紋理重複縮放） */
const SurfaceMaterialControl: React.FC<{
  presets: ProceduralMaterialPreset[];
  materialId: string;
  tintColor: string;
  roughness: number;
  uvScale: number;
  onChange: (patch: {
    materialId?: string;
    tintColor?: string;
    roughness?: number;
    uvScale?: number;
  }) => void;
}> = ({ presets, materialId, tintColor, roughness, uvScale, onChange }) => (
  <div className="space-y-2 pt-1">
    <div className="grid grid-cols-2 gap-1">
      {presets.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() =>
            onChange({
              materialId: p.id,
              roughness: p.defaultRoughness,
            })
          }
          className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[10px] transition ${
            materialId === p.id
              ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
              : 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
            style={{ backgroundColor: p.baseColor }}
          />
          <span className="truncate">{p.label}</span>
        </button>
      ))}
    </div>

    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-400">基礎色調 (Tint)</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={tintColor}
          onChange={(e) => onChange({ tintColor: e.target.value })}
          className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
        />
        <span className="font-mono text-[10px] text-slate-400">{tintColor}</span>
      </div>
    </div>

    <div>
      <div className="mb-0.5 flex justify-between text-[11px] text-slate-400">
        <span>粗糙度 (Roughness)</span>
        <span className="font-mono text-slate-300">{roughness.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={0.05}
        max={1}
        step={0.01}
        value={roughness}
        onChange={(e) => onChange({ roughness: parseFloat(e.target.value) })}
        className="w-full accent-indigo-500"
      />
    </div>

    <div>
      <div className="mb-0.5 flex justify-between text-[11px] text-slate-400">
        <span>紋理縮放 (UV Scale)</span>
        <span className="font-mono text-slate-300">{uvScale.toFixed(1)}x</span>
      </div>
      <input
        type="range"
        min={0.3}
        max={4}
        step={0.1}
        value={uvScale}
        onChange={(e) => onChange({ uvScale: parseFloat(e.target.value) })}
        className="w-full accent-indigo-500"
      />
    </div>
  </div>
);

interface ArchitecturePanelProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  onSelectFloor: (id: string) => void;
  onAddFloor: () => void;
  onDuplicateFloorUp: () => void;
  onAddBasement: () => void;
  onToggleFloorVisible: (id: string) => void;
  onDeleteFloor: (id: string) => void;
  onUpdateFloor: (id: string, patch: Partial<FloorLevel>) => void;
  onToggleShowAllFloors: () => void;
  onGenerateSlabForActiveFloor: () => void;
  wallSettings: WallSettings;
  selectedShape: Shape2DItem | null;
  selectedOpening: OpeningItem | null;
  selectedCirculation: VerticalItem | null;
  pendingOpeningPreset: OpeningPreset | null;
  pendingCirculationPreset: CirculationPreset | null;
  onChangeSettings: (patch: Partial<WallSettings>) => void;
  onApplyPreset: (preset: WallMaterialPreset) => void;
  onConvertToWall: () => void;
  onSelectOpeningPreset: (preset: OpeningPreset | null) => void;
  onSelectCirculationPreset: (preset: CirculationPreset | null) => void;
  onUpdateOpening: (id: string, patch: Partial<OpeningItem>) => void;
  onDeleteOpening: (id: string) => void;
  onUpdateCirculation: (id: string, patch: Partial<VerticalItem>) => void;
  onDeleteCirculation: (id: string) => void;
  onStartDrawFloorZone: () => void;
}

export const ArchitecturePanel: React.FC<ArchitecturePanelProps> = ({
  isOpen,
  onToggleOpen,
  floors,
  activeFloorId,
  showAllFloors,
  onSelectFloor,
  onAddFloor,
  onDuplicateFloorUp,
  onAddBasement,
  onToggleFloorVisible,
  onDeleteFloor,
  onUpdateFloor,
  onToggleShowAllFloors,
  onGenerateSlabForActiveFloor,
  wallSettings,
  selectedShape,
  selectedOpening,
  selectedCirculation,
  pendingOpeningPreset,
  pendingCirculationPreset,
  onChangeSettings,
  onApplyPreset,
  onConvertToWall,
  onSelectOpeningPreset,
  onSelectCirculationPreset,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateCirculation,
  onDeleteCirculation,
  onStartDrawFloorZone,
}) => {
  const [openSection, setOpenSection] = useState<
    'flooring' | 'ceiling' | 'roof' | null
  >(null);
  const canConvert =
    selectedShape !== null && !selectedShape.isWall && !selectedShape.isSlab;

  const panelTitle = selectedCirculation ? (
    <span className="flex items-center gap-1.5 text-sky-300">
      <ArrowUpDown className="h-4 w-4" />
      {selectedCirculation.name}
    </span>
  ) : selectedOpening ? (
    <span className="flex items-center gap-1.5 text-amber-300">
      <DoorOpen className="h-4 w-4" />
      {selectedOpening.name}
    </span>
  ) : (
    <span className="flex items-center gap-1.5">
      <Building2 className="h-4 w-4 text-amber-400" />
      建築格局與樓層設計
    </span>
  );

  return (
    <FloatingPanel
      title={panelTitle}
      reopenLabel="建築選單"
      reopenIcon={<Building2 className="h-3.5 w-3.5 text-amber-400" />}
      isOpen={isOpen}
      onToggleOpen={onToggleOpen}
      widthClass="w-72"
    >
      <div className="space-y-3">
        {/* 1. 樓梯 / 電梯參數微調面板 */}
        {selectedCirculation ? (
          (() => {
            const climb = getFloorClimbInfo(floors, selectedCirculation.floorId);
            const metrics = computeStairMetrics(
              climb.totalRiseM,
              selectedCirculation.widthCm,
              selectedCirculation.treadDepthCm
            );
            const isElevator = selectedCirculation.type === 'elevator';

            return (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    {isElevator
                      ? `貫穿 ${floors[selectedCirculation.startFloorIndex]?.name ?? '1F'} ～ ${floors[selectedCirculation.endFloorIndex]?.name ?? '2F'}`
                      : `總高 ${Math.round(climb.totalRiseM * 100)}cm · ${metrics.stepCount} 階 (${(metrics.riserHeightM * 100).toFixed(1)}cm/階)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteCirculation(selectedCirculation.id)}
                    className="flex items-center gap-1 rounded px-2 py-1 text-rose-400 transition hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    刪除
                  </button>
                </div>

                {/* 自動開孔開關 */}
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2">
                  <span className="text-slate-200">
                    自動在上層樓板建立開孔
                  </span>
                  <input
                    type="checkbox"
                    checked={selectedCirculation.autoCutSlab}
                    onChange={(e) =>
                      onUpdateCirculation(selectedCirculation.id, {
                        autoCutSlab: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-sky-500"
                  />
                </label>

                {/* 梯寬 / 井道寬 */}
                <div>
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>{isElevator ? '電梯井道寬度' : '梯寬 (Width)'}</span>
                    <span className="font-mono text-sky-300">
                      {selectedCirculation.widthCm} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={240}
                    step={5}
                    value={selectedCirculation.widthCm}
                    onChange={(e) =>
                      onUpdateCirculation(selectedCirculation.id, {
                        widthCm: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full accent-sky-500"
                  />
                </div>

                {!isElevator && (
                  <div>
                    <div className="mb-1 flex justify-between text-slate-300">
                      <span>踏深 (Tread Depth)</span>
                      <span className="font-mono text-sky-300">
                        {selectedCirculation.treadDepthCm} cm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={36}
                      step={1}
                      value={selectedCirculation.treadDepthCm}
                      onChange={(e) =>
                        onUpdateCirculation(selectedCirculation.id, {
                          treadDepthCm: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                )}

                {/* 旋轉方向與鏡像翻轉 */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCirculation(selectedCirculation.id, {
                        rotationDeg: (selectedCirculation.rotationDeg + 90) % 360,
                      })
                    }
                    className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1.5 text-slate-200 hover:bg-slate-700"
                  >
                    <RotateCw className="h-3.5 w-3.5 text-sky-400" />
                    旋轉 ({selectedCirculation.rotationDeg}°)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCirculation(selectedCirculation.id, {
                        mirror: !selectedCirculation.mirror,
                      })
                    }
                    className={`flex items-center justify-center gap-1 rounded border py-1.5 ${
                      selectedCirculation.mirror
                        ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    {selectedCirculation.mirror ? '已鏡像' : '鏡像翻轉'}
                  </button>
                </div>

                {/* 電梯貫穿樓層與井道樣式 */}
                {isElevator ? (
                  <div className="space-y-2 border-t border-slate-800 pt-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          起始樓層
                        </label>
                        <select
                          value={selectedCirculation.startFloorIndex}
                          onChange={(e) =>
                            onUpdateCirculation(selectedCirculation.id, {
                              startFloorIndex: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200"
                        >
                          {floors.map((f, idx) => (
                            <option key={f.id} value={idx}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          結束樓層
                        </label>
                        <select
                          value={selectedCirculation.endFloorIndex}
                          onChange={(e) =>
                            onUpdateCirculation(selectedCirculation.id, {
                              endFloorIndex: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200"
                        >
                          {floors.map((f, idx) => (
                            <option key={f.id} value={idx}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCirculation(selectedCirculation.id, {
                            elevatorShaftType: 'solid',
                          })
                        }
                        className={`rounded border py-1.5 ${
                          selectedCirculation.elevatorShaftType === 'solid'
                            ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                        }`}
                      >
                        實心井道牆
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCirculation(selectedCirculation.id, {
                            elevatorShaftType: 'glass',
                          })
                        }
                        className={`rounded border py-1.5 ${
                          selectedCirculation.elevatorShaftType === 'glass'
                            ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                        }`}
                      >
                        全景透明玻璃
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-slate-400">扶手樣式</label>
                    <select
                      value={selectedCirculation.handrailStyle}
                      onChange={(e) =>
                        onUpdateCirculation(selectedCirculation.id, {
                          handrailStyle: e.target.value as HandrailStyle,
                        })
                      }
                      className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-slate-200"
                    >
                      <option value="none">無扶手</option>
                      <option value="single">單側扶手</option>
                      <option value="double">雙側扶手</option>
                      <option value="glass">玻璃現代護欄</option>
                    </select>
                  </div>
                )}

                {/* 材質預設 */}
                <div>
                  <label className="mb-1 block text-slate-400">材質預設</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CIRCULATION_MATERIALS.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() =>
                          onUpdateCirculation(selectedCirculation.id, {
                            materialId: mat.id as CirculationMaterialId,
                          })
                        }
                        className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-[11px] ${
                          selectedCirculation.materialId === mat.id
                            ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-800/70 text-slate-300'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/25"
                          style={{ backgroundColor: mat.stepColor }}
                        />
                        {mat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()
        ) : selectedOpening ? (
          /* 2. 門窗參數微調面板 */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                可於 2D 畫布沿牆拖曳調整位置
              </span>
              <button
                type="button"
                onClick={() => onDeleteOpening(selectedOpening.id)}
                className="flex items-center gap-1 rounded px-2 py-1 text-rose-400 transition hover:bg-rose-500/20"
                title="刪除此門窗（恢復完整牆面）"
              >
                <Trash2 className="h-3.5 w-3.5" />
                刪除
              </button>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>門窗寬度 (Width)</span>
                <span className="font-mono text-amber-300">
                  {selectedOpening.widthCm} cm
                </span>
              </div>
              <input
                type="range"
                min={40}
                max={300}
                step={5}
                value={selectedOpening.widthCm}
                onChange={(e) =>
                  onUpdateOpening(selectedOpening.id, {
                    widthCm: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>門窗高度 (Height)</span>
                <span className="font-mono text-amber-300">
                  {selectedOpening.heightCm} cm
                </span>
              </div>
              <input
                type="range"
                min={40}
                max={300}
                step={5}
                value={selectedOpening.heightCm}
                onChange={(e) =>
                  onUpdateOpening(selectedOpening.id, {
                    heightCm: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>離地高度 / 窗台高 (Sill)</span>
                <span className="font-mono text-amber-300">
                  {selectedOpening.sillHeightCm} cm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={5}
                value={selectedOpening.sillHeightCm}
                onChange={(e) =>
                  onUpdateOpening(selectedOpening.id, {
                    sillHeightCm: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            {selectedOpening.type === 'single-door' && (
              <div className="space-y-2 border-t border-slate-800 pt-2">
                <div className="text-slate-400">門扇開啟方向</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOpening(selectedOpening.id, {
                        swingHinge:
                          selectedOpening.swingHinge === 'left'
                            ? 'right'
                            : 'left',
                      })
                    }
                    className="rounded border border-slate-700 bg-slate-800 py-1.5 text-slate-200 hover:bg-slate-700"
                  >
                    {selectedOpening.swingHinge === 'left' ? '左開門' : '右開門'}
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
                    className="rounded border border-slate-700 bg-slate-800 py-1.5 text-slate-200 hover:bg-slate-700"
                  >
                    {selectedOpening.swingSide === 'inward' ? '內推' : '外拉'}
                  </button>
                </div>
              </div>
            )}

            {selectedOpening.type === 'wall-opening' && (
              <label className="flex cursor-pointer items-center justify-between border-t border-slate-800 pt-2 text-slate-300">
                <span>拱門造型開孔 (Arch Top)</span>
                <input
                  type="checkbox"
                  checked={selectedOpening.archTop}
                  onChange={(e) =>
                    onUpdateOpening(selectedOpening.id, {
                      archTop: e.target.checked,
                    })
                  }
                  className="rounded border-slate-600 bg-slate-800 accent-amber-500"
                />
              </label>
            )}
          </div>
        ) : (
          /* 3. 建築格局主選單：樓層規劃與管理 + 垂直動線 + 門窗 + 牆體設定 */
          <>
            {/* 多樓層規劃與管理面板（Floor Manager） */}
            {(() => {
              const sortedDesc = [...floors].sort(
                (a, b) => b.levelIndex - a.levelIndex
              );
              const activeFloor =
                floors.find((f) => f.id === activeFloorId) ?? floors[0];

              return (
                <div className="space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-medium text-slate-200">
                      <Layers className="h-3.5 w-3.5 text-indigo-400" />
                      樓層規劃與管理
                    </span>
                    <button
                      type="button"
                      onClick={onToggleShowAllFloors}
                      className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                        showAllFloors
                          ? 'bg-indigo-600/30 text-indigo-300'
                          : 'bg-amber-600/30 text-amber-300'
                      }`}
                    >
                      {showAllFloors ? '全樓層' : '僅本層'}
                    </button>
                  </div>

                  {/* 由上往下排列的樓層列表 */}
                  <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                    {sortedDesc.map((f) => {
                      const isActive = f.id === activeFloorId;
                      return (
                        <div
                          key={f.id}
                          onClick={() => onSelectFloor(f.id)}
                          className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs transition ${
                            isActive
                              ? 'bg-indigo-600/25 text-indigo-100 ring-1 ring-indigo-500/60'
                              : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-medium">{f.name}</span>
                            <span className="text-[10px] text-slate-400">
                              {f.floorHeightCm}cm
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFloorVisible(f.id);
                              }}
                              className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white"
                              title={f.visible ? '隱藏此樓層 3D' : '顯示此樓層 3D'}
                            >
                              {f.visible ? (
                                <Eye className="h-3 w-3 text-sky-400" />
                              ) : (
                                <EyeOff className="h-3 w-3 text-slate-500" />
                              )}
                            </button>
                            {f.levelIndex !== 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteFloor(f.id);
                                }}
                                className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                                title="刪除此樓層"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 新增樓層與複製樓層按鈕 */}
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={onAddFloor}
                      className="flex items-center justify-center gap-0.5 rounded bg-indigo-600/80 py-1.5 font-medium text-white hover:bg-indigo-500"
                      title="向上新增空白樓層"
                    >
                      <Plus className="h-3 w-3" />
                      空白樓層
                    </button>
                    <button
                      type="button"
                      onClick={onDuplicateFloorUp}
                      className="flex items-center justify-center gap-0.5 rounded bg-sky-600/80 py-1.5 font-medium text-white hover:bg-sky-500"
                      title="複製目前樓層外牆與門窗向上增建"
                    >
                      <CopyPlus className="h-3 w-3" />
                      複製上建
                    </button>
                    <button
                      type="button"
                      onClick={onAddBasement}
                      className="flex items-center justify-center gap-0.5 rounded border border-slate-700 bg-slate-800 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
                      title="向下新增地下室 (B1/B2...)"
                    >
                      <ArrowDownToLine className="h-3 w-3" />
                      地下室
                    </button>
                  </div>

                  {/* 目前選取樓層的獨立淨高與樓板厚度設定 */}
                  {activeFloor && (
                    <div className="space-y-2 border-t border-slate-800 pt-2 text-[11px]">
                      <div>
                        <div className="mb-0.5 flex justify-between text-slate-300">
                          <span>{activeFloor.name} 淨高</span>
                          <span className="font-mono text-indigo-300">
                            {activeFloor.floorHeightCm} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={200}
                          max={500}
                          step={5}
                          value={activeFloor.floorHeightCm}
                          onChange={(e) =>
                            onUpdateFloor(activeFloor.id, {
                              floorHeightCm: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full accent-indigo-500"
                        />
                      </div>

                      <div>
                        <div className="mb-0.5 flex justify-between text-slate-300">
                          <span>樓板厚度 (Slab)</span>
                          <span className="font-mono text-indigo-300">
                            {activeFloor.slabThicknessCm} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={40}
                          step={1}
                          value={activeFloor.slabThicknessCm}
                          onChange={(e) =>
                            onUpdateFloor(activeFloor.id, {
                              slabThicknessCm: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full accent-indigo-500"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={onGenerateSlabForActiveFloor}
                        className="w-full rounded border border-slate-700 bg-slate-800 py-1 text-slate-200 hover:bg-slate-700"
                      >
                        為 {activeFloor.name} 生成實體樓板
                      </button>

                      {/* 地板 / 天花板 / 屋頂可展開設定區塊 */}
                      <div className="space-y-1.5 border-t border-slate-800 pt-2">
                        {/* A. 地板設定 (Flooring) */}
                        <div className="rounded border border-slate-800 bg-slate-900/70">
                          <div className="flex items-center justify-between px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSection((s) =>
                                  s === 'flooring' ? null : 'flooring'
                                )
                              }
                              className="flex items-center gap-1 font-medium text-slate-200"
                            >
                              {openSection === 'flooring' ? (
                                <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              )}
                              <span>地板設定 (Flooring)</span>
                            </button>
                            <input
                              type="checkbox"
                              checked={activeFloor.flooring.enabled}
                              onChange={(e) =>
                                onUpdateFloor(activeFloor.id, {
                                  flooring: {
                                    ...activeFloor.flooring,
                                    enabled: e.target.checked,
                                  },
                                })
                              }
                              className="rounded border-slate-600 bg-slate-800 accent-amber-500"
                            />
                          </div>
                          {openSection === 'flooring' && (
                            <div className="space-y-2 border-t border-slate-800 p-2">
                              <div>
                                <div className="mb-1 text-[11px] font-medium text-slate-300">
                                  選擇地板規格（套用至整層或分區地板）
                                </div>
                                <div className="grid grid-cols-2 gap-1">
                                  {FLOOR_SPEC_PRESETS.map((spec) => {
                                    const active =
                                      activeFloor.flooring.materialId ===
                                        spec.materialId &&
                                      activeFloor.flooring.thicknessCm ===
                                        spec.thicknessCm;
                                    return (
                                      <button
                                        key={spec.id}
                                        type="button"
                                        onClick={() =>
                                          onUpdateFloor(activeFloor.id, {
                                            flooring: {
                                              ...activeFloor.flooring,
                                              enabled: true,
                                              materialId: spec.materialId,
                                              thicknessCm: spec.thicknessCm,
                                              roughness: spec.roughness,
                                              uvScale: spec.uvScale,
                                            },
                                          })
                                        }
                                        className={`flex flex-col rounded border px-2 py-1 text-left transition ${
                                          active
                                            ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                                            : 'border-slate-700/80 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                                        }`}
                                      >
                                        <span className="truncate text-[10px] font-medium">
                                          {spec.label}
                                        </span>
                                        <span className="truncate text-[9px] text-slate-400">
                                          {spec.desc}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={onStartDrawFloorZone}
                                className="flex w-full items-center justify-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 py-1 text-[11px] text-sky-200 hover:bg-sky-500/25"
                              >
                                <PaintBucket className="h-3 w-3" />
                                依此規格手動框選分區地板
                              </button>
                              <div>
                                <div className="mb-0.5 flex justify-between text-slate-400">
                                  <span>地板厚度</span>
                                  <span className="font-mono text-amber-300">
                                    {activeFloor.flooring.thicknessCm} cm
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={15}
                                  step={1}
                                  value={activeFloor.flooring.thicknessCm}
                                  onChange={(e) =>
                                    onUpdateFloor(activeFloor.id, {
                                      flooring: {
                                        ...activeFloor.flooring,
                                        thicknessCm: parseInt(e.target.value, 10),
                                      },
                                    })
                                  }
                                  className="w-full accent-amber-500"
                                />
                              </div>
                              <SurfaceMaterialControl
                                presets={FLOOR_MATERIALS}
                                materialId={activeFloor.flooring.materialId}
                                tintColor={activeFloor.flooring.tintColor}
                                roughness={activeFloor.flooring.roughness}
                                uvScale={activeFloor.flooring.uvScale}
                                onChange={(patch) =>
                                  onUpdateFloor(activeFloor.id, {
                                    flooring: {
                                      ...activeFloor.flooring,
                                      ...patch,
                                    },
                                  })
                                }
                              />
                            </div>
                          )}
                        </div>

                        {/* B. 天花板設定 (Ceiling) */}
                        <div className="rounded border border-slate-800 bg-slate-900/70">
                          <div className="flex items-center justify-between px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSection((s) =>
                                  s === 'ceiling' ? null : 'ceiling'
                                )
                              }
                              className="flex items-center gap-1 font-medium text-slate-200"
                            >
                              {openSection === 'ceiling' ? (
                                <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              )}
                              <span>天花板設定 (Ceiling)</span>
                            </button>
                            <input
                              type="checkbox"
                              checked={activeFloor.ceiling.enabled}
                              onChange={(e) =>
                                onUpdateFloor(activeFloor.id, {
                                  ceiling: {
                                    ...activeFloor.ceiling,
                                    enabled: e.target.checked,
                                  },
                                })
                              }
                              className="rounded border-slate-600 bg-slate-800 accent-sky-500"
                            />
                          </div>
                          {openSection === 'ceiling' && (
                            <div className="space-y-2 border-t border-slate-800 p-2">
                              <label className="flex cursor-pointer items-center justify-between text-[11px] text-slate-300">
                                <span>俯視檢視時仍顯示天花板</span>
                                <input
                                  type="checkbox"
                                  checked={activeFloor.ceiling.visibleInTopView}
                                  onChange={(e) =>
                                    onUpdateFloor(activeFloor.id, {
                                      ceiling: {
                                        ...activeFloor.ceiling,
                                        visibleInTopView: e.target.checked,
                                      },
                                    })
                                  }
                                  className="rounded border-slate-600 bg-slate-800 accent-sky-500"
                                />
                              </label>
                              <div>
                                <div className="mb-0.5 flex justify-between text-slate-400">
                                  <span>天花板降板偏移</span>
                                  <span className="font-mono text-sky-300">
                                    {activeFloor.ceiling.heightOffsetCm} cm
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={60}
                                  step={2}
                                  value={activeFloor.ceiling.heightOffsetCm}
                                  onChange={(e) =>
                                    onUpdateFloor(activeFloor.id, {
                                      ceiling: {
                                        ...activeFloor.ceiling,
                                        heightOffsetCm: parseInt(
                                          e.target.value,
                                          10
                                        ),
                                      },
                                    })
                                  }
                                  className="w-full accent-sky-500"
                                />
                              </div>
                              <SurfaceMaterialControl
                                presets={CEILING_MATERIALS}
                                materialId={activeFloor.ceiling.materialId}
                                tintColor={activeFloor.ceiling.tintColor}
                                roughness={activeFloor.ceiling.roughness}
                                uvScale={activeFloor.ceiling.uvScale}
                                onChange={(patch) =>
                                  onUpdateFloor(activeFloor.id, {
                                    ceiling: {
                                      ...activeFloor.ceiling,
                                      ...patch,
                                    },
                                  })
                                }
                              />
                            </div>
                          )}
                        </div>

                        {/* C. 屋頂生成器 (Roof Generator) */}
                        <div className="rounded border border-slate-800 bg-slate-900/70">
                          <div className="flex items-center justify-between px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSection((s) =>
                                  s === 'roof' ? null : 'roof'
                                )
                              }
                              className="flex items-center gap-1 font-medium text-slate-200"
                            >
                              {openSection === 'roof' ? (
                                <ChevronDown className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              )}
                              <Home className="h-3 w-3 text-emerald-400" />
                              <span>屋頂生成器 (Roof)</span>
                            </button>
                            <input
                              type="checkbox"
                              checked={activeFloor.roof.enabled}
                              onChange={(e) =>
                                onUpdateFloor(activeFloor.id, {
                                  roof: {
                                    ...activeFloor.roof,
                                    enabled: e.target.checked,
                                  },
                                })
                              }
                              className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
                            />
                          </div>
                          {openSection === 'roof' && (
                            <div className="space-y-2 border-t border-slate-800 p-2">
                              <div className="grid grid-cols-2 gap-1">
                                {(
                                  [
                                    { id: 'flat', label: '平屋頂(女兒牆)' },
                                    { id: 'gable', label: '雙坡斜屋頂' },
                                    { id: 'hip', label: '四坡屋頂' },
                                    { id: 'shed', label: '單坡屋頂' },
                                  ] as const
                                ).map((rt) => (
                                  <button
                                    key={rt.id}
                                    type="button"
                                    onClick={() =>
                                      onUpdateFloor(activeFloor.id, {
                                        roof: {
                                          ...activeFloor.roof,
                                          enabled: true,
                                          type: rt.id as RoofType,
                                        },
                                      })
                                    }
                                    className={`rounded border py-1 text-[10px] ${
                                      activeFloor.roof.type === rt.id
                                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                                        : 'border-slate-700 bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    {rt.label}
                                  </button>
                                ))}
                              </div>

                              {activeFloor.roof.type !== 'flat' && (
                                <div>
                                  <div className="mb-0.5 flex justify-between text-slate-400">
                                    <span>屋頂坡度</span>
                                    <span className="font-mono text-emerald-300">
                                      {activeFloor.roof.pitchAngle}°
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={5}
                                    max={45}
                                    step={1}
                                    value={activeFloor.roof.pitchAngle}
                                    onChange={(e) =>
                                      onUpdateFloor(activeFloor.id, {
                                        roof: {
                                          ...activeFloor.roof,
                                          pitchAngle: parseInt(
                                            e.target.value,
                                            10
                                          ),
                                        },
                                      })
                                    }
                                    className="w-full accent-emerald-500"
                                  />
                                </div>
                              )}

                              <div>
                                <div className="mb-0.5 flex justify-between text-slate-400">
                                  <span>屋簷出挑深度</span>
                                  <span className="font-mono text-emerald-300">
                                    {activeFloor.roof.overhangCm} cm
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={120}
                                  step={5}
                                  value={activeFloor.roof.overhangCm}
                                  onChange={(e) =>
                                    onUpdateFloor(activeFloor.id, {
                                      roof: {
                                        ...activeFloor.roof,
                                        overhangCm: parseInt(e.target.value, 10),
                                      },
                                    })
                                  }
                                  className="w-full accent-emerald-500"
                                />
                              </div>

                              <SurfaceMaterialControl
                                presets={ROOF_MATERIALS}
                                materialId={activeFloor.roof.materialId}
                                tintColor={activeFloor.roof.tintColor}
                                roughness={activeFloor.roof.roughness}
                                uvScale={activeFloor.roof.uvScale}
                                onChange={(patch) =>
                                  onUpdateFloor(activeFloor.id, {
                                    roof: {
                                      ...activeFloor.roof,
                                      ...patch,
                                    },
                                  })
                                }
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 垂直動線元件庫（樓梯與電梯） */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 font-medium text-slate-300">
                <ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />
                垂直動線元件庫（樓梯與電梯）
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
                      className={`flex flex-col rounded-md border px-2 py-1.5 text-left transition ${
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

            {/* 門窗元件庫 */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 font-medium text-slate-300">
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
                      onClick={() =>
                        onSelectOpeningPreset(active ? null : preset)
                      }
                      className={`flex flex-col rounded-md border px-2 py-1.5 text-left transition ${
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

            {/* 繪製模式切換與一鍵轉牆 */}
            <div className="space-y-2">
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

              <button
                type="button"
                disabled={!canConvert}
                onClick={onConvertToWall}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 py-2 font-medium text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {canConvert
                  ? `將「${selectedShape.name}」一鍵轉牆`
                  : '選取一般圖形可一鍵轉牆'}
              </button>
            </div>

            <div className="h-px bg-slate-800" />

            {/* 牆體尺寸參數滑桿 */}
            <div className="space-y-2">
              <div>
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>牆體厚度 (Thickness)</span>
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
                    onChangeSettings({
                      thicknessCm: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>牆體高度 (Height)</span>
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
            </div>

            <div className="h-px bg-slate-800" />

            {/* 牆體材質預設 */}
            <div>
              <div className="mb-1.5 text-slate-400">牆體建築材質預設</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WALL_MATERIAL_PRESETS.map((preset) => {
                  const active =
                    wallSettings.color.toLowerCase() ===
                    preset.color.toLowerCase();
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
            </div>

            <div className="h-px bg-slate-800" />

            {/* 建築輔助工具 */}
            <div className="space-y-1.5">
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
          </>
        )}
      </div>
    </FloatingPanel>
  );
};
