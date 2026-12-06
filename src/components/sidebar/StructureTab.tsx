import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  DoorOpen,
  Eye,
  EyeOff,
  Home,
  Layers,
  PaintBucket,
  Plus,
  Shapes,
  Trash2,
} from 'lucide-react';
import {
  FLOOR_SPEC_PRESETS,
  type FloorLevel,
  type OpeningItem,
  type RoofType,
  type Shape2DItem,
  type VerticalItem,
} from '../../types/scene';
import {
  CEILING_MATERIALS,
  FLOOR_MATERIALS,
  ROOF_MATERIALS,
  type ProceduralMaterialPreset,
} from '../../utils/proceduralMaterials';

interface StructureTabProps {
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  selectedId: string | null;
  selectedOpeningId: string | null;
  selectedCirculationId: string | null;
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

/** 共用的程式化材質設定控制元件 */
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

/**
 * 樓層與大綱分頁：
 * 管理多樓層、每層地板/天花板/屋頂結構，以及目前樓層物件大綱列表
 */
export const StructureTab: React.FC<StructureTabProps> = ({
  floors,
  activeFloorId,
  showAllFloors,
  shapes,
  openings,
  circulations,
  selectedId,
  selectedOpeningId,
  selectedCirculationId,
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
  const [openSection, setOpenSection] = useState<
    'flooring' | 'ceiling' | 'roof' | null
  >('flooring');

  const sortedDesc = [...floors].sort((a, b) => b.levelIndex - a.levelIndex);
  const activeFloor =
    floors.find((f) => f.id === activeFloorId) ?? floors[0];

  const floorShapes = shapes.filter(
    (s) => (s.floorId ?? floors[0]?.id) === activeFloorId
  );
  const floorOpenings = openings.filter((op) =>
    floorShapes.some((s) => s.id === op.wallId)
  );
  const floorCirculations = circulations.filter(
    (c) => c.floorId === activeFloorId || c.type === 'elevator'
  );

  return (
    <div className="space-y-4 text-xs">
      {/* 1. 樓層規劃與管理 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            樓層切換
          </span>
          <button
            type="button"
            onClick={onToggleShowAllFloors}
            className={`rounded px-2 py-0.5 text-[10px] transition ${
              showAllFloors
                ? 'bg-indigo-600/30 text-indigo-300'
                : 'bg-amber-600/30 text-amber-300'
            }`}
          >
            {showAllFloors ? '3D 全樓層' : '3D 僅本層'}
          </button>
        </div>

        <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
          {sortedDesc.map((f) => {
            const isActive = f.id === activeFloorId;
            return (
              <div
                key={f.id}
                onClick={() => onSelectFloor(f.id)}
                className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 transition ${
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
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1 text-[10px]">
          <button
            type="button"
            onClick={onAddFloor}
            className="flex items-center justify-center gap-0.5 rounded bg-indigo-600/80 py-1.5 font-medium text-white hover:bg-indigo-500"
          >
            <Plus className="h-3 w-3" />
            空白樓層
          </button>
          <button
            type="button"
            onClick={onDuplicateFloorUp}
            className="flex items-center justify-center gap-0.5 rounded bg-sky-600/80 py-1.5 font-medium text-white hover:bg-sky-500"
          >
            <CopyPlus className="h-3 w-3" />
            複製上建
          </button>
          <button
            type="button"
            onClick={onAddBasement}
            className="flex items-center justify-center gap-0.5 rounded border border-slate-700 bg-slate-800 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
          >
            <ArrowDownToLine className="h-3 w-3" />
            地下室
          </button>
        </div>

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
          </div>
        )}
      </div>

      {/* 2. 地板 / 天花板 / 屋頂設定 */}
      {activeFloor && (
        <div className="space-y-1.5">
          {/* A. 地板設定 */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60">
            <div className="flex items-center justify-between px-2.5 py-2">
              <button
                type="button"
                onClick={() =>
                  setOpenSection((s) => (s === 'flooring' ? null : 'flooring'))
                }
                className="flex items-center gap-1 font-medium text-slate-200"
              >
                {openSection === 'flooring' ? (
                  <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>地板規格設定 (Flooring)</span>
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
              <div className="space-y-2 border-t border-slate-800 p-2.5">
                <div className="grid grid-cols-2 gap-1">
                  {FLOOR_SPEC_PRESETS.map((spec) => {
                    const active =
                      activeFloor.flooring.materialId === spec.materialId &&
                      activeFloor.flooring.thicknessCm === spec.thicknessCm;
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

                <button
                  type="button"
                  onClick={onStartDrawFloorZone}
                  className="flex w-full items-center justify-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 py-1.5 text-[11px] text-sky-200 hover:bg-sky-500/25"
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
                      flooring: { ...activeFloor.flooring, ...patch },
                    })
                  }
                />
              </div>
            )}
          </div>

          {/* B. 天花板設定 */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60">
            <div className="flex items-center justify-between px-2.5 py-2">
              <button
                type="button"
                onClick={() =>
                  setOpenSection((s) => (s === 'ceiling' ? null : 'ceiling'))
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
              <div className="space-y-2 border-t border-slate-800 p-2.5">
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
                    <span>降板高度偏移</span>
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
                          heightOffsetCm: parseInt(e.target.value, 10),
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
                      ceiling: { ...activeFloor.ceiling, ...patch },
                    })
                  }
                />
              </div>
            )}
          </div>

          {/* C. 屋頂生成器 */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60">
            <div className="flex items-center justify-between px-2.5 py-2">
              <button
                type="button"
                onClick={() =>
                  setOpenSection((s) => (s === 'roof' ? null : 'roof'))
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
              <div className="space-y-2 border-t border-slate-800 p-2.5">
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
                            pitchAngle: parseInt(e.target.value, 10),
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
                      roof: { ...activeFloor.roof, ...patch },
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. 本層物件大綱列表 */}
      <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
        <div className="flex items-center justify-between font-semibold text-slate-200">
          <span>{activeFloor?.name} 物件大綱</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
            {floorShapes.length + floorOpenings.length + floorCirculations.length}
          </span>
        </div>

        <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
          {floorShapes.length + floorOpenings.length + floorCirculations.length ===
          0 ? (
            <div className="py-3 text-center text-[11px] text-slate-500">
              本層尚無物件，請於左側繪圖或從元件庫新增
            </div>
          ) : (
            <>
              {floorShapes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectOutlineShape(s.id)}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] transition ${
                    selectedId === s.id
                      ? 'bg-indigo-600/30 text-indigo-100 ring-1 ring-indigo-500/50'
                      : 'bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Shapes className="h-3 w-3 shrink-0 text-indigo-400" />
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
              {floorOpenings.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => onSelectOutlineOpening(op.id)}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] transition ${
                    selectedOpeningId === op.id
                      ? 'bg-amber-600/30 text-amber-100 ring-1 ring-amber-500/50'
                      : 'bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <DoorOpen className="h-3 w-3 shrink-0 text-amber-400" />
                  <span className="truncate">{op.name}</span>
                </button>
              ))}
              {floorCirculations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectOutlineCirculation(c.id)}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] transition ${
                    selectedCirculationId === c.id
                      ? 'bg-sky-600/30 text-sky-100 ring-1 ring-sky-500/50'
                      : 'bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <ArrowUpDown className="h-3 w-3 shrink-0 text-sky-400" />
                  <span className="truncate">{c.name}</span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
