import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import {
  verifyDesktopLicenseKey,
  type LicenseRecord,
} from '../../utils/licenseStore';
import { IntroThreeSplash } from './IntroThreeSplash';
import versionInfo from '../../version.json';

interface DesktopLicenseGateProps {
  onActivated: (record: LicenseRecord) => void;
}

/**
 * MazyHome 桌面安裝版（Windows .exe）專屬授權金鑰啟用畫面
 * - 開場動畫結束後直接顯示此頁，輸入 imazy 開頭的 18 碼金鑰即可啟用開啟 App
 * - 驗證通過後自動儲存於本機，下次開啟免重複輸入
 */
export const DesktopLicenseGate: React.FC<DesktopLicenseGateProps> = ({
  onActivated,
}) => {
  const [showIntro, setShowIntro] = useState(true);
  const [keyInput, setKeyInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [okRecord, setOkRecord] = useState<LicenseRecord | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await verifyDesktopLicenseKey(keyInput);
      if (!res.ok || !res.record) {
        setErrorMsg(res.error || '金鑰驗證失敗，請確認輸入是否正確。');
        return;
      }
      setOkRecord(res.record);
      window.setTimeout(() => {
        onActivated(res.record!);
      }, 650);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full items-center justify-center p-4"
      style={{
        background:
          'linear-gradient(135deg, #020617 0%, #0f172a 50%, #082f49 100%)',
      }}
    >
      {showIntro && (
        <IntroThreeSplash onComplete={() => setShowIntro(false)} />
      )}
      {!showIntro && (
      <div
        className="w-full max-w-md rounded-3xl p-7 shadow-2xl"
        style={{
          backgroundColor: '#ffffff',
          color: '#0f172a',
          border: '1px solid #cbd5e1',
        }}
      >
        {/* 品牌 Logo（使用相對路徑確保 Electron file:// 正確顯示） */}
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="./logo/mazyhome-logo.png"
            alt="MazyHome"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = './mazylab-logo.png';
            }}
            className="mb-3 h-16 w-16 object-contain drop-shadow-[0_6px_16px_rgba(14,165,233,0.3)]"
          />
          <h1
            className="text-xl font-black tracking-tight"
            style={{ color: '#0f172a' }}
          >
            Mazy<span style={{ color: '#0284c7' }}>Home</span> Desktop
          </h1>
          <p className="mt-1 text-xs" style={{ color: '#64748b' }}>
            v{versionInfo.version} · 本機專業版授權啟用
          </p>
        </div>

        {okRecord ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center text-emerald-800">
            <CheckCircle2 className="h-9 w-9 text-emerald-600" />
            <div className="text-sm font-bold">金鑰啟用成功！</div>
            <div className="text-xs opacity-90">
              歡迎 {okRecord.holderName || '訂閱用戶'}，正在進入工作區...
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: '#334155' }}
              >
                <KeyRound className="h-3.5 w-3.5 text-sky-600" />
                請輸入系統核發之 18 碼授權金鑰
              </label>
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value.trim())}
                placeholder="imazyXXXXXXXXXXXXX"
                maxLength={18}
                autoFocus
                style={{
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                }}
                className="w-full rounded-xl px-3.5 py-2.5 font-mono text-sm tracking-wider placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
              />
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: '#64748b' }}
              >
                <span>格式：imazy 開頭 + 13 碼英數（共 18 碼）</span>
                <span className="font-mono font-semibold text-sky-600">
                  {keyInput.length}/18
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || keyInput.length !== 18}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>正在驗證雲端授權資料庫...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>啟用授權並進入 MazyHome</span>
                </>
              )}
            </button>
          </form>
        )}

        <div
          className="mt-6 border-t pt-4 text-center text-[11px]"
          style={{ borderColor: '#e2e8f0', color: '#64748b' }}
        >
          <div className="flex items-center justify-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-sky-600" />
            <span>尚未取得金鑰？請洽</span>
            <a
              href="mailto:imazylab@gmail.com"
              className="font-medium text-sky-600 hover:underline"
            >
              imazylab@gmail.com
            </a>
          </div>
          <p className="mt-1 text-[10px]" style={{ color: '#94a3b8' }}>
            © 2026 imazylab. All rights reserved.
          </p>
        </div>
      </div>
      )}
    </div>
  );
};
