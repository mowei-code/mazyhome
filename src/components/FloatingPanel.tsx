import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, X } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

interface FloatingPanelProps {
  title: React.ReactNode;
  reopenLabel: string;
  reopenIcon: React.ReactNode;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  widthClass?: string;
  children: React.ReactNode;
}

/**
 * 可自由拖曳移動且可手動關閉/重開的毛玻璃浮動面板（支援滑鼠與 iPad 觸控）
 */
export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  title,
  reopenLabel,
  reopenIcon,
  isOpen,
  onToggleOpen,
  widthClass = 'w-72',
  children,
}) => {
  const { tr } = useLanguage();
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ pointerX: 0, pointerY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - dragStartRef.current.pointerX;
      const dy = e.clientY - dragStartRef.current.pointerY;
      setOffset({
        x: dragStartRef.current.origX + dx,
        y: dragStartRef.current.origY + dy,
      });
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => onToggleOpen(true)}
        className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-slate-200 shadow-lg backdrop-blur-md transition hover:border-indigo-500/60 hover:bg-slate-800"
        title={tr(`開啟${reopenLabel}`, `Open ${reopenLabel}`)}
      >
        {reopenIcon}
        {reopenLabel}
      </button>
    );
  }

  return (
    <div
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={`absolute right-3 top-3 z-10 flex max-h-[calc(100%-2.5rem)] flex-col rounded-xl border border-slate-700/70 bg-slate-900/85 text-xs shadow-2xl backdrop-blur-md ${widthClass}`}
    >
      {/* 可拖曳標題列與關閉按鈕 */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          isDraggingRef.current = true;
          dragStartRef.current = {
            pointerX: e.clientX,
            pointerY: e.clientY,
            origX: offset.x,
            origY: offset.y,
          };
        }}
        className="flex shrink-0 cursor-move touch-none select-none items-center justify-between border-b border-slate-800 px-3.5 py-2.5"
        title={tr('按住標題列可自由拖曳移動面板位置', 'Drag title bar to move panel')}
      >
        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
          <GripHorizontal className="h-3.5 w-3.5 text-slate-500" />
          {title}
        </div>
        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title={tr('關閉面板（避免遮擋 3D 畫面）', 'Close panel')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 面板內容區 */}
      <div className="overflow-y-auto p-3.5">{children}</div>
    </div>
  );
};
