import React, { useState } from 'react';
import {
  ArrowUpDown,
  Copy,
  DoorOpen,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  RotateCw,
  Sliders,
  Sun,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  CIRCULATION_MATERIALS,
  WALL_MATERIAL_PRESETS,
  type CirculationMaterialId,
  type FloorLevel,
  type HandrailStyle,
  type LightConfig,
  type MaterialKind,
  type OpeningItem,
  type Point2D,
  type Shape2DItem,
  type VerticalItem,
} from '../../types/scene';
import {
  computeStairMetrics,
  getFloorClimbInfo,
} from '../../utils/circulationGeometry';
import {
  getPolygonBounds,
  mirrorPolygon,
  resizePolygonToSize,
  rotatePolygon,
  translatePolygonToCenter,
} from '../../utils/geometry2d';

interface InspectorTabProps {
  selectedShape: Shape2DItem | null;
  selectedOpening: OpeningItem | null;
  selectedCirculation: VerticalItem | null;
  floors: FloorLevel[];
  wallOpenings: OpeningItem[];
  lightConfig: LightConfig;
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
}

/**
 * 屬性編輯分頁（Inspector）：
 * 統一呈現目前選取的造型、牆體、門窗或樓梯/電梯參數；未選取時顯示 3D 燈光與操作提示
 */
export const InspectorTab: React.FC<InspectorTabProps> = ({
  selectedShape,
  selectedOpening,
  selectedCirculation,
  floors,
  wallOpenings,
  lightConfig,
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
}) => {
  const [lockAspect, setLockAspect] = useState(false);
  const [rotateStepDeg, setRotateStepDeg] = useState(15);

  // 1. 選取了樓梯 / 電梯
  if (selectedCirculation) {
    const climb = getFloorClimbInfo(floors, selectedCirculation.floorId);
    const metrics = computeStairMetrics(
      climb.totalRiseM,
      selectedCirculation.widthCm,
      selectedCirculation.treadDepthCm
    );
    const isElevator = selectedCirculation.type === 'elevator';

    return (
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-2">
          <div className="flex items-center gap-1.5 font-semibold text-sky-200">
            <ArrowUpDown className="h-4 w-4 text-sky-400" />
            <span>{selectedCirculation.name}</span>
          </div>
          <button
            type="button"
            onClick={() => onDeleteCirculation(selectedCirculation.id)}
            className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
            title="刪除"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded bg-slate-800/60 px-2.5 py-1.5 text-[11px] text-slate-300">
          {isElevator
            ? `貫穿 ${floors[selectedCirculation.startFloorIndex]?.name ?? '1F'} ～ ${floors[selectedCirculation.endFloorIndex]?.name ?? '2F'}`
            : `總爬升 ${Math.round(climb.totalRiseM * 100)} cm · 自動計算 ${metrics.stepCount} 階（${(metrics.riserHeightM * 100).toFixed(1)} cm/階）`}
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2">
          <span className="text-slate-200">自動在上層樓板建立開孔</span>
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
  }

  // 2. 選取了門窗
  if (selectedOpening) {
    return (
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2">
          <div className="flex items-center gap-1.5 font-semibold text-amber-200">
            <DoorOpen className="h-4 w-4 text-amber-400" />
            <span>{selectedOpening.name}</span>
          </div>
          <button
            type="button"
            onClick={() => onDeleteOpening(selectedOpening.id)}
            className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
            title="刪除此門窗（恢復完整牆面）"
          >
            <Trash2 className="h-3.5 w-3.5" />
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
                      selectedOpening.swingHinge === 'left' ? 'right' : 'left',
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
    );
  }

  // 3. 選取了一般造型或建築牆體
  if (selectedShape) {
    const bounds = getPolygonBounds(selectedShape.points);

    const handleSizeChange = (axis: 'width' | 'height', nextVal: number) => {
      if (Number.isNaN(nextVal) || nextVal < 0.05) return;
      if (lockAspect && bounds.width > 0 && bounds.height > 0) {
        const ratio =
          axis === 'width' ? nextVal / bounds.width : nextVal / bounds.height;
        onUpdateShapePoints(
          selectedShape.id,
          resizePolygonToSize(
            selectedShape.points,
            bounds.width * ratio,
            bounds.height * ratio
          ),
          true
        );
      } else {
        onUpdateShapePoints(
          selectedShape.id,
          resizePolygonToSize(
            selectedShape.points,
            axis === 'width' ? nextVal : bounds.width,
            axis === 'height' ? nextVal : bounds.height
          ),
          true
        );
      }
    };

    return (
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">
            物件名稱 / 標籤
          </label>
          <input
            type="text"
            value={selectedShape.name}
            onChange={(e) =>
              onUpdateShape(selectedShape.id, { name: e.target.value })
            }
            className="w-full rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={onDuplicateSelected}
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
          >
            <Copy className="h-3.5 w-3.5 text-sky-400" />
            複製
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateShapePoints(
                selectedShape.id,
                mirrorPolygon(selectedShape.points, 'horizontal'),
                true
              )
            }
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5 text-indigo-400" />
            水平鏡像
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateShapePoints(
                selectedShape.id,
                mirrorPolygon(selectedShape.points, 'vertical'),
                true
              )
            }
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
          >
            <FlipVertical2 className="h-3.5 w-3.5 text-indigo-400" />
            垂直鏡像
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex flex-col items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/10 py-1.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            刪除
          </button>
        </div>

        {!selectedShape.isWall &&
          !selectedShape.isSlab &&
          !selectedShape.isFloorZone && (
            <button
              type="button"
              onClick={onConvertToWall}
              className="flex min-h-[40px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-500 active:scale-[0.99]"
            >
              <Wand2 className="h-4 w-4" />
              一鍵轉為建築牆體
            </button>
          )}

        <div className="h-px bg-slate-800" />

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>座標與尺寸 (公尺)</span>
            <button
              type="button"
              onClick={() => setLockAspect((v) => !v)}
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${
                lockAspect
                  ? 'bg-indigo-600/30 text-indigo-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {lockAspect ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Unlock className="h-3 w-3" />
              )}
              鎖定比例
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-500">
                X 座標 (m)
              </span>
              <input
                type="number"
                step={0.1}
                value={Number(bounds.cx.toFixed(2))}
                onChange={(e) => {
                  const nx = parseFloat(e.target.value);
                  if (!Number.isNaN(nx)) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      translatePolygonToCenter(
                        selectedShape.points,
                        nx,
                        bounds.cy
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-500">
                Y 座標 (m)
              </span>
              <input
                type="number"
                step={0.1}
                value={Number(bounds.cy.toFixed(2))}
                onChange={(e) => {
                  const ny = parseFloat(e.target.value);
                  if (!Number.isNaN(ny)) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      translatePolygonToCenter(
                        selectedShape.points,
                        bounds.cx,
                        ny
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-500">
                寬度 Width (m)
              </span>
              <input
                type="number"
                step={0.1}
                min={0.05}
                value={Number(bounds.width.toFixed(2))}
                onChange={(e) =>
                  handleSizeChange('width', parseFloat(e.target.value))
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-500">
                長度 Length (m)
              </span>
              <input
                type="number"
                step={0.1}
                min={0.05}
                value={Number(bounds.height.toFixed(2))}
                onChange={(e) =>
                  handleSizeChange('height', parseFloat(e.target.value))
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-400">旋轉 (°)</span>
            <input
              type="number"
              step={15}
              value={rotateStepDeg}
              onChange={(e) =>
                setRotateStepDeg(parseFloat(e.target.value) || 0)
              }
              className="w-16 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                const rad = ((rotateStepDeg || 15) * Math.PI) / 180;
                onUpdateShapePoints(
                  selectedShape.id,
                  rotatePolygon(
                    selectedShape.points,
                    { x: bounds.cx, y: bounds.cy },
                    rad
                  ),
                  true
                );
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              <RotateCw className="h-3 w-3 text-sky-400" />
              套用旋轉
            </button>
          </div>
        </div>

        <div className="h-px bg-slate-800" />

        {selectedShape.isWall ? (
          <div className="space-y-2.5">
            <div className="text-[11px] font-medium text-amber-300">
              建築牆體參數
            </div>
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>牆體厚度</span>
                <span className="font-mono text-amber-300">
                  {Math.round((selectedShape.wallThickness ?? 0.15) * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={1}
                value={Math.round((selectedShape.wallThickness ?? 0.15) * 100)}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    wallThickness: parseInt(e.target.value, 10) / 100,
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>牆體高度</span>
                <span className="font-mono text-amber-300">
                  {Math.round(selectedShape.depth * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={600}
                step={10}
                value={Math.round(selectedShape.depth * 100)}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    depth: parseInt(e.target.value, 10) / 100,
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {WALL_MATERIAL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateShape(selectedShape.id, {
                      color: preset.color,
                      roughness: preset.roughness,
                      metalness: preset.metalness,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[10px] ${
                    selectedShape.color.toLowerCase() ===
                    preset.color.toLowerCase()
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-800/70 text-slate-300'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={wallOpenings.length === 0}
              onClick={() => onClearWallOpenings(selectedShape.id)}
              className="w-full rounded border border-rose-500/40 bg-rose-500/10 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {wallOpenings.length > 0
                ? `清除此牆上的門窗 (${wallOpenings.length})`
                : '此牆目前無門窗'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>擠出厚度 (Depth)</span>
                <span className="font-mono text-indigo-300">
                  {selectedShape.depth.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={6}
                step={0.05}
                value={selectedShape.depth}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    depth: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>倒角大小 (Bevel)</span>
                <span className="font-mono text-indigo-300">
                  {((selectedShape.bevelSize ?? 0) * 100).toFixed(1)} cm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.12}
                step={0.005}
                value={selectedShape.bevelSize ?? 0}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    bevelSize: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between text-slate-300">
              <span>閉合路徑 (Closed Path)</span>
              <input
                type="checkbox"
                checked={!selectedShape.isOpenPath}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    isOpenPath: !e.target.checked,
                  })
                }
                className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
              />
            </label>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">材質顏色</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={selectedShape.color}
                  onChange={(e) =>
                    onUpdateShape(selectedShape.id, { color: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
                <span className="font-mono text-[11px] text-slate-400">
                  {selectedShape.color}
                </span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>金屬度 (Metalness)</span>
                <span className="font-mono text-slate-400">
                  {selectedShape.metalness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={selectedShape.metalness}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    metalness: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>粗糙度 (Roughness)</span>
                <span className="font-mono text-slate-400">
                  {selectedShape.roughness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={selectedShape.roughness}
                onChange={(e) =>
                  onUpdateShape(selectedShape.id, {
                    roughness: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <select
              value={selectedShape.materialKind}
              onChange={(e) =>
                onUpdateShape(selectedShape.id, {
                  materialKind: e.target.value as MaterialKind,
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="standard">MeshStandardMaterial</option>
              <option value="physical">MeshPhysicalMaterial</option>
            </select>
          </div>
        )}
      </div>
    );
  }

  // 4. 未選取任何物件：顯示環境燈光與操作指引
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-lg border border-dashed border-slate-700/80 bg-slate-950/50 p-4 text-center text-slate-400">
        <Sliders className="mx-auto mb-1.5 h-5 w-5 text-slate-500" />
        在 2D 畫布、3D 視窗或「樓層與大綱」點擊任一物件，即可於此處編輯幾何與材質。
      </div>

      <div className="space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          3D 場景方向光角度
        </div>
        <div>
          <div className="mb-1 flex justify-between text-slate-300">
            <span>水平方位角</span>
            <span className="font-mono text-amber-300">
              {lightConfig.azimuthDeg}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={5}
            value={lightConfig.azimuthDeg}
            onChange={(e) =>
              onChangeLightConfig({ azimuthDeg: parseInt(e.target.value, 10) })
            }
            className="w-full accent-amber-500"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-slate-300">
            <span>太陽仰角</span>
            <span className="font-mono text-amber-300">
              {lightConfig.elevationDeg}°
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={85}
            step={1}
            value={lightConfig.elevationDeg}
            onChange={(e) =>
              onChangeLightConfig({
                elevationDeg: parseInt(e.target.value, 10),
              })
            }
            className="w-full accent-amber-500"
          />
        </div>
      </div>
    </div>
  );
};
