import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Layers,
  Plus,
  RotateCw,
  Sliders,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  FLOOR_SPEC_PRESETS,
  type FloorLevel,
  type LightConfig,
  type Point2D,
  type Shape2DItem,
  type WallMaterialPreset,
  type WallSettings,
} from '../../types/scene';
import {
  getPolygonBounds,
  mirrorPolygon,
  resizePolygonToSize,
  rotatePolygon,
  translatePolygonToCenter,
} from '../../utils/geometry2d';
import { SubMenuCard } from './SubMenuCard';
import { ColorWheelPopover } from './ColorWheelPopover';
import { translateFloorName, translateItemName, translateLabel, type AppLanguage } from '../../utils/i18n';
import { useDimensionUnit } from '../../utils/dimensionUnit';

interface StructureWallTabProps {
  language?: AppLanguage;
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloors: boolean;
  selectedShape: Shape2DItem | null;
  wallSettings: WallSettings;
  lightConfig: LightConfig;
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
  onChangeWallSettings: (patch: Partial<WallSettings>) => void;
  onApplyWallPreset: (preset: WallMaterialPreset) => void;
  onUpdateShape: (id: string, patch: Partial<Shape2DItem>) => void;
  onUpdateShapePoints: (id: string, points: Point2D[], commit: boolean) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onConvertToWall: () => void;
  onChangeLightConfig: (patch: Partial<LightConfig>) => void;
}

/**
 * 分頁 1：結構與牆體（極簡雙欄 + 可折疊次目錄，預設僅展開「樓層切換」）
 */
export const StructureWallTab: React.FC<StructureWallTabProps> = ({
  language = 'zh-TW',
  floors,
  activeFloorId,
  showAllFloors,
  selectedShape,
  wallSettings,
  lightConfig,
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
  onChangeWallSettings,
  onApplyWallPreset: _onApplyWallPreset,
  onUpdateShape,
  onUpdateShapePoints,
  onDuplicateSelected,
  onDeleteSelected,
  onConvertToWall,
  onChangeLightConfig,
}) => {
  const isEn = language === 'en-US';
  const { unit, step, fineStep, fromMeters, toMeters, fromCm, toCm } =
    useDimensionUnit();
  const [openSection, setOpenSection] = useState<
    'selected' | 'floors' | 'wall-defaults' | 'flooring' | null
  >('floors');
  const [showColorPalette, setShowColorPalette] = useState(false);
  const colorBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (selectedShape) {
      setOpenSection('selected');
      setShowColorPalette(false);
    }
  }, [selectedShape?.id]);

  const sortedFloors = [...floors].sort((a, b) => b.levelIndex - a.levelIndex);
  const activeFloor = floors.find((f) => f.id === activeFloorId) ?? floors[0];
  const bounds = selectedShape ? getPolygonBounds(selectedShape.points) : null;

  return (
    <div className="space-y-2 text-xs">
      {/* 次目錄 0：已選取牆體或 2D 圖形屬性（置頂顯示「一鍵轉為建築牆體」） */}
      {selectedShape && bounds && (
        <SubMenuCard
          title={
            selectedShape.isWall
              ? isEn
                ? 'Selected Wall'
                : '已選牆體屬性'
              : isEn
                ? 'Selected Shape'
                : '已選圖形屬性'
          }
          icon={<Sliders className="h-3.5 w-3.5 text-indigo-400" />}
          badge={translateItemName(selectedShape.name, language)}
          isOpen={openSection === 'selected'}
          onToggle={() =>
            setOpenSection((p) => (p === 'selected' ? null : 'selected'))
          }
        >
          {!selectedShape.isWall &&
            !selectedShape.isSlab &&
            !selectedShape.isFloorZone && (
              <button
                type="button"
                onClick={onConvertToWall}
                className="flex min-h-[40px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-500 active:scale-[0.99]"
              >
                <Wand2 className="h-4 w-4" />
                {isEn ? 'Convert to Architectural Wall' : '一鍵轉為建築牆體'}
              </button>
            )}

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={onDuplicateSelected}
              className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
              title={isEn ? 'Duplicate' : '複製'}
            >
              <Copy className="h-3 w-3 text-sky-400" />
              {isEn ? 'Dup' : '複製'}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateShapePoints(
                  selectedShape.id,
                  rotatePolygon(
                    selectedShape.points,
                    { x: bounds.cx, y: bounds.cy },
                    Math.PI / 2
                  ),
                  true
                )
              }
              className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
              title={isEn ? 'Rotate 90°' : '旋轉 90°'}
            >
              <RotateCw className="h-3 w-3 text-indigo-400" />
              90°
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
              className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
              title={isEn ? 'Mirror' : '鏡像'}
            >
              <FlipHorizontal2 className="h-3 w-3 text-indigo-400" />
              {isEn ? 'Flip' : '鏡像'}
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex items-center justify-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 py-1.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
              title={isEn ? 'Delete' : '刪除'}
            >
              <Trash2 className="h-3 w-3" />
              {isEn ? 'Del' : '刪除'}
            </button>
          </div>

          {!selectedShape.isWall && (
            <div className="grid grid-cols-2 gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-950/20 p-1.5">
              <div>
                <span className="mb-0.5 block text-[10px] text-indigo-200">
                  {isEn
                    ? `Thickness / Height (${unit})`
                    : `立體厚度 / 高度 (${unit})`}
                </span>
                <input
                  type="number"
                  min={0}
                  max={fromMeters(20)}
                  step={step}
                  value={fromMeters(selectedShape.depth)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateShape(selectedShape.id, {
                      depth: Number.isFinite(val)
                        ? Math.max(0, toMeters(val))
                        : 0,
                    });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>
              <div className="relative">
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? 'Color' : '顏色'}
                </span>
                <button
                  ref={colorBtnRef}
                  type="button"
                  onClick={() => setShowColorPalette((v) => !v)}
                  className="flex h-[26px] w-full items-center justify-between gap-1.5 rounded border border-slate-700 bg-slate-800 px-1.5 transition hover:border-indigo-400"
                  title={isEn ? 'Pick Color' : '點選變更顏色'}
                >
                  <span
                    className="h-3.5 flex-1 rounded-sm border border-white/20"
                    style={{ backgroundColor: selectedShape.color }}
                  />
                  <span className="font-mono text-[10px] uppercase text-slate-300">
                    {selectedShape.color}
                  </span>
                </button>

                {showColorPalette && (
                  <ColorWheelPopover
                    color={selectedShape.color}
                    anchorEl={colorBtnRef.current}
                    isEn={isEn}
                    onChange={(hex) =>
                      onUpdateShape(selectedShape.id, {
                        color: hex,
                        materialId: undefined,
                      })
                    }
                    onClose={() => setShowColorPalette(false)}
                  />
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `X Pos (${unit})` : `X 座標 (${unit})`}
              </span>
              <input
                type="number"
                step={step}
                value={fromMeters(bounds.cx)}
                onChange={(e) => {
                  const nx = parseFloat(e.target.value);
                  if (!Number.isNaN(nx)) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      translatePolygonToCenter(
                        selectedShape.points,
                        toMeters(nx),
                        bounds.cy
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `Y Pos (${unit})` : `Y 座標 (${unit})`}
              </span>
              <input
                type="number"
                step={step}
                value={fromMeters(bounds.cy)}
                onChange={(e) => {
                  const ny = parseFloat(e.target.value);
                  if (!Number.isNaN(ny)) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      translatePolygonToCenter(
                        selectedShape.points,
                        bounds.cx,
                        toMeters(ny)
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `Width (${unit})` : `寬度 (${unit})`}
              </span>
              <input
                type="number"
                step={step}
                min={fromMeters(0.05)}
                value={fromMeters(bounds.width)}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  const meters = toMeters(v);
                  if (meters > 0.05) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      resizePolygonToSize(
                        selectedShape.points,
                        meters,
                        bounds.height
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? `Length (${unit})` : `長度 (${unit})`}
              </span>
              <input
                type="number"
                step={step}
                min={fromMeters(0.05)}
                value={fromMeters(bounds.height)}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  const meters = toMeters(v);
                  if (meters > 0.05) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      resizePolygonToSize(
                        selectedShape.points,
                        bounds.width,
                        meters
                      ),
                      true
                    );
                  }
                }}
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
          </div>

          {selectedShape.isWall ? (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="mb-0.5 block text-[10px] text-slate-400">
                    {isEn ? `Thickness (${unit})` : `牆厚 (${unit})`}
                  </span>
                  <input
                    type="number"
                    min={fromCm(5)}
                    max={fromCm(50)}
                    step={fineStep}
                    value={fromMeters(selectedShape.wallThickness ?? 0.15)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const m = Number.isFinite(val) ? toMeters(val) : 0.15;
                      onUpdateShape(selectedShape.id, {
                        wallThickness: Math.max(0.05, m),
                      });
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                  />
                </div>
                <div>
                  <span className="mb-0.5 block text-[10px] text-slate-400">
                    {isEn ? `Height (${unit})` : `牆高 (${unit})`}
                  </span>
                  <input
                    type="number"
                    min={fromCm(50)}
                    max={fromCm(600)}
                    step={step}
                    value={fromMeters(selectedShape.depth)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const m = Number.isFinite(val) ? toMeters(val) : 2.8;
                      onUpdateShape(selectedShape.id, {
                        depth: Math.max(0.5, m),
                      });
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                  />
                </div>
              </div>
            </>
          ) : null}
        </SubMenuCard>
      )}

      {/* 次目錄 1：樓層切換（預設展開） */}
      <SubMenuCard
        title={isEn ? 'Floors & Levels' : '樓層切換與設定'}
        icon={<Layers className="h-3.5 w-3.5 text-sky-400" />}
        badge={activeFloor.name.split(' ')[0]}
        isOpen={openSection === 'floors'}
        onToggle={() =>
          setOpenSection((p) => (p === 'floors' ? null : 'floors'))
        }
      >
        <div className="space-y-1">
          {sortedFloors.map((floor) => {
            const isActive = floor.id === activeFloorId;
            return (
              <div
                key={floor.id}
                className={`flex items-center justify-between rounded border px-2 py-1 text-[11px] ${
                  isActive
                    ? 'border-sky-500/70 bg-sky-500/20 text-sky-100'
                    : 'border-slate-800 bg-slate-900 text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectFloor(floor.id)}
                  className="flex flex-1 items-center gap-1.5 text-left font-medium"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? 'bg-sky-400' : 'bg-slate-600'
                    }`}
                  />
                  <span>{translateFloorName(floor.name, language)}</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleFloorVisible(floor.id)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    title={
                      isEn
                        ? floor.visible
                          ? 'Hide 3D'
                          : 'Show 3D'
                        : floor.visible
                          ? '隱藏 3D'
                          : '顯示 3D'
                    }
                  >
                    {floor.visible ? (
                      <Eye className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                    )}
                  </button>
                  {floor.levelIndex !== 0 && (
                    <button
                      type="button"
                      onClick={() => onDeleteFloor(floor.id)}
                      className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                      title={isEn ? 'Delete Floor' : '刪除樓層'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onAddFloor}
            className="flex items-center justify-center gap-0.5 rounded border border-sky-500/40 bg-sky-500/15 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25"
          >
            <Plus className="h-3 w-3" />
            {isEn ? 'Floor' : '空白層'}
          </button>
          <button
            type="button"
            onClick={onDuplicateFloorUp}
            className="flex items-center justify-center gap-0.5 rounded border border-indigo-500/40 bg-indigo-500/15 py-1 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/25"
          >
            <Copy className="h-3 w-3" />
            {isEn ? 'Clone Up' : '複製上建'}
          </button>
          <button
            type="button"
            onClick={onAddBasement}
            className="flex items-center justify-center gap-0.5 rounded border border-slate-700 bg-slate-800 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
          >
            {isEn ? '+ B1' : '+地下室'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Floor Height (${unit})` : `樓層淨高 (${unit})`}
            </span>
            <input
              type="number"
              min={fromCm(200)}
              max={fromCm(600)}
              step={step}
              value={fromCm(activeFloor.floorHeightCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 280;
                onUpdateFloor(activeFloor.id, {
                  floorHeightCm: Math.max(200, Math.round(cm)),
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Slab Thick (${unit})` : `樓板厚度 (${unit})`}
            </span>
            <input
              type="number"
              min={fromCm(5)}
              max={fromCm(40)}
              step={fineStep}
              value={fromCm(activeFloor.slabThicknessCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 15;
                onUpdateFloor(activeFloor.id, {
                  slabThicknessCm: Math.max(5, Math.round(cm)),
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleShowAllFloors}
          className={`w-full rounded border py-1 text-[10px] font-medium ${
            showAllFloors
              ? 'border-slate-700 bg-slate-800 text-slate-200'
              : 'border-amber-500/60 bg-amber-600/20 text-amber-200'
          }`}
        >
          {showAllFloors
            ? isEn
              ? '3D View: All Floors'
              : '3D 視圖：顯示全部樓層'
            : isEn
              ? '3D View: Active Floor Only'
              : '3D 視圖：僅顯示目前樓層'}
        </button>
      </SubMenuCard>

      {/* 次目錄 2：牆體繪製預設 */}
      <SubMenuCard
        title={isEn ? 'Wall Defaults & Drawing' : '牆體預設與繪圖'}
        icon={<Building2 className="h-3.5 w-3.5 text-amber-400" />}
        badge={`${fromCm(wallSettings.thicknessCm)}${unit}`}
        isOpen={openSection === 'wall-defaults'}
        onToggle={() =>
          setOpenSection((p) => (p === 'wall-defaults' ? null : 'wall-defaults'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Default Thickness (${unit})` : `預設牆厚 (${unit})`}
            </span>
            <input
              type="number"
              min={fromCm(5)}
              max={fromCm(50)}
              step={fineStep}
              value={fromCm(wallSettings.thicknessCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 15;
                onChangeWallSettings({
                  thicknessCm: Math.max(5, Math.round(cm)),
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Default Height (${unit})` : `預設牆高 (${unit})`}
            </span>
            <input
              type="number"
              min={fromCm(50)}
              max={fromCm(600)}
              step={step}
              value={fromCm(wallSettings.heightCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 280;
                onChangeWallSettings({
                  heightCm: Math.max(50, Math.round(cm)),
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          {(
            [
              ['directWallMode', isEn ? 'Direct Wall Mode' : '直接畫牆模式'],
              ['showDimensions', isEn ? 'Dimensions & Angles' : '尺寸與夾角標註'],
              ['cornerSnap', isEn ? 'Corner Snap' : '端點轉角吸附'],
              ['showLowerFloorRef', isEn ? 'Lower Underlay' : '顯示下層參考線'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() =>
                onChangeWallSettings({ [key]: !wallSettings[key] })
              }
              className={`rounded border px-2 py-1 text-left ${
                wallSettings[key]
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400'
              }`}
            >
              {wallSettings[key] ? '✓ ' : ''}
              {label}
            </button>
          ))}
        </div>
      </SubMenuCard>

      {/* 次目錄 3：地板規格與場景光線 */}
      <SubMenuCard
        title={isEn ? 'Flooring & Lighting' : '地板規格與光線'}
        icon={<Layers className="h-3.5 w-3.5 text-emerald-400" />}
        badge={
          activeFloor.flooring.enabled
            ? isEn
              ? 'On'
              : '開啟'
            : isEn
              ? 'Off'
              : '關閉'
        }
        isOpen={openSection === 'flooring'}
        onToggle={() =>
          setOpenSection((p) => (p === 'flooring' ? null : 'flooring'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onGenerateSlabForActiveFloor}
            className="rounded border border-emerald-500/50 bg-emerald-600/20 py-1.5 text-[10px] font-medium text-emerald-200 hover:bg-emerald-600/35"
          >
            {isEn ? 'Auto Generate Floor' : '自動生成地板'}
          </button>
          <button
            type="button"
            onClick={onStartDrawFloorZone}
            className="rounded border border-slate-700 bg-slate-800 py-1.5 text-[10px] text-slate-200 hover:bg-slate-700"
          >
            {isEn ? 'Draw Floor Zone' : '繪製分區地板'}
          </button>
        </div>

        <select
          value={
            activeFloor.flooring.materialId === 'solid'
              ? 'solid'
              : FLOOR_SPEC_PRESETS.find(
                  (p) =>
                    p.materialId === activeFloor.flooring.materialId &&
                    p.thicknessCm === activeFloor.flooring.thicknessCm
                )?.id ?? ''
          }
          onChange={(e) => {
            if (e.target.value === 'solid') {
              onUpdateFloor(activeFloor.id, {
                flooring: {
                  ...activeFloor.flooring,
                  enabled: true,
                  materialId: 'solid',
                  tintColor:
                    activeFloor.flooring.tintColor === '#ffffff'
                      ? '#e2e8f0'
                      : activeFloor.flooring.tintColor,
                },
              });
              return;
            }
            const spec = FLOOR_SPEC_PRESETS.find((p) => p.id === e.target.value);
            if (!spec) return;
            onUpdateFloor(activeFloor.id, {
              flooring: {
                ...activeFloor.flooring,
                enabled: true,
                materialId: spec.materialId,
                thicknessCm: spec.thicknessCm,
                roughness: spec.roughness,
                uvScale: spec.uvScale,
                tintColor: '#ffffff',
              },
            });
          }}
          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200"
        >
          <option value="" disabled>
            {isEn ? 'Select Floor Spec...' : '選擇地板規格...'}
          </option>
          <option value="solid">
            {isEn ? 'Solid Color Coating (Custom)' : '純色塗裝（自訂顏色）'}
          </option>
          {FLOOR_SPEC_PRESETS.map((spec) => (
            <option key={spec.id} value={spec.id}>
              {translateLabel(spec.label, language)} ({spec.desc})
            </option>
          ))}
        </select>

        {/* 地板材質顏色調整（支援色票、自訂調色盤與純色／紋理原色切換） */}
        <div className="space-y-1.5 rounded-lg border border-slate-800/80 bg-slate-900/60 p-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-medium text-slate-300">
              {isEn ? 'Floor Color / Tint' : '地板材質顏色'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    flooring: {
                      ...activeFloor.flooring,
                      enabled: true,
                      materialId: 'solid',
                      tintColor:
                        activeFloor.flooring.tintColor === '#ffffff'
                          ? '#e2e8f0'
                          : activeFloor.flooring.tintColor,
                    },
                  })
                }
                className={`rounded px-1.5 py-0.5 text-[9px] transition ${
                  activeFloor.flooring.materialId === 'solid'
                    ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/50'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title={isEn ? 'Solid color without wood/tile texture' : '純色模式（不套用木紋/石磚貼圖）'}
              >
                {isEn ? 'Solid' : '純色'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    flooring: {
                      ...activeFloor.flooring,
                      tintColor: '#ffffff',
                    },
                  })
                }
                className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-400 hover:text-slate-200"
                title={isEn ? 'Reset tint color to original' : '恢復紋理原色'}
              >
                {isEn ? 'Reset' : '原色'}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              '#ffffff',
              '#f1f5f9',
              '#cbd5e1',
              '#e5d3b3',
              '#c89b6e',
              '#7c5338',
              '#475569',
              '#1e293b',
            ].map((hex) => {
              const isSelected =
                activeFloor.flooring.tintColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() =>
                    onUpdateFloor(activeFloor.id, {
                      flooring: {
                        ...activeFloor.flooring,
                        enabled: true,
                        tintColor: hex,
                      },
                    })
                  }
                  className={`h-5 w-5 rounded border transition ${
                    isSelected
                      ? 'scale-110 border-sky-400 ring-1 ring-sky-400'
                      : 'border-slate-600 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              );
            })}
            <label
              className="flex h-5 cursor-pointer items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 text-[9px] text-slate-300 hover:border-slate-500"
              title={isEn ? 'Custom Floor Color' : '自訂地板顏色'}
            >
              <input
                type="color"
                value={activeFloor.flooring.tintColor || '#ffffff'}
                onChange={(e) =>
                  onUpdateFloor(activeFloor.id, {
                    flooring: {
                      ...activeFloor.flooring,
                      enabled: true,
                      tintColor: e.target.value,
                    },
                  })
                }
                className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="font-mono">
                {(activeFloor.flooring.tintColor || '#ffffff').toUpperCase()}
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn
                ? `Sun Azimuth (${lightConfig.azimuthDeg}°)`
                : `日照方位 (${lightConfig.azimuthDeg}°)`}
            </span>
            <input
              type="range"
              min={0}
              max={360}
              step={5}
              value={lightConfig.azimuthDeg}
              onChange={(e) =>
                onChangeLightConfig({
                  azimuthDeg: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-amber-500"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn
                ? `Sun Elevation (${lightConfig.elevationDeg}°)`
                : `日照仰角 (${lightConfig.elevationDeg}°)`}
            </span>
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
      </SubMenuCard>
    </div>
  );
};
