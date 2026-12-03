import React, { useState } from 'react';
import {
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  RotateCw,
  Sliders,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  WALL_MATERIAL_PRESETS,
  type MaterialKind,
  type OpeningItem,
  type Point2D,
  type Shape2DItem,
} from '../types/scene';
import {
  getPolygonBounds,
  mirrorPolygon,
  resizePolygonToSize,
  rotatePolygon,
  translatePolygonToCenter,
} from '../utils/geometry2d';
import { FloatingPanel } from './FloatingPanel';

interface PropertiesInspectorProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  shape: Shape2DItem;
  wallOpenings: OpeningItem[];
  onUpdateShape: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateShapePoints: (id: string, points: Point2D[], commit: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onConvertToWall: () => void;
  onClearWallOpenings: (wallId: string) => void;
}

/**
 * 右側浮動「屬性編輯面板（Properties Inspector Panel）」
 * 只要選取一般造型或建築牆體，即自動顯示通用幾何數值與專屬動態屬性
 */
export const PropertiesInspector: React.FC<PropertiesInspectorProps> = ({
  isOpen,
  onToggleOpen,
  shape,
  wallOpenings,
  onUpdateShape,
  onUpdateShapePoints,
  onDuplicate,
  onDelete,
  onConvertToWall,
  onClearWallOpenings,
}) => {
  const [lockAspect, setLockAspect] = useState(false);
  const [rotateStepDeg, setRotateStepDeg] = useState(0);

  const bounds = getPolygonBounds(shape.points);

  const handleSizeChange = (axis: 'width' | 'height', nextVal: number) => {
    if (Number.isNaN(nextVal) || nextVal < 0.05) return;
    if (lockAspect && bounds.width > 0 && bounds.height > 0) {
      const ratio =
        axis === 'width' ? nextVal / bounds.width : nextVal / bounds.height;
      onUpdateShapePoints(
        shape.id,
        resizePolygonToSize(
          shape.points,
          bounds.width * ratio,
          bounds.height * ratio
        ),
        true
      );
    } else {
      onUpdateShapePoints(
        shape.id,
        resizePolygonToSize(
          shape.points,
          axis === 'width' ? nextVal : bounds.width,
          axis === 'height' ? nextVal : bounds.height
        ),
        true
      );
    }
  };

  const handleRotateApply = (degDelta: number) => {
    const rad = (degDelta * Math.PI) / 180;
    onUpdateShapePoints(
      shape.id,
      rotatePolygon(shape.points, { x: bounds.cx, y: bounds.cy }, rad),
      true
    );
  };

  return (
    <FloatingPanel
      title={
        <span className="flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5 text-indigo-400" />
          <span className="max-w-[140px] truncate">{shape.name}</span>
        </span>
      }
      reopenLabel="屬性面板"
      reopenIcon={<Sliders className="h-3.5 w-3.5 text-indigo-400" />}
      isOpen={isOpen}
      onToggleOpen={onToggleOpen}
      widthClass="w-72"
    >
      <div className="space-y-3 text-xs">
        {/* 1. 名稱與快速操作 */}
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">
            物件名稱 / 標籤
          </label>
          <input
            type="text"
            value={shape.name}
            onChange={(e) => onUpdateShape(shape.id, { name: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* 快速操作列：複製 / 水平鏡像 / 垂直鏡像 / 刪除 */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={onDuplicate}
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
            title="複製物件 (Ctrl+D)"
          >
            <Copy className="h-3.5 w-3.5 text-sky-400" />
            複製
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateShapePoints(
                shape.id,
                mirrorPolygon(shape.points, 'horizontal'),
                true
              )
            }
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
            title="水平鏡像翻轉"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5 text-indigo-400" />
            水平鏡像
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateShapePoints(
                shape.id,
                mirrorPolygon(shape.points, 'vertical'),
                true
              )
            }
            className="flex flex-col items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
            title="垂直鏡像翻轉"
          >
            <FlipVertical2 className="h-3.5 w-3.5 text-indigo-400" />
            垂直鏡像
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex flex-col items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/10 py-1.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
            title="刪除物件 (Delete)"
          >
            <Trash2 className="h-3.5 w-3.5" />
            刪除
          </button>
        </div>

        <div className="h-px bg-slate-800" />

        {/* 2. 通用幾何屬性：X / Y / 寬度 / 長度 / 旋轉 */}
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
              title="鎖定長寬比例"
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
                      shape.id,
                      translatePolygonToCenter(shape.points, nx, bounds.cy),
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
                      shape.id,
                      translatePolygonToCenter(shape.points, bounds.cx, ny),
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
            <span className="text-[10px] text-slate-400">旋轉增量 (°)</span>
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
              onClick={() => handleRotateApply(rotateStepDeg || 15)}
              className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              <RotateCw className="h-3 w-3 text-sky-400" />
              套用旋轉
            </button>
          </div>
        </div>

        <div className="h-px bg-slate-800" />

        {/* 3. 專屬屬性動態切換 */}
        {shape.isWall ? (
          /* A. 建築牆體專屬屬性 */
          <div className="space-y-2.5">
            <div className="text-[11px] font-medium text-amber-300">
              建築牆體參數
            </div>
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>牆體厚度 (Thickness)</span>
                <span className="font-mono text-amber-300">
                  {Math.round((shape.wallThickness ?? 0.15) * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={1}
                value={Math.round((shape.wallThickness ?? 0.15) * 100)}
                onChange={(e) =>
                  onUpdateShape(shape.id, {
                    wallThickness: parseInt(e.target.value, 10) / 100,
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>牆體高度 (Height)</span>
                <span className="font-mono text-amber-300">
                  {Math.round(shape.depth * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={600}
                step={10}
                value={Math.round(shape.depth * 100)}
                onChange={(e) =>
                  onUpdateShape(shape.id, {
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
                    onUpdateShape(shape.id, {
                      color: preset.color,
                      roughness: preset.roughness,
                      metalness: preset.metalness,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[10px] ${
                    shape.color.toLowerCase() === preset.color.toLowerCase()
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
              onClick={() => onClearWallOpenings(shape.id)}
              className="w-full rounded border border-rose-500/40 bg-rose-500/10 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {wallOpenings.length > 0
                ? `清除此牆上的門窗 (${wallOpenings.length})`
                : '此牆目前無門窗'}
            </button>
          </div>
        ) : (
          /* B. 一般 2D 造型專屬屬性 */
          <div className="space-y-2.5">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>擠出厚度 (Extrude Depth)</span>
                <span className="font-mono text-indigo-300">
                  {shape.depth.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={6}
                step={0.05}
                value={shape.depth}
                onChange={(e) =>
                  onUpdateShape(shape.id, { depth: parseFloat(e.target.value) })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>倒角大小 (Bevel)</span>
                <span className="font-mono text-indigo-300">
                  {((shape.bevelSize ?? 0) * 100).toFixed(1)} cm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.12}
                step={0.005}
                value={shape.bevelSize ?? 0}
                onChange={(e) =>
                  onUpdateShape(shape.id, {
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
                checked={!shape.isOpenPath}
                onChange={(e) =>
                  onUpdateShape(shape.id, { isOpenPath: !e.target.checked })
                }
                className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
              />
            </label>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">材質顏色</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={shape.color}
                  onChange={(e) =>
                    onUpdateShape(shape.id, { color: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
                <span className="font-mono text-[11px] text-slate-400">
                  {shape.color}
                </span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>金屬度 (Metalness)</span>
                <span className="font-mono text-slate-400">
                  {shape.metalness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={shape.metalness}
                onChange={(e) =>
                  onUpdateShape(shape.id, {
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
                  {shape.roughness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={shape.roughness}
                onChange={(e) =>
                  onUpdateShape(shape.id, {
                    roughness: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <select
              value={shape.materialKind}
              onChange={(e) =>
                onUpdateShape(shape.id, {
                  materialKind: e.target.value as MaterialKind,
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="standard">MeshStandardMaterial</option>
              <option value="physical">MeshPhysicalMaterial</option>
            </select>

            {!shape.isSlab && !shape.isFloorZone && (
              <button
                type="button"
                onClick={onConvertToWall}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600/90 py-1.5 text-xs font-medium text-white transition hover:bg-amber-500"
              >
                <Wand2 className="h-3.5 w-3.5" />
                一鍵轉為建築牆體
              </button>
            )}
          </div>
        )}
      </div>
    </FloatingPanel>
  );
};
