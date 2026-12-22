import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ColorWheelPopoverProps {
  color: string;
  anchorEl: HTMLElement | null;
  isEn?: boolean;
  onChange: (hex: string) => void;
  onClose: () => void;
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 200, s: 0.7, v: 0.95 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

const WHEEL_SIZE = 152;
const WHEEL_RADIUS = WHEEL_SIZE / 2;

export const ColorWheelPopover: React.FC<ColorWheelPopoverProps> = ({
  color,
  anchorEl,
  isEn = false,
  onChange,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useEffect(() => {
    setHexInput(color);
  }, [color]);

  // 計算彈出位置（往按鈕左方 / 下方安全跳出，完全不被側邊欄裁切）
  useEffect(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popW = 186;
    const popH = 264;
    const left = Math.max(
      8,
      Math.min(window.innerWidth - popW - 8, rect.left - popW - 10)
    );
    const top = Math.max(
      8,
      Math.min(window.innerHeight - popH - 8, rect.top - 12)
    );
    setPos({ left, top });
  }, [anchorEl]);

  // 點擊外部空白處自動關閉
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        anchorEl &&
        !anchorEl.contains(target)
      ) {
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [anchorEl, onClose]);

  // 繪製平滑圓形 HSV 色輪
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    const data = img.data;
    for (let y = 0; y < WHEEL_SIZE; y++) {
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x - WHEEL_RADIUS;
        const dy = y - WHEEL_RADIUS;
        const dist = Math.hypot(dx, dy);
        const idx = (y * WHEEL_SIZE + x) * 4;
        if (dist > WHEEL_RADIUS) {
          data[idx + 3] = 0;
          continue;
        }
        const sat = Math.min(1, dist / WHEEL_RADIUS);
        let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (deg < 0) deg += 360;
        const hex = hsvToHex(deg, sat, hsv.v);
        data[idx] = parseInt(hex.slice(1, 3), 16);
        data[idx + 1] = parseInt(hex.slice(3, 5), 16);
        data[idx + 2] = parseInt(hex.slice(5, 7), 16);
        data[idx + 3] = dist > WHEEL_RADIUS - 1.2 ? Math.round((WHEEL_RADIUS - dist) * 200) : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [hsv.v]);

  const pickAtClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = clientX - rect.left - WHEEL_RADIUS;
    const dy = clientY - rect.top - WHEEL_RADIUS;
    const dist = Math.min(WHEEL_RADIUS, Math.hypot(dx, dy));
    const sat = dist / WHEEL_RADIUS;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    const next = { h: deg, s: sat, v: hsv.v };
    setHsv(next);
    const nextHex = hsvToHex(next.h, next.s, next.v);
    setHexInput(nextHex);
    onChange(nextHex);
  };

  const markerRad = (hsv.h * Math.PI) / 180;
  const markerX = WHEEL_RADIUS + Math.cos(markerRad) * hsv.s * (WHEEL_RADIUS - 3);
  const markerY = WHEEL_RADIUS + Math.sin(markerRad) * hsv.s * (WHEEL_RADIUS - 3);

  const node = (
    <div
      ref={popoverRef}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-[9999] w-[186px] space-y-2.5 rounded-2xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md"
    >
      <div className="relative mx-auto" style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}>
        <canvas
          ref={canvasRef}
          width={WHEEL_SIZE}
          height={WHEEL_SIZE}
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pickAtClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            pickAtClient(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="cursor-crosshair touch-none rounded-full"
        />
        <div
          style={{
            left: `${markerX}px`,
            top: `${markerY}px`,
            backgroundColor: color,
          }}
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
        />
      </div>

      {/* 亮度調整滑桿 */}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>{isEn ? 'Brightness' : '明暗亮度'}</span>
          <span className="font-mono">{Math.round(hsv.v * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.01}
          value={hsv.v}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            const next = { ...hsv, v };
            setHsv(next);
            const nextHex = hsvToHex(next.h, next.s, next.v);
            setHexInput(nextHex);
            onChange(nextHex);
          }}
          className="w-full accent-indigo-500"
        />
      </div>

      <div className="flex items-center gap-1.5 border-t border-slate-800 pt-2">
        <span
          className="h-5 w-5 shrink-0 rounded-full border border-white/25"
          style={{ backgroundColor: color }}
        />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => {
            const v = e.target.value;
            setHexInput(v);
            if (/^#[0-9a-fA-F]{6}$/.test(v)) {
              setHsv(hexToHsv(v));
              onChange(v);
            }
          }}
          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-200"
        />
        <button
          type="button"
          onClick={onClose}
          className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-indigo-500"
        >
          {isEn ? 'OK' : '確定'}
        </button>
      </div>
    </div>
  );

  return createPortal(node, document.body);
};
