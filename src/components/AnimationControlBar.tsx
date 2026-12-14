import React from 'react';
import { Pause, Play, Repeat, Square } from 'lucide-react';
import type { ImportedModelItem } from '../types/scene';

import { useLanguage, type AppLanguage } from '../utils/i18n';

interface AnimationControlBarProps {
  language?: AppLanguage;
  model: ImportedModelItem | null;
  onUpdateModel: (id: string, patch: Partial<ImportedModelItem>) => void;
}

/**
 * 3D 視窗底部動畫時間軸控制條（當匯入並選取包含動畫的 GLB/FBX 模型時自動顯示）
 */
export const AnimationControlBar: React.FC<AnimationControlBarProps> = ({
  language,
  model,
  onUpdateModel,
}) => {
  const { isEn } = useLanguage(language);
  if (!model || model.availableAnimations.length === 0) {
    return null;
  }

  const duration = Math.max(0.1, model.duration || 1);

  return (
    <div className="absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-slate-200 shadow-2xl backdrop-blur-md">
      {/* 播放 / 暫停 / 停止歸零 */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, { isPlaying: !model.isPlaying })
          }
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
          title={
            isEn
              ? model.isPlaying
                ? 'Pause Animation'
                : 'Play Animation'
              : model.isPlaying
                ? '暫停動畫'
                : '播放動畫'
          }
        >
          {model.isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, { isPlaying: false, currentTime: 0 })
          }
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
          title={isEn ? 'Stop & Reset' : '停止並歸零'}
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, {
              loopMode: model.loopMode === 'repeat' ? 'once' : 'repeat',
            })
          }
          className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] ${
            model.loopMode === 'repeat'
              ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 bg-slate-800 text-slate-400'
          }`}
          title={isEn ? 'Toggle Loop / Once' : '切換循環 / 單次播放'}
        >
          <Repeat className="h-3 w-3" />
          {model.loopMode === 'repeat'
            ? isEn
              ? 'Loop'
              : '循環'
            : isEn
              ? 'Once'
              : '單次'}
        </button>
      </div>

      {/* 可拖曳進度條 */}
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={duration}
          step={0.01}
          value={Math.min(duration, model.currentTime)}
          onChange={(e) =>
            onUpdateModel(model.id, {
              currentTime: parseFloat(e.target.value),
            })
          }
          className="w-28 accent-indigo-500 sm:w-36"
        />
        <span className="w-16 font-mono text-[10px] text-slate-400">
          {model.currentTime.toFixed(1)}s / {duration.toFixed(1)}s
        </span>
      </div>

      {/* 多動畫動作片段切換 */}
      {model.availableAnimations.length > 1 && (
        <select
          value={model.activeAnimation ?? model.availableAnimations[0]}
          onChange={(e) =>
            onUpdateModel(model.id, {
              activeAnimation: e.target.value,
              currentTime: 0,
            })
          }
          className="max-w-[120px] rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] text-slate-200"
        >
          {model.availableAnimations.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      )}

      {/* 倍速控制 (0.25x ~ 2.0x) */}
      <select
        value={model.playbackSpeed}
        onChange={(e) =>
          onUpdateModel(model.id, {
            playbackSpeed: parseFloat(e.target.value),
          })
        }
        className="rounded border border-slate-700 bg-slate-800 px-1.5 py-1 font-mono text-[10px] text-sky-300"
        title={isEn ? 'Animation Playback Speed' : '動畫播放倍速'}
      >
        {[0.25, 0.5, 1, 1.5, 2].map((spd) => (
          <option key={spd} value={spd}>
            {spd}x
          </option>
        ))}
      </select>
    </div>
  );
};
