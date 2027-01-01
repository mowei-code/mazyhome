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
 * 3D 視窗頂部單行緊湊動畫時間軸控制條（不擠壓底部物件位移／旋轉／比例工具列）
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
    <div className="absolute left-1/2 top-2.5 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
      {/* 播放 / 暫停 / 停止歸零 / 循環 */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, { isPlaying: !model.isPlaying })
          }
          className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500"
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
            <Pause className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3" />
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, { isPlaying: false, currentTime: 0 })
          }
          className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
          title={isEn ? 'Stop & Reset' : '停止並歸零'}
        >
          <Square className="h-2.5 w-2.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateModel(model.id, {
              loopMode: model.loopMode === 'repeat' ? 'once' : 'repeat',
            })
          }
          className={`flex h-6 items-center gap-1 rounded-full border px-2 text-[10px] ${
            model.loopMode === 'repeat'
              ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 bg-slate-800 text-slate-400'
          }`}
          title={isEn ? 'Toggle Loop / Once' : '切換循環 / 單次播放'}
        >
          <Repeat className="h-2.5 w-2.5" />
          {model.loopMode === 'repeat'
            ? isEn
              ? 'Loop'
              : '循環'
            : isEn
              ? 'Once'
              : '單次'}
        </button>
      </div>

      {/* 可拖曳進度條 + 時間 */}
      <div className="flex shrink-0 items-center gap-1.5">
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
          className="h-1.5 w-20 cursor-pointer accent-indigo-500 sm:w-28"
        />
        <span className="shrink-0 font-mono text-[10px] text-slate-400">
          {model.currentTime.toFixed(1)}s/{duration.toFixed(1)}s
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
          className="h-6 max-w-[100px] shrink-0 rounded-full border border-slate-700 bg-slate-800 px-2 text-[10px] text-slate-200"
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
        className="h-6 shrink-0 rounded-full border border-slate-700 bg-slate-800 px-2 font-mono text-[10px] text-sky-300"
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
