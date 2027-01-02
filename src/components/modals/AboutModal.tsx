import React from 'react';
import { Box, Mail, ShieldCheck, X } from 'lucide-react';
import versionInfo from '../../version.json';
import { useLanguage } from '../../utils/i18n';
import {
  isTrialLicense,
  maskLicenseKey,
  type LicenseRecord,
} from '../../utils/licenseStore';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  desktopLicense?: LicenseRecord | null;
}

/**
 * 「關於」資訊卡片（顯示 Mazylab studio.、imazylab 版權宣告、授權狀態與自動遞增版號）
 */
export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  desktopLicense = null,
}) => {
  const { tr } = useLanguage();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Box className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {tr('關於 MazyHome', 'About MazyHome')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {tr('2D/3D 智慧建築空間設計系統', '2D/3D Smart Architecture & Space Design')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-xs text-slate-300">
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div>
              <div className="text-[10px] text-slate-500">{tr('軟體開發', 'Developer')}</div>
              <div className="font-semibold text-white">{versionInfo.studio}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">{tr('開發版本', 'Version')}</div>
              <div className="font-mono font-semibold text-indigo-300">
                v{versionInfo.version}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">{tr('開發日期', 'Build Date')}</div>
              <div className="font-mono text-slate-200">{versionInfo.buildDate}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">{tr('版權擁有者', 'Copyright')}</div>
              <div className="font-semibold text-emerald-300">
                {versionInfo.owner}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
            <Mail className="h-4 w-4 shrink-0 text-sky-400" />
            <span className="text-slate-400">{tr('聯絡郵箱：', 'Email: ')}</span>
            <a
              href={`mailto:${versionInfo.email}`}
              className="font-mono text-sky-300 hover:underline"
            >
              {versionInfo.email}
            </a>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{versionInfo.copyright}</span>
          </div>

          {desktopLicense && (
            <div className="space-y-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-300">
                  {tr('授權狀態', 'License Status')}
                </span>
                <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  {isTrialLicense(desktopLicense)
                    ? tr('已啟用（試用版）', 'Activated (Trial)')
                    : tr('已啟用（專業版）', 'Activated (Pro)')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-400">{tr('授權金鑰', 'Key')}</span>
                <span className="font-mono text-sky-300">
                  {maskLicenseKey(desktopLicense.key)}
                </span>
              </div>
              {desktopLicense.holderEmail && (
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">{tr('登記信箱', 'Email')}</span>
                  <span className="truncate">{desktopLicense.holderEmail}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-400">{tr('有效期限至', 'Valid Until')}</span>
                <span className="font-mono">
                  {new Date(desktopLicense.expiresAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-800 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            {tr('關閉', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
};
