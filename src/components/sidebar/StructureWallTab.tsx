import React, { useEffect, useState } from 'react';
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
  WALL_MATERIAL_PRESETS,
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
import { translateFloorName, translateItemName, translateLabel, type AppLanguage } from '../../utils/i18n';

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
  onApplyWallPreset,
  onUpdateShape,
  onUpdateShapePoints,
  onDuplicateSelected,
  onDeleteSelected,
  onConvertToWall,
  onChangeLightConfig,
}) => {
  const isEn = language === 'en-US';
  const [openSection, setOpenSection] = useState<
    'selected' | 'floors' | 'wall-defaults' | 'flooring' | null
  >('floors');

  useEffect(() => {
    if (selectedShape) {
      setOpenSection('selected');
    }
  }, [selectedShape]);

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

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? 'X Pos (m)' : 'X 座標 (m)'}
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
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? 'Y Pos (m)' : 'Y 座標 (m)'}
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
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
              />
            </div>
            <div>
              <span className="mb-0.5 block text-[10px] text-slate-400">
                {isEn ? 'Width (m)' : '寬度 (m)'}
              </span>
              <input
                type="number"
                step={0.1}
                min={0.05}
                value={Number(bounds.width.toFixed(2))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (v > 0.05) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      resizePolygonToSize(
                        selectedShape.points,
                        v,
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
                {isEn ? 'Length (m)' : '長度 (m)'}
              </span>
              <input
                type="number"
                step={0.1}
                min={0.05}
                value={Number(bounds.height.toFixed(2))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (v > 0.05) {
                    onUpdateShapePoints(
                      selectedShape.id,
                      resizePolygonToSize(
                        selectedShape.points,
                        bounds.width,
                        v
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
                    {isEn ? 'Thickness (cm)' : '牆厚 (cm)'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    step={1}
                    value={Math.round((selectedShape.wallThickness ?? 0.15) * 100)}
                    onChange={(e) =>
                      onUpdateShape(selectedShape.id, {
                        wallThickness: Math.max(
                          5,
                          parseInt(e.target.value, 10) || 15
                        ) / 100,
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                  />
                </div>
                <div>
                  <span className="mb-0.5 block text-[10px] text-slate-400">
                    {isEn ? 'Height (cm)' : '牆高 (cm)'}
                  </span>
                  <input
                    type="number"
                    min={50}
                    max={600}
                    step={10}
                    value={Math.round(selectedShape.depth * 100)}
                    onChange={(e) =>
                      onUpdateShape(selectedShape.id, {
                        depth: Math.max(
                          50,
                          parseInt(e.target.value, 10) || 280
                        ) / 100,
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WALL_MATERIAL_PRESETS.map((preset) => {
                  const isMatSelected =
                    (selectedShape.materialId ?? '') === preset.materialId ||
                    (!selectedShape.materialId &&
                      selectedShape.color.toLowerCase() ===
                        preset.color.toLowerCase());
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateShape(selectedShape.id, {
                          color: preset.color,
                          roughness: preset.roughness,
                          metalness: preset.metalness,
                          materialId: preset.materialId,
                        })
                      }
                      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] ${
                        isMatSelected
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                        style={{ backgroundColor: preset.color }}
                      />
                      <span className="truncate">
                        {translateLabel(preset.label, language)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                  <span>{isEn ? 'Wall Texture Scale' : '牆面紋路縮放'}</span>
                  <span className="font-mono text-amber-300">
                    {(selectedShape.uvScale ?? 1).toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={4}
                  step={0.1}
                  value={selectedShape.uvScale ?? 1}
                  onChange={(e) =>
                    onUpdateShape(selectedShape.id, {
                      uvScale: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? 'Height (m)' : '擠出高度 (m)'}
                </span>
                <input
                  type="number"
                  min={0.05}
                  max={6}
                  step={0.1}
                  value={Number(selectedShape.depth.toFixed(2))}
                  onChange={(e) =>
                    onUpdateShape(selectedShape.id, {
                      depth: Math.max(0.05, parseFloat(e.target.value) || 1),
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                />
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {isEn ? 'Color' : '顏色'}
                </span>
                <input
                  type="color"
                  value={selectedShape.color}
                  onChange={(e) =>
                    onUpdateShape(selectedShape.id, { color: e.target.value })
                  }
                  className="h-[26px] w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
              </div>
            </div>
          )}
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
              {isEn ? 'Floor Height (cm)' : '樓層淨高 (cm)'}
            </span>
            <input
              type="number"
              min={200}
              max={600}
              step={10}
              value={activeFloor.floorHeightCm}
              onChange={(e) =>
                onUpdateFloor(activeFloor.id, {
                  floorHeightCm: Math.max(
                    200,
                    parseInt(e.target.value, 10) || 280
                  ),
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? 'Slab Thick (cm)' : '樓板厚度 (cm)'}
            </span>
            <input
              type="number"
              min={5}
              max={40}
              step={1}
              value={activeFloor.slabThicknessCm}
              onChange={(e) =>
                onUpdateFloor(activeFloor.id, {
                  slabThicknessCm: Math.max(
                    5,
                    parseInt(e.target.value, 10) || 15
                  ),
                })
              }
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
        badge={`${wallSettings.thicknessCm}cm`}
        isOpen={openSection === 'wall-defaults'}
        onToggle={() =>
          setOpenSection((p) => (p === 'wall-defaults' ? null : 'wall-defaults'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? 'Default Thickness (cm)' : '預設牆厚 (cm)'}
            </span>
            <input
              type="number"
              min={5}
              max={50}
              step={1}
              value={wallSettings.thicknessCm}
              onChange={(e) =>
                onChangeWallSettings({
                  thicknessCm: Math.max(5, parseInt(e.target.value, 10) || 15),
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? 'Default Height (cm)' : '預設牆高 (cm)'}
            </span>
            <input
              type="number"
              min={50}
              max={600}
              step={10}
              value={wallSettings.heightCm}
              onChange={(e) =>
                onChangeWallSettings({
                  heightCm: Math.max(50, parseInt(e.target.value, 10) || 280),
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {WALL_MATERIAL_PRESETS.map((preset) => {
            const isDefaultSelected =
              (wallSettings.materialId ?? '') === preset.materialId ||
              (!wallSettings.materialId &&
                wallSettings.color.toLowerCase() === preset.color.toLowerCase());
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyWallPreset(preset)}
                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] ${
                  isDefaultSelected
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: preset.color }}
                />
                <span className="truncate">
                  {translateLabel(preset.label, language)}
                </span>
              </button>
            );
          })}
        </div>

        <div>
          <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
            <span>{isEn ? 'Default Texture Scale' : '預設紋路縮放'}</span>
            <span className="font-mono text-amber-300">
              {(wallSettings.uvScale ?? 1).toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min={0.4}
            max={4}
            step={0.1}
            value={wallSettings.uvScale ?? 1}
            onChange={(e) =>
              onChangeWallSettings({ uvScale: parseFloat(e.target.value) })
            }
            className="w-full accent-amber-500"
          />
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
            FLOOR_SPEC_PRESETS.find(
              (p) =>
                p.materialId === activeFloor.flooring.materialId &&
                p.thicknessCm === activeFloor.flooring.thicknessCm
            )?.id ?? ''
          }
          onChange={(e) => {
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
              },
            });
          }}
          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200"
        >
          <option value="" disabled>
            {isEn ? 'Select Floor Spec...' : '選擇地板規格...'}
          </option>
          {FLOOR_SPEC_PRESETS.map((spec) => (
            <option key={spec.id} value={spec.id}>
              {translateLabel(spec.label, language)} ({spec.desc})
            </option>
          ))}
        </select>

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
