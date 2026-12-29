import React, { useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lightbulb,
  Move,
  Plus,
  RotateCw,
  Scaling,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  LightConfig,
  SceneLightItem,
  SceneLightType,
} from '../../types/scene';
import { useLanguage } from '../../utils/i18n';
import { useDimensionUnit } from '../../utils/dimensionUnit';
import { ColorWheelPopover } from './ColorWheelPopover';

interface LightingTabProps {
  lightConfig: LightConfig;
  sceneLights: SceneLightItem[];
  selectedLightId: string | null;
  showLightHelpers?: boolean;
  onToggleLightHelpers?: () => void;
  onChangeLightConfig: (patch: Partial<LightConfig>) => void;
  onAddLight: (type: SceneLightType) => void;
  onSelectLight: (id: string | null, gizmo?: 'translate' | 'rotate' | 'scale') => void;
  onUpdateLight: (id: string, patch: Partial<SceneLightItem>) => void;
  onDeleteLight: (id: string) => void;
}

const KELVIN_SWATCHES = [
  { label: '2700K', color: '#ffd8a8' },
  { label: '4000K', color: '#fff3d6' },
  { label: '5500K', color: '#ffffff' },
  { label: '7000K', color: '#dbeafe' },
];

export const LightingTab: React.FC<LightingTabProps> = ({
  lightConfig,
  sceneLights,
  selectedLightId,
  showLightHelpers = true,
  onToggleLightHelpers,
  onChangeLightConfig,
  onAddLight,
  onSelectLight,
  onUpdateLight,
  onDeleteLight,
}) => {
  const { isEn, tr } = useLanguage();
  const { unit, step, fromMeters, toMeters } = useDimensionUnit();
  const selectedLight = sceneLights.find((l) => l.id === selectedLightId) ?? null;
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const colorSwatchRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="space-y-3 text-xs">
      {/* 1. 全域太陽與環境光 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
          <Sun className="h-3.5 w-3.5" />
          <span>{tr('太陽與環境光設定', 'Sun & Ambient Light')}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('方位角', 'Azimuth')}</span>
              <span className="font-mono text-amber-300">{lightConfig.azimuthDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={lightConfig.azimuthDeg}
              onChange={(e) =>
                onChangeLightConfig({ azimuthDeg: parseInt(e.target.value, 10) })
              }
              className="w-full accent-amber-500"
            />
          </div>
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('仰角', 'Elevation')}</span>
              <span className="font-mono text-amber-300">{lightConfig.elevationDeg}°</span>
            </div>
            <input
              type="range"
              min={10}
              max={85}
              value={lightConfig.elevationDeg}
              onChange={(e) =>
                onChangeLightConfig({ elevationDeg: parseInt(e.target.value, 10) })
              }
              className="w-full accent-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('太陽光強', 'Sun Power')}</span>
              <span className="font-mono text-sky-300">
                {(lightConfig.sunIntensity ?? 1.25).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={0.05}
              value={lightConfig.sunIntensity ?? 1.25}
              onChange={(e) =>
                onChangeLightConfig({ sunIntensity: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-500"
            />
          </div>
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>{tr('環境補光', 'Ambient')}</span>
              <span className="font-mono text-sky-300">
                {(lightConfig.ambientIntensity ?? 0.55).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.5}
              step={0.05}
              value={lightConfig.ambientIntensity ?? 0.55}
              onChange={(e) =>
                onChangeLightConfig({ ambientIntensity: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-500"
            />
          </div>
        </div>
      </div>

      {/* 2. 新增場景光點 */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Lightbulb className="h-3.5 w-3.5 text-yellow-400" />
            {tr('新增場景光點', 'Scene Lights')} ({sceneLights.length})
          </span>
          {onToggleLightHelpers && (
            <button
              type="button"
              onClick={onToggleLightHelpers}
              className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition ${
                showLightHelpers
                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  : 'border-amber-500/60 bg-amber-500/20 text-amber-200'
              }`}
              title={
                showLightHelpers
                  ? tr('隱藏 3D 光點標記，僅保留照明光線', 'Hide 3D light bulbs, keep lighting only')
                  : tr('顯示 3D 光點標記', 'Show 3D light bulbs')
              }
            >
              {showLightHelpers ? (
                <Eye className="h-3 w-3 text-sky-400" />
              ) : (
                <EyeOff className="h-3 w-3 text-amber-300" />
              )}
              {showLightHelpers
                ? tr('隱藏光點', 'Hide Bulbs')
                : tr('只留光線', 'Lights Only')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onAddLight('point')}
            className="flex items-center justify-center gap-1 rounded border border-yellow-500/40 bg-yellow-500/15 py-1.5 text-[10px] font-medium text-yellow-200 hover:bg-yellow-500/25"
          >
            <Plus className="h-3 w-3" />
            {tr('點光源', 'Point')}
          </button>
          <button
            type="button"
            onClick={() => onAddLight('spot')}
            className="flex items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 py-1.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25"
          >
            <Plus className="h-3 w-3" />
            {tr('聚光燈', 'Spot')}
          </button>
          <button
            type="button"
            onClick={() => onAddLight('area')}
            className="flex items-center justify-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25"
          >
            <Plus className="h-3 w-3" />
            {tr('補光燈', 'Fill')}
          </button>
        </div>

        {/* 光源清單 */}
        {sceneLights.length > 0 ? (
          <div className="max-h-36 space-y-1 overflow-y-auto pt-1">
            {sceneLights.map((light) => {
              const isSel = light.id === selectedLightId;
              return (
                <div
                  key={light.id}
                  className={`flex items-center justify-between rounded border px-2 py-1 text-[11px] ${
                    isSel
                      ? 'border-yellow-500/70 bg-yellow-500/20 text-yellow-100'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLight(light.id, 'translate')}
                    className="flex flex-1 items-center gap-1.5 truncate text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                      style={{ backgroundColor: light.color }}
                    />
                    <span className="truncate font-medium">{light.name}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLight(light.id, { enabled: !light.enabled })
                      }
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      title={
                        light.enabled
                          ? tr('關閉此光源', 'Disable Light')
                          : tr('開啟此光源', 'Enable Light')
                      }
                    >
                      {light.enabled ? (
                        <Eye className="h-3.5 w-3.5 text-yellow-300" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLight(light.id)}
                      className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                      title={tr('刪除光源', 'Delete Light')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="py-1 text-center text-[10px] text-slate-500">
            {tr(
              '點擊上方按鈕於 3D 場景新增可拖曳光點與光軸',
              'Add a light point above to position & aim in 3D'
            )}
          </p>
        )}
      </div>

      {/* 3. 已選光點屬性與 3D 光軸控制 */}
      {selectedLight && (
        <div className="space-y-2.5 rounded-lg border border-yellow-500/40 bg-yellow-950/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="truncate font-semibold text-yellow-200">
              {selectedLight.name}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectLight(selectedLight.id, 'translate')}
                className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-slate-700"
                title={tr('3D 位移光點', 'Move Light in 3D')}
              >
                <Move className="h-3 w-3" />
                {tr('位移', 'Move')}
              </button>
              <button
                type="button"
                onClick={() => onSelectLight(selectedLight.id, 'rotate')}
                className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-slate-700"
                title={tr('旋轉光軸方向', 'Rotate Light Axis')}
              >
                <RotateCw className="h-3 w-3" />
                {tr('旋轉', 'Rot')}
              </button>
              <button
                type="button"
                onClick={() => onSelectLight(selectedLight.id, 'scale')}
                className="flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-slate-700"
                title={tr('縮放照射範圍與光束角', 'Scale Range & Cone')}
              >
                <Scaling className="h-3 w-3" />
                {tr('縮放', 'Scale')}
              </button>
            </div>
          </div>

          {/* 燈光顏色 & 色溫預設 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-1 gap-1">
              {KELVIN_SWATCHES.map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => onUpdateLight(selectedLight.id, { color: sw.color })}
                  className="flex-1 rounded border border-slate-700 py-1 text-[9px] font-mono text-slate-900"
                  style={{ backgroundColor: sw.color }}
                >
                  {sw.label}
                </button>
              ))}
            </div>
            <button
              ref={colorSwatchRef}
              type="button"
              onClick={() => setColorPickerOpen((v) => !v)}
              title={tr('開啟色盤自訂燈光顏色', 'Open Color Picker')}
              className="h-6 w-8 cursor-pointer rounded border border-slate-600 p-0.5 shadow-inner transition hover:border-amber-400"
              style={{ backgroundColor: selectedLight.color }}
            />
            {colorPickerOpen && (
              <ColorWheelPopover
                color={selectedLight.color}
                anchorEl={colorSwatchRef.current}
                isEn={isEn}
                onChange={(hex) =>
                  onUpdateLight(selectedLight.id, { color: hex })
                }
                onClose={() => setColorPickerOpen(false)}
              />
            )}
          </div>

          {/* 亮度與照射距離 */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                <span>{tr('亮度 (Intensity)', 'Intensity')}</span>
                <span className="font-mono text-yellow-300">
                  {selectedLight.intensity.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={20}
                step={0.2}
                value={selectedLight.intensity}
                onChange={(e) =>
                  onUpdateLight(selectedLight.id, {
                    intensity: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-yellow-400"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                <span>{tr(`照射範圍 (${unit})`, `Range (${unit})`)}</span>
                <span className="font-mono text-sky-300">
                  {fromMeters(selectedLight.distance)}{unit}
                </span>
              </div>
              <input
                type="range"
                min={fromMeters(1)}
                max={fromMeters(25)}
                step={step}
                value={fromMeters(selectedLight.distance)}
                onChange={(e) =>
                  onUpdateLight(selectedLight.id, {
                    distance: Math.max(1, toMeters(parseFloat(e.target.value))),
                  })
                }
                className="w-full accent-sky-400"
              />
            </div>
          </div>

          {/* 聚光燈光束角與柔邊 */}
          {selectedLight.type === 'spot' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                  <span>{tr('光束角度', 'Beam Angle')}</span>
                  <span className="font-mono text-amber-300">
                    {selectedLight.angleDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={1}
                  value={selectedLight.angleDeg}
                  onChange={(e) =>
                    onUpdateLight(selectedLight.id, {
                      angleDeg: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                  <span>{tr('邊緣柔化', 'Softness')}</span>
                  <span className="font-mono text-amber-300">
                    {selectedLight.penumbra.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedLight.penumbra}
                  onChange={(e) =>
                    onUpdateLight(selectedLight.id, {
                      penumbra: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          )}

          {/* 3D 座標與旋轉角度 */}
          <div className="grid grid-cols-3 gap-1.5">
            {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
              <div key={axis}>
                <span className="mb-0.5 block text-[10px] text-slate-400">
                  {axis} ({unit})
                </span>
                <input
                  type="number"
                  step={step}
                  value={fromMeters(selectedLight.position[idx])}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isFinite(val)) return;
                    const nextPos: [number, number, number] = [...selectedLight.position];
                    nextPos[idx] = toMeters(val);
                    onUpdateLight(selectedLight.id, { position: nextPos });
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
                />
              </div>
            ))}
          </div>

          {selectedLight.type === 'spot' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{tr('光軸旋轉角度 (°)', 'Light Rotation (°)')}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLight(selectedLight.id, { rotation: [0, 0, 0] })
                  }
                  className="text-[10px] text-amber-300 hover:underline"
                >
                  {tr('朝下歸零', 'Reset Down')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Rx°', 'Ry°', 'Rz°'] as const).map((label, idx) => {
                  const deg = Math.round(
                    ((selectedLight.rotation[idx] ?? 0) * 180) / Math.PI
                  );
                  return (
                    <div key={label}>
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        {label}
                      </span>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        step={5}
                        value={deg}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (!Number.isFinite(val)) return;
                          const nextRot: [number, number, number] = [
                            ...selectedLight.rotation,
                          ];
                          nextRot[idx] = Number(((val * Math.PI) / 180).toFixed(4));
                          onUpdateLight(selectedLight.id, { rotation: nextRot });
                        }}
                        className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-slate-900/70 px-2 py-1.5 text-[10px] text-slate-300">
            <span>{tr('投射即時陰影 (Cast Shadow)', 'Cast Shadow')}</span>
            <input
              type="checkbox"
              checked={selectedLight.castShadow}
              onChange={(e) =>
                onUpdateLight(selectedLight.id, { castShadow: e.target.checked })
              }
              className="accent-yellow-400"
            />
          </label>
        </div>
      )}
    </div>
  );
};
