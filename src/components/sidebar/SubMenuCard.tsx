import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface SubMenuCardProps {
  title: string;
  icon?: React.ReactNode;
  badge?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

/**
 * 極簡可折疊次目錄手風琴卡片（點擊標題切換展開，避免右側控制板出現長捲動條）
 */
export const SubMenuCard: React.FC<SubMenuCardProps> = ({
  title,
  icon,
  badge,
  isOpen,
  onToggle,
  children,
}) => {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/60">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-[36px] w-full touch-manipulation items-center justify-between px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-200 transition hover:bg-slate-800/70"
      >
        <span className="flex items-center gap-1.5">
          {icon}
          <span>{title}</span>
        </span>
        <span className="flex items-center gap-1.5">
          {badge && (
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-normal text-slate-400">
              {badge}
            </span>
          )}
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
          )}
        </span>
      </button>
      {isOpen && (
        <div className="space-y-2 border-t border-slate-800/80 p-2.5">
          {children}
        </div>
      )}
    </div>
  );
};
