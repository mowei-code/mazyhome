import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

import { useLanguage, type AppLanguage } from '../utils/i18n';

interface Compass2DOverlayProps {
  northAngleDeg: number;
  onChangeNorthAngle: (deg: number) => void;
  offsetTop?: boolean;
  language?: AppLanguage;
}

const getDirectionLabel = (deg: number, language: AppLanguage): string => {
  const norm = ((deg % 360) + 360) % 360;
  const labels =
    language === 'en-US'
      ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
      : ['正北', '東北', '正東', '東南', '正南', '西南', '正西', '西北'];
  const idx = Math.round(norm / 45) % 8;
  return labels[idx];
};

/**
 * 2D 畫布右上角互動式建築指北針
 * - 按住拖曳可設定建築正北方位角（Shift 吸附 15°）
 * - 即時同步至 3D ViewCube 羅盤環與 3D 日照方位
 * - 雙擊或點擊歸零鈕可一鍵回復正北 0°
 */
export const Compass2DOverlay: React.FC<Compass2DOverlayProps> = ({
  northAngleDeg,
  onChangeNorthAngle,
  offsetTop = false,
  language: propLang,
}) => {
  const { language, isEn } = useLanguage(propLang);
  const dialRef = useRef<HTMLDivElement>(null);
  const lastAngleRef = useRef<number | null>(null);
  const rawAngleRef = useRef<number>(northAngleDeg);
  const [isDragging, setIsDragging] = useState(false);
  const [isHover, setIsHover] = useState(false);

  const normalizeDeg = (deg: number) => {
    const m = ((deg % 360) + 360) % 360;
    return Math.round(m);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    lastAngleRef.current = Math.atan2(e.clientY - cy, e.clientX - cx);
    rawAngleRef.current = northAngleDeg;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastAngleRef.current === null || !dialRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = dialRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    let deltaRad = angle - lastAngleRef.current;
    if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
    if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
    lastAngleRef.current = angle;

    rawAngleRef.current += (deltaRad * 180) / Math.PI;
    const nextDeg = e.shiftKey
      ? Math.round(rawAngleRef.current / 15) * 15
      : rawAngleRef.current;
    onChangeNorthAngle(normalizeDeg(nextDeg));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastAngleRef.current === null) return;
    e.stopPropagation();
    lastAngleRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const active = isDragging || isHover;
  const displayDeg = normalizeDeg(northAngleDeg);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      className={`pointer-events-auto absolute right-3 z-20 flex flex-col items-center gap-1 select-none transition-all ${
        offsetTop ? 'top-14' : 'top-3'
      }`}
    >
      {/* 可拖曳旋轉的指南針羅盤 */}
      <div
        ref={dialRef}
        onPointerEnter={() => setIsHover(true)}
        onPointerLeave={() => {
          if (!isDragging) setIsHover(false);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onChangeNorthAngle(0);
        }}
        title={
          isEn
            ? 'Drag to rotate North direction (Shift snaps 15° · Double-click to reset 0°)'
            : '按住拖曳旋轉建築正北方向（Shift 吸附 15° · 雙擊歸正 0° · 同步至 3D 羅盤與日照）'
        }
        className={`relative flex h-16 w-16 items-center justify-center rounded-full border-2 backdrop-blur-md transition ${
          isDragging
            ? 'cursor-grabbing border-sky-400 bg-slate-900/90 shadow-[0_0_16px_rgba(56,189,248,0.65)] ring-2 ring-sky-300/50'
            : active
            ? 'cursor-grab border-sky-400/90 bg-slate-900/85 shadow-[0_0_10px_rgba(56,189,248,0.4)]'
            : 'cursor-grab border-slate-600/75 bg-slate-900/75 shadow-lg'
        }`}
        style={{ touchAction: 'none' }}
      >
        {/* 旋轉內盤（刻度 + 指針 + 方位字） */}
        <svg
          viewBox="0 0 64 64"
          className="h-full w-full"
          style={{
            transform: `rotate(${displayDeg}deg)`,
            transition: isDragging ? 'none' : 'transform 120ms ease-out',
          }}
        >
          {/* 12 刻度 */}
          {Array.from({ length: 12 }).map((_, idx) => {
            const angle = idx * 30;
            const isMajor = idx % 3 === 0;
            return (
              <line
                key={idx}
                x1="32"
                y1={isMajor ? '4' : '6'}
                x2="32"
                y2={isMajor ? '9' : '8'}
                stroke={isMajor ? '#38bdf8' : '#64748b'}
                strokeWidth={isMajor ? '1.6' : '1'}
                transform={`rotate(${angle} 32 32)`}
              />
            );
          })}

          {/* 北指針（紅色） */}
          <polygon points="32,12 37,32 27,32" fill="#ef4444" />
          {/* 南指針（銀白） */}
          <polygon points="32,52 36,32 28,32" fill="#cbd5e1" />
          {/* 中心軸點 */}
          <circle cx="32" cy="32" r="2.6" fill="#f8fafc" stroke="#0f172a" strokeWidth="1" />

          {/* N 標記 */}
          <text
            x="32"
            y="10"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="#fca5a5"
          >
            N
          </text>
        </svg>
      </div>

      {/* 下方方位角度標籤 + 一鍵歸北按鈕 */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onChangeNorthAngle(0);
        }}
        title={
          isEn
            ? displayDeg === 0
              ? 'Currently True North 0°'
              : 'Click to reset to 0° North'
            : displayDeg === 0
              ? '目前為正北 0°'
              : '點擊歸正回 0° 正北'
        }
        className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow backdrop-blur-md transition ${
          displayDeg !== 0
            ? 'border-sky-500/60 bg-slate-900/90 text-sky-200 hover:bg-sky-600/80 hover:text-white'
            : 'border-slate-700/80 bg-slate-900/80 text-slate-300'
        }`}
      >
        <span>
          {getDirectionLabel(displayDeg, language)} {displayDeg}°
        </span>
        {displayDeg !== 0 && <RotateCcw className="h-2.5 w-2.5" />}
      </button>
    </div>
  );
};
