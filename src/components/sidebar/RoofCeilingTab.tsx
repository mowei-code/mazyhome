import React, { useState } from 'react';
import { Home, PanelTop } from 'lucide-react';
import {
  CEILING_COLOR_OPTIONS,
  CEILING_STYLE_OPTIONS,
  type CeilingStyle,
  type FloorLevel,
  type RoofType,
} from '../../types/scene';
import { ROOF_MATERIALS } from '../../utils/proceduralMaterials';
import { SubMenuCard } from './SubMenuCard';
import { translateLabel, type AppLanguage } from '../../utils/i18n';
import { useDimensionUnit } from '../../utils/dimensionUnit';

interface RoofCeilingTabProps {
  language?: AppLanguage;
  floors: FloorLevel[];
  activeFloor: FloorLevel;
  onUpdateFloor: (id: string, patch: Partial<FloorLevel>) => void;
}

const ROOF_STYLE_OPTIONS: { id: RoofType; label: string }[] = [
  { id: 'flat', label: '平屋頂 (女兒牆)' },
  { id: 'gable', label: '雙坡人字斜屋頂' },
  { id: 'hip', label: '四坡歇山屋頂' },
  { id: 'shed', label: '單坡現代屋頂' },
  { id: 'pitched-tile', label: '傳統斜瓦屋頂' },
];

/**
 * 分頁 C：天花板與屋頂（核心重點，2 個可折疊次目錄，預設僅展開「天花板設置」）
 */
export const RoofCeilingTab: React.FC<RoofCeilingTabProps> = ({
  language = 'zh-TW',
  floors,
  activeFloor,
  onUpdateFloor,
}) => {
  const isEn = language === 'en-US';
  const { unit, step, fineStep, fromCm, toCm } = useDimensionUnit();
  const [openSection, setOpenSection] = useState<'ceiling' | 'roof' | null>('ceiling');

  const topFloor = [...floors].sort((a, b) => b.levelIndex - a.levelIndex)[0];
  const ceilingStyle: CeilingStyle = activeFloor.ceiling.style ?? 'flat';

  const applyRoofToTopFloor = () => {
    if (!topFloor) return;
    onUpdateFloor(topFloor.id, {
      roof: {
        ...activeFloor.roof,
        enabled: true,
      },
    });
  };

  return (
    <div className="space-y-2 text-xs">
      {/* 目前目標樓層提示 */}
      <div className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-[11px]">
        <span className="text-slate-400">
          {isEn ? 'Target Floor' : '目標樓層'}
        </span>
        <span className="font-semibold text-sky-300">{activeFloor.name}</span>
      </div>

      {/* 次目錄 1：天花板設置 */}
      <SubMenuCard
        title={isEn ? 'Ceiling Settings' : '天花板設置'}
        icon={<PanelTop className="h-3.5 w-3.5 text-indigo-400" />}
        badge={
          activeFloor.ceiling.enabled && ceilingStyle !== 'none'
            ? isEn
              ? 'On'
              : '啟用'
            : isEn
              ? 'Off'
              : '停用'
        }
        isOpen={openSection === 'ceiling'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'ceiling' ? null : 'ceiling'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateFloor(activeFloor.id, {
                ceiling: {
                  ...activeFloor.ceiling,
                  enabled: !activeFloor.ceiling.enabled,
                },
              })
            }
            className={`min-h-[34px] rounded border px-2 py-1 text-[11px] font-medium transition ${
              activeFloor.ceiling.enabled
                ? 'border-indigo-500 bg-indigo-600/25 text-indigo-100'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
          >
            {activeFloor.ceiling.enabled
              ? isEn
                ? '✓ Ceiling Enabled'
                : '✓ 天花板已啟用'
              : isEn
                ? 'Ceiling Disabled'
                : '天花板已停用'}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateFloor(activeFloor.id, {
                ceiling: {
                  ...activeFloor.ceiling,
                  visibleInTopView: !activeFloor.ceiling.visibleInTopView,
                },
              })
            }
            className={`min-h-[34px] rounded border px-2 py-1 text-[10px] font-medium transition ${
              !activeFloor.ceiling.visibleInTopView
                ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-200'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
            title={
              isEn
                ? 'Auto-hide ceiling when viewing from top in 3D (kept on export)'
                : '3D 俯視檢視室內時自動隱藏天花板，匯出時仍完整保留'
            }
          >
            {!activeFloor.ceiling.visibleInTopView
              ? isEn
                ? '✓ Auto-hide Top'
                : '✓ 俯視自動隱藏'
              : isEn
                ? 'Always Show Top'
                : '俯視維持顯示'}
          </button>
        </div>

        {/* 4 種天花板形式 */}
        <div>
          <span className="mb-1 block text-[10px] text-slate-400">
            {isEn ? 'Ceiling Style' : '天花板形式'}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {CEILING_STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    ceiling: {
                      ...activeFloor.ceiling,
                      enabled: opt.id !== 'none',
                      style: opt.id,
                    },
                  })
                }
                className={`rounded border px-2 py-1.5 text-left text-[11px] transition ${
                  ceilingStyle === opt.id
                    ? 'border-indigo-500 bg-indigo-600/25 text-indigo-100'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600'
                }`}
              >
                {translateLabel(opt.label, language)}
              </button>
            ))}
          </div>
        </div>

        {/* 精簡參數：吊頂降板高度 + 4 色色票 */}
        <div>
          <div className="mb-1 flex justify-between text-[11px] text-slate-300">
            <span>{isEn ? 'Drop Height' : '吊頂降板高度'}</span>
            <span className="font-mono text-indigo-300">
              {activeFloor.ceiling.heightOffsetCm} cm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            step={2}
            value={Math.max(0, activeFloor.ceiling.heightOffsetCm)}
            onChange={(e) =>
              onUpdateFloor(activeFloor.id, {
                ceiling: {
                  ...activeFloor.ceiling,
                  heightOffsetCm: parseInt(e.target.value, 10),
                },
              })
            }
            className="w-full accent-indigo-500"
          />
        </div>

        <div>
          <span className="mb-1 block text-[10px] text-slate-400">
            {isEn ? 'Material Swatches' : '材質色票'}
          </span>
          <div className="grid grid-cols-4 gap-1">
            {CEILING_COLOR_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    ceiling: {
                      ...activeFloor.ceiling,
                      materialId: c.materialId,
                      tintColor: c.color,
                    },
                  })
                }
                className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] ${
                  activeFloor.ceiling.materialId === c.materialId
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: c.color }}
                />
                <span className="truncate">{translateLabel(c.label, language)}</span>
              </button>
            ))}
          </div>
        </div>
      </SubMenuCard>

      {/* 次目錄 2：屋頂形式生成器 */}
      <SubMenuCard
        title={isEn ? 'Roof Generator' : '屋頂形式生成器'}
        icon={<Home className="h-3.5 w-3.5 text-amber-400" />}
        badge={
          activeFloor.roof.enabled
            ? isEn
              ? 'Active'
              : '已套用'
            : isEn
              ? 'Off'
              : '未啟用'
        }
        isOpen={openSection === 'roof'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'roof' ? null : 'roof'))
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateFloor(activeFloor.id, {
                roof: {
                  ...activeFloor.roof,
                  enabled: !activeFloor.roof.enabled,
                },
              })
            }
            className={`min-h-[34px] rounded border px-2 py-1 text-[11px] font-semibold transition ${
              activeFloor.roof.enabled
                ? 'border-amber-500 bg-amber-600 text-white'
                : 'border-amber-500/50 bg-amber-600/20 text-amber-200 hover:bg-amber-600/35'
            }`}
          >
            {activeFloor.roof.enabled
              ? isEn
                ? '✓ Roof Active'
                : '✓ 本層屋頂開啟'
              : isEn
                ? 'Apply to Floor'
                : '一鍵套用本層'}
          </button>

          {topFloor && topFloor.id !== activeFloor.id && (
            <button
              type="button"
              onClick={applyRoofToTopFloor}
              className="min-h-[34px] rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
            >
              {isEn
                ? `Apply to Top (${topFloor.name.split(' ')[0]})`
                : `套用至頂層 (${topFloor.name.split(' ')[0]})`}
            </button>
          )}
        </div>

        {/* 5 種屋頂形式 */}
        <div className="grid grid-cols-2 gap-1.5">
          {ROOF_STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onUpdateFloor(activeFloor.id, {
                  roof: {
                    ...activeFloor.roof,
                    enabled: true,
                    type: opt.id,
                  },
                })
              }
              className={`rounded border px-2 py-1.5 text-left text-[11px] transition ${
                activeFloor.roof.type === opt.id
                  ? 'border-amber-500 bg-amber-600/25 text-amber-100'
                  : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600'
              }`}
            >
              {translateLabel(opt.label, language)}
            </button>
          ))}
        </div>

        {/* 雙坡/傳統斜瓦屋脊方向、單坡傾斜方向 */}
        {(activeFloor.roof.type === 'gable' ||
          activeFloor.roof.type === 'pitched-tile') && (
          <div className="grid grid-cols-2 gap-1.5">
            {(['x', 'z'] as const).map((axis) => (
              <button
                key={axis}
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    roof: { ...activeFloor.roof, ridgeAxis: axis },
                  })
                }
                className={`rounded border py-1 text-[10px] ${
                  (activeFloor.roof.ridgeAxis ?? 'x') === axis
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                {isEn
                  ? `Ridge Axis: ${axis.toUpperCase()}`
                  : `屋脊方向：${axis.toUpperCase()} 軸`}
              </button>
            ))}
          </div>
        )}

        {activeFloor.roof.type === 'shed' && (
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['south', isEn ? 'South' : '朝南'],
                ['north', isEn ? 'North' : '朝北'],
                ['east', isEn ? 'East' : '朝東'],
                ['west', isEn ? 'West' : '朝西'],
              ] as const
            ).map(([dir, label]) => (
              <button
                key={dir}
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    roof: { ...activeFloor.roof, shedDirection: dir },
                  })
                }
                className={`rounded border py-1 text-[10px] ${
                  (activeFloor.roof.shedDirection ?? 'south') === dir
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* 4 項精簡參數 */}
        <div>
          <div className="mb-0.5 flex justify-between text-[11px] text-slate-300">
            <span>{isEn ? 'Roof Pitch' : '屋頂坡度'}</span>
            <span className="font-mono text-amber-300">
              {activeFloor.roof.pitchAngle}°
            </span>
          </div>
          <input
            type="range"
            min={0}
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
            className="w-full accent-amber-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Overhang (${unit})` : `屋簷出挑 (${unit})`}
            </span>
            <input
              type="number"
              min={0}
              max={fromCm(120)}
              step={step}
              value={fromCm(activeFloor.roof.overhangCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 0;
                onUpdateFloor(activeFloor.id, {
                  roof: {
                    ...activeFloor.roof,
                    overhangCm: Math.max(0, Math.round(cm)),
                  },
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
          <div>
            <span className="mb-0.5 block text-[10px] text-slate-400">
              {isEn ? `Thickness (${unit})` : `屋頂厚度 (${unit})`}
            </span>
            <input
              type="number"
              min={fromCm(8)}
              max={fromCm(40)}
              step={fineStep}
              value={fromCm(activeFloor.roof.thicknessCm)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const cm = Number.isFinite(val) ? toCm(val) : 15;
                onUpdateFloor(activeFloor.id, {
                  roof: {
                    ...activeFloor.roof,
                    thicknessCm: Math.max(8, Math.round(cm)),
                  },
                });
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
            />
          </div>
        </div>

        <div>
          <span className="mb-1 block text-[10px] text-slate-400">
            {isEn ? 'Roof Material' : '屋頂材質'}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {ROOF_MATERIALS.map((mat) => (
              <button
                key={mat.id}
                type="button"
                onClick={() =>
                  onUpdateFloor(activeFloor.id, {
                    roof: {
                      ...activeFloor.roof,
                      materialId: mat.id,
                      roughness: mat.defaultRoughness,
                    },
                  })
                }
                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[10px] ${
                  activeFloor.roof.materialId === mat.id
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: mat.baseColor }}
                />
                <span className="truncate">{translateLabel(mat.label, language)}</span>
              </button>
            ))}
          </div>
        </div>
      </SubMenuCard>
    </div>
  );
};
