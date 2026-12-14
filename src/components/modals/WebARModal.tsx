import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Smartphone, X } from 'lucide-react';
import { useLanguage } from '../../utils/i18n';

interface WebARModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportGLB: () => void;
  onExportUSDZ: () => void;
}

/**
 * WebAR 手機預覽連線彈窗（生成區網 QR Code 並提供 Android GLB / iOS USDZ 一鍵匯出）
 */
export const WebARModal: React.FC<WebARModalProps> = ({
  isOpen,
  onClose,
  onExportGLB,
  onExportUSDZ,
}) => {
  const { tr } = useLanguage();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState<string>(() => window.location.href);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    QRCode.toDataURL(targetUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [isOpen, targetUrl]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">
              {tr('WebAR 手機與平板預覽連線', 'WebAR Mobile & Tablet Preview')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="WebAR QR Code"
                className="h-44 w-44 rounded-lg border border-white/10 bg-white p-1"
              />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-slate-800 text-slate-400">
                {tr('生成 QR Code 中...', 'Generating QR Code...')}
              </div>
            )}
            <p className="text-center text-[11px] text-slate-400">
              {tr(
                '使用手機或 iPad 相機掃描，即可同步開啟即時 3D 空間預覽',
                'Scan with your phone or iPad camera to open live 3D preview'
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
              placeholder={tr(
                '輸入區網連線網址（例如 http://192.168.1.120:5173/）',
                'Enter LAN URL (e.g. http://192.168.1.120:5173/)'
              )}
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(targetUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? tr('已複製', 'Copied') : tr('複製', 'Copy')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportGLB}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('匯出 Android (.glb)', 'Export Android (.glb)')}
            </button>
            <button
              type="button"
              onClick={onExportUSDZ}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 font-medium text-white hover:bg-sky-500"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('匯出 iOS AR (.usdz)', 'Export iOS AR (.usdz)')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
